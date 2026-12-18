import React from 'react';
import {
  Clock,
  Grid2x2,
  LayoutGrid,
  Rows3,
  Search,
  Star,
  X,
} from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import type {
  AssetLibraryViewMode,
  AssetTypeFilter,
  ThumbnailDensity,
} from '../types/world';

const TYPE_FILTERS: Array<{ id: AssetTypeFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'individual', label: 'Single' },
  { id: 'modular', label: 'Modular' },
  { id: 'cluster', label: 'Clusters' },
];

const DENSITY_OPTIONS: Array<{
  id: ThumbnailDensity;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'compact', label: 'Compact grid', icon: Grid2x2 },
  { id: 'comfortable', label: 'Comfortable grid', icon: LayoutGrid },
  { id: 'spacious', label: 'Spacious list', icon: Rows3 },
];

interface AssetSearchProps {
  resultCount: number;
  activeCategoryLabel: string;
  searchAllCategories: boolean;
  onToggleSearchAll: () => void;
}

export const AssetSearch: React.FC<AssetSearchProps> = ({
  resultCount,
  activeCategoryLabel,
  searchAllCategories,
  onToggleSearchAll,
}) => {
  const searchQuery = useEditorStore((s) => s.searchQuery);
  const assetTypeFilter = useEditorStore((s) => s.assetTypeFilter);
  const thumbnailDensity = useEditorStore((s) => s.thumbnailDensity);
  const viewMode = useEditorStore((s) => s.assetLibraryViewMode);
  const favoriteCount = useEditorStore((s) => s.favoriteAssetIds.length);
  const recentCount = useEditorStore((s) => s.recentAssetIds.length);

  const setSearchQuery = useEditorStore((s) => s.setSearchQuery);
  const setAssetTypeFilter = useEditorStore((s) => s.setAssetTypeFilter);
  const setThumbnailDensity = useEditorStore((s) => s.setThumbnailDensity);
  const setViewMode = useEditorStore((s) => s.setAssetLibraryViewMode);

  const viewModes: Array<{
    id: AssetLibraryViewMode;
    label: string;
    count?: number;
    icon?: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'all', label: 'Browse' },
    { id: 'favorites', label: 'Favourites', count: favoriteCount, icon: Star },
    { id: 'recent', label: 'Recent', count: recentCount, icon: Clock },
  ];

  const trimmed = searchQuery.trim();

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      {/* Search Box + Density Controls */}
      <div className="flex min-w-[240px] max-w-md flex-1 items-center gap-1.5">
        <div className="relative flex flex-1 items-center">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search buildings, trees, roads..."
            aria-label="Search assets"
            data-testid="asset-search-input"
            className="h-8 w-full rounded-md border border-[#283038] bg-[#0f1316] pr-7 pl-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2 rounded p-0.5 text-slate-400 hover:text-slate-200"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Thumbnail density"
          className="flex items-center rounded-md border border-[#262e36] bg-[#0f1316] p-0.5"
        >
          {DENSITY_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = thumbnailDensity === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setThumbnailDensity(opt.id)}
                title={opt.label}
                aria-label={opt.label}
                aria-pressed={active}
                data-testid={`density-${opt.id}`}
                className={`flex h-7 w-7 items-center justify-center rounded transition ${
                  active
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-slate-400 hover:bg-[#1b2228] hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            );
          })}
        </div>
      </div>

      {trimmed.length > 0 && viewMode === 'all' && (
        <div className="order-last flex w-full items-center gap-3 text-[11px] text-slate-400">
          <span>
            {resultCount} {resultCount === 1 ? 'match' : 'matches'}{' '}
            {searchAllCategories ? 'across all categories' : `in ${activeCategoryLabel}`}
          </span>
          <button
            type="button"
            onClick={onToggleSearchAll}
            className="font-medium text-emerald-400 hover:text-emerald-300"
          >
            {searchAllCategories ? `Filter to ${activeCategoryLabel}` : 'Search all'}
          </button>
        </div>
      )}

      {/* Browse / Favourites / Recent */}
      <div className="flex gap-0.5 rounded-md border border-[#242b32] bg-[#0f1316] p-0.5">
        {viewModes.map((m) => {
          const Icon = m.icon;
          const active = viewMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setViewMode(m.id)}
              data-testid={`library-view-${m.id}`}
              className={`flex items-center justify-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium transition ${
                active
                  ? 'bg-[#1f272e] text-slate-100 ring-1 ring-[#34404b]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {Icon && (
                <Icon
                  className={`h-3 w-3 ${
                    m.id === 'favorites' && active ? 'text-amber-400' : ''
                  }`}
                />
              )}
              <span>{m.label}</span>
              {m.count !== undefined && (
                <span className="text-[10px] tabular-nums text-slate-500">
                  {m.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Type Filters */}
      <div className="flex gap-0.5 rounded-md border border-[#242b32] bg-[#0f1316] p-0.5">
        {TYPE_FILTERS.map((f) => {
          const active = assetTypeFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setAssetTypeFilter(f.id)}
              data-testid={`asset-filter-${f.id}`}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition ${
                active
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/35'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
