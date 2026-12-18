export type AssetCategory =
  | 'residential'
  | 'commercial'
  | 'public'
  | 'infrastructure'
  | 'roads'
  | 'vehicles'
  | 'pedestrians'
  | 'roadside_objects'
  | 'transport_facilities'
  | 'landscapes'
  | 'water'
  | 'jungle'
  | 'nature'
  | 'farming'
  | 'landmarks'
  | 'decorations'
  | 'environments';

export type AssetKind = 'individual' | 'modular' | 'cluster';

export type AssetRole =
  | 'road'
  | 'road-overlay'
  | 'vehicle'
  | 'pedestrian'
  | 'street-object'
  | 'traffic-control'
  | 'transport-facility'
  | 'composition';

export type IsoDirection = 'NE' | 'SE' | 'SW' | 'NW';

export interface RoadConnectionPoint {
  edge: IsoDirection;
  offset: number;
  u: number;
  v: number;
  roadClass: string;
  roadWidthTiles?: number;
  sidewalkWidthTiles?: number;
}

export interface AssetAnimationMeta {
  frames: number;
  frameWidth: number;
  frameHeight: number;
  suggestedFps?: number;
  loop?: boolean;
  sheets: Partial<Record<IsoDirection, string>>;
}

export type AssetSubcategory =
  | 'old_world'
  | 'traditional'
  | 'modern'
  | 'mansions_estates'
  | 'medieval'
  | 'roads'
  | 'basic'
  | 'corners'
  | 'junctions'
  | 'roundabouts'
  | 'sidewalks'
  | 'crossings'
  | 'surface_variants'
  | 'road_markings'
  | 'bridges'
  | 'paths'
  | 'cars'
  | 'buses'
  | 'trucks'
  | 'motorcycles'
  | 'bicycles'
  | 'emergency'
  | 'everyday'
  | 'village'
  | 'workers'
  | 'special_poses'
  | 'walking_cycles'
  | 'street_furniture'
  | 'traffic_signs'
  | 'traffic_controls'
  | 'parking'
  | 'fuel_stations'
  | 'charging_stations'
  | 'rail'
  | 'mountains'
  | 'cliffs'
  | 'hills'
  | 'rivers'
  | 'waterfalls'
  | 'lakes'
  | 'trees'
  | 'bushes_plants'
  | 'flowers'
  | 'rocks'
  | 'decorations'
  | 'forest_clusters'
  | 'mixed_clusters'
  | 'jungle_clusters'
  | 'traditional_shops'
  | 'architectural_details'
  | 'residential_compositions';

export type AnchorMode = 'bottom' | 'center' | 'north';

export type AssetFormat = 'svg' | 'png' | 'webp';

export type AssetSurfaceLayer = 'ground' | 'ground-overlay' | 'ground-decal' | 'structure';

export type AssetTypeFilter = 'all' | 'individual' | 'modular' | 'cluster';

export interface ModularConnectionMeta {
  type?: string;
  edges?: string[];
  axis?: string;
  lengthTiles?: number;
  laneWidthTiles?: number;
  spanTiles?: number;
  deckHeight?: number;
  surface?: string;
  edgeKey?: string;
  note?: string;
  wallSide?: string;
  [key: string]: unknown;
}

export type NatureBrushPalette =
  | 'trees'
  | 'bushes'
  | 'flowers'
  | 'rocks'
  | 'mixed';

export type NatureBrushMode = 'paint' | 'erase';

export interface NatureBrushConfig {
  palette: NatureBrushPalette;
  mode: NatureBrushMode;
  radius: 1 | 2 | 3 | 5;
  density: number; // 1..10
  minSpacing: number; // in grid tiles (e.g. 0.5..2.5)
  randomRotation: boolean;
  randomScale: boolean;
  randomFlip: boolean;
}

export type PlacementMode = 'grid' | 'free';

export type EditorTool =
  | 'select'
  | 'move'
  | 'terrain'
  | 'build'
  | 'decorate'
  | 'erase'
  | 'bulkErase';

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
  subcategory?: AssetSubcategory;
  assetType?: AssetKind;
  role?: AssetRole;
  description?: string;
  image: string;
  footprint: GridFootprint;
  anchor: SpriteAnchor;
  anchorMode?: AnchorMode;
  format?: AssetFormat;
  legacy?: boolean;
  placement: PlacementMode;
  defaultRotation?: BuildingRotation;
  rotatable: boolean;
  flippable?: boolean;
  allowOverlap?: boolean;
  surfaceLayer?: AssetSurfaceLayer;
  connections?: ModularConnectionMeta;
  roadConnections?: RoadConnectionPoint[];
  roadClasses?: string[];
  directionTextures?: Partial<Record<IsoDirection, string>>;
  orientationVariants?: string[];
  markingsOverlay?: string;
  weatherOverlays?: {
    wet?: string;
    snow?: string;
  };
  animation?: AssetAnimationMeta;
  renderScale?: number;
  tags?: string[];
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
  assetType?: AssetKind;
  position: WorldPosition;
  placementMode: PlacementMode;
  rotation: BuildingRotation;
  flipX?: boolean;
  scale?: number;
  locked?: boolean;
  clusterId?: string;
  createdAt: number;
}

export type ThumbnailDensity = 'compact' | 'comfortable' | 'spacious';
export type AssetLibraryViewMode = 'all' | 'favorites' | 'recent';

export type TimePeriod = 'morning' | 'day' | 'evening' | 'night';
export type TimeCycleMode = 'auto' | 'manual';
export type TimeSpeed = 1 | 2 | 5 | 10;
export type WeatherType = 'sunny' | 'cloudy' | 'rainy' | 'foggy' | 'snowy';
export type LightingMode = 'auto' | 'manual';
export type RightInspectorTab = 'inspector' | 'environment';

export interface EnvironmentEffectsConfig {
  enabled: boolean;
  vegetationWind: boolean;
  waterAnimation: boolean;
  chimneySmoke: boolean;
  birdsAndButterflies: boolean;
  nightLights: boolean;
}

export interface EnvironmentSettings {
  /** In-game 24-hour clock time in minutes [0, 1440) */
  currentTimeMinutes: number;
  currentDay: number;
  cycleMode: TimeCycleMode;
  isPaused: boolean;
  timeSpeed: TimeSpeed;
  /** Real-world minutes for a full 24h in-game day (default 20) */
  dayDurationMinutes: number;
  weatherType: WeatherType;
  /** Weather strength multiplier 0..1 */
  weatherIntensity: number;
  /** Fog density 0..1 */
  fogDensity: number;
  /** Wind strength 0..1 */
  windIntensity: number;
  lightingMode: LightingMode;
  /** Ambient brightness multiplier 0.4..1.4 */
  ambientBrightness: number;
  effects: EnvironmentEffectsConfig;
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
  environment?: EnvironmentSettings;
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
