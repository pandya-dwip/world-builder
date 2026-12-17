import React, { useRef, useState } from 'react';
import { PanelLeftClose } from 'lucide-react';
import {
  ASSET_CATALOG,
  getAssetById,
  getAssetsByCategory,
  getAssetsByFilter,
  getCategoryLabel,
} from '../data/assetCatalog';
import { useEditorStore } from '../store/editorStore';
import type { AssetDefinition } from '../types/world';
import { AssetCategoryNavigation } from './AssetCategoryNavigation';
import { AssetGrid } from './AssetGrid';
import { AssetPreview } from './AssetPreview';
import { AssetSearch } from './AssetSearch';

export const AssetLibrary: React.FC = () => {
  const isOpen = useEditorStore((s) => s.leftPanelOpen);
  const panelWidth = useEditorStore((s) => s.leftPanelWidth);
  const selectedCategory = useEditorStore((s) => s.selectedCategory);
  const assetTypeFilter = useEditorStore((s) => s.assetTypeFilter);
  const assetSubcategoryFilter = useEditorStore((s) => s.assetSubcategoryFilter);
  const selectedAssetId = useEditorStore((s) => s.selectedAssetId);
  const activeTool = useEditorStore((s) => s.activeTool);
  const searchQuery = useEditorStore((s) => s.searchQuery);
  const thumbnailDensity = useEditorStore((s) => s.thumbnailDensity);
  const viewMode = useEditorStore((s) => s.assetLibraryViewMode);
  const favoriteAssetIds = useEditorStore((s) => s.favoriteAssetIds);
  const recentAssetIds = useEditorStore((s) => s.recentAssetIds);

  const setLeftPanelOpen = useEditorStore((s) => s.setLeftPanelOpen);
  const setLeftPanelWidth = useEditorStore((s) => s.setLeftPanelWidth);
  const selectAsset = useEditorStore((s) => s.selectAsset);
  const toggleFavoriteAsset = useEditorStore((s) => s.toggleFavoriteAsset);

  const [searchAllCategories, setSearchAllCategories] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const startXRef = useRef(0);
  const startWidthRef = useRef(panelWidth);

  if (!isOpen) {
    return null;
  }

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const isGlobalSearch = searchAllCategories && trimmedQuery.length > 0;

  let filteredAssets: AssetDefinition[] = [];
  if (viewMode === 'favorites') {
    filteredAssets = favoriteAssetIds
      .map((id) => getAssetById(id))
      .filter((a): a is AssetDefinition => Boolean(a && !a.legacy));
  } else if (viewMode === 'recent') {
    filteredAssets = recentAssetIds
      .map((id) => getAssetById(id))
      .filter((a): a is AssetDefinition => Boolean(a && !a.legacy));
  } else if (isGlobalSearch) {
    filteredAssets = getAssetsByFilter({
      category: 'all',
      typeFilter: assetTypeFilter,
      searchQuery: trimmedQuery,
    });
  } else {
    filteredAssets = getAssetsByCategory(
      selectedCategory,
      searchQuery,
      assetTypeFilter,
      assetSubcategoryFilter
    );
  }

  if (viewMode !== 'all') {
    filteredAssets = filteredAssets.filter((asset) => {
      if (assetTypeFilter !== 'all' && (asset.assetType ?? 'individual') !== assetTypeFilter) {
        return false;
      }
      if (!trimmedQuery) return true;
      return (
        asset.name.toLowerCase().includes(trimmedQuery) ||
        (asset.description?.toLowerCase().includes(trimmedQuery) ?? false) ||
        (asset.tags?.some((t) => t.toLowerCase().includes(trimmedQuery)) ?? false)
      );
    });
  }

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    startXRef.current = e.clientX;
    startWidthRef.current = panelWidth;
    setIsResizing(true);

    const onMove = (moveEvent: PointerEvent) => {
      const delta = moveEvent.clientX - startXRef.current;
      setLeftPanelWidth(startWidthRef.current + delta);
    };

    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <aside
      aria-label="Asset Library"
      data-testid="asset-library-panel"
      style={{ width: `${panelWidth}px` }}
      className="relative z-20 flex h-full shrink-0 flex-col border-r border-[#222930] bg-[#14181c] text-slate-200 max-lg:fixed max-lg:top-12 max-lg:bottom-0 max-lg:left-0 max-lg:shadow-2xl"
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#222930] px-3 py-2.5">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Asset Library
          </h2>
          <p className="text-[11px] text-slate-400">
            {ASSET_CATALOG.length} assets • {filteredAssets.length} shown
          </p>
        </div>
        <button
          type="button"
          onClick={() => setLeftPanelOpen(false)}
          title="Collapse Asset Library"
          aria-label="Collapse Asset Library"
          className="flex h-7 w-7 items-center justify-center rounded text-slate-400 transition hover:bg-[#1f262d] hover:text-slate-100"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Search, Density, View Mode, Type Filter */}
      <AssetSearch
        resultCount={filteredAssets.length}
        activeCategoryLabel={getCategoryLabel(selectedCategory)}
        searchAllCategories={isGlobalSearch}
        onToggleSearchAll={() => setSearchAllCategories((v) => !v)}
      />

      {/* Dynamic Categories & Subcategories */}
      <AssetCategoryNavigation
        hidden={viewMode !== 'all' || isGlobalSearch}
        onCategoryChosen={() => setSearchAllCategories(false)}
      />

      {/* Thumbnail Grid */}
      <AssetGrid
        assets={filteredAssets}
        density={thumbnailDensity}
        viewMode={viewMode}
        selectedAssetId={selectedAssetId}
        activeToolIsBuild={activeTool === 'build'}
        favoriteAssetIds={favoriteAssetIds}
        onSelectAsset={selectAsset}
        onToggleFavorite={toggleFavoriteAsset}
      />

      {/* Docked Preview & Quick Info */}
      <AssetPreview />

      {/* Resize Handle (Desktop) */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize Asset Library"
        onPointerDown={handleResizePointerDown}
        className={`absolute top-0 -right-1 bottom-0 z-30 hidden w-2 cursor-col-resize transition lg:block ${
          isResizing ? 'bg-emerald-500/45' : 'hover:bg-emerald-500/30'
        }`}
      />
    </aside>
  );
};
