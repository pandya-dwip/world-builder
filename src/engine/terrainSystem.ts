import type {
  GridPoint,
  ScreenPoint,
  TerrainBrushSize,
  TerrainTransitionEdges,
  TerrainType,
  WorldConfig,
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

export const TERRAIN_BRUSH_SIZES: readonly TerrainBrushSize[] = [1, 2, 3, 5];

export const TERRAIN_DEFINITIONS: Record<TerrainType, TerrainMeta> = {
  grass: {
    id: 'grass',
    label: 'Grass',
    description: 'Lush village meadow turf',
    swatchHex: '#6ca352',
    baseRgb: [104, 156, 78],
    altRgb: [112, 166, 84],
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

/**
 * Deterministic variation index (0..3) for a tile coordinate.
 */
export function computeTerrainVariation(gx: number, gy: number): number {
  const s = Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453;
  const frac = s - Math.floor(s);
  return Math.min(3, Math.floor(frac * 4));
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
  // Even brush (2x2): use fractional centering so cursor aligns cleanly with 2x2 diamond center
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
 * Higher blendPriority terrain (e.g. grass over dirt/sand/stone, sand over dirt/stone, dirt over stone)
 * draws a soft organic overhang strip onto its lower-priority neighbor.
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
 * Returns `undefined` when no neighbor differs with higher blend priority.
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
