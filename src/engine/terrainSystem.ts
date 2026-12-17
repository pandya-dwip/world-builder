import { GRASS_VARIANTS, STONE_STEP_VARIANTS } from '../data/terrainCatalog';
import type {
  GrassVariantId,
  GridPoint,
  ScreenPoint,
  StoneStepVariantId,
  TerrainBrushCategory,
  TerrainBrushSize,
  TerrainTransitionEdges,
  TerrainType,
  WorldConfig,
  WorldVariationSettings,
} from '../types/world';
import { DEFAULT_WORLD_CONFIG, worldToFractionalGrid, worldToGrid } from './isoMath';

export interface TerrainMeta {
  id: TerrainType;
  label: string;
  description: string;
  /** Primary swatch hex for UI controls */
  swatchHex: string;
  /** Base RGB used by the chunked terrain renderer */
  baseRgb: readonly [number, number, number];
  /** Secondary RGB used for organic variation */
  altRgb: readonly [number, number, number];
  /** Higher priority terrain feathers softly over lower priority neighbors */
  blendPriority: number;
}

export interface TerrainCategoryMeta {
  id: TerrainBrushCategory;
  label: string;
  baseTerrain: TerrainType;
  swatchHex: string;
}

export const TERRAIN_BRUSH_SIZES: readonly TerrainBrushSize[] = [1, 2, 3, 5];

export const TERRAIN_DEFINITIONS: Record<TerrainType, TerrainMeta> = {
  grass: {
    id: 'grass',
    label: 'Grass',
    description: 'Lush village meadow turf',
    swatchHex: '#6ca64b',
    baseRgb: [108, 166, 75],
    altRgb: [116, 174, 82],
    blendPriority: 4,
  },
  sand: {
    id: 'sand',
    label: 'Sand',
    description: 'Warm sunlit shoreline & paths',
    swatchHex: '#d8c084',
    baseRgb: [214, 190, 132],
    altRgb: [222, 198, 140],
    blendPriority: 3,
  },
  dirt: {
    id: 'dirt',
    label: 'Dirt',
    description: 'Packed earth & village trails',
    swatchHex: '#8d6a49',
    baseRgb: [141, 106, 73],
    altRgb: [150, 114, 80],
    blendPriority: 2,
  },
  stone: {
    id: 'stone',
    label: 'Stone',
    description: 'Cobble & weathered highland rock',
    swatchHex: '#82898c',
    baseRgb: [130, 137, 140],
    altRgb: [140, 147, 150],
    blendPriority: 1,
  },
};

export const TERRAIN_LIST: readonly TerrainMeta[] = [
  TERRAIN_DEFINITIONS.grass,
  TERRAIN_DEFINITIONS.dirt,
  TERRAIN_DEFINITIONS.sand,
  TERRAIN_DEFINITIONS.stone,
];

export const TERRAIN_BRUSH_CATEGORIES: readonly TerrainCategoryMeta[] = [
  { id: 'grass', label: 'Grass', baseTerrain: 'grass', swatchHex: '#6ca64b' },
  { id: 'grass_steps', label: 'Grass + Steps', baseTerrain: 'grass', swatchHex: '#8d9d88' },
  { id: 'dirt', label: 'Dirt', baseTerrain: 'dirt', swatchHex: '#8d6a49' },
  { id: 'sand', label: 'Sand', baseTerrain: 'sand', swatchHex: '#d8c084' },
  { id: 'stone', label: 'Stone', baseTerrain: 'stone', swatchHex: '#82898c' },
];

export const DEFAULT_VARIATION_SETTINGS: WorldVariationSettings = {
  grassMode: 'auto',
  grassVariant: 'fresh',
  stoneStepMode: 'auto',
  stoneStepVariant: 'three_path',
};

export const VALID_GRASS_VARIANTS = new Set<GrassVariantId>(
  GRASS_VARIANTS.map((v) => v.id)
);

export const VALID_STONE_STEP_VARIANTS = new Set<StoneStepVariantId>(
  STONE_STEP_VARIANTS.map((v) => v.id)
);

/**
 * Computes a deterministic integer seed from a world ID string.
 */
export function computeWorldSeed(worldId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < worldId.length; i++) {
    hash ^= worldId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % 100000;
}

/**
 * Deterministic hashed float in [0, 1) from coordinates and world seed.
 */
export function deterministicCoordHash(gx: number, gy: number, seed = 1337): number {
  const s = Math.sin(gx * 127.1 + gy * 311.7 + seed * 19.19) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Deterministic variation index (0..3) for a tile coordinate.
 */
export function computeTerrainVariation(gx: number, gy: number, seed = 0): number {
  const frac = deterministicCoordHash(gx, gy, seed + 7);
  return Math.min(3, Math.floor(frac * 4));
}

/**
 * Selects a coherent, natural grass variation deterministically from (gx, gy, seed)
 * while avoiding obvious identical clusters when neighbors already match.
 */
export function selectAutoGrassVariant(
  gx: number,
  gy: number,
  seed = 1337,
  neighborLookup?: (nx: number, ny: number) => GrassVariantId | null
): GrassVariantId {
  // Low-frequency coherent meadow drift so adjacent grass tiles blend organically
  const zoneWave =
    Math.sin((gx + seed * 0.13) * 0.14) * 0.45 +
    Math.cos((gy - seed * 0.09) * 0.16) * 0.45 +
    Math.sin((gx - gy + seed * 0.05) * 0.09) * 0.25;
  const fineHash = deterministicCoordHash(gx, gy, seed);

  // Coherent primary turf selection with subtle flowering/mossy/dry accents
  let candidate: GrassVariantId;
  if (fineHash > 0.955) {
    candidate = 'flowering';
  } else if (fineHash > 0.92 && zoneWave < -0.25) {
    candidate = 'mossy';
  } else if (fineHash < 0.025 && zoneWave > 0.65) {
    candidate = 'dry';
  } else if (zoneWave > 0.22) {
    candidate = fineHash > 0.35 ? 'meadow' : 'fresh';
  } else if (zoneWave < -0.25) {
    candidate = fineHash > 0.4 ? 'dense' : 'wild';
  } else {
    candidate = fineHash > 0.5 ? 'fresh' : 'wild';
  }

  // Anti-clustering check against already-placed immediate neighbors
  if (neighborLookup) {
    const west = neighborLookup(gx - 1, gy);
    const north = neighborLookup(gx, gy - 1);
    if (west === candidate && north === candidate) {
      const rotationPool: readonly GrassVariantId[] = ['fresh', 'meadow', 'wild', 'dense'];
      const idx = rotationPool.indexOf(candidate);
      candidate = rotationPool[(idx + 1 + Math.floor(fineHash * 2)) % rotationPool.length]!;
    }
  }

  return candidate;
}

/**
 * Selects a natural stepping-stone variation deterministically from (gx, gy, seed)
 * while avoiding repeating the exact same shape as immediate neighbors.
 */
export function selectAutoStoneStepVariant(
  gx: number,
  gy: number,
  seed = 1337,
  neighborLookup?: (nx: number, ny: number) => StoneStepVariantId | null
): StoneStepVariantId {
  const neighborVariants = new Set<StoneStepVariantId>();
  let hasAdjacentStep = false;

  if (neighborLookup) {
    const dirs: Array<[number, number]> = [
      [gx - 1, gy],
      [gx + 1, gy],
      [gx, gy - 1],
      [gx, gy + 1],
    ];
    for (const [nx, ny] of dirs) {
      const nv = neighborLookup(nx, ny);
      if (nv) {
        hasAdjacentStep = true;
        neighborVariants.add(nv);
      }
    }
  }

  const pathPool: readonly StoneStepVariantId[] = [
    'three_path',
    'curved_path',
    'wide_pathway',
    'diagonal_steps',
    'twin_small',
    'single_rect',
    'large_rect',
    'irregular',
    'broken_uneven',
    'small_square',
  ];

  const accentPool: readonly StoneStepVariantId[] = [
    'single_rect',
    'irregular',
    'twin_small',
    'three_path',
    'small_square',
    'large_rect',
    'curved_path',
    'broken_uneven',
    'diagonal_steps',
    'wide_pathway',
  ];

  const orderedPool = hasAdjacentStep ? pathPool : accentPool;
  const filtered = orderedPool.filter((id) => !neighborVariants.has(id));
  const pool = filtered.length > 0 ? filtered : orderedPool;

  const h = deterministicCoordHash(gx * 3 + 1, gy * 5 + 2, seed + 41);
  return pool[Math.floor(h * pool.length)] ?? 'three_path';
}

/**
 * Computes the top-left (minimum gx, gy) grid anchor for a terrain brush of size `brushSize`
 * centered under `worldPt`, matching the existing building placement centering feel.
 */
export function getBrushAnchorFromWorld(
  worldPt: ScreenPoint,
  brushSize: TerrainBrushSize,
  config: Pick<WorldConfig, 'tileWidth' | 'tileHeight'> = DEFAULT_WORLD_CONFIG
): GridPoint {
  if (brushSize === 1) {
    return worldToGrid(worldPt.x, worldPt.y, config);
  }
  const offsetCenter = (brushSize - 1) / 2;
  if (brushSize % 2 === 1) {
    const snapped = worldToGrid(worldPt.x, worldPt.y, config);
    return {
      gx: Math.round(snapped.gx - offsetCenter),
      gy: Math.round(snapped.gy - offsetCenter),
    };
  }
  const fractional = worldToFractionalGrid(worldPt.x, worldPt.y, config);
  return {
    gx: Math.round(fractional.gx - offsetCenter),
    gy: Math.round(fractional.gy - offsetCenter),
  };
}

/**
 * Returns all integer grid cells covered by a `brushSize x brushSize` square anchored at `(anchorGx, anchorGy)`.
 */
export function getBrushCells(
  anchorGx: number,
  anchorGy: number,
  brushSize: TerrainBrushSize
): GridPoint[] {
  const cells: GridPoint[] = [];
  for (let dy = 0; dy < brushSize; dy++) {
    for (let dx = 0; dx < brushSize; dx++) {
      cells.push({ gx: anchorGx + dx, gy: anchorGy + dy });
    }
  }
  return cells;
}

export type TerrainNeighborLookup = (gx: number, gy: number) => TerrainType | null;

/**
 * Determines whether `neighborType` should feather onto `currentType` along their shared edge.
 */
export function shouldFeatherNeighborOntoTile(
  currentType: TerrainType,
  neighborType: TerrainType | null
): neighborType is TerrainType {
  if (!neighborType || neighborType === currentType) {
    return false;
  }
  return (
    TERRAIN_DEFINITIONS[neighborType].blendPriority >
    TERRAIN_DEFINITIONS[currentType].blendPriority
  );
}

/**
 * Resolves all 4 cardinal isometric transition edges for tile `(gx, gy)` of `currentType`.
 */
export function resolveTileTransitions(
  currentType: TerrainType,
  gx: number,
  gy: number,
  lookup: TerrainNeighborLookup
): TerrainTransitionEdges | undefined {
  const north = lookup(gx, gy - 1);
  const east = lookup(gx + 1, gy);
  const south = lookup(gx, gy + 1);
  const west = lookup(gx - 1, gy);

  const edges: TerrainTransitionEdges = {};
  let hasEdge = false;

  if (shouldFeatherNeighborOntoTile(currentType, north)) {
    edges.north = north;
    hasEdge = true;
  }
  if (shouldFeatherNeighborOntoTile(currentType, east)) {
    edges.east = east;
    hasEdge = true;
  }
  if (shouldFeatherNeighborOntoTile(currentType, south)) {
    edges.south = south;
    hasEdge = true;
  }
  if (shouldFeatherNeighborOntoTile(currentType, west)) {
    edges.west = west;
    hasEdge = true;
  }

  return hasEdge ? edges : undefined;
}
