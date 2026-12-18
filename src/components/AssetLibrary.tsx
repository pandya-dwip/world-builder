import React, { useRef, useState } from 'react';
import { ChevronDown, LayoutGrid } from 'lucide-react';
import {
  ASSET_CATALOG,
  getAssetById,
  getAssetsByCategory,
  getAssetsByFilter,
  getCategoryLabel,
} from '../data/assetCatalog';
import { useEditorStore } from '../store/editorStore';
import type { AssetDefinition } from '../types/world';
import { AssetCategoryNavigation, AssetSubcategoryChips } from './AssetCategoryNavigation';
import { AssetGrid } from './AssetGrid';
import { AssetPreview } from './AssetPreview';
import { AssetSearch } from './AssetSearch';

/** Asset Library as a resizable bottom sheet over the canvas (the tool rail stays free on the left). */
export const AssetLibrary: React.FC = () => {
  const isOpen = useEditorStore((s) => s.leftPanelOpen);
  const sheetHeight = useEditorStore((s) => s.assetSheetHeight);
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
  const setAssetSheetHeight = useEditorStore((s) => s.setAssetSheetHeight);
  const selectAsset = useEditorStore((s) => s.selectAsset);
  const toggleFavoriteAsset = useEditorStore((s) => s.toggleFavoriteAsset);

  const [searchAllCategories, setSearchAllCategories] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const startYRef = useRef(0);
  const startHeightRef = useRef(sheetHeight);

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setLeftPanelOpen(true)}
        data-testid="open-asset-sheet"
        className="absolute bottom-0 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-t-xl border border-b-0 border-[#262e36] bg-[#14181c]/95 px-4 py-2 text-xs font-semibold text-slate-200 shadow-xl transition hover:bg-[#1b2128]"
      >
        <LayoutGrid className="h-3.5 w-3.5 text-emerald-400" />
        Asset Library
      </button>
    );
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
    startYRef.current = e.clientY;
    startHeightRef.current = sheetHeight;
    setIsResizing(true);

    // Dragging the grip up grows the sheet
    const onMove = (moveEvent: PointerEvent) => {
      setAssetSheetHeight(startHeightRef.current + startYRef.current - moveEvent.clientY);
    };

    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const showCategories = viewMode === 'all' && !isGlobalSearch;

  return (
    <section
      aria-label="Asset Library"
      data-testid="asset-library-panel"
      style={{ height: `${sheetHeight}px` }}
      className="absolute right-3 bottom-0 left-[84px] z-20 flex max-h-[calc(100%-1rem)] flex-col overflow-hidden rounded-t-xl border border-b-0 border-[#262e36] bg-[#14181c]/[0.98] text-slate-200 shadow-[0_-12px_32px_rgba(0,0,0,0.45)]"
    >
      {/* Grip: drag to resize */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize Asset Library"
        onPointerDown={handleResizePointerDown}
        className="group flex h-3.5 shrink-0 cursor-row-resize items-center justify-center"
      >
        <div
          className={`h-1 w-12 rounded-full transition ${
            isResizing ? 'bg-emerald-400' : 'bg-[#36404a] group-hover:bg-emerald-500/70'
          }`}
        />
      </div>

      {/* Header: title, search & filters, close */}
      <div className="flex shrink-0 items-start gap-3 border-b border-[#222930] px-3 pb-2">
        <div className="shrink-0 pt-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Asset Library
          </h2>
          <p className="text-[11px] text-slate-400">
            {ASSET_CATALOG.length} assets • {filteredAssets.length} shown
          </p>
        </div>

        <AssetSearch
          resultCount={filteredAssets.length}
          activeCategoryLabel={getCategoryLabel(selectedCategory)}
          searchAllCategories={isGlobalSearch}
          onToggleSearchAll={() => setSearchAllCategories((v) => !v)}
        />

        <button
          type="button"
          onClick={() => setLeftPanelOpen(false)}
          title="Close Asset Library"
          aria-label="Close Asset Library"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-400 transition hover:bg-[#1f262d] hover:text-slate-100"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      {/* Body: categories | scrolling grid | preview */}
      <div className="flex min-h-0 flex-1">
        {showCategories && (
          <AssetCategoryNavigation onCategoryChosen={() => setSearchAllCategories(false)} />
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {showCategories && <AssetSubcategoryChips />}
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
        </div>

        <AssetPreview />
      </div>
    </section>
  );
};
