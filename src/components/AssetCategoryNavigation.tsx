import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { CATEGORY_TREE } from '../data/assetCatalog';
import { useEditorStore } from '../store/editorStore';

interface AssetCategoryNavigationProps {
  hidden?: boolean;
  onCategoryChosen?: () => void;
}

export const AssetCategoryNavigation: React.FC<AssetCategoryNavigationProps> = ({
  hidden = false,
  onCategoryChosen,
}) => {
  const selectedCategory = useEditorStore((s) => s.selectedCategory);
  const assetSubcategoryFilter = useEditorStore((s) => s.assetSubcategoryFilter);
  const setSelectedCategory = useEditorStore((s) => s.setSelectedCategory);
  const setAssetSubcategoryFilter = useEditorStore((s) => s.setAssetSubcategoryFilter);

  const [categoriesCollapsed, setCategoriesCollapsed] = useState(false);

  if (hidden) return null;

  const activeCategoryNode = CATEGORY_TREE.find((c) => c.id === selectedCategory);
  const subcategories = activeCategoryNode?.subcategories ?? [];

  return (
    <div className="border-b border-[#222930] bg-[#13171b]">
      {/* Collapsible Header */}
      <button
        type="button"
        onClick={() => setCategoriesCollapsed((v) => !v)}
        aria-expanded={!categoriesCollapsed}
        className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400 transition hover:bg-[#191f24] hover:text-slate-200"
      >
        <span>
          Categories ({CATEGORY_TREE.length}) •{' '}
          <span className="text-emerald-400 normal-case">
            {activeCategoryNode?.label ?? selectedCategory}
          </span>
        </span>
        {categoriesCollapsed ? (
          <ChevronRight className="h-3.5 w-3.5" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5" />
        )}
      </button>

      {!categoriesCollapsed && (
        <div className="flex max-h-32 flex-wrap gap-1 overflow-y-auto px-3 pb-2">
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
                data-testid={`category-tab-${cat.id}`}
                className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition ${
                  isSelected
                    ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                    : 'bg-[#1a2026] text-slate-300 hover:bg-[#222a32] hover:text-white'
                }`}
              >
                <span>{cat.label}</span>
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
        </div>
      )}

      {/* Nested Subcategories derived dynamically from metadata */}
      {subcategories.length > 0 && (
        <div className="flex flex-wrap gap-1 border-t border-[#1e242b] bg-[#101417] px-3 py-1.5">
          {subcategories.map((sub) => {
            const active = assetSubcategoryFilter === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => setAssetSubcategoryFilter(sub.id)}
                data-testid={`subcategory-filter-${sub.id}`}
                className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-medium transition ${
                  active
                    ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40'
                    : 'text-slate-400 hover:bg-[#1a2026] hover:text-slate-200'
                }`}
              >
                <span>{sub.label}</span>
                {sub.count !== undefined && (
                  <span className="text-[9.5px] tabular-nums opacity-65">
                    {sub.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
