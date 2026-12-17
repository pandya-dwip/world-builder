import React from 'react';
import { Eraser, Paintbrush, Sparkles, Trees, X } from 'lucide-react';
import { NATURE_BRUSH_PALETTES } from '../data/assetCatalog';
import { useEditorStore } from '../store/editorStore';
import type { NatureBrushPalette } from '../types/world';

const BRUSH_RADII: Array<1 | 2 | 3 | 5> = [1, 2, 3, 5];
const PALETTE_KEYS: NatureBrushPalette[] = [
  'trees',
  'bushes',
  'flowers',
  'rocks',
  'mixed',
];

export const NatureBrushPanel: React.FC<{ embedded?: boolean }> = ({
  embedded = false,
}) => {
  const activeTool = useEditorStore((s) => s.activeTool);
  const brush = useEditorStore((s) => s.natureBrush);
  const setNatureBrushConfig = useEditorStore((s) => s.setNatureBrushConfig);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);

  if (activeTool !== 'decorate' && !embedded) {
    return null;
  }

  return (
    <div
      aria-label="Nature Brush Controls"
      className={
        embedded
          ? 'flex min-h-0 flex-1 flex-col overflow-hidden text-slate-100'
          : 'pointer-events-auto absolute top-4 left-20 z-10 flex max-h-[calc(100vh-8.5rem)] w-72 flex-col overflow-hidden rounded-xl border border-[#242b33] bg-[#14181c] text-slate-100 shadow-2xl'
      }
    >
      {/* Header */}
      {!embedded ? (
        <div className="flex shrink-0 items-center justify-between border-b border-[#222930] px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Trees className="h-4 w-4 text-emerald-400" />
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Nature Brush
              </h3>
              <p className="text-xs font-medium text-emerald-400">
                {brush.mode === 'erase'
                  ? 'Erase objects in radius'
                  : NATURE_BRUSH_PALETTES[brush.palette].label}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTool('select')}
            title="Exit Nature Brush (Esc)"
            aria-label="Close Nature Brush Panel"
            className="flex h-6 w-6 items-center justify-center rounded text-slate-400 transition hover:bg-white/10 hover:text-slate-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="flex shrink-0 items-center justify-between border-b border-[#1d2329] bg-[#111519] px-3.5 py-2">
          <span className="truncate text-xs font-medium text-emerald-400">
            {brush.mode === 'erase'
              ? 'Erase objects in radius'
              : NATURE_BRUSH_PALETTES[brush.palette].label}
          </span>
          <button
            type="button"
            onClick={() => setActiveTool('select')}
            title="Exit Nature Brush (Esc)"
            aria-label="Close Nature Brush Panel"
            className="rounded px-1.5 py-0.5 text-[10.5px] font-medium text-slate-400 hover:bg-white/10 hover:text-slate-200"
          >
            Done
          </button>
        </div>
      )}

      <div className="flex-1 space-y-3.5 overflow-y-auto p-3.5">
        {/* Paint / Erase Mode */}
        <div>
          <span className="mb-1.5 block text-[11px] font-medium text-stone-400">
            Mode
          </span>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-black/25 p-1">
            <button
              type="button"
              onClick={() => setNatureBrushConfig({ mode: 'paint' })}
              data-testid="nature-mode-paint"
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
                brush.mode === 'paint'
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                  : 'text-stone-300 hover:bg-white/5'
              }`}
            >
              <Paintbrush className="h-3.5 w-3.5" />
              <span>Scatter</span>
            </button>
            <button
              type="button"
              onClick={() => setNatureBrushConfig({ mode: 'erase' })}
              data-testid="nature-mode-erase"
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
                brush.mode === 'erase'
                  ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/40'
                  : 'text-stone-300 hover:bg-white/5'
              }`}
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>Erase</span>
            </button>
          </div>
        </div>

        {/* Palette */}
        <div>
          <span className="mb-1.5 block text-[11px] font-medium text-stone-400">
            Brush Mix
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {PALETTE_KEYS.map((key) => {
              const active = brush.palette === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setNatureBrushConfig({ palette: key, mode: 'paint' })}
                  data-testid={`nature-palette-${key}`}
                  className={`rounded-xl border px-2.5 py-1.5 text-left text-xs font-medium transition ${
                    key === 'mixed' ? 'col-span-2' : ''
                  } ${
                    active && brush.mode === 'paint'
                      ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                      : 'border-white/10 bg-black/25 text-stone-300 hover:border-white/20 hover:bg-white/5'
                  }`}
                >
                  {NATURE_BRUSH_PALETTES[key].label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Brush Radius */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-medium text-stone-400">
              Brush Radius
            </span>
            <span className="text-[11px] font-medium text-stone-300 tabular-nums">
              {brush.radius} {brush.radius === 1 ? 'tile' : 'tiles'}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {BRUSH_RADII.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setNatureBrushConfig({ radius: r })}
                data-testid={`nature-radius-${r}`}
                className={`rounded-xl border py-1.5 text-xs font-semibold tabular-nums transition ${
                  brush.radius === r
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                    : 'border-white/10 bg-black/25 text-stone-300 hover:bg-white/10'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {/* Density Slider */}
        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[11px] font-medium text-stone-400">Density</span>
            <span className="text-[11px] font-semibold text-stone-200 tabular-nums">
              {brush.density}/10
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={10}
            step={1}
            value={brush.density}
            onChange={(e) =>
              setNatureBrushConfig({ density: Number(e.target.value) })
            }
            className="w-full accent-emerald-500"
          />
        </div>

        {/* Minimum Spacing Slider */}
        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[11px] font-medium text-stone-400">
              Min Spacing
            </span>
            <span className="text-[11px] font-semibold text-stone-200 tabular-nums">
              {brush.minSpacing.toFixed(1)} tiles
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={2.5}
            step={0.25}
            value={brush.minSpacing}
            onChange={(e) =>
              setNatureBrushConfig({ minSpacing: Number(e.target.value) })
            }
            className="w-full accent-emerald-500"
          />
        </div>

        {/* Variation Toggles */}
        <div className="space-y-1.5 rounded-xl border border-white/10 bg-black/20 p-2.5">
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-stone-300">
            <Sparkles className="h-3 w-3 text-emerald-400" />
            <span>Random Variation</span>
          </div>

          <label className="flex cursor-pointer items-center justify-between text-[11px] text-stone-300">
            <span>Random Rotation</span>
            <input
              type="checkbox"
              checked={brush.randomRotation}
              onChange={(e) =>
                setNatureBrushConfig({ randomRotation: e.target.checked })
              }
              className="h-3.5 w-3.5 accent-emerald-500"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between text-[11px] text-stone-300">
            <span>Random Scale</span>
            <input
              type="checkbox"
              checked={brush.randomScale}
              onChange={(e) =>
                setNatureBrushConfig({ randomScale: e.target.checked })
              }
              className="h-3.5 w-3.5 accent-emerald-500"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between text-[11px] text-stone-300">
            <span>Random Flip</span>
            <input
              type="checkbox"
              checked={brush.randomFlip}
              onChange={(e) =>
                setNatureBrushConfig({ randomFlip: e.target.checked })
              }
              className="h-3.5 w-3.5 accent-emerald-500"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
