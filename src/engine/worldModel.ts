import type {
  AssetDefinition,
  BuildingRotation,
  GrassVariantId,
  GridFootprint,
  GridPoint,
  PlacementMode,
  PlacementValidationResult,
  StoneStepVariantId,
  TerrainBrushSize,
  TerrainTile,
  TerrainType,
  VariationMode,
  WorldChunk,
  WorldConfig,
  WorldData,
  WorldObject,
  WorldPosition,
} from '../types/world';
import { cloneEnvironmentSettings } from './environmentSystem';
import {
  getAssetById,
  isBridgeAsset,
  isGroundSurfaceAsset,
  isWaterSurfaceAsset,
} from '../data/assetCatalog';
import {
  DEFAULT_WORLD_CONFIG,
  getRotatedFootprint,
} from './isoMath';
import {
  computeTerrainVariation,
  computeWorldSeed,
  DEFAULT_VARIATION_SETTINGS,
  getBrushCells,
  resolveTileTransitions,
  selectAutoGrassVariant,
  selectAutoStoneStepVariant,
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
  defaultTerrain: TerrainType = 'grass',
  seed = 1337
): WorldChunk {
  const tiles: TerrainTile[] = new Array(size * size);
  const localGrassLookup = (gx: number, gy: number): GrassVariantId | null => {
    const lx = gx - cx * size;
    const ly = gy - cy * size;
    if (lx < 0 || ly < 0 || lx >= size || ly >= size) return null;
    return tiles[ly * size + lx]?.grassVariant ?? null;
  };

  for (let ly = 0; ly < size; ly++) {
    for (let lx = 0; lx < size; lx++) {
      const gx = cx * size + lx;
      const gy = cy * size + ly;
      const tile: TerrainTile = {
        type: defaultTerrain,
        variation: computeTerrainVariation(gx, gy, seed),
        gx,
        gy,
      };
      if (defaultTerrain === 'grass') {
        tile.grassVariant = selectAutoGrassVariant(gx, gy, seed, localGrassLookup);
        tile.grassVariationMode = 'auto';
      }
      tiles[ly * size + lx] = tile;
    }
  }
  return { cx, cy, size, revision: 0, tiles };
}

/**
 * Creates the initial chunk-based world (2x2 chunks of 32x32 grass tiles by default).
 */
export function createInitialWorld(
  name = 'My First Village',
  config: WorldConfig = DEFAULT_WORLD_CONFIG,
  seed = computeWorldSeed('world_initial')
): WorldData {
  const chunks: Record<string, WorldChunk> = {};
  for (let cy = 0; cy < config.chunksY; cy++) {
    for (let cx = 0; cx < config.chunksX; cx++) {
      chunks[chunkKey(cx, cy)] = createChunk(cx, cy, config.chunkSize, 'grass', seed);
    }
  }
  return {
    id: 'world_initial',
    name,
    seed,
    variationSettings: { ...DEFAULT_VARIATION_SETTINGS },
    environment: cloneEnvironmentSettings(),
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

export interface TerrainPaintOptions {
  /** When painting grass or converting to grass, controls auto vs manual grass variation */
  grassVariationMode?: VariationMode;
  grassVariant?: GrassVariantId;
  /** When true, embeds decorative stone steps on a grass base tile */
  paintStoneSteps?: boolean;
  stoneStepMode?: VariationMode;
  stoneStepVariant?: StoneStepVariantId;
  /** When true, removes decorative stone steps while preserving underlying grass */
  eraseStoneStepsOnly?: boolean;
  /** Terrain erase: restore grass that matches the world's untouched ground instead of always the auto pattern */
  restoreWorldGrass?: boolean;
}

/**
 * The grass variant an erased tile should get so it blends with the untouched ground:
 * null when the world follows the auto variation pattern (fresh worlds), otherwise its dominant
 * variant (e.g. worlds saved before grass variants existed load as uniform 'fresh').
 */
export function getWorldBaseGrassVariant(world: WorldData): GrassVariantId | null {
  // ponytail: full-world scan per brush dab (~4k tiles at 64x64); cache by world revision if worlds grow large
  const seed = world.seed ?? computeWorldSeed(world.id);
  const lookup = (gx: number, gy: number) => {
    const t = getTerrainTileAt(world, gx, gy);
    return t?.type === 'grass' ? (t.grassVariant ?? null) : null;
  };
  const counts = new Map<GrassVariantId, number>();
  let grass = 0;
  let autoMatches = 0;
  for (const chunk of Object.values(world.chunks)) {
    for (const t of chunk.tiles) {
      if (t?.type !== 'grass') continue;
      const variant = t.grassVariant ?? 'fresh';
      grass++;
      counts.set(variant, (counts.get(variant) ?? 0) + 1);
      if (selectAutoGrassVariant(t.gx, t.gy, seed, lookup) === variant) autoMatches++;
    }
  }
  // Auto-pattern worlds match ~99% of tiles; uniform worlds only ~23% (where auto happens to pick that variant)
  if (grass === 0 || autoMatches / grass >= 0.6) return null;
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
}

/**
 * Repairs patches left by the old terrain eraser, which always restored auto-varied grass even in
 * uniform-grass worlds. Non-manual grass tiles that differ from the world's base variant are reset
 * to it; manually painted variants and stone steps are kept. Mutates the chunks; returns tiles fixed.
 */
export function repairGrassEraseMarks(world: WorldData): number {
  const base = getWorldBaseGrassVariant(world);
  if (!base) return 0;
  let fixed = 0;
  for (const chunk of Object.values(world.chunks)) {
    for (let i = 0; i < chunk.tiles.length; i++) {
      const t = chunk.tiles[i]!;
      if (t.type !== 'grass' || t.grassVariationMode === 'manual' || t.grassVariant === base) continue;
      chunk.tiles[i] = { ...t, grassVariant: base };
      fixed++;
    }
  }
  return fixed;
}

/**
 * Paints a set of grid cells to `targetTerrain` (plus optional grass/stone-step variations),
 * cloning and bumping `revision` ONLY for chunks whose tiles or shared border transitions change.
 */
export function paintTerrainCells(
  world: WorldData,
  cells: readonly GridPoint[],
  targetTerrain: TerrainType,
  options: TerrainPaintOptions = {}
): TerrainPaintResult {
  const { chunkSize } = world.config;
  const seed = world.seed ?? computeWorldSeed(world.id);
  const restoredGrass = options.restoreWorldGrass ? getWorldBaseGrassVariant(world) : null;

  // Deduplicate in-world target cells
  const uniqueCells: GridPoint[] = [];
  const seenCellKeys = new Set<string>();
  for (const cell of cells) {
    if (!isTileInWorld(world, cell.gx, cell.gy)) continue;
    const cKey = cellKey(cell.gx, cell.gy);
    if (seenCellKeys.has(cKey)) continue;
    seenCellKeys.add(cKey);
    uniqueCells.push(cell);
  }

  if (uniqueCells.length === 0) {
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

  const getMutableOrExistingTile = (gx: number, gy: number): TerrainTile | null => {
    if (!isTileInWorld(world, gx, gy)) return null;
    const cx = Math.floor(gx / chunkSize);
    const cy = Math.floor(gy / chunkSize);
    const chunk = nextChunks[chunkKey(cx, cy)];
    if (!chunk) return null;
    const lx = gx - cx * chunkSize;
    const ly = gy - cy * chunkSize;
    return chunk.tiles[ly * chunkSize + lx] ?? null;
  };

  const transitionRefreshMap = new Map<string, GridPoint>();
  let changedCount = 0;

  for (const cell of uniqueCells) {
    const prevTile = getMutableOrExistingTile(cell.gx, cell.gy);
    if (!prevTile) continue;

    let nextTile: TerrainTile;

    if (options.eraseStoneStepsOnly) {
      if (!prevTile.stoneStep) continue;
      nextTile = {
        type: prevTile.type,
        variation: prevTile.variation,
        gx: prevTile.gx,
        gy: prevTile.gy,
        grassVariant: prevTile.grassVariant,
        grassVariationMode: prevTile.grassVariationMode,
        transitions: prevTile.transitions,
      };
    } else if (options.paintStoneSteps) {
      // Grass + Stone Steps: underlying terrain is always 'grass'
      const grassMode: VariationMode =
        options.grassVariationMode === 'manual'
          ? 'manual'
          : prevTile.type === 'grass' && prevTile.grassVariationMode
            ? prevTile.grassVariationMode
            : 'auto';

      const grassVariant: GrassVariantId =
        grassMode === 'manual' && options.grassVariant
          ? options.grassVariant
          : prevTile.type === 'grass' && prevTile.grassVariant
            ? prevTile.grassVariant
            : selectAutoGrassVariant(cell.gx, cell.gy, seed, (nx, ny) => {
                const nt = getMutableOrExistingTile(nx, ny);
                return nt?.type === 'grass' ? (nt.grassVariant ?? null) : null;
              });

      const stepMode: VariationMode = options.stoneStepMode ?? 'auto';
      const stepVariant: StoneStepVariantId =
        stepMode === 'manual' && options.stoneStepVariant
          ? options.stoneStepVariant
          : selectAutoStoneStepVariant(cell.gx, cell.gy, seed, (nx, ny) => {
              const nt = getMutableOrExistingTile(nx, ny);
              return nt?.stoneStep ?? null;
            });

      if (
        prevTile.type === 'grass' &&
        prevTile.grassVariant === grassVariant &&
        prevTile.stoneStep === stepVariant &&
        prevTile.stoneStepMode === stepMode
      ) {
        continue;
      }

      nextTile = {
        type: 'grass',
        variation: prevTile.variation,
        gx: prevTile.gx,
        gy: prevTile.gy,
        grassVariant,
        grassVariationMode: grassMode,
        stoneStep: stepVariant,
        stoneStepMode: stepMode,
        transitions: prevTile.transitions,
      };
    } else if (targetTerrain === 'grass') {
      const grassMode: VariationMode = options.grassVariationMode ?? 'auto';
      const grassVariant: GrassVariantId =
        restoredGrass ??
        (grassMode === 'manual' && options.grassVariant
          ? options.grassVariant
          : selectAutoGrassVariant(cell.gx, cell.gy, seed, (nx, ny) => {
              const nt = getMutableOrExistingTile(nx, ny);
              return nt?.type === 'grass' ? (nt.grassVariant ?? null) : null;
            }));

      if (
        prevTile.type === 'grass' &&
        prevTile.grassVariant === grassVariant &&
        prevTile.grassVariationMode === grassMode &&
        !prevTile.stoneStep
      ) {
        continue;
      }

      nextTile = {
        type: 'grass',
        variation: prevTile.variation,
        gx: prevTile.gx,
        gy: prevTile.gy,
        grassVariant,
        grassVariationMode: grassMode,
        transitions: prevTile.transitions,
      };
    } else {
      // Dirt / Sand / Stone
      if (prevTile.type === targetTerrain && !prevTile.stoneStep && !prevTile.grassVariant) {
        continue;
      }

      nextTile = {
        type: targetTerrain,
        variation: prevTile.variation,
        gx: prevTile.gx,
        gy: prevTile.gy,
        transitions: prevTile.transitions,
      };
    }

    const cx = Math.floor(cell.gx / chunkSize);
    const cy = Math.floor(cell.gy / chunkSize);
    const chunk = ensureMutableChunk(cx, cy);
    if (!chunk) continue;

    const lx = cell.gx - cx * chunkSize;
    const ly = cell.gy - cy * chunkSize;
    chunk.tiles[ly * chunkSize + lx] = nextTile;
    changedCount++;

    if (prevTile.type !== nextTile.type) {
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
  }

  if (changedCount === 0) {
    return { world, changedCount: 0, affectedChunkKeys: [] };
  }

  const nextWorld: WorldData = {
    ...world,
    chunks: nextChunks,
  };

  if (transitionRefreshMap.size > 0) {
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
  }

  return {
    world: nextWorld,
    changedCount,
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
  targetTerrain: TerrainType,
  options: TerrainPaintOptions = {}
): TerrainPaintResult {
  const cells = getBrushCells(anchorGx, anchorGy, brushSize);
  return paintTerrainCells(world, cells, targetTerrain, options);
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
 * Returns the objects whose footprint overlaps the grid rectangle spanned by two corner cells (inclusive).
 */
export function findObjectsInGridRect(world: WorldData, a: GridPoint, b: GridPoint): WorldObject[] {
  const minX = Math.min(a.gx, b.gx);
  const maxX = Math.max(a.gx, b.gx);
  const minY = Math.min(a.gy, b.gy);
  const maxY = Math.max(a.gy, b.gy);
  return world.objects.filter((obj) => {
    const asset = getAssetById(obj.assetId);
    const fp = asset ? getRotatedFootprint(asset.footprint, obj.rotation) : { width: 1, height: 1 };
    const gx = Math.round(obj.position.gx);
    const gy = Math.round(obj.position.gy);
    return gx <= maxX && gx + fp.width - 1 >= minX && gy <= maxY && gy + fp.height - 1 >= minY;
  });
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

function isRoadStandingAsset(asset: AssetDefinition): boolean {
  return (
    asset.surfaceLayer !== 'ground' &&
    (asset.category === 'vehicles' ||
      asset.category === 'pedestrians' ||
      asset.category === 'roadside_objects' ||
      asset.category === 'transport_facilities' ||
      asset.category === 'decorations')
  );
}

function isTraversableGroundSurface(asset: AssetDefinition): boolean {
  return isGroundSurfaceAsset(asset) && !isWaterSurfaceAsset(asset);
}

function canAssetsShareCell(
  candidateAsset: AssetDefinition,
  existingAsset: AssetDefinition
): boolean {
  if (
    (isBridgeAsset(candidateAsset) && isWaterSurfaceAsset(existingAsset)) ||
    (isWaterSurfaceAsset(candidateAsset) && isBridgeAsset(existingAsset))
  ) {
    return true;
  }

  const candLayer = candidateAsset.surfaceLayer ?? 'structure';
  const existLayer = existingAsset.surfaceLayer ?? 'structure';

  // Road overlays (markings SVGs) & road decals (manholes, drains, reflectors, speed bumps)
  // sit cleanly over roads/plates and underneath vehicles, pedestrians, and props.
  if (candLayer === 'ground-overlay' || candLayer === 'ground-decal') {
    if (existLayer === 'ground-overlay' || existLayer === 'ground-decal') {
      return candidateAsset.id !== existingAsset.id;
    }
    return !isWaterSurfaceAsset(existingAsset);
  }
  if (existLayer === 'ground-overlay' || existLayer === 'ground-decal') {
    return !isWaterSurfaceAsset(candidateAsset);
  }

  // Vehicles, pedestrians, and roadside objects can be placed directly onto road/sidewalk/parking ground plates
  if (
    (isTraversableGroundSurface(existingAsset) && isRoadStandingAsset(candidateAsset)) ||
    (isTraversableGroundSurface(candidateAsset) && isRoadStandingAsset(existingAsset))
  ) {
    return true;
  }

  return false;
}

function buildCellAssetsMap(
  objects: readonly WorldObject[],
  assetLookup: ReadonlyMap<string, AssetDefinition>,
  ignoreObjectId?: string
): Map<string, AssetDefinition[]> {
  const occupied = new Map<string, AssetDefinition[]>();
  for (const obj of objects) {
    if (obj.id === ignoreObjectId) continue;
    const asset = assetLookup.get(obj.assetId);
    if (!asset) continue;
    if (obj.placementMode === 'free' && asset.allowOverlap) continue;

    const cells = getOccupiedCells(obj.position, asset.footprint, obj.rotation);
    for (const cell of cells) {
      const key = cellKey(cell.gx, cell.gy);
      const list = occupied.get(key);
      if (list) {
        list.push(asset);
      } else {
        occupied.set(key, [asset]);
      }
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

  // Check grid cell occupancy (allowing compatible bridges to span over water ground tiles)
  const cellAssetsMap = buildCellAssetsMap(world.objects, assetLookup, ignoreObjectId);

  const coveredStartX = Math.floor(effectiveGx + 1e-6);
  const coveredEndX = Math.ceil(effectiveGx + effective.width - 1e-6) - 1;
  const coveredStartY = Math.floor(effectiveGy + 1e-6);
  const coveredEndY = Math.ceil(effectiveGy + effective.height - 1e-6) - 1;

  for (let gy = coveredStartY; gy <= coveredEndY; gy++) {
    for (let gx = coveredStartX; gx <= coveredEndX; gx++) {
      if (!isTileInWorld(world, gx, gy)) {
        return { valid: false, reason: 'out_of_bounds', occupiedCells };
      }
      const existingAssets = cellAssetsMap.get(cellKey(gx, gy));
      if (existingAssets?.some((existing) => !canAssetsShareCell(asset, existing))) {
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
