import React from 'react';
import { X } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';

export const SettingsModal: React.FC = () => {
  const isOpen = useEditorStore((s) => s.settingsOpen);
  const worldName = useEditorStore((s) => s.world.name);
  const alwaysShowGrid = useEditorStore((s) => s.alwaysShowGrid);
  const setSettingsOpen = useEditorStore((s) => s.setSettingsOpen);
  const setWorldName = useEditorStore((s) => s.setWorldName);
  const setAlwaysShowGrid = useEditorStore((s) => s.setAlwaysShowGrid);
  const cameraActions = useEditorStore((s) => s.cameraActions);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Editor Settings"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#18201b] p-5 text-stone-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="text-sm font-semibold">World & Editor Settings</h3>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            aria-label="Close settings"
            className="rounded-lg p-1 text-stone-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="world-name-input"
              className="mb-1.5 block text-xs font-medium text-stone-300"
            >
              World Name
            </label>
            <input
              id="world-name-input"
              type="text"
              value={worldName}
              onChange={(e) => setWorldName(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-stone-100 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-black/20 px-3 py-2.5">
            <div>
              <span className="block text-xs font-medium text-stone-200">
                Always Show Isometric Grid
              </span>
              <span className="block text-[11px] text-stone-400">
                Display full chunk tile outlines continuously
              </span>
            </div>
            <input
              type="checkbox"
              checked={alwaysShowGrid}
              onChange={(e) => setAlwaysShowGrid(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
          </label>

          <div className="rounded-xl border border-white/10 bg-black/20 p-3">
            <p className="mb-2 text-xs font-medium text-stone-200">Controls</p>
            <ul className="space-y-1 text-[11px] text-stone-400">
              <li>• Mouse wheel: Zoom towards cursor</li>
              <li>• Right-drag / Middle-drag / Space+drag: Pan camera</li>
              <li>• R / F: Rotate or Flip preview/selected object</li>
              <li>• Ctrl+D: Duplicate selected object</li>
              <li>• G: Toggle Grid Snap / Free placement mode</li>
              <li>• Del / Backspace: Delete selected building</li>
              <li>• Ctrl+S: Save world immediately</li>
              <li>• Ctrl+Z / Ctrl+Y: Undo / Redo</li>
            </ul>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => {
              cameraActions?.resetView();
              setSettingsOpen(false);
            }}
            className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-stone-200 transition hover:bg-white/10"
          >
            Reset Camera
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
