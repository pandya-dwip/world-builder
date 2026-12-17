import type {
  AssetDefinition,
  BuildingRotation,
  GridFootprint,
  GridPoint,
  PlacementMode,
  PlacementValidationResult,
  TerrainBrushSize,
  TerrainTile,
  TerrainType,
  WorldChunk,
  WorldConfig,
  WorldData,
  WorldObject,
  WorldPosition,
} from '../types/world';
import {
  DEFAULT_WORLD_CONFIG,
  getRotatedFootprint,
} from './isoMath';
import {
  computeTerrainVariation,
  getBrushCells,
  resolveTileTransitions,
} from './terrainSystem';

export function chunkKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

export function cellKey(gx: number, gy: number): string {
  return `${gx},${gy}`;
}

/**
 * Creates a new chunk initialized with default grass terrain and deterministic visual variations.
 */
export function createChunk(
  cx: number,
  cy: number,
  size: number,
  defaultTerrain: TerrainType = 'grass'
): WorldChunk {
  const tiles: TerrainTile[] = new Array(size * size);
  for (let ly = 0; ly < size; ly++) {
    for (let lx = 0; lx < size; lx++) {
      const gx = cx * size + lx;
      const gy = cy * size + ly;
      tiles[ly * size + lx] = {
        type: defaultTerrain,
        variation: computeTerrainVariation(gx, gy),
        gx,
        gy,
      };
    }
  }
  return { cx, cy, size, revision: 0, tiles };
}

/**
 * Creates the initial chunk-based world (2x2 chunks of 32x32 grass tiles by default).
 */
export function createInitialWorld(
  name = 'My First Village',
  config: WorldConfig = DEFAULT_WORLD_CONFIG
): WorldData {
  const chunks: Record<string, WorldChunk> = {};
  for (let cy = 0; cy < config.chunksY; cy++) {
    for (let cx = 0; cx < config.chunksX; cx++) {
      chunks[chunkKey(cx, cy)] = createChunk(cx, cy, config.chunkSize, 'grass');
    }
  }
  return {
    id: 'world_initial',
    name,
    config: { ...config },
    chunks,
    objects: [],
  };
}

/**
 * Returns total tile dimensions across all configured chunks.
 */
export function getWorldTileDimensions(config: WorldConfig): { width: number; height: number } {
  return {
    width: config.chunksX * config.chunkSize,
    height: config.chunksY * config.chunkSize,
  };
}

/**
 * Checks whether a single integer tile (gx, gy) falls inside an existing chunk in the world.
 */
export function isTileInWorld(world: WorldData, gx: number, gy: number): boolean {
  if (!Number.isInteger(gx) || !Number.isInteger(gy) || gx < 0 || gy < 0) {
    return false;
  }
  const { chunkSize } = world.config;
  const cx = Math.floor(gx / chunkSize);
  const cy = Math.floor(gy / chunkSize);
  return Boolean(world.chunks[chunkKey(cx, cy)]);
}

/**
 * Returns the full terrain tile metadata at (gx, gy), or null if outside loaded chunks.
 */
export function getTerrainTileAt(world: WorldData, gx: number, gy: number): TerrainTile | null {
  if (!isTileInWorld(world, gx, gy)) {
    return null;
  }
  const { chunkSize } = world.config;
  const cx = Math.floor(gx / chunkSize);
  const cy = Math.floor(gy / chunkSize);
  const chunk = world.chunks[chunkKey(cx, cy)];
  if (!chunk) return null;
  const lx = gx - cx * chunkSize;
  const ly = gy - cy * chunkSize;
  return chunk.tiles[ly * chunkSize + lx] ?? null;
}

/**
 * Returns the terrain type at (gx, gy), or null if outside loaded chunks.
 */
export function getTerrainAt(world: WorldData, gx: number, gy: number): TerrainType | null {
  return getTerrainTileAt(world, gx, gy)?.type ?? null;
}

export interface TerrainPaintResult {
  world: WorldData;
  changedCount: number;
  affectedChunkKeys: string[];
}

/**
 * Paints a set of grid cells to `targetTerrain`, cloning and bumping `revision` ONLY
 * for chunks whose tiles or shared border transitions are affected.
 */
export function paintTerrainCells(
  world: WorldData,
  cells: readonly GridPoint[],
  targetTerrain: TerrainType
): TerrainPaintResult {
  const { chunkSize } = world.config;
  const changedCells: GridPoint[] = [];
  const seenCellKeys = new Set<string>();

  for (const cell of cells) {
    if (!isTileInWorld(world, cell.gx, cell.gy)) continue;
    const cKey = cellKey(cell.gx, cell.gy);
    if (seenCellKeys.has(cKey)) continue;
    seenCellKeys.add(cKey);

    const existing = getTerrainTileAt(world, cell.gx, cell.gy);
    if (existing && existing.type !== targetTerrain) {
      changedCells.push(cell);
    }
  }

  if (changedCells.length === 0) {
    return { world, changedCount: 0, affectedChunkKeys: [] };
  }

  const nextChunks: Record<string, WorldChunk> = { ...world.chunks };
  const affectedChunkKeySet = new Set<string>();

  const ensureMutableChunk = (cx: number, cy: number): WorldChunk | null => {
    const key = chunkKey(cx, cy);
    const existing = nextChunks[key];
    if (!existing) return null;
    if (!affectedChunkKeySet.has(key)) {
      affectedChunkKeySet.add(key);
      nextChunks[key] = {
        ...existing,
        revision: existing.revision + 1,
        tiles: [...existing.tiles],
      };
    }
    return nextChunks[key]!;
  };

  // Apply terrain type updates and collect tiles needing transition refresh (changed + 4 neighbors)
  const transitionRefreshMap = new Map<string, GridPoint>();

  for (const cell of changedCells) {
    const cx = Math.floor(cell.gx / chunkSize);
    const cy = Math.floor(cell.gy / chunkSize);
    const chunk = ensureMutableChunk(cx, cy);
    if (!chunk) continue;

    const lx = cell.gx - cx * chunkSize;
    const ly = cell.gy - cy * chunkSize;
    const idx = ly * chunkSize + lx;
    const prevTile = chunk.tiles[idx]!;
    chunk.tiles[idx] = {
      ...prevTile,
      type: targetTerrain,
    };

    const coordsToRefresh: GridPoint[] = [
      { gx: cell.gx, gy: cell.gy },
      { gx: cell.gx, gy: cell.gy - 1 },
      { gx: cell.gx + 1, gy: cell.gy },
      { gx: cell.gx, gy: cell.gy + 1 },
      { gx: cell.gx - 1, gy: cell.gy },
    ];
    for (const pt of coordsToRefresh) {
      if (isTileInWorld(world, pt.gx, pt.gy)) {
        transitionRefreshMap.set(cellKey(pt.gx, pt.gy), pt);
        const ncx = Math.floor(pt.gx / chunkSize);
        const ncy = Math.floor(pt.gy / chunkSize);
        ensureMutableChunk(ncx, ncy);
      }
    }
  }

  const nextWorld: WorldData = {
    ...world,
    chunks: nextChunks,
  };

  const lookupType = (gx: number, gy: number): TerrainType | null =>
    getTerrainAt(nextWorld, gx, gy);

  for (const pt of transitionRefreshMap.values()) {
    const cx = Math.floor(pt.gx / chunkSize);
    const cy = Math.floor(pt.gy / chunkSize);
    const chunk = nextChunks[chunkKey(cx, cy)];
    if (!chunk) continue;

    const lx = pt.gx - cx * chunkSize;
    const ly = pt.gy - cy * chunkSize;
    const idx = ly * chunkSize + lx;
    const tile = chunk.tiles[idx]!;
    const transitions = resolveTileTransitions(tile.type, pt.gx, pt.gy, lookupType);
    chunk.tiles[idx] = {
      ...tile,
      transitions,
    };
  }

  return {
    world: nextWorld,
    changedCount: changedCells.length,
    affectedChunkKeys: Array.from(affectedChunkKeySet),
  };
}

/**
 * Paints a square isometric brush of size `brushSize` anchored at `(anchorGx, anchorGy)`.
 */
export function paintTerrainBrush(
  world: WorldData,
  anchorGx: number,
  anchorGy: number,
  brushSize: TerrainBrushSize,
  targetTerrain: TerrainType
): TerrainPaintResult {
  const cells = getBrushCells(anchorGx, anchorGy, brushSize);
  return paintTerrainCells(world, cells, targetTerrain);
}

/**
 * Returns the list of integer grid cells occupied by an asset at the given position and rotation.
 */
export function getOccupiedCells(
  position: WorldPosition,
  footprint: GridFootprint,
  rotation: BuildingRotation = 0
): GridPoint[] {
  const effective = getRotatedFootprint(footprint, rotation);
  const baseGx = Math.round(position.gx);
  const baseGy = Math.round(position.gy);
  const cells: GridPoint[] = [];

  for (let dy = 0; dy < effective.height; dy++) {
    for (let dx = 0; dx < effective.width; dx++) {
      cells.push({ gx: baseGx + dx, gy: baseGy + dy });
    }
  }
  return cells;
}

/**
 * Builds a spatial occupancy lookup map (cellKey -> objectId) for all solid grid-blocking objects.
 */
export function buildOccupancyMap(
  objects: readonly WorldObject[],
  assetLookup: ReadonlyMap<string, AssetDefinition>,
  ignoreObjectId?: string
): Map<string, string> {
  const occupied = new Map<string, string>();
  for (const obj of objects) {
    if (obj.id === ignoreObjectId) continue;
    const asset = assetLookup.get(obj.assetId);
    if (!asset) continue;
    // Free-placed objects that explicitly permit overlap do not block grid footprints
    if (obj.placementMode === 'free' && asset.allowOverlap) continue;

    const cells = getOccupiedCells(obj.position, asset.footprint, obj.rotation);
    for (const cell of cells) {
      occupied.set(cellKey(cell.gx, cell.gy), obj.id);
    }
  }
  return occupied;
}

/**
 * Validates whether an asset can be placed at `position` with `rotation` and `placementMode`.
 */
export function validatePlacement(
  world: WorldData,
  asset: AssetDefinition | undefined,
  position: WorldPosition,
  rotation: BuildingRotation,
  placementMode: PlacementMode,
  assetLookup: ReadonlyMap<string, AssetDefinition>,
  ignoreObjectId?: string
): PlacementValidationResult {
  if (!asset) {
    return { valid: false, reason: 'missing_asset', occupiedCells: [] };
  }

  const effective = getRotatedFootprint(asset.footprint, rotation);
  const effectiveGx = position.gx + (position.offsetX ?? 0);
  const effectiveGy = position.gy + (position.offsetY ?? 0);

  // Check world boundaries using continuous footprint bounds so free placement cannot overhang edges
  const maxTiles = getWorldTileDimensions(world.config);
  const minBoundX = Math.floor(effectiveGx);
  const minBoundY = Math.floor(effectiveGy);
  const maxBoundX = Math.ceil(effectiveGx + effective.width) - 1;
  const maxBoundY = Math.ceil(effectiveGy + effective.height) - 1;

  const occupiedCells = getOccupiedCells(
    { gx: Math.floor(effectiveGx + 1e-6), gy: Math.floor(effectiveGy + 1e-6) },
    asset.footprint,
    rotation
  );

  if (
    effectiveGx < -1e-6 ||
    effectiveGy < -1e-6 ||
    effectiveGx + effective.width > maxTiles.width + 1e-6 ||
    effectiveGy + effective.height > maxTiles.height + 1e-6 ||
    !isTileInWorld(world, minBoundX, minBoundY) ||
    !isTileInWorld(world, maxBoundX, maxBoundY)
  ) {
    return {
      valid: false,
      reason: 'out_of_bounds',
      occupiedCells,
    };
  }

  // Free-placed decorative objects that explicitly allow overlap skip collision checks
  if (placementMode === 'free' && asset.allowOverlap) {
    return {
      valid: true,
      occupiedCells,
    };
  }

  // Check grid cell occupancy (for free-placed solid buildings, test all covered integer cells)
  const occupancyMap = buildOccupancyMap(world.objects, assetLookup, ignoreObjectId);

  const coveredStartX = Math.floor(effectiveGx + 1e-6);
  const coveredEndX = Math.ceil(effectiveGx + effective.width - 1e-6) - 1;
  const coveredStartY = Math.floor(effectiveGy + 1e-6);
  const coveredEndY = Math.ceil(effectiveGy + effective.height - 1e-6) - 1;

  for (let gy = coveredStartY; gy <= coveredEndY; gy++) {
    for (let gx = coveredStartX; gx <= coveredEndX; gx++) {
      if (!isTileInWorld(world, gx, gy)) {
        return { valid: false, reason: 'out_of_bounds', occupiedCells };
      }
      if (occupancyMap.has(cellKey(gx, gy))) {
        return { valid: false, reason: 'occupied', occupiedCells };
      }
    }
  }

  return {
    valid: true,
    occupiedCells,
  };
}

/**
 * Finds the top-most placed object covering a given fractional or integer grid coordinate.
 * Searches in reverse depth order (front-most object first) if depthOrder is provided.
 */
export function findObjectAtGridPoint(
  objects: readonly WorldObject[],
  gridPoint: GridPoint,
  assetLookup: ReadonlyMap<string, AssetDefinition>,
  depthOrder?: ReadonlyMap<string, number>
): WorldObject | null {
  const candidates = objects.filter((obj) => {
    const asset = assetLookup.get(obj.assetId);
    if (!asset) return false;
    const fp = getRotatedFootprint(asset.footprint, obj.rotation);
    const minX = obj.position.gx + (obj.position.offsetX ?? 0) - 0.5;
    const minY = obj.position.gy + (obj.position.offsetY ?? 0) - 0.5;
    const maxX = minX + fp.width;
    const maxY = minY + fp.height;
    return (
      gridPoint.gx >= minX &&
      gridPoint.gx <= maxX &&
      gridPoint.gy >= minY &&
      gridPoint.gy <= maxY
    );
  });

  if (candidates.length === 0) return null;
  if (candidates.length === 1 || !depthOrder) {
    return candidates[candidates.length - 1] ?? null;
  }

  let frontMost = candidates[0]!;
  let maxDepth = depthOrder.get(frontMost.id) ?? -Infinity;
  for (let i = 1; i < candidates.length; i++) {
    const candidate = candidates[i]!;
    const d = depthOrder.get(candidate.id) ?? -Infinity;
    if (d >= maxDepth) {
      maxDepth = d;
      frontMost = candidate;
    }
  }
  return frontMost;
}

/**
 * Expands the world by adding a new chunk if it does not already exist.
 * Useful for future world expansion milestones.
 */
export function addChunkToWorld(
  world: WorldData,
  cx: number,
  cy: number,
  defaultTerrain: TerrainType = 'grass'
): WorldData {
  const key = chunkKey(cx, cy);
  if (world.chunks[key]) {
    return world;
  }
  return {
    ...world,
    config: {
      ...world.config,
      chunksX: Math.max(world.config.chunksX, cx + 1),
      chunksY: Math.max(world.config.chunksY, cy + 1),
    },
    chunks: {
      ...world.chunks,
      [key]: createChunk(cx, cy, world.config.chunkSize, defaultTerrain),
    },
  };
}
