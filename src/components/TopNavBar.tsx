import React from 'react';
import {
  AlertTriangle,
  Castle,
  CheckCircle2,
  FolderOpen,
  Loader2,
  Minus,
  Plus,
  Redo2,
  Save,
  Settings,
  Undo2,
} from 'lucide-react';
import { persistenceController } from '../persistence/persistenceController';
import { useEditorStore } from '../store/editorStore';

function formatSavedTime(timestamp: number | null): string {
  if (!timestamp) return '';
  try {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const TopNavBar: React.FC = () => {
  const worldName = useEditorStore((s) => s.world.name);
  const objectCount = useEditorStore((s) => s.world.objects.length);
  const canUndo = useEditorStore((s) => s.historyPast.length > 0);
  const canRedo = useEditorStore((s) => s.historyFuture.length > 0);
  const zoom = useEditorStore((s) => s.zoom);
  const saveStatus = useEditorStore((s) => s.saveStatus);
  const lastSavedAt = useEditorStore((s) => s.lastSavedAt);
  const saveError = useEditorStore((s) => s.saveError);
  const cameraActions = useEditorStore((s) => s.cameraActions);

  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const setSettingsOpen = useEditorStore((s) => s.setSettingsOpen);
  const setWorldManagerOpen = useEditorStore((s) => s.setWorldManagerOpen);

  const zoomPercent = Math.round(zoom * 100);
  const savedTimeText = formatSavedTime(lastSavedAt);

  return (
    <header className="pointer-events-auto z-20 flex h-13 shrink-0 items-center justify-between border-b border-white/10 bg-[#171e1a]/95 px-4 backdrop-blur-md">
      {/* Left: Brand + World Management Trigger */}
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

        <button
          type="button"
          onClick={() => setWorldManagerOpen(true)}
          title="Manage saved worlds, export & import"
          data-testid="open-world-manager"
          className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1 text-left transition hover:border-white/20 hover:bg-white/10"
        >
          <FolderOpen className="h-3.5 w-3.5 text-emerald-400" />
          <span className="max-w-[160px] truncate text-sm font-medium text-stone-200">
            {worldName}
          </span>
          <span className="hidden rounded-full bg-black/30 px-2 py-0.5 text-[11px] font-medium text-stone-400 sm:inline-block">
            {objectCount} {objectCount === 1 ? 'building' : 'buildings'}
          </span>
        </button>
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

      {/* Right: Save Status, Manual Save, Zoom & Settings */}
      <div className="flex items-center gap-2">
        <div
          data-testid="save-status-indicator"
          title={
            saveStatus === 'error'
              ? saveError || 'Local save failed'
              : savedTimeText
                ? `Last saved at ${savedTimeText}`
                : 'Local IndexedDB storage'
          }
          className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium lg:flex ${
            saveStatus === 'error'
              ? 'border-rose-400/30 bg-rose-500/15 text-rose-300'
              : saveStatus === 'saving'
                ? 'border-amber-400/30 bg-amber-500/10 text-amber-300'
                : 'border-emerald-400/20 bg-emerald-500/10 text-emerald-300'
          }`}
        >
          {saveStatus === 'saving' && (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Saving...</span>
            </>
          )}
          {saveStatus === 'error' && (
            <>
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Save failed</span>
            </>
          )}
          {(saveStatus === 'saved' || saveStatus === 'idle') && (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>
                {saveStatus === 'saved' && savedTimeText
                  ? `Saved ${savedTimeText}`
                  : 'Saved'}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => void persistenceController.saveNow()}
          title="Save World Now (Ctrl+S)"
          aria-label="Save World"
          data-testid="manual-save-button"
          className="flex h-8 items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-500/15 px-2.5 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/25"
        >
          <Save className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Save</span>
        </button>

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
