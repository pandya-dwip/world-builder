export type AssetCategory =
  | 'residential'
  | 'farming'
  | 'commercial'
  | 'nature'
  | 'decorations'
  | 'infrastructure';

export type PlacementMode = 'grid' | 'free';

export type EditorTool =
  | 'select'
  | 'move'
  | 'terrain'
  | 'build'
  | 'decorate'
  | 'erase';

export type TerrainType = 'grass' | 'dirt' | 'sand' | 'stone';

export type TerrainBrushCategory = 'grass' | 'grass_steps' | 'dirt' | 'sand' | 'stone';

export type GrassVariantId =
  | 'fresh'
  | 'meadow'
  | 'dense'
  | 'wild'
  | 'dry'
  | 'flowering'
  | 'mossy';

export type StoneStepVariantId =
  | 'single_rect'
  | 'small_square'
  | 'large_rect'
  | 'irregular'
  | 'twin_small'
  | 'three_path'
  | 'curved_path'
  | 'broken_uneven'
  | 'wide_pathway'
  | 'diagonal_steps';

export type VariationMode = 'auto' | 'manual';

export type TerrainBrushSize = 1 | 2 | 3 | 5;

export type TerrainPaintMode = 'paint' | 'erase';

export interface TerrainTransitionEdges {
  /** Neighbor at (gx, gy - 1) sharing the top-right diamond edge */
  north?: TerrainType;
  /** Neighbor at (gx + 1, gy) sharing the bottom-right diamond edge */
  east?: TerrainType;
  /** Neighbor at (gx, gy + 1) sharing the bottom-left diamond edge */
  south?: TerrainType;
  /** Neighbor at (gx - 1, gy) sharing the top-left diamond edge */
  west?: TerrainType;
}

export interface TerrainTile {
  type: TerrainType;
  /** Deterministic visual variation index (0..3) */
  variation: number;
  gx: number;
  gy: number;
  /** Grass variation identifier when type is 'grass' */
  grassVariant?: GrassVariantId;
  grassVariationMode?: VariationMode;
  /** Decorative embedded stone step overlay (base terrain remains 'grass') */
  stoneStep?: StoneStepVariantId;
  stoneStepMode?: VariationMode;
  transitions?: TerrainTransitionEdges;
}

export interface WorldVariationSettings {
  grassMode: VariationMode;
  grassVariant: GrassVariantId;
  stoneStepMode: VariationMode;
  stoneStepVariant: StoneStepVariantId;
}

export interface GridFootprint {
  width: number;
  height: number;
}

export interface SpriteAnchor {
  x: number;
  y: number;
}

export interface AssetDefinition {
  id: string;
  name: string;
  category: AssetCategory;
  description?: string;
  image: string;
  footprint: GridFootprint;
  anchor: SpriteAnchor;
  placement: PlacementMode;
  rotatable: boolean;
  allowOverlap?: boolean;
  renderScale?: number;
  spriteSize: {
    width: number;
    height: number;
  };
}

export interface WorldPosition {
  gx: number;
  gy: number;
  /** Sub-tile offset in isometric grid units when placementMode is 'free' */
  offsetX?: number;
  offsetY?: number;
}

export type BuildingRotation = 0 | 90 | 180 | 270;

export interface WorldObject {
  id: string;
  assetId: string;
  position: WorldPosition;
  placementMode: PlacementMode;
  rotation: BuildingRotation;
  createdAt: number;
}

export interface ChunkCoord {
  cx: number;
  cy: number;
}

export interface WorldChunk {
  cx: number;
  cy: number;
  size: number;
  /** Incremented whenever tiles or adjacent border transitions in this chunk change */
  revision: number;
  /** Row-major terrain tile grid of length size * size */
  tiles: TerrainTile[];
}

export interface WorldConfig {
  tileWidth: number;
  tileHeight: number;
  chunkSize: number;
  chunksX: number;
  chunksY: number;
}

export interface WorldData {
  id: string;
  name: string;
  seed?: number;
  variationSettings?: WorldVariationSettings;
  config: WorldConfig;
  chunks: Record<string, WorldChunk>;
  objects: WorldObject[];
}

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface GridPoint {
  gx: number;
  gy: number;
}

export interface PlacementValidationResult {
  valid: boolean;
  reason?: 'out_of_bounds' | 'occupied' | 'missing_asset';
  occupiedCells: GridPoint[];
}
