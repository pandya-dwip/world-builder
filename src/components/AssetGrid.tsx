import React from 'react';
import { Clock, SearchX, Star } from 'lucide-react';
import type {
  AssetDefinition,
  AssetLibraryViewMode,
  ThumbnailDensity,
} from '../types/world';
import { AssetCard } from './AssetCard';

interface AssetGridProps {
  assets: readonly AssetDefinition[];
  density: ThumbnailDensity;
  viewMode: AssetLibraryViewMode;
  selectedAssetId: string | null;
  activeToolIsBuild: boolean;
  favoriteAssetIds: readonly string[];
  onSelectAsset: (assetId: string) => void;
  onToggleFavorite: (assetId: string) => void;
}

export const AssetGrid: React.FC<AssetGridProps> = ({
  assets,
  density,
  viewMode,
  selectedAssetId,
  activeToolIsBuild,
  favoriteAssetIds,
  onSelectAsset,
  onToggleFavorite,
}) => {
  if (assets.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center">
        {viewMode === 'favorites' ? (
          <>
            <Star className="mb-2 h-6 w-6 text-slate-500" />
            <p className="text-xs font-medium text-slate-300">No favourite assets yet</p>
            <p className="mt-1 text-[11px] text-slate-500">
              Click the star icon on any asset card to pin it here.
            </p>
          </>
        ) : viewMode === 'recent' ? (
          <>
            <Clock className="mb-2 h-6 w-6 text-slate-500" />
            <p className="text-xs font-medium text-slate-300">No recent assets</p>
            <p className="mt-1 text-[11px] text-slate-500">
              Assets you select or place will appear here for fast reuse.
            </p>
          </>
        ) : (
          <>
            <SearchX className="mb-2 h-6 w-6 text-slate-500" />
            <p className="text-xs font-medium text-slate-300">No matching assets</p>
            <p className="mt-1 text-[11px] text-slate-500">
              Try a different keyword, type filter, or switch categories.
            </p>
          </>
        )}
      </div>
    );
  }

  const favoriteSet = new Set(favoriteAssetIds);
  const gridClass =
    density === 'compact'
      ? 'grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-1.5'
      : density === 'comfortable'
        ? 'grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2'
        : 'grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-2';

  return (
    <div className="flex-1 overflow-y-auto p-2.5">
      <div className={`grid ${gridClass}`}>
        {assets.map((asset) => (
          <AssetCard
            key={asset.id}
            asset={asset}
            density={density}
            isSelected={activeToolIsBuild && selectedAssetId === asset.id}
            isFavorite={favoriteSet.has(asset.id)}
            onSelect={onSelectAsset}
            onToggleFavorite={onToggleFavorite}
          />
        ))}
      </div>
    </div>
  );
};
