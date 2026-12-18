import React from 'react';
import { Grid3x3, Layers, Puzzle, Star } from 'lucide-react';
import {
  getAssetById,
  getCategoryLabel,
  getSubcategoryLabel,
} from '../data/assetCatalog';
import { useEditorStore } from '../store/editorStore';
import { AssetThumbnail } from './AssetThumbnail';

export const AssetPreview: React.FC = () => {
  const selectedAssetId = useEditorStore((s) => s.selectedAssetId);
  const favoriteAssetIds = useEditorStore((s) => s.favoriteAssetIds);
  const placementMode = useEditorStore((s) => s.placementMode);
  const activeTool = useEditorStore((s) => s.activeTool);
  const toggleFavoriteAsset = useEditorStore((s) => s.toggleFavoriteAsset);
  const selectAsset = useEditorStore((s) => s.selectAsset);
  const toggleGridSnapping = useEditorStore((s) => s.toggleGridSnapping);

  const asset = getAssetById(selectedAssetId);
  if (!asset) return null;

  const isFavorite = favoriteAssetIds.includes(asset.id);
  const isCluster = asset.assetType === 'cluster';
  const isModular = asset.assetType === 'modular';
  const categoryText = asset.subcategory
    ? `${getCategoryLabel(asset.category)} • ${getSubcategoryLabel(asset.subcategory)}`
    : getCategoryLabel(asset.category);

  return (
    <div
      data-testid="asset-preview-pane"
      className="hidden w-64 shrink-0 flex-col overflow-y-auto border-l border-[#222930] bg-[#111519] xl:flex"
    >
      <div className="flex items-center justify-between px-3 py-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Asset Preview
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => toggleFavoriteAsset(asset.id)}
            title={isFavorite ? 'Remove from favourites' : 'Save to favourites'}
            aria-label={isFavorite ? 'Unfavourite selected asset' : 'Favourite selected asset'}
            className={`rounded p-1 transition ${
              isFavorite
                ? 'text-amber-400 hover:bg-amber-500/15'
                : 'text-slate-400 hover:bg-[#1b2228] hover:text-slate-200'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${isFavorite ? 'fill-amber-400' : ''}`} />
          </button>
        </div>
      </div>
      <div className="space-y-2.5 px-3 pb-3">
        <div className="flex gap-2.5">
          <div className="bg-asset-thumb flex h-24 w-28 shrink-0 items-center justify-center rounded-md border border-[#242c34] p-2">
            <AssetThumbnail asset={asset} />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="truncate text-xs font-semibold text-slate-100">
              {asset.name}
            </div>
            <div className="truncate text-[10.5px] text-emerald-400">
              {categoryText}
            </div>
            {asset.description && (
              <p className="line-clamp-3 text-[11px] leading-snug text-slate-400">
                {asset.description}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5 rounded-md border border-[#20272e] bg-[#161b20] px-2 py-1.5 text-[10.5px]">
          <div>
            <span className="block text-[9.5px] uppercase text-slate-500">Footprint</span>
            <span className="font-medium tabular-nums text-slate-200">
              {asset.footprint.width}×{asset.footprint.height} tiles
            </span>
          </div>
          <div>
            <span className="block text-[9.5px] uppercase text-slate-500">Image</span>
            <span className="font-medium tabular-nums text-slate-200">
              {asset.spriteSize.width}×{asset.spriteSize.height}
            </span>
          </div>
          <div>
            <span className="block text-[9.5px] uppercase text-slate-500">Type</span>
            <span className="inline-flex items-center gap-1 font-medium text-slate-200">
              {isCluster && <Layers className="h-3 w-3 text-amber-300" />}
              {isModular && <Puzzle className="h-3 w-3 text-sky-300" />}
              {isCluster ? 'Cluster' : isModular ? 'Modular' : 'Single'}
            </span>
          </div>
        </div>

        {(asset.connections?.edges?.length ||
          asset.connections?.axis ||
          asset.roadConnections?.length ||
          asset.animation) && (
          <div className="space-y-1 rounded-md border border-[#20272e] bg-[#161b20] px-2 py-1 text-[10.5px]">
            {(asset.roadConnections?.length ||
              asset.connections?.edges?.length ||
              asset.connections?.axis) && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Connections</span>
                <span className="truncate font-mono text-sky-300">
                  {asset.roadConnections?.length
                    ? Array.from(
                        new Set(asset.roadConnections.map((c) => c.edge))
                      ).join(' • ')
                    : asset.connections?.edges?.length
                      ? asset.connections.edges.join(' • ')
                      : asset.connections?.axis}
                </span>
              </div>
            )}
            {asset.roadClasses && asset.roadClasses.length > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Road Class</span>
                <span className="truncate font-mono text-emerald-300">
                  {asset.roadClasses.join(', ')}
                </span>
              </div>
            )}
            {asset.animation && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Walk Cycle</span>
                <span className="font-mono text-amber-300">
                  {asset.animation.frames}f @ {asset.animation.suggestedFps ?? 6} fps
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => selectAsset(asset.id)}
            className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
              activeTool === 'build'
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
            }`}
          >
            {activeTool === 'build' ? 'Placing on Canvas' : 'Activate Placement'}
          </button>

          <button
            type="button"
            onClick={toggleGridSnapping}
            title="Toggle Grid Snap / Free placement (G)"
            className={`flex items-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition ${
              placementMode === 'grid'
                ? 'border-[#2c353f] bg-[#1a2026] text-slate-200 hover:bg-[#232b33]'
                : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
            }`}
          >
            <Grid3x3 className="h-3 w-3" />
            <span>{placementMode === 'grid' ? 'Grid' : 'Free'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
