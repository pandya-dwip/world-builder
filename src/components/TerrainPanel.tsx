import React from 'react';
import { Check, Eraser, Paintbrush, Sparkles, X } from 'lucide-react';
import {
  getGrassVariantMeta,
  getStoneStepMeta,
  GRASS_VARIANTS,
  STONE_STEP_VARIANTS,
} from '../data/terrainCatalog';
import {
  TERRAIN_BRUSH_CATEGORIES,
  TERRAIN_BRUSH_SIZES,
  TERRAIN_DEFINITIONS,
} from '../engine/terrainSystem';
import { useEditorStore } from '../store/editorStore';

export const TerrainPanel: React.FC<{ embedded?: boolean }> = ({
  embedded = false,
}) => {
  const activeTool = useEditorStore((s) => s.activeTool);
  const terrainBrushCategory = useEditorStore((s) => s.terrainBrushCategory);
  const terrainBrushSize = useEditorStore((s) => s.terrainBrushSize);
  const terrainPaintMode = useEditorStore((s) => s.terrainPaintMode);
  const grassVariationMode = useEditorStore((s) => s.grassVariationMode);
  const selectedGrassVariant = useEditorStore((s) => s.selectedGrassVariant);
  const stoneStepVariationMode = useEditorStore((s) => s.stoneStepVariationMode);
  const selectedStoneStepVariant = useEditorStore((s) => s.selectedStoneStepVariant);

  const setTerrainBrushCategory = useEditorStore((s) => s.setTerrainBrushCategory);
  const setTerrainBrushSize = useEditorStore((s) => s.setTerrainBrushSize);
  const setTerrainPaintMode = useEditorStore((s) => s.setTerrainPaintMode);
  const setGrassVariationMode = useEditorStore((s) => s.setGrassVariationMode);
  const setSelectedGrassVariant = useEditorStore((s) => s.setSelectedGrassVariant);
  const setStoneStepVariationMode = useEditorStore((s) => s.setStoneStepVariationMode);
  const setSelectedStoneStepVariant = useEditorStore((s) => s.setSelectedStoneStepVariant);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);

  if (activeTool !== 'terrain' && !embedded) {
    return null;
  }

  const grassMeta = getGrassVariantMeta(selectedGrassVariant);
  const stepMeta = getStoneStepMeta(selectedStoneStepVariant);

  let activeSummary = '';
  if (terrainPaintMode === 'erase') {
    activeSummary =
      terrainBrushCategory === 'grass_steps'
        ? 'Erase Stone Steps'
        : 'Reset to Auto Grass';
  } else if (terrainBrushCategory === 'grass') {
    activeSummary =
      grassVariationMode === 'auto' ? 'Auto Grass' : grassMeta.name;
  } else if (terrainBrushCategory === 'grass_steps') {
    activeSummary =
      stoneStepVariationMode === 'auto'
        ? 'Grass + Auto Stone Steps'
        : `Grass + ${stepMeta.shortName}`;
  } else {
    activeSummary = TERRAIN_DEFINITIONS[terrainBrushCategory].label;
  }

  return (
    <div
      aria-label="Terrain Painting Controls"
      className={
        embedded
          ? 'flex min-h-0 flex-1 flex-col overflow-hidden text-slate-100'
          : 'pointer-events-auto absolute top-4 left-20 z-10 flex max-h-[calc(100vh-8.5rem)] w-72 flex-col overflow-hidden rounded-xl border border-[#242b33] bg-[#14181c] text-slate-100 shadow-2xl'
      }
    >
      {/* Header */}
      {!embedded ? (
        <div className="flex shrink-0 items-center justify-between border-b border-[#222930] px-3.5 py-2.5">
          <div className="min-w-0">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Terrain Brush
            </h3>
            <p className="truncate text-xs font-medium text-emerald-400" data-testid="terrain-active-summary">
              {activeSummary}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTool('select')}
            title="Exit Terrain Tool (Esc)"
            aria-label="Close Terrain Panel"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 transition hover:bg-white/10 hover:text-slate-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="flex shrink-0 items-center justify-between border-b border-[#1d2329] bg-[#111519] px-3.5 py-2">
          <span className="truncate text-xs font-medium text-emerald-400" data-testid="terrain-active-summary">
            {activeSummary}
          </span>
          <button
            type="button"
            onClick={() => setActiveTool('select')}
            title="Exit Terrain Tool (Esc)"
            aria-label="Close Terrain Panel"
            className="rounded px-1.5 py-0.5 text-[10.5px] font-medium text-slate-400 hover:bg-white/10 hover:text-slate-200"
          >
            Done
          </button>
        </div>
      )}

      <div className="flex-1 space-y-3.5 overflow-y-auto p-3.5">
        {/* Paint / Erase Mode Selector */}
        <div>
          <span className="mb-1.5 block text-[11px] font-medium text-stone-400">
            Mode
          </span>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-black/25 p-1">
            <button
              type="button"
              onClick={() => setTerrainPaintMode('paint')}
              aria-pressed={terrainPaintMode === 'paint'}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
                terrainPaintMode === 'paint'
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                  : 'text-stone-300 hover:bg-white/5'
              }`}
            >
              <Paintbrush className="h-3.5 w-3.5" />
              <span>Paint</span>
            </button>
            <button
              type="button"
              onClick={() => setTerrainPaintMode('erase')}
              aria-pressed={terrainPaintMode === 'erase'}
              data-testid="terrain-mode-erase"
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
                terrainPaintMode === 'erase'
                  ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/40'
                  : 'text-stone-300 hover:bg-white/5'
              }`}
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>
                {terrainBrushCategory === 'grass_steps' ? 'Erase Steps' : 'Erase'}
              </span>
            </button>
          </div>
        </div>

        {/* Terrain Category Selector */}
        <div>
          <span className="mb-1.5 block text-[11px] font-medium text-stone-400">
            Terrain Type
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {TERRAIN_BRUSH_CATEGORIES.map((category) => {
              const isSelected = terrainBrushCategory === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setTerrainBrushCategory(category.id)}
                  data-testid={`terrain-option-${category.id}`}
                  aria-pressed={isSelected}
                  className={`relative flex items-center gap-2 rounded-xl border p-2 text-left transition ${
                    category.id === 'grass_steps' ? 'col-span-2' : ''
                  } ${
                    isSelected
                      ? 'border-emerald-400/70 bg-emerald-500/15'
                      : 'border-white/10 bg-black/25 hover:border-white/20 hover:bg-white/5'
                  }`}
                >
                  {category.id === 'grass' ? (
                    <img
                      src={grassMeta.image}
                      alt="Grass preview"
                      className="h-5 w-8 shrink-0 object-contain"
                      draggable={false}
                    />
                  ) : category.id === 'grass_steps' ? (
                    <div className="relative h-5 w-8 shrink-0">
                      <img
                        src={grassMeta.image}
                        alt=""
                        className="absolute inset-0 h-full w-full object-contain"
                        draggable={false}
                      />
                      <img
                        src={stepMeta.image}
                        alt="Grass with Stone Steps preview"
                        className="relative h-full w-full object-contain"
                        draggable={false}
                      />
                    </div>
                  ) : (
                    <span
                      className="h-5 w-5 shrink-0 rounded-md shadow-inner ring-1 ring-black/30"
                      style={{ backgroundColor: category.swatchHex }}
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold text-stone-100">
                    {category.label}
                  </span>
                  {isSelected && (
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Grass Variation Selector */}
        {(terrainBrushCategory === 'grass' || terrainBrushCategory === 'grass_steps') && (
          <div className="rounded-xl border border-white/10 bg-black/20 p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-stone-200">
                Grass Variation
              </span>
              <button
                type="button"
                onClick={() =>
                  setGrassVariationMode(grassVariationMode === 'auto' ? 'manual' : 'auto')
                }
                data-testid="grass-auto-toggle"
                aria-pressed={grassVariationMode === 'auto'}
                className={`flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold transition ${
                  grassVariationMode === 'auto'
                    ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                    : 'bg-white/10 text-stone-300 hover:bg-white/15'
                }`}
              >
                <Sparkles className="h-2.5 w-2.5" />
                <span>{grassVariationMode === 'auto' ? 'Auto' : 'Manual'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {GRASS_VARIANTS.map((variant) => {
                const isSelected =
                  grassVariationMode === 'manual' && selectedGrassVariant === variant.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => setSelectedGrassVariant(variant.id, true)}
                    data-testid={`grass-variant-${variant.id}`}
                    title={variant.description}
                    aria-pressed={isSelected}
                    className={`flex items-center gap-1.5 rounded-lg border p-1.5 text-left transition ${
                      isSelected
                        ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                        : 'border-white/10 bg-black/25 text-stone-300 hover:border-white/20 hover:bg-white/5'
                    }`}
                  >
                    <img
                      src={variant.image}
                      alt={variant.name}
                      className="h-4.5 w-7 shrink-0 object-contain"
                      draggable={false}
                    />
                    <span className="truncate text-[11px] font-medium">
                      {variant.shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Stone Step Variation Selector (only when Grass + Stone Steps is selected) */}
        {terrainBrushCategory === 'grass_steps' && (
          <div className="rounded-xl border border-white/10 bg-black/20 p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-stone-200">
                Stone Step Shape
              </span>
              <button
                type="button"
                onClick={() =>
                  setStoneStepVariationMode(
                    stoneStepVariationMode === 'auto' ? 'manual' : 'auto'
                  )
                }
                data-testid="step-auto-toggle"
                aria-pressed={stoneStepVariationMode === 'auto'}
                className={`flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold transition ${
                  stoneStepVariationMode === 'auto'
                    ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                    : 'bg-white/10 text-stone-300 hover:bg-white/15'
                }`}
              >
                <Sparkles className="h-2.5 w-2.5" />
                <span>{stoneStepVariationMode === 'auto' ? 'Auto' : 'Manual'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {STONE_STEP_VARIANTS.map((step) => {
                const isSelected =
                  stoneStepVariationMode === 'manual' && selectedStoneStepVariant === step.id;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setSelectedStoneStepVariant(step.id, true)}
                    data-testid={`step-variant-${step.id}`}
                    title={step.name}
                    aria-pressed={isSelected}
                    className={`flex items-center gap-1.5 rounded-lg border p-1.5 text-left transition ${
                      isSelected
                        ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                        : 'border-white/10 bg-black/25 text-stone-300 hover:border-white/20 hover:bg-white/5'
                    }`}
                  >
                    <div className="relative h-4.5 w-7 shrink-0">
                      <img
                        src={grassMeta.image}
                        alt=""
                        className="absolute inset-0 h-full w-full object-contain"
                        draggable={false}
                      />
                      <img
                        src={step.image}
                        alt={step.name}
                        className="relative h-full w-full object-contain"
                        draggable={false}
                      />
                    </div>
                    <span className="truncate text-[11px] font-medium">
                      {step.shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Brush Size Selector */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-medium text-stone-400">
              Brush Size
            </span>
            <span className="text-[11px] font-medium text-stone-300 tabular-nums">
              {terrainBrushSize}×{terrainBrushSize} tiles
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {TERRAIN_BRUSH_SIZES.map((size) => {
              const isSelected = terrainBrushSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => setTerrainBrushSize(size)}
                  data-testid={`brush-size-${size}`}
                  aria-pressed={isSelected}
                  className={`rounded-xl border py-1.5 text-xs font-semibold tabular-nums transition ${
                    isSelected
                      ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                      : 'border-white/10 bg-black/25 text-stone-300 hover:bg-white/10'
                  }`}
                >
                  {size}×{size}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
