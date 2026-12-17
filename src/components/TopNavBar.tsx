import React from 'react';
import {
  Castle,
  CheckCircle2,
  Minus,
  Plus,
  Redo2,
  Settings,
  Undo2,
} from 'lucide-react';
import { useEditorStore } from '../store/editorStore';

export const TopNavBar: React.FC = () => {
  const worldName = useEditorStore((s) => s.world.name);
  const objectCount = useEditorStore((s) => s.world.objects.length);
  const canUndo = useEditorStore((s) => s.historyPast.length > 0);
  const canRedo = useEditorStore((s) => s.historyFuture.length > 0);
  const zoom = useEditorStore((s) => s.zoom);
  const cameraActions = useEditorStore((s) => s.cameraActions);

  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const setSettingsOpen = useEditorStore((s) => s.setSettingsOpen);

  const zoomPercent = Math.round(zoom * 100);

  return (
    <header className="pointer-events-auto z-20 flex h-13 shrink-0 items-center justify-between border-b border-white/10 bg-[#171e1a]/95 px-4 backdrop-blur-md">
      {/* Left: Brand + World Name */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/90 to-emerald-700 text-white shadow-sm ring-1 ring-emerald-300/30">
            <Castle className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-stone-100">
            World Builder
          </span>
        </div>

        <div className="h-4 w-px bg-white/10" />

        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-stone-200">{worldName}</span>
          <span className="hidden rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] font-medium text-stone-400 sm:inline-block">
            {objectCount} {objectCount === 1 ? 'building' : 'buildings'}
          </span>
        </div>
      </div>

      {/* Center: History Controls */}
      <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
        <button
          type="button"
          onClick={undo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          className="flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-stone-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Undo2 className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Undo</span>
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={!canRedo}
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
          className="flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-stone-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Redo2 className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Redo</span>
        </button>
      </div>

      {/* Right: Save Status, Zoom & Settings */}
      <div className="flex items-center gap-2.5">
        <div
          title="Local persistence will be added in a future milestone"
          className="hidden items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 lg:flex"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Local Sandbox</span>
        </div>

        <div className="flex items-center gap-0.5 rounded-xl border border-white/10 bg-black/25 p-0.5">
          <button
            type="button"
            onClick={() => cameraActions?.zoomOut()}
            title="Zoom Out"
            aria-label="Zoom out"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-stone-300 transition hover:bg-white/10 hover:text-white"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => cameraActions?.resetView()}
            title="Reset Camera View (100%)"
            className="min-w-[50px] rounded-lg px-1.5 py-1 text-center text-xs font-semibold tabular-nums text-stone-200 transition hover:bg-white/10"
          >
            {zoomPercent}%
          </button>
          <button
            type="button"
            onClick={() => cameraActions?.zoomIn()}
            title="Zoom In"
            aria-label="Zoom in"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-stone-300 transition hover:bg-white/10 hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          title="Editor Settings"
          aria-label="Settings"
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-stone-300 transition hover:bg-white/10 hover:text-white"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
