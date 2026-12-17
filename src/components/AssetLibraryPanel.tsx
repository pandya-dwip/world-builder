import React from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  Lock,
  Puzzle,
  Search,
  X,
} from 'lucide-react';
import {
  ASSET_CATEGORIES,
  getAssetsByCategory,
  getAssetsByFilter,
  getSubcategoriesForCategory,
} from '../data/assetCatalog';
import { useEditorStore } from '../store/editorStore';
import type { AssetTypeFilter } from '../types/world';

const TYPE_FILTERS: Array<{ id: AssetTypeFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'individual', label: 'Single' },
  { id: 'modular', label: 'Modular' },
  { id: 'cluster', label: 'Clusters' },
];

const CATEGORY_LABEL_MAP = new Map(ASSET_CATEGORIES.map((c) => [c.id, c.label]));

export const AssetLibraryPanel: React.FC = () => {
  const isOpen = useEditorStore((s) => s.assetPanelOpen);
  const selectedCategory = useEditorStore((s) => s.selectedCategory);
  const assetTypeFilter = useEditorStore((s) => s.assetTypeFilter);
  const assetSubcategoryFilter = useEditorStore((s) => s.assetSubcategoryFilter);
  const selectedAssetId = useEditorStore((s) => s.selectedAssetId);
  const activeTool = useEditorStore((s) => s.activeTool);
  const searchQuery = useEditorStore((s) => s.searchQuery);

  const setAssetPanelOpen = useEditorStore((s) => s.setAssetPanelOpen);
  const setSelectedCategory = useEditorStore((s) => s.setSelectedCategory);
  const setAssetTypeFilter = useEditorStore((s) => s.setAssetTypeFilter);
  const setAssetSubcategoryFilter = useEditorStore((s) => s.setAssetSubcategoryFilter);
  const selectAsset = useEditorStore((s) => s.selectAsset);
  const setSearchQuery = useEditorStore((s) => s.setSearchQuery);

  const [searchAllCategories, setSearchAllCategories] = React.useState(false);

  const activeCategoryMeta = ASSET_CATEGORIES.find((c) => c.id === selectedCategory);
  const trimmedQuery = searchQuery.trim();
  const isGlobalSearch = searchAllCategories && trimmedQuery.length > 0;
  const assets = isGlobalSearch
    ? getAssetsByFilter({
        category: 'all',
        typeFilter: assetTypeFilter,
        searchQuery: trimmedQuery,
      })
    : getAssetsByCategory(
        selectedCategory,
        searchQuery,
        assetTypeFilter,
        assetSubcategoryFilter
      );

  const availableSubcategories = isGlobalSearch
    ? []
    : getSubcategoriesForCategory(selectedCategory);

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setAssetPanelOpen(true)}
        aria-label="Open Asset Library"
        className="pointer-events-auto absolute top-4 right-4 z-10 flex items-center gap-2 rounded-xl border border-white/10 bg-[#171e1a]/92 px-3 py-2 text-xs font-medium text-stone-200 shadow-lg backdrop-blur-md transition hover:bg-[#1f2823]"
      >
        <ChevronLeft className="h-4 w-4 text-emerald-400" />
        <span>Assets</span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Asset Library"
      className="pointer-events-auto absolute top-4 right-4 bottom-4 z-10 flex w-76 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#171e1a]/92 shadow-2xl backdrop-blur-md"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-200">
            Asset Library
          </h2>
          <p className="text-[11px] text-stone-400">
            Select an item or cluster to place
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAssetPanelOpen(false)}
          title="Collapse panel"
          aria-label="Collapse Asset Library"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-stone-400 transition hover:bg-white/10 hover:text-stone-100"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Search + Individual/Cluster Filter */}
      <div className="space-y-2 border-b border-white/10 px-3 py-2.5">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search 300+ buildings, roads, cliffs..."
            className="w-full rounded-xl border border-white/10 bg-black/30 py-1.5 pr-7 pl-8 text-xs text-stone-100 placeholder:text-stone-500 focus:border-emerald-500/60 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2 rounded p-0.5 text-stone-400 hover:text-stone-200"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {trimmedQuery.length > 0 && (
          <div className="flex items-center justify-between text-[10.5px] text-stone-400">
            <span>
              {assets.length} {assets.length === 1 ? 'result' : 'results'}{' '}
              {isGlobalSearch ? 'across all categories' : `in ${activeCategoryMeta?.label}`}
            </span>
            <button
              type="button"
              onClick={() => setSearchAllCategories((v) => !v)}
              className="font-medium text-emerald-300 hover:text-emerald-200"
            >
              {isGlobalSearch ? `Limit to ${activeCategoryMeta?.label}` : 'Search all categories'}
            </button>
          </div>
        )}

        <div className="grid grid-cols-4 gap-1 rounded-xl border border-white/10 bg-black/25 p-0.5">
          {TYPE_FILTERS.map((f) => {
            const active = assetTypeFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setAssetTypeFilter(f.id)}
                data-testid={`asset-filter-${f.id}`}
                className={`rounded-lg py-1 text-[11px] font-medium transition ${
                  active
                    ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Top-Level Categories */}
      <div className="flex max-h-28 flex-wrap gap-1 overflow-y-auto border-b border-white/10 px-3 py-2">
        {ASSET_CATEGORIES.map((category) => {
          const isSelected = category.id === selectedCategory && !isGlobalSearch;
          return (
            <button
              key={category.id}
              type="button"
              onClick={() => {
                setSearchAllCategories(false);
                setSelectedCategory(category.id);
              }}
              data-testid={`category-tab-${category.id}`}
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-medium transition ${
                isSelected
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                  : category.available
                    ? 'bg-white/5 text-stone-300 hover:bg-white/10'
                    : 'bg-white/[0.03] text-stone-500 hover:bg-white/5'
              }`}
            >
              <span>{category.label}</span>
              {!category.available && <Lock className="h-2.5 w-2.5 opacity-60" />}
            </button>
          );
        })}
      </div>

      {/* Subcategory Pills */}
      {availableSubcategories.length > 0 && (
        <div className="flex flex-wrap gap-1 border-b border-white/10 bg-black/15 px-3 py-2">
          {availableSubcategories.map((sub) => {
            const active = assetSubcategoryFilter === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => setAssetSubcategoryFilter(sub.id)}
                data-testid={`subcategory-filter-${sub.id}`}
                className={`rounded-md px-2 py-0.5 text-[10px] font-medium transition ${
                  active
                    ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/40'
                    : 'bg-white/5 text-stone-400 hover:bg-white/10 hover:text-stone-200'
                }`}
              >
                {sub.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Asset Cards */}
      <div className="flex-1 overflow-y-auto p-3">
        {!activeCategoryMeta?.available ? (
          <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-black/15 px-4 py-8 text-center">
            <Lock className="mb-2 h-6 w-6 text-stone-500" />
            <p className="text-xs font-medium text-stone-300">
              {activeCategoryMeta?.label} Coming Soon
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-stone-500">
              This category will unlock in a future milestone. Switch to Residential, Nature, or Decorations.
            </p>
          </div>
        ) : assets.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <p className="text-xs font-medium text-stone-300">No matching assets</p>
            <p className="mt-1 text-[11px] text-stone-500">
              Try a different search term or filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5">
            {assets.map((asset) => {
              const isSelected = activeTool === 'build' && selectedAssetId === asset.id;
              const isCluster = asset.assetType === 'cluster';
              const isModular = asset.assetType === 'modular';
              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => selectAsset(asset.id)}
                  data-testid={`asset-card-${asset.id}`}
                  className={`group relative flex items-center gap-3 rounded-xl border p-2.5 text-left transition ${
                    isSelected
                      ? 'border-emerald-400/70 bg-emerald-500/15 shadow-sm shadow-emerald-950/50'
                      : 'border-white/10 bg-black/25 hover:border-white/20 hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-[#243026]/80 p-1 ring-1 ring-white/10">
                    <img
                      src={asset.image}
                      alt={asset.name}
                      loading="lazy"
                      className="max-h-full max-w-full object-contain transition-transform group-hover:scale-105"
                      draggable={false}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="truncate text-xs font-semibold text-stone-100">
                        {asset.name}
                      </span>
                      {isSelected && (
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </div>
                    {asset.description && (
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-stone-400">
                        {asset.description}
                      </p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-stone-300">
                        {asset.footprint.width}×{asset.footprint.height}
                      </span>
                      {isGlobalSearch && (
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-stone-300">
                          {CATEGORY_LABEL_MAP.get(asset.category) ?? asset.category}
                        </span>
                      )}
                      {isCluster && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                          <Layers className="h-2.5 w-2.5" />
                          Cluster
                        </span>
                      )}
                      {isModular && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                          <Puzzle className="h-2.5 w-2.5" />
                          Modular
                        </span>
                      )}
                      {asset.allowOverlap && (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300">
                          Overlap OK
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};
