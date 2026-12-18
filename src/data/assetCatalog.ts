import rawAssets from './assets.json';
import rawLegacyFallbacks from './legacyFallbackAssets.json';
import type {
  AssetCategory,
  AssetDefinition,
  AssetFormat,
  AssetSubcategory,
  AssetTypeFilter,
  NatureBrushPalette,
} from '../types/world';

export function detectAssetFormat(
  asset: Pick<AssetDefinition, 'image' | 'format'>
): AssetFormat {
  if (asset.format) return asset.format;
  const lower = asset.image.toLowerCase();
  if (lower.endsWith('.png')) return 'png';
  if (lower.endsWith('.webp')) return 'webp';
  return 'svg';
}

export interface CategoryMeta {
  id: AssetCategory;
  label: string;
  available: boolean;
  count: number;
}

export interface SubcategoryFilterMeta {
  id: AssetSubcategory | 'all';
  label: string;
  count?: number;
}

export interface CategoryTreeNode extends CategoryMeta {
  subcategories: SubcategoryFilterMeta[];
}

const CATEGORY_LABELS: Readonly<Record<string, string>> = {
  roads: 'Roads',
  vehicles: 'Vehicles',
  pedestrians: 'Pedestrians',
  roadside_objects: 'Roadside Objects',
  transport_facilities: 'Transport Facilities',
  residential: 'Residential',
  commercial: 'Commercial',
  public: 'Public Buildings',
  infrastructure: 'Infrastructure',
  landscapes: 'Mountains & Cliffs',
  water: 'Water',
  jungle: 'Jungle',
  nature: 'Nature',
  farming: 'Farming',
  landmarks: 'Landmarks',
  decorations: 'Decorations',
  environments: 'Environment Compositions',
};

const SUBCATEGORY_LABELS: Readonly<Record<string, string>> = {
  all: 'All',
  basic: 'Basic Roads',
  corners: 'Corners & Curves',
  junctions: 'Junctions',
  roundabouts: 'Roundabouts',
  sidewalks: 'Sidewalks',
  crossings: 'Crossings',
  road_markings: 'Road Markings',
  surface_variants: 'Surface Variants',
  cars: 'Cars',
  buses: 'Buses',
  trucks: 'Trucks',
  motorcycles: 'Motorcycles',
  bicycles: 'Bicycles',
  emergency: 'Emergency Vehicles',
  everyday: 'Everyday',
  village: 'Village',
  workers: 'Workers',
  special_poses: 'Special Poses',
  walking_cycles: 'Walking Cycles',
  street_furniture: 'Street Furniture',
  traffic_signs: 'Traffic Signs',
  traffic_controls: 'Traffic Controls',
  parking: 'Parking',
  fuel_stations: 'Fuel Stations',
  charging_stations: 'Charging Stations',
  rail: 'Rail & Transit',
  old_world: 'Old-World',
  traditional: 'Traditional',
  modern: 'Modern',
  mansions_estates: 'Mansions & Estates',
  medieval: 'Medieval',
  roads: 'Roads',
  bridges: 'Bridges',
  paths: 'Paths',
  mountains: 'Mountains',
  cliffs: 'Cliffs',
  hills: 'Hills',
  rivers: 'Rivers',
  waterfalls: 'Waterfalls',
  lakes: 'Lakes',
  trees: 'Trees',
  bushes_plants: 'Bushes & Plants',
  flowers: 'Flowers',
  rocks: 'Rocks',
  decorations: 'Decorations',
  forest_clusters: 'Forest Clusters',
  mixed_clusters: 'Mixed Clusters',
  jungle_clusters: 'Jungle Clusters',
  traditional_shops: 'Traditional Shops',
  architectural_details: 'Architectural Details',
  residential_compositions: 'Residential Streets',
};

const PREFERRED_CATEGORY_ORDER: readonly string[] = [
  'roads',
  'vehicles',
  'pedestrians',
  'roadside_objects',
  'transport_facilities',
  'residential',
  'commercial',
  'public',
  'infrastructure',
  'landscapes',
  'water',
  'jungle',
  'nature',
  'farming',
  'landmarks',
  'decorations',
  'environments',
];

function formatCatalogLabel(rawId: string): string {
  return rawId
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function getCategoryLabel(category: AssetCategory | string): string {
  return CATEGORY_LABELS[category] ?? formatCatalogLabel(category);
}

export function getSubcategoryLabel(subcategory: AssetSubcategory | 'all' | string): string {
  return SUBCATEGORY_LABELS[subcategory] ?? formatCatalogLabel(subcategory);
}

export function isGroundSurfaceAsset(asset: Pick<AssetDefinition, 'surfaceLayer'> | undefined): boolean {
  return asset?.surfaceLayer === 'ground';
}

export function isBridgeAsset(asset: Pick<AssetDefinition, 'tags' | 'subcategory'> | undefined): boolean {
  if (!asset) return false;
  return asset.subcategory === 'bridges' || Boolean(asset.tags?.includes('bridge'));
}

export function isWaterSurfaceAsset(asset: Pick<AssetDefinition, 'surfaceLayer' | 'tags' | 'subcategory'> | undefined): boolean {
  if (!asset || asset.surfaceLayer !== 'ground') return false;
  return asset.subcategory === 'rivers' || Boolean(asset.tags?.some((t) => t === 'river' || t === 'water'));
}

/** Active catalog displayed in the Asset Library and used by Nature Brush */
export const ASSET_CATALOG: readonly AssetDefinition[] = (
  rawAssets as AssetDefinition[]
).map((asset) => ({
  ...asset,
  assetType: asset.assetType ?? 'individual',
  flippable: asset.flippable ?? true,
  anchorMode: asset.anchorMode ?? 'bottom',
}));

/**
 * Dynamically derives categories and nested subcategories directly from the active asset catalog.
 */
export function buildCategoryTree(
  catalog: readonly AssetDefinition[] = ASSET_CATALOG
): CategoryTreeNode[] {
  const counts = new Map<AssetCategory, number>();
  const subCounts = new Map<AssetCategory, Map<AssetSubcategory, number>>();

  for (const asset of catalog) {
    counts.set(asset.category, (counts.get(asset.category) ?? 0) + 1);
    if (asset.subcategory) {
      let map = subCounts.get(asset.category);
      if (!map) {
        map = new Map<AssetSubcategory, number>();
        subCounts.set(asset.category, map);
      }
      map.set(asset.subcategory, (map.get(asset.subcategory) ?? 0) + 1);
    }
  }

  const orderIndex = new Map(PREFERRED_CATEGORY_ORDER.map((id, i) => [id, i]));
  const categories = Array.from(counts.keys()).sort((a, b) => {
    const ia = orderIndex.get(a) ?? Number.MAX_SAFE_INTEGER;
    const ib = orderIndex.get(b) ?? Number.MAX_SAFE_INTEGER;
    return ia !== ib ? ia - ib : a.localeCompare(b);
  });

  return categories.map((catId) => {
    const catCount = counts.get(catId) ?? 0;
    const subsMap = subCounts.get(catId);
    const subcategories: SubcategoryFilterMeta[] = [];
    if (subsMap && subsMap.size > 0) {
      subcategories.push({ id: 'all', label: 'All', count: catCount });
      for (const [subId, subCount] of subsMap.entries()) {
        subcategories.push({
          id: subId,
          label: getSubcategoryLabel(subId),
          count: subCount,
        });
      }
    }
    return {
      id: catId,
      label: getCategoryLabel(catId),
      available: catCount > 0,
      count: catCount,
      subcategories,
    };
  });
}

export const CATEGORY_TREE: readonly CategoryTreeNode[] = buildCategoryTree(ASSET_CATALOG);

export const ASSET_CATEGORIES: readonly CategoryMeta[] = CATEGORY_TREE.map(
  ({ id, label, available, count }) => ({ id, label, available, count })
);

export const ASSET_SUBCATEGORY_FILTERS: readonly SubcategoryFilterMeta[] = [
  { id: 'all', label: 'All' },
  ...Array.from(
    new Set(
      ASSET_CATALOG.map((a) => a.subcategory).filter(
        (sub): sub is AssetSubcategory => Boolean(sub)
      )
    )
  ).map((sub) => ({ id: sub, label: getSubcategoryLabel(sub) })),
];

export function getSubcategoriesForCategory(
  category: AssetCategory
): readonly SubcategoryFilterMeta[] {
  return CATEGORY_TREE.find((c) => c.id === category)?.subcategories ?? [];
}

/** Unmapped legacy assets retained solely so old saved worlds never silently lose objects */
export const LEGACY_FALLBACK_CATALOG: readonly AssetDefinition[] = (
  rawLegacyFallbacks as AssetDefinition[]
).map((asset) => ({
  ...asset,
  legacy: true,
  assetType: asset.assetType ?? 'individual',
  flippable: asset.flippable ?? true,
  anchorMode: asset.anchorMode ?? 'bottom',
}));

/** Maps obsolete M2C placeholder IDs to their Nature_Asset_Pack_01 replacements */
export const LEGACY_ASSET_ID_MAP: Readonly<Record<string, string>> = {
  tree_oak: 'tree_oak_001',
  tree_pine: 'tree_pine_001',
  tree_cherry: 'tree_cherry_blossom_001',
  tree_small: 'tree_small_001',
  tree_large: 'tree_wild_001',
  tree_dense: 'tree_wild_001',
  bush_small: 'bush_green_001',
  bush_flower: 'bush_flowering_001',
  shrub: 'bush_green_001',
  wildflowers: 'flowers_wild_001',
  tall_grass: 'grass_tall_001',
  fern: 'grass_tall_001',
  rock_small: 'rock_small_001',
  rock_medium: 'rock_boulder_001',
  rock_boulder: 'rock_boulder_001',
  rock_mossy: 'rock_mossy_001',
  rock_cluster_small: 'cluster_rocks_vegetation_001',
  fence_wood: 'fence_wood_001',
  lantern_stone: 'lantern_wood_001',
  bench_wood: 'bench_wood_001',
  cluster_trees_2: 'cluster_trees_002',
  cluster_trees_3: 'cluster_trees_003',
  cluster_forest_5: 'cluster_forest_005',
  cluster_rocks: 'cluster_rocks_vegetation_001',
  cluster_garden: 'cluster_garden_001',
  cluster_bush_flower: 'cluster_garden_001',
  cluster_mixed_veg: 'cluster_rocks_vegetation_001',
};

/** Combined lookup (active catalog + legacy fallback assets) for rendering and world validation */
export const ASSET_MAP: ReadonlyMap<string, AssetDefinition> = new Map([
  ...ASSET_CATALOG.map((asset) => [asset.id, asset] as const),
  ...LEGACY_FALLBACK_CATALOG.map((asset) => [asset.id, asset] as const),
]);

export function mapLegacyAssetId(id: string): string {
  return LEGACY_ASSET_ID_MAP[id] ?? id;
}

export function getAssetById(id: string | null | undefined): AssetDefinition | undefined {
  if (!id) return undefined;
  return ASSET_MAP.get(mapLegacyAssetId(id));
}

export function getAssetsByCategory(
  category: AssetCategory,
  searchQuery = '',
  typeFilter: AssetTypeFilter = 'all',
  subcategoryFilter: AssetSubcategory | 'all' = 'all'
): AssetDefinition[] {
  const q = searchQuery.trim().toLowerCase();
  return ASSET_CATALOG.filter((asset) => {
    if (asset.category !== category) return false;
    const kind = asset.assetType ?? 'individual';
    if (typeFilter !== 'all' && kind !== typeFilter) return false;
    if (subcategoryFilter !== 'all' && asset.subcategory !== subcategoryFilter) {
      return false;
    }
    if (!q) return true;
    return (
      asset.name.toLowerCase().includes(q) ||
      (asset.description?.toLowerCase().includes(q) ?? false) ||
      (asset.subcategory?.toLowerCase().includes(q) ?? false) ||
      (asset.tags?.some((t) => t.toLowerCase().includes(q)) ?? false)
    );
  });
}

/** Searches across ALL active categories when a subcategory pill or search is used */
export function getAssetsByFilter(options: {
  category?: AssetCategory | 'all';
  subcategory?: AssetSubcategory | 'all';
  typeFilter?: AssetTypeFilter;
  searchQuery?: string;
}): AssetDefinition[] {
  const {
    category = 'all',
    subcategory = 'all',
    typeFilter = 'all',
    searchQuery = '',
  } = options;
  const q = searchQuery.trim().toLowerCase();

  return ASSET_CATALOG.filter((asset) => {
    if (category !== 'all' && asset.category !== category) return false;
    const kind = asset.assetType ?? 'individual';
    if (typeFilter !== 'all' && kind !== typeFilter) return false;
    if (subcategory !== 'all' && asset.subcategory !== subcategory) return false;
    if (!q) return true;
    return (
      asset.name.toLowerCase().includes(q) ||
      (asset.description?.toLowerCase().includes(q) ?? false) ||
      (asset.subcategory?.toLowerCase().includes(q) ?? false) ||
      (asset.tags?.some((t) => t.toLowerCase().includes(q)) ?? false)
    );
  });
}

export const NATURE_BRUSH_PALETTES: Record<
  NatureBrushPalette,
  { label: string; assetIds: readonly string[] }
> = {
  trees: {
    label: 'Trees',
    assetIds: [
      'tree_oak_001',
      'tree_pine_001',
      'tree_cherry_blossom_001',
      'tree_small_001',
      'tree_wild_001',
    ],
  },
  bushes: {
    label: 'Bushes',
    assetIds: ['bush_green_001', 'bush_flowering_001', 'grass_tall_001'],
  },
  flowers: {
    label: 'Flowers',
    assetIds: ['flowers_wild_001', 'bush_flowering_001', 'grass_tall_001'],
  },
  rocks: {
    label: 'Rocks',
    assetIds: ['rock_small_001', 'rock_boulder_001', 'rock_mossy_001'],
  },
  mixed: {
    label: 'Mixed Vegetation',
    assetIds: [
      'tree_oak_001',
      'tree_pine_001',
      'tree_small_001',
      'bush_green_001',
      'bush_flowering_001',
      'flowers_wild_001',
      'grass_tall_001',
      'rock_small_001',
      'rock_mossy_001',
    ],
  },
};
