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
}

export interface SubcategoryFilterMeta {
  id: AssetSubcategory | 'all';
  label: string;
}

export const ASSET_CATEGORIES: readonly CategoryMeta[] = [
  { id: 'residential', label: 'Residential', available: true },
  { id: 'commercial', label: 'Commercial', available: true },
  { id: 'public', label: 'Public Buildings', available: true },
  { id: 'infrastructure', label: 'Infrastructure', available: true },
  { id: 'landscapes', label: 'Mountains & Cliffs', available: true },
  { id: 'water', label: 'Water', available: true },
  { id: 'jungle', label: 'Jungle', available: true },
  { id: 'nature', label: 'Nature', available: true },
  { id: 'farming', label: 'Farming', available: true },
  { id: 'landmarks', label: 'Landmarks', available: true },
  { id: 'decorations', label: 'Decorations', available: true },
  { id: 'environments', label: 'Environments', available: true },
];

export const ASSET_SUBCATEGORY_FILTERS: readonly SubcategoryFilterMeta[] = [
  { id: 'all', label: 'All' },
  { id: 'old_world', label: 'Old-World' },
  { id: 'traditional', label: 'Traditional' },
  { id: 'modern', label: 'Modern' },
  { id: 'mansions_estates', label: 'Mansions & Estates' },
  { id: 'medieval', label: 'Medieval' },
  { id: 'roads', label: 'Roads' },
  { id: 'bridges', label: 'Bridges' },
  { id: 'paths', label: 'Paths' },
  { id: 'mountains', label: 'Mountains' },
  { id: 'cliffs', label: 'Cliffs' },
  { id: 'hills', label: 'Hills' },
  { id: 'rivers', label: 'Rivers' },
  { id: 'waterfalls', label: 'Waterfalls' },
  { id: 'lakes', label: 'Lakes' },
  { id: 'trees', label: 'Trees' },
  { id: 'bushes_plants', label: 'Bushes & Plants' },
  { id: 'flowers', label: 'Flowers' },
  { id: 'rocks', label: 'Rocks' },
  { id: 'decorations', label: 'Decorations' },
  { id: 'forest_clusters', label: 'Forest Clusters' },
  { id: 'mixed_clusters', label: 'Mixed Clusters' },
  { id: 'jungle_clusters', label: 'Jungle Clusters' },
];

export const SUBCATEGORIES_BY_CATEGORY: Readonly<
  Partial<Record<AssetCategory, readonly (AssetSubcategory | 'all')[]>>
> = {
  residential: ['all', 'old_world', 'traditional', 'modern', 'mansions_estates'],
  infrastructure: ['all', 'roads', 'bridges', 'paths'],
  landscapes: ['all', 'mountains', 'cliffs', 'hills'],
  water: ['all', 'rivers', 'waterfalls', 'lakes'],
  jungle: ['all', 'trees', 'bushes_plants', 'rocks', 'jungle_clusters'],
  nature: ['all', 'trees', 'bushes_plants', 'flowers', 'rocks', 'forest_clusters', 'mixed_clusters'],
  decorations: ['all', 'decorations', 'mixed_clusters'],
};

export function getSubcategoriesForCategory(
  category: AssetCategory
): readonly SubcategoryFilterMeta[] {
  const allowed = SUBCATEGORIES_BY_CATEGORY[category];
  if (!allowed) return [];
  const allowedSet = new Set(allowed);
  return ASSET_SUBCATEGORY_FILTERS.filter((s) => allowedSet.has(s.id));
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
