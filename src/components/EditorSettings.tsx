import React from 'react';
import { FolderOpen, RotateCcw, X } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import type { ThumbnailDensity } from '../types/world';

const DENSITY_LABELS: Array<{ id: ThumbnailDensity; label: string }> = [
  { id: 'compact', label: 'Compact' },
  { id: 'comfortable', label: 'Comfortable' },
  { id: 'spacious', label: 'Spacious' },
];

export const EditorSettings: React.FC = () => {
  const isOpen = useEditorStore((s) => s.settingsOpen);
  const worldName = useEditorStore((s) => s.world.name);
  const alwaysShowGrid = useEditorStore((s) => s.alwaysShowGrid);
  const gridSnapping = useEditorStore((s) => s.gridSnapping);
  const zoom = useEditorStore((s) => s.zoom);
  const leftPanelOpen = useEditorStore((s) => s.leftPanelOpen);
  const rightPanelOpen = useEditorStore((s) => s.rightPanelOpen);
  const thumbnailDensity = useEditorStore((s) => s.thumbnailDensity);
  const cameraActions = useEditorStore((s) => s.cameraActions);

  const setSettingsOpen = useEditorStore((s) => s.setSettingsOpen);
  const setWorldName = useEditorStore((s) => s.setWorldName);
  const setAlwaysShowGrid = useEditorStore((s) => s.setAlwaysShowGrid);
  const toggleGridSnapping = useEditorStore((s) => s.toggleGridSnapping);
  const setLeftPanelOpen = useEditorStore((s) => s.setLeftPanelOpen);
  const setRightPanelOpen = useEditorStore((s) => s.setRightPanelOpen);
  const resetPanelLayout = useEditorStore((s) => s.resetPanelLayout);
  const setThumbnailDensity = useEditorStore((s) => s.setThumbnailDensity);
  const setWorldManagerOpen = useEditorStore((s) => s.setWorldManagerOpen);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Editor Settings"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[#2a333c] bg-[#14181c] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#222930] px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Editor Settings</h3>
            <p className="text-[11px] text-slate-400">
              World, grid, camera, and workspace layout preferences
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            aria-label="Close settings"
            className="rounded p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* 1. World Settings */}
          <section className="space-y-2.5 rounded-lg border border-[#222930] bg-[#111519] p-3.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              World Settings
            </h4>
            <div>
              <label
                htmlFor="world-name-input"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                World Name
              </label>
              <div className="flex gap-2">
                <input
                  id="world-name-input"
                  type="text"
                  value={worldName}
                  onChange={(e) => setWorldName(e.target.value)}
                  className="flex-1 rounded-md border border-[#283038] bg-[#161b20] px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500/60 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    setWorldManagerOpen(true);
                  }}
                  className="flex items-center gap-1.5 rounded-md border border-[#283038] bg-[#181e24] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#222a32]"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Worlds</span>
                </button>
              </div>
            </div>
          </section>

          {/* 2. Grid Settings */}
          <section className="space-y-2 rounded-lg border border-[#222930] bg-[#111519] p-3.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Grid & Placement
            </h4>
            <label className="flex cursor-pointer items-center justify-between py-1">
              <div>
                <span className="block text-xs font-medium text-slate-200">
                  Always Show Isometric Grid
                </span>
                <span className="block text-[11px] text-slate-400">
                  Render full chunk diamond outlines continuously
                </span>
              </div>
              <input
                type="checkbox"
                checked={alwaysShowGrid}
                onChange={(e) => setAlwaysShowGrid(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between border-t border-[#1e242b] pt-2">
              <div>
                <span className="block text-xs font-medium text-slate-200">
                  Grid Snapping (G)
                </span>
                <span className="block text-[11px] text-slate-400">
                  Snap objects to logical isometric grid cells by default
                </span>
              </div>
              <input
                type="checkbox"
                checked={gridSnapping}
                onChange={() => toggleGridSnapping()}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>
          </section>

          {/* 3. Camera Settings */}
          <section className="space-y-2 rounded-lg border border-[#222930] bg-[#111519] p-3.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Camera Settings
            </h4>
            <div className="flex items-center justify-between text-xs">
              <div>
                <span className="block font-medium text-slate-200">
                  Current Zoom: {Math.round(zoom * 100)}%
                </span>
                <span className="block text-[11px] text-slate-400">
                  Scroll wheel zooms toward cursor • Right/Middle/Space+drag pans
                </span>
              </div>
              <button
                type="button"
                onClick={() => cameraActions?.resetView()}
                className="flex items-center gap-1 rounded-md border border-[#283038] bg-[#181e24] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#222a32]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset View</span>
              </button>
            </div>
          </section>

          {/* 4. Editor Panel Preferences */}
          <section className="space-y-2.5 rounded-lg border border-[#222930] bg-[#111519] p-3.5">
            <div className="flex items-center justify-between">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Workspace Panels
              </h4>
              <button
                type="button"
                onClick={resetPanelLayout}
                className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
              >
                Reset Panel Widths
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex cursor-pointer items-center justify-between rounded border border-[#1f262d] bg-[#161b20] px-2.5 py-2 text-xs">
                <span className="text-slate-200">Asset Library</span>
                <input
                  type="checkbox"
                  checked={leftPanelOpen}
                  onChange={(e) => setLeftPanelOpen(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded border border-[#1f262d] bg-[#161b20] px-2.5 py-2 text-xs">
                <span className="text-slate-200">Inspector</span>
                <input
                  type="checkbox"
                  checked={rightPanelOpen}
                  onChange={(e) => setRightPanelOpen(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>
            </div>
          </section>

          {/* 5. Asset Display Preferences */}
          <section className="space-y-2 rounded-lg border border-[#222930] bg-[#111519] p-3.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Asset Display Density
            </h4>
            <div className="grid grid-cols-3 gap-1.5">
              {DENSITY_LABELS.map((opt) => {
                const active = thumbnailDensity === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setThumbnailDensity(opt.id)}
                    className={`rounded-md border py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                        : 'border-[#262e36] bg-[#161b20] text-slate-300 hover:bg-[#1e242b]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-[#222930] px-5 py-3">
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="rounded-md bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
