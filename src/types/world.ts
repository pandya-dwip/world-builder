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

export type TerrainType = 'grass' | 'grass_meadow';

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
  /** Row-major terrain grid of length size * size */
  terrain: TerrainType[];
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
