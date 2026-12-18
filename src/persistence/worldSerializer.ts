import { ASSET_MAP, mapLegacyAssetId } from '../data/assetCatalog';
import { cloneEnvironmentSettings } from '../engine/environmentSystem';
import { getRotatedFootprint } from '../engine/isoMath';
import {
  computeTerrainVariation,
  computeWorldSeed,
  DEFAULT_VARIATION_SETTINGS,
  resolveTileTransitions,
  VALID_GRASS_VARIANTS,
  VALID_STONE_STEP_VARIANTS,
} from '../engine/terrainSystem';
import {
  chunkKey,
  getTerrainAt,
  getWorldTileDimensions,
  isTileInWorld,
  repairGrassEraseMarks,
} from '../engine/worldModel';
import type {
  AssetDefinition,
  AssetKind,
  BuildingRotation,
  EnvironmentSettings,
  GrassVariantId,
  GridFootprint,
  PlacementMode,
  StoneStepVariantId,
  TerrainTile,
  TerrainTransitionEdges,
  TerrainType,
  VariationMode,
  WorldChunk,
  WorldConfig,
  WorldData,
  WorldObject,
  WorldPosition,
  WorldVariationSettings,
} from '../types/world';

export const WORLD_SCHEMA_VERSION = 3;
export const SUPPORTED_LEGACY_SCHEMA_VERSIONS = new Set<number>([1, 2]);

const VALID_TERRAIN_TYPES = new Set<TerrainType>(['grass', 'dirt', 'sand', 'stone']);
const VALID_ROTATIONS = new Set<BuildingRotation>([0, 90, 180, 270]);
const VALID_PLACEMENT_MODES = new Set<PlacementMode>(['grid', 'free']);
const VALID_VARIATION_MODES = new Set<VariationMode>(['auto', 'manual']);

export interface SerializedWorldTile {
  type: TerrainType;
  variation: number;
  gx: number;
  gy: number;
  grassVariant?: GrassVariantId;
  grassVariationMode?: VariationMode;
  stoneStep?: StoneStepVariantId;
  stoneStepMode?: VariationMode;
  transitions?: TerrainTransitionEdges;
}

export interface SerializedWorldChunk {
  cx: number;
  cy: number;
  size: number;
  tiles: SerializedWorldTile[];
}

export interface SerializedWorldObject {
  id: string;
  assetId: string;
  assetType?: AssetKind;
  position: WorldPosition;
  placementMode: PlacementMode;
  rotation: BuildingRotation;
  flipX?: boolean;
  scale?: number;
  locked?: boolean;
  clusterId?: string;
  footprint: GridFootprint;
  createdAt: number;
}

export interface SerializedWorldData {
  schemaVersion: number;
  id: string;
  name: string;
  seed?: number;
  variationSettings?: WorldVariationSettings;
  environment?: EnvironmentSettings;
  exportedAt?: string;
  metadata: {
    app: 'Isometric World Builder';
    tileCount: number;
    objectCount: number;
    decorativeStepTileCount?: number;
  };
  config: WorldConfig;
  chunks: SerializedWorldChunk[];
  objects: SerializedWorldObject[];
}

export type DeserializationErrorCode =
  | 'invalid_json'
  | 'invalid_structure'
  | 'unsupported_schema'
  | 'invalid_terrain'
  | 'invalid_object';

export type WorldDeserializationResult =
  | { ok: true; world: WorldData; warnings: string[] }
  | { ok: false; code: DeserializationErrorCode; error: string };

/**
 * Converts logical WorldData into a pure JSON-serializable structure with zero Phaser or runtime refs.
 */
export function serializeWorld(
  world: WorldData,
  options: { includeExportTimestamp?: boolean; assetLookup?: ReadonlyMap<string, AssetDefinition> } = {}
): SerializedWorldData {
  const assetLookup = options.assetLookup ?? ASSET_MAP;
  const chunkList = Object.values(world.chunks).sort((a, b) =>
    a.cy !== b.cy ? a.cy - b.cy : a.cx - b.cx
  );

  let tileCount = 0;
  let decorativeStepTileCount = 0;
  const serializedChunks: SerializedWorldChunk[] = chunkList.map((chunk) => {
    tileCount += chunk.tiles.length;
    return {
      cx: chunk.cx,
      cy: chunk.cy,
      size: chunk.size,
      tiles: chunk.tiles.map((t) => {
        const tile: SerializedWorldTile = {
          type: t.type,
          variation: t.variation,
          gx: t.gx,
          gy: t.gy,
        };
        if (t.grassVariant) {
          tile.grassVariant = t.grassVariant;
        }
        if (t.grassVariationMode) {
          tile.grassVariationMode = t.grassVariationMode;
        }
        if (t.stoneStep) {
          tile.stoneStep = t.stoneStep;
          decorativeStepTileCount++;
        }
        if (t.stoneStepMode) {
          tile.stoneStepMode = t.stoneStepMode;
        }
        if (t.transitions) {
          tile.transitions = { ...t.transitions };
        }
        return tile;
      }),
    };
  });

  const serializedObjects: SerializedWorldObject[] = world.objects.map((obj) => {
    const asset = assetLookup.get(obj.assetId);
    const footprint = asset
      ? { ...asset.footprint }
      : { width: 1, height: 1 };

    const position: WorldPosition = {
      gx: obj.position.gx,
      gy: obj.position.gy,
    };
    if (obj.position.offsetX !== undefined) {
      position.offsetX = obj.position.offsetX;
    }
    if (obj.position.offsetY !== undefined) {
      position.offsetY = obj.position.offsetY;
    }

    const serializedObj: SerializedWorldObject = {
      id: obj.id,
      assetId: obj.assetId,
      assetType: obj.assetType ?? asset?.assetType ?? 'individual',
      position,
      placementMode: obj.placementMode,
      rotation: obj.rotation,
      footprint,
      createdAt: obj.createdAt,
    };
    if (obj.flipX) {
      serializedObj.flipX = true;
    }
    if (obj.locked) {
      serializedObj.locked = true;
    }
    if (obj.scale !== undefined && obj.scale !== 1) {
      serializedObj.scale = obj.scale;
    }
    if (obj.clusterId) {
      serializedObj.clusterId = obj.clusterId;
    }
    return serializedObj;
  });

  const result: SerializedWorldData = {
    schemaVersion: WORLD_SCHEMA_VERSION,
    id: world.id,
    name: world.name,
    seed: world.seed ?? computeWorldSeed(world.id),
    variationSettings: world.variationSettings
      ? { ...world.variationSettings }
      : { ...DEFAULT_VARIATION_SETTINGS },
    environment: cloneEnvironmentSettings(world.environment),
    metadata: {
      app: 'Isometric World Builder',
      tileCount,
      objectCount: serializedObjects.length,
      decorativeStepTileCount,
    },
    config: { ...world.config },
    chunks: serializedChunks,
    objects: serializedObjects,
  };

  if (options.includeExportTimestamp) {
    result.exportedAt = new Date().toISOString();
  }

  return result;
}

/**
 * Strictly validates an untrusted serialized payload and reconstructs logical WorldData.
 */
export function deserializeWorld(
  raw: unknown,
  assetLookup: ReadonlyMap<string, AssetDefinition> = ASSET_MAP
): WorldDeserializationResult {
  if (!isPlainObject(raw)) {
    return {
      ok: false,
      code: 'invalid_structure',
      error: 'World data must be a JSON object.',
    };
  }

  if (
    typeof raw.schemaVersion !== 'number' ||
    !Number.isInteger(raw.schemaVersion)
  ) {
    return {
      ok: false,
      code: 'unsupported_schema',
      error: 'Missing or invalid schemaVersion.',
    };
  }

  if (
    raw.schemaVersion !== WORLD_SCHEMA_VERSION &&
    !SUPPORTED_LEGACY_SCHEMA_VERSIONS.has(raw.schemaVersion)
  ) {
    return {
      ok: false,
      code: 'unsupported_schema',
      error: `Unsupported schemaVersion ${raw.schemaVersion} (expected ${WORLD_SCHEMA_VERSION}).`,
    };
  }

  if (typeof raw.id !== 'string' || raw.id.trim().length === 0) {
    return {
      ok: false,
      code: 'invalid_structure',
      error: 'World is missing a valid string id.',
    };
  }

  if (typeof raw.name !== 'string' || raw.name.trim().length === 0) {
    return {
      ok: false,
      code: 'invalid_structure',
      error: 'World is missing a valid name.',
    };
  }

  if (!isPlainObject(raw.config)) {
    return {
      ok: false,
      code: 'invalid_structure',
      error: 'World is missing a valid config object.',
    };
  }

  const cfg = raw.config;
  if (
    !isPositiveInt(cfg.tileWidth) ||
    !isPositiveInt(cfg.tileHeight) ||
    !isPositiveInt(cfg.chunkSize) ||
    !isPositiveInt(cfg.chunksX) ||
    !isPositiveInt(cfg.chunksY)
  ) {
    return {
      ok: false,
      code: 'invalid_structure',
      error: 'World config contains invalid dimensions.',
    };
  }

  const config: WorldConfig = {
    tileWidth: cfg.tileWidth,
    tileHeight: cfg.tileHeight,
    chunkSize: cfg.chunkSize,
    chunksX: cfg.chunksX,
    chunksY: cfg.chunksY,
  };

  if (!Array.isArray(raw.chunks) || raw.chunks.length === 0) {
    return {
      ok: false,
      code: 'invalid_structure',
      error: 'World must contain at least one chunk.',
    };
  }

  const chunks: Record<string, WorldChunk> = {};
  for (const rawChunk of raw.chunks) {
    if (!isPlainObject(rawChunk)) {
      return {
        ok: false,
        code: 'invalid_structure',
        error: 'Each chunk must be an object.',
      };
    }

    if (
      !isNonNegativeInt(rawChunk.cx) ||
      !isNonNegativeInt(rawChunk.cy) ||
      rawChunk.size !== config.chunkSize
    ) {
      return {
        ok: false,
        code: 'invalid_structure',
        error: 'Chunk coordinates or size do not match world config.',
      };
    }

    const expectedTiles = config.chunkSize * config.chunkSize;
    if (!Array.isArray(rawChunk.tiles) || rawChunk.tiles.length !== expectedTiles) {
      return {
        ok: false,
        code: 'invalid_terrain',
        error: `Chunk (${rawChunk.cx},${rawChunk.cy}) has invalid tile array length.`,
      };
    }

    const tiles: TerrainTile[] = new Array(expectedTiles);
    for (let i = 0; i < expectedTiles; i++) {
      const rawTile = rawChunk.tiles[i];
      if (!isPlainObject(rawTile)) {
        return {
          ok: false,
          code: 'invalid_terrain',
          error: `Invalid tile entry at index ${i} in chunk (${rawChunk.cx},${rawChunk.cy}).`,
        };
      }

      if (typeof rawTile.type !== 'string' || !VALID_TERRAIN_TYPES.has(rawTile.type as TerrainType)) {
        return {
          ok: false,
          code: 'invalid_terrain',
          error: `Invalid terrain type "${String(rawTile.type)}" in chunk (${rawChunk.cx},${rawChunk.cy}).`,
        };
      }

      const lx = i % config.chunkSize;
      const ly = Math.floor(i / config.chunkSize);
      const expectedGx = rawChunk.cx * config.chunkSize + lx;
      const expectedGy = rawChunk.cy * config.chunkSize + ly;

      const gx = typeof rawTile.gx === 'number' && Number.isInteger(rawTile.gx) ? rawTile.gx : expectedGx;
      const gy = typeof rawTile.gy === 'number' && Number.isInteger(rawTile.gy) ? rawTile.gy : expectedGy;

      if (gx !== expectedGx || gy !== expectedGy) {
        return {
          ok: false,
          code: 'invalid_terrain',
          error: `Mismatched tile coordinates (${gx},${gy}) in chunk (${rawChunk.cx},${rawChunk.cy}).`,
        };
      }

      const variation =
        typeof rawTile.variation === 'number' && Number.isFinite(rawTile.variation)
          ? rawTile.variation
          : computeTerrainVariation(gx, gy);

      const tileType = rawTile.type as TerrainType;
      const reconstructedTile: TerrainTile = {
        type: tileType,
        variation,
        gx,
        gy,
      };

      if (tileType === 'grass') {
        const rawGrassVariant = rawTile.grassVariant;
        reconstructedTile.grassVariant =
          typeof rawGrassVariant === 'string' &&
          VALID_GRASS_VARIANTS.has(rawGrassVariant as GrassVariantId)
            ? (rawGrassVariant as GrassVariantId)
            : 'fresh';

        reconstructedTile.grassVariationMode =
          typeof rawTile.grassVariationMode === 'string' &&
          VALID_VARIATION_MODES.has(rawTile.grassVariationMode as VariationMode)
            ? (rawTile.grassVariationMode as VariationMode)
            : 'auto';

        if (
          typeof rawTile.stoneStep === 'string' &&
          VALID_STONE_STEP_VARIANTS.has(rawTile.stoneStep as StoneStepVariantId)
        ) {
          reconstructedTile.stoneStep = rawTile.stoneStep as StoneStepVariantId;
          reconstructedTile.stoneStepMode =
            typeof rawTile.stoneStepMode === 'string' &&
            VALID_VARIATION_MODES.has(rawTile.stoneStepMode as VariationMode)
              ? (rawTile.stoneStepMode as VariationMode)
              : 'auto';
        }
      }

      tiles[i] = reconstructedTile;
    }

    const key = chunkKey(rawChunk.cx, rawChunk.cy);
    if (chunks[key]) {
      return {
        ok: false,
        code: 'invalid_structure',
        error: `Duplicate chunk (${key}).`,
      };
    }

    chunks[key] = {
      cx: rawChunk.cx,
      cy: rawChunk.cy,
      size: config.chunkSize,
      revision: 1,
      tiles,
    };
  }

  // Verify expected chunk grid coverage
  for (let cy = 0; cy < config.chunksY; cy++) {
    for (let cx = 0; cx < config.chunksX; cx++) {
      if (!chunks[chunkKey(cx, cy)]) {
        return {
          ok: false,
          code: 'invalid_structure',
          error: `Missing required chunk (${cx},${cy}).`,
        };
      }
    }
  }

  if (!Array.isArray(raw.objects)) {
    return {
      ok: false,
      code: 'invalid_structure',
      error: 'World objects must be an array.',
    };
  }

  const rawVariation = isPlainObject(raw.variationSettings) ? raw.variationSettings : null;
  const variationSettings: WorldVariationSettings = {
    grassMode:
      rawVariation &&
      typeof rawVariation.grassMode === 'string' &&
      VALID_VARIATION_MODES.has(rawVariation.grassMode as VariationMode)
        ? (rawVariation.grassMode as VariationMode)
        : DEFAULT_VARIATION_SETTINGS.grassMode,
    grassVariant:
      rawVariation &&
      typeof rawVariation.grassVariant === 'string' &&
      VALID_GRASS_VARIANTS.has(rawVariation.grassVariant as GrassVariantId)
        ? (rawVariation.grassVariant as GrassVariantId)
        : DEFAULT_VARIATION_SETTINGS.grassVariant,
    stoneStepMode:
      rawVariation &&
      typeof rawVariation.stoneStepMode === 'string' &&
      VALID_VARIATION_MODES.has(rawVariation.stoneStepMode as VariationMode)
        ? (rawVariation.stoneStepMode as VariationMode)
        : DEFAULT_VARIATION_SETTINGS.stoneStepMode,
    stoneStepVariant:
      rawVariation &&
      typeof rawVariation.stoneStepVariant === 'string' &&
      VALID_STONE_STEP_VARIANTS.has(rawVariation.stoneStepVariant as StoneStepVariantId)
        ? (rawVariation.stoneStepVariant as StoneStepVariantId)
        : DEFAULT_VARIATION_SETTINGS.stoneStepVariant,
  };

  const worldId = raw.id.trim();
  const reconstructedWorld: WorldData = {
    id: worldId,
    name: raw.name.trim(),
    seed:
      typeof raw.seed === 'number' && Number.isFinite(raw.seed)
        ? raw.seed
        : computeWorldSeed(worldId),
    variationSettings,
    environment: cloneEnvironmentSettings(
      isPlainObject(raw.environment) ? (raw.environment as Partial<EnvironmentSettings>) : undefined
    ),
    config,
    chunks,
    objects: [],
  };

  repairGrassEraseMarks(reconstructedWorld);

  // Re-resolve transition metadata deterministically for every tile
  const lookupType = (gx: number, gy: number): TerrainType | null =>
    getTerrainAt(reconstructedWorld, gx, gy);

  for (const chunk of Object.values(reconstructedWorld.chunks)) {
    for (let i = 0; i < chunk.tiles.length; i++) {
      const tile = chunk.tiles[i]!;
      const transitions = resolveTileTransitions(tile.type, tile.gx, tile.gy, lookupType);
      if (transitions) {
        chunk.tiles[i] = { ...tile, transitions };
      }
    }
  }

  // Validate placed objects (and migrate legacy Nature/Decoration IDs cleanly)
  const worldDims = getWorldTileDimensions(config);
  const seenObjectIds = new Set<string>();
  const validatedObjects: WorldObject[] = [];
  const warnings: string[] = [];

  for (const rawObj of raw.objects) {
    if (!isPlainObject(rawObj)) {
      return {
        ok: false,
        code: 'invalid_object',
        error: 'Each placed object must be an object.',
      };
    }

    if (typeof rawObj.id !== 'string' || rawObj.id.trim().length === 0) {
      return {
        ok: false,
        code: 'invalid_object',
        error: 'Placed object is missing a valid id.',
      };
    }
    if (seenObjectIds.has(rawObj.id)) {
      return {
        ok: false,
        code: 'invalid_object',
        error: `Duplicate object id "${rawObj.id}".`,
      };
    }
    seenObjectIds.add(rawObj.id);

    if (typeof rawObj.assetId !== 'string') {
      return {
        ok: false,
        code: 'invalid_object',
        error: `Unknown assetId "${String(rawObj.assetId)}" on object "${rawObj.id}".`,
      };
    }

    const mappedAssetId = mapLegacyAssetId(rawObj.assetId);
    if (!assetLookup.has(mappedAssetId)) {
      return {
        ok: false,
        code: 'invalid_object',
        error: `Unknown assetId "${String(rawObj.assetId)}" on object "${rawObj.id}".`,
      };
    }
    const asset = assetLookup.get(mappedAssetId)!;

    if (mappedAssetId !== rawObj.assetId) {
      warnings.push(
        `Migrated legacy asset "${rawObj.assetId}" to "${mappedAssetId}".`
      );
    } else if (asset.legacy) {
      warnings.push(
        `Retained legacy asset "${rawObj.assetId}" using fallback artwork.`
      );
    }

    if (
      !isPlainObject(rawObj.position) ||
      typeof rawObj.position.gx !== 'number' ||
      !Number.isFinite(rawObj.position.gx) ||
      typeof rawObj.position.gy !== 'number' ||
      !Number.isFinite(rawObj.position.gy)
    ) {
      return {
        ok: false,
        code: 'invalid_object',
        error: `Invalid position on object "${rawObj.id}".`,
      };
    }

    const offsetX = rawObj.position.offsetX;
    const offsetY = rawObj.position.offsetY;
    if (
      (offsetX !== undefined && (typeof offsetX !== 'number' || !Number.isFinite(offsetX))) ||
      (offsetY !== undefined && (typeof offsetY !== 'number' || !Number.isFinite(offsetY)))
    ) {
      return {
        ok: false,
        code: 'invalid_object',
        error: `Invalid sub-tile offset on object "${rawObj.id}".`,
      };
    }

    if (
      typeof rawObj.placementMode !== 'string' ||
      !VALID_PLACEMENT_MODES.has(rawObj.placementMode as PlacementMode)
    ) {
      return {
        ok: false,
        code: 'invalid_object',
        error: `Invalid placementMode "${String(rawObj.placementMode)}" on object "${rawObj.id}".`,
      };
    }

    if (
      typeof rawObj.rotation !== 'number' ||
      !VALID_ROTATIONS.has(rawObj.rotation as BuildingRotation)
    ) {
      return {
        ok: false,
        code: 'invalid_object',
        error: `Invalid rotation "${String(rawObj.rotation)}" on object "${rawObj.id}".`,
      };
    }

    const rotation = rawObj.rotation as BuildingRotation;
    const fp = getRotatedFootprint(asset.footprint, rotation);
    const effectiveGx = rawObj.position.gx + (offsetX ?? 0);
    const effectiveGy = rawObj.position.gy + (offsetY ?? 0);

    if (
      effectiveGx < -1e-6 ||
      effectiveGy < -1e-6 ||
      effectiveGx + fp.width > worldDims.width + 1e-6 ||
      effectiveGy + fp.height > worldDims.height + 1e-6 ||
      !isTileInWorld(reconstructedWorld, Math.floor(effectiveGx + 1e-6), Math.floor(effectiveGy + 1e-6))
    ) {
      return {
        ok: false,
        code: 'invalid_object',
        error: `Object "${rawObj.id}" falls outside world boundaries.`,
      };
    }

    const position: WorldPosition = {
      gx: rawObj.position.gx,
      gy: rawObj.position.gy,
    };
    if (offsetX !== undefined) position.offsetX = offsetX;
    if (offsetY !== undefined) position.offsetY = offsetY;

    const objData: WorldObject = {
      id: rawObj.id,
      assetId: mappedAssetId,
      assetType:
        rawObj.assetType === 'cluster' || asset.assetType === 'cluster'
          ? 'cluster'
          : rawObj.assetType === 'modular' || asset.assetType === 'modular'
            ? 'modular'
            : 'individual',
      position,
      placementMode: rawObj.placementMode as PlacementMode,
      rotation,
      createdAt:
        typeof rawObj.createdAt === 'number' && Number.isFinite(rawObj.createdAt)
          ? rawObj.createdAt
          : Date.now(),
    };
    if (typeof rawObj.flipX === 'boolean' && rawObj.flipX) {
      objData.flipX = true;
    }
    if (typeof rawObj.locked === 'boolean' && rawObj.locked) {
      objData.locked = true;
    }
    if (
      typeof rawObj.scale === 'number' &&
      Number.isFinite(rawObj.scale) &&
      rawObj.scale >= 0.25 &&
      rawObj.scale <= 4
    ) {
      objData.scale = rawObj.scale;
    }
    if (objData.assetType === 'cluster') {
      objData.clusterId = asset.id;
    } else if (typeof rawObj.clusterId === 'string' && rawObj.clusterId.trim().length > 0) {
      objData.clusterId = mapLegacyAssetId(rawObj.clusterId);
    }

    validatedObjects.push(objData);
  }

  reconstructedWorld.objects = validatedObjects;
  return { ok: true, world: reconstructedWorld, warnings };
}

/**
 * Formats a world into a human-readable JSON string and safe download filename.
 */
export function exportWorldToJson(world: WorldData): { json: string; filename: string } {
  const payload = serializeWorld(world, { includeExportTimestamp: true });
  return {
    json: JSON.stringify(payload, null, 2),
    filename: buildExportFilename(world.name),
  };
}

export function buildExportFilename(worldName: string): string {
  const slug = worldName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'world'}-world.json`;
}

/**
 * Parses raw JSON text safely and validates its structure as a WorldData payload.
 */
export function parseImportedWorldJson(
  jsonText: string,
  assetLookup: ReadonlyMap<string, AssetDefinition> = ASSET_MAP
): WorldDeserializationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
      ok: false,
      code: 'invalid_json',
      error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON file.',
    };
  }
  return deserializeWorld(parsed, assetLookup);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}
