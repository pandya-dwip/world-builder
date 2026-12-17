import React from 'react';
import { Check, Eraser, Paintbrush, X } from 'lucide-react';
import {
  TERRAIN_BRUSH_SIZES,
  TERRAIN_DEFINITIONS,
  TERRAIN_LIST,
} from '../engine/terrainSystem';
import { useEditorStore } from '../store/editorStore';

export const TerrainPanel: React.FC = () => {
  const activeTool = useEditorStore((s) => s.activeTool);
  const selectedTerrain = useEditorStore((s) => s.selectedTerrain);
  const terrainBrushSize = useEditorStore((s) => s.terrainBrushSize);
  const terrainPaintMode = useEditorStore((s) => s.terrainPaintMode);

  const setSelectedTerrain = useEditorStore((s) => s.setSelectedTerrain);
  const setTerrainBrushSize = useEditorStore((s) => s.setTerrainBrushSize);
  const setTerrainPaintMode = useEditorStore((s) => s.setTerrainPaintMode);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);

  if (activeTool !== 'terrain') {
    return null;
  }

  const activeTerrainMeta =
    terrainPaintMode === 'erase'
      ? TERRAIN_DEFINITIONS.grass
      : TERRAIN_DEFINITIONS[selectedTerrain];

  return (
    <aside
      aria-label="Terrain Painting Controls"
      className="pointer-events-auto absolute top-4 left-20 z-10 w-64 rounded-2xl border border-white/10 bg-[#171e1a]/92 p-3.5 text-stone-100 shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-200">
            Terrain Brush
          </h2>
          <p className="text-[11px] text-stone-400">
            Click or drag to paint tiles
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveTool('select')}
          title="Exit Terrain Tool (Esc)"
          aria-label="Close Terrain Panel"
          className="flex h-6 w-6 items-center justify-center rounded-lg text-stone-400 transition hover:bg-white/10 hover:text-stone-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Paint / Erase Mode Selector */}
      <div className="mt-3">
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
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
              terrainPaintMode === 'erase'
                ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/40'
                : 'text-stone-300 hover:bg-white/5'
            }`}
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>Erase</span>
          </button>
        </div>
      </div>

      {/* Terrain Type Selector */}
      <div className="mt-3.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-medium text-stone-400">
            Terrain Type
          </span>
          <span className="text-[11px] font-semibold text-emerald-300">
            {terrainPaintMode === 'erase' ? 'Restoring Grass' : activeTerrainMeta.label}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {TERRAIN_LIST.map((terrain) => {
            const isSelected =
              terrainPaintMode === 'paint' && selectedTerrain === terrain.id;
            return (
              <button
                key={terrain.id}
                type="button"
                onClick={() => setSelectedTerrain(terrain.id)}
                data-testid={`terrain-option-${terrain.id}`}
                aria-pressed={isSelected}
                className={`relative flex items-center gap-2 rounded-xl border p-2 text-left transition ${
                  isSelected
                    ? 'border-emerald-400/70 bg-emerald-500/15'
                    : 'border-white/10 bg-black/25 hover:border-white/20 hover:bg-white/5'
                }`}
              >
                <span
                  className="h-6 w-6 shrink-0 rounded-lg shadow-inner ring-1 ring-black/30"
                  style={{ backgroundColor: terrain.swatchHex }}
                />
                <div className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-stone-100">
                    {terrain.label}
                  </span>
                </div>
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

      {/* Brush Size Selector */}
      <div className="mt-3.5">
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
    </aside>
  );
};
