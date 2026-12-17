import React from 'react';
import { Layers, Puzzle, Star } from 'lucide-react';
import type { AssetDefinition, ThumbnailDensity } from '../types/world';

interface AssetCardProps {
  asset: AssetDefinition;
  density: ThumbnailDensity;
  isSelected: boolean;
  isFavorite: boolean;
  onSelect: (assetId: string) => void;
  onToggleFavorite: (assetId: string) => void;
}

export const AssetCard: React.FC<AssetCardProps> = ({
  asset,
  density,
  isSelected,
  isFavorite,
  onSelect,
  onToggleFavorite,
}) => {
  const isCluster = asset.assetType === 'cluster';
  const isModular = asset.assetType === 'modular';

  const handleStarClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleFavorite(asset.id);
  };

  if (density === 'spacious') {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(asset.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(asset.id);
          }
        }}
        data-testid={`asset-card-${asset.id}`}
        aria-pressed={isSelected}
        className={`group relative flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
          isSelected
            ? 'border-emerald-500/70 bg-emerald-500/10'
            : 'border-[#242b33] bg-[#161b20] hover:border-[#36414d] hover:bg-[#1b2128]'
        }`}
      >
        <div className="bg-asset-thumb flex h-20 w-24 shrink-0 items-center justify-center rounded-md border border-[#252d36] p-1.5">
          <img
            src={asset.image}
            alt={asset.name}
            loading="lazy"
            className="max-h-full max-w-full object-contain transition-transform duration-150 group-hover:scale-105"
            draggable={false}
          />
        </div>
        <div className="min-w-0 flex-1 pr-5">
          <div className="truncate text-xs font-semibold text-slate-100">
            {asset.name}
          </div>
          {asset.description && (
            <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-400">
              {asset.description}
            </p>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            <span className="rounded bg-[#222931] px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
              {asset.footprint.width}×{asset.footprint.height}
            </span>
            {isCluster && (
              <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                <Layers className="h-2.5 w-2.5" />
                Cluster
              </span>
            )}
            {isModular && (
              <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                <Puzzle className="h-2.5 w-2.5" />
                Modular
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={handleStarClick}
          title={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
          aria-label={isFavorite ? `Unfavourite ${asset.name}` : `Favourite ${asset.name}`}
          className={`absolute top-2 right-2 rounded p-1 transition ${
            isFavorite
              ? 'text-amber-400 hover:bg-amber-500/15'
              : 'text-slate-500 opacity-0 group-hover:opacity-100 hover:bg-white/10 hover:text-slate-200 focus:opacity-100'
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${isFavorite ? 'fill-amber-400' : ''}`} />
        </button>
      </div>
    );
  }

  const thumbHeight = density === 'compact' ? 'h-16' : 'h-24';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(asset.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(asset.id);
        }
      }}
      data-testid={`asset-card-${asset.id}`}
      aria-pressed={isSelected}
      title={`${asset.name} (${asset.footprint.width}×${asset.footprint.height})`}
      className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-lg border text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
        isSelected
          ? 'border-emerald-500/75 bg-emerald-500/10 ring-1 ring-emerald-500/30'
          : 'border-[#242b33] bg-[#161b20] hover:border-[#36414d] hover:bg-[#1b2128]'
      }`}
    >
      <div
        className={`bg-asset-thumb relative flex w-full items-center justify-center border-b border-[#222931] p-2 ${thumbHeight}`}
      >
        <img
          src={asset.image}
          alt={asset.name}
          loading="lazy"
          className="max-h-full max-w-full object-contain transition-transform duration-150 group-hover:scale-105"
          draggable={false}
        />

        {(isCluster || isModular) && (
          <span
            className={`absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[9.5px] font-medium ${
              isCluster
                ? 'bg-amber-950/85 text-amber-300 ring-1 ring-amber-500/35'
                : 'bg-sky-950/85 text-sky-300 ring-1 ring-sky-500/35'
            }`}
          >
            {isCluster ? (
              <Layers className="h-2.5 w-2.5" />
            ) : (
              <Puzzle className="h-2.5 w-2.5" />
            )}
            {density === 'comfortable' && (isCluster ? 'Cluster' : 'Mod')}
          </span>
        )}

        <button
          type="button"
          onClick={handleStarClick}
          title={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
          aria-label={isFavorite ? `Unfavourite ${asset.name}` : `Favourite ${asset.name}`}
          className={`absolute top-1 right-1 rounded p-1 transition ${
            isFavorite
              ? 'text-amber-400 hover:bg-amber-500/15'
              : 'text-slate-500 opacity-0 group-hover:opacity-100 hover:bg-black/40 hover:text-slate-200 focus:opacity-100'
          }`}
        >
          <Star className={`h-3 w-3 ${isFavorite ? 'fill-amber-400' : ''}`} />
        </button>
      </div>

      <div className="flex items-center justify-between gap-1 px-2 py-1.5">
        <span className="truncate text-[11px] font-medium text-slate-200">
          {asset.name}
        </span>
        {density === 'comfortable' && (
          <span className="shrink-0 rounded bg-[#222931] px-1 py-px text-[9.5px] tabular-nums text-slate-400">
            {asset.footprint.width}×{asset.footprint.height}
          </span>
        )}
      </div>
    </div>
  );
};
