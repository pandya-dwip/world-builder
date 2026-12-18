import React from 'react';
import { CATEGORY_TREE } from '../data/assetCatalog';
import { useEditorStore } from '../store/editorStore';

interface AssetCategoryNavigationProps {
  onCategoryChosen?: () => void;
}

/** Vertical, scrollable category list (left column of the asset sheet). */
export const AssetCategoryNavigation: React.FC<AssetCategoryNavigationProps> = ({
  onCategoryChosen,
}) => {
  const selectedCategory = useEditorStore((s) => s.selectedCategory);
  const setSelectedCategory = useEditorStore((s) => s.setSelectedCategory);

  return (
    <nav
      aria-label="Asset categories"
      className="flex w-48 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-[#222930] bg-[#121619] p-1.5"
    >
      <div className="px-2 pt-0.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        Categories ({CATEGORY_TREE.length})
      </div>
      {CATEGORY_TREE.map((cat) => {
        const isSelected = cat.id === selectedCategory;
        return (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              onCategoryChosen?.();
              setSelectedCategory(cat.id);
            }}
            aria-pressed={isSelected}
            data-testid={`category-tab-${cat.id}`}
            className={`flex shrink-0 items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs font-medium transition ${
              isSelected
                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/35'
                : 'text-slate-300 hover:bg-[#1a2026] hover:text-white'
            }`}
          >
            <span className="truncate">{cat.label}</span>
            <span
              className={`text-[10px] tabular-nums ${
                isSelected ? 'text-emerald-300/80' : 'text-slate-500'
              }`}
            >
              {cat.count}
            </span>
          </button>
        );
      })}
    </nav>
  );
};

/** Subcategory filter chips for the active category, shown above the asset grid. */
export const AssetSubcategoryChips: React.FC = () => {
  const selectedCategory = useEditorStore((s) => s.selectedCategory);
  const assetSubcategoryFilter = useEditorStore((s) => s.assetSubcategoryFilter);
  const setAssetSubcategoryFilter = useEditorStore((s) => s.setAssetSubcategoryFilter);

  const subcategories = CATEGORY_TREE.find((c) => c.id === selectedCategory)?.subcategories ?? [];
  if (subcategories.length === 0) return null;

  return (
    <div className="flex shrink-0 flex-wrap gap-1 border-b border-[#1e242b] px-2.5 py-1.5">
      {subcategories.map((sub) => {
        const active = assetSubcategoryFilter === sub.id;
        return (
          <button
            key={sub.id}
            type="button"
            onClick={() => setAssetSubcategoryFilter(sub.id)}
            aria-pressed={active}
            data-testid={`subcategory-filter-${sub.id}`}
            className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-medium transition ${
              active
                ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40'
                : 'text-slate-400 hover:bg-[#1a2026] hover:text-slate-200'
            }`}
          >
            <span>{sub.label}</span>
            {sub.count !== undefined && (
              <span className="text-[9.5px] tabular-nums opacity-65">{sub.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
};
