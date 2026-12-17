import rawAssets from './assets.json';
import type { AssetCategory, AssetDefinition } from '../types/world';

export interface CategoryMeta {
  id: AssetCategory;
  label: string;
  available: boolean;
}

export const ASSET_CATEGORIES: readonly CategoryMeta[] = [
  { id: 'residential', label: 'Residential', available: true },
  { id: 'farming', label: 'Farming', available: false },
  { id: 'commercial', label: 'Commercial', available: false },
  { id: 'nature', label: 'Nature', available: false },
  { id: 'decorations', label: 'Decorations', available: false },
  { id: 'infrastructure', label: 'Infrastructure', available: false },
];

export const ASSET_CATALOG: readonly AssetDefinition[] = rawAssets as AssetDefinition[];

export const ASSET_MAP: ReadonlyMap<string, AssetDefinition> = new Map(
  ASSET_CATALOG.map((asset) => [asset.id, asset])
);

export function getAssetById(id: string | null | undefined): AssetDefinition | undefined {
  if (!id) return undefined;
  return ASSET_MAP.get(id);
}

export function getAssetsByCategory(
  category: AssetCategory,
  searchQuery = ''
): AssetDefinition[] {
  const q = searchQuery.trim().toLowerCase();
  return ASSET_CATALOG.filter((asset) => {
    if (asset.category !== category) return false;
    if (!q) return true;
    return (
      asset.name.toLowerCase().includes(q) ||
      (asset.description?.toLowerCase().includes(q) ?? false)
    );
  });
}
