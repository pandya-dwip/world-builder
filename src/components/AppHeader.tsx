import React from 'react';
import {
  AlertTriangle,
  Castle,
  CheckCircle2,
  CircleDot,
  Cloud,
  CloudFog,
  CloudRain,
  Download,
  FolderOpen,
  Grid3x3,
  Loader2,
  Minus,
  Moon,
  PanelBottomClose,
  PanelBottomOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Redo2,
  Save,
  Settings,
  Snowflake,
  Sun,
  Sunrise,
  Sunset,
  Undo2,
} from 'lucide-react';
import {
  DEFAULT_ENVIRONMENT_SETTINGS,
  formatClockTime,
  getTimePeriod,
  WEATHER_DEFINITIONS,
} from '../engine/environmentSystem';
import { persistenceController } from '../persistence/persistenceController';
import { exportWorldToJson } from '../persistence/worldSerializer';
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

export const AppHeader: React.FC = () => {
  const world = useEditorStore((s) => s.world);
  const canUndo = useEditorStore((s) => s.historyPast.length > 0);
  const canRedo = useEditorStore((s) => s.historyFuture.length > 0);
  const zoom = useEditorStore((s) => s.zoom);
  const alwaysShowGrid = useEditorStore((s) => s.alwaysShowGrid);
  const leftPanelOpen = useEditorStore((s) => s.leftPanelOpen);
  const rightPanelOpen = useEditorStore((s) => s.rightPanelOpen);
  const rightInspectorTab = useEditorStore((s) => s.rightInspectorTab);
  const env = useEditorStore((s) => s.world.environment ?? DEFAULT_ENVIRONMENT_SETTINGS);
  const saveStatus = useEditorStore((s) => s.saveStatus);
  const hasUnsavedChanges = useEditorStore((s) => s.hasUnsavedChanges);
  const lastSavedAt = useEditorStore((s) => s.lastSavedAt);
  const saveError = useEditorStore((s) => s.saveError);
  const cameraActions = useEditorStore((s) => s.cameraActions);

  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const setAlwaysShowGrid = useEditorStore((s) => s.setAlwaysShowGrid);
  const setLeftPanelOpen = useEditorStore((s) => s.setLeftPanelOpen);
  const setRightPanelOpen = useEditorStore((s) => s.setRightPanelOpen);
  const setRightInspectorTab = useEditorStore((s) => s.setRightInspectorTab);
  const setSettingsOpen = useEditorStore((s) => s.setSettingsOpen);
  const setWorldManagerOpen = useEditorStore((s) => s.setWorldManagerOpen);

  const zoomPercent = Math.round(zoom * 100);
  const savedTimeText = formatSavedTime(lastSavedAt);

  const handleExportJson = () => {
    const { json, filename } = exportWorldToJson(world);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderSaveState = () => {
    if (saveStatus === 'error') {
      return (
        <>
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>Save error</span>
        </>
      );
    }
    if (saveStatus === 'saving') {
      return (
        <>
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          <span>Saving...</span>
        </>
      );
    }
    if (saveStatus === 'saved' && !hasUnsavedChanges) {
      return (
        <>
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{savedTimeText ? `Saved ${savedTimeText}` : 'Saved'}</span>
        </>
      );
    }
    return (
      <>
        <CircleDot className="h-3.5 w-3.5 shrink-0" />
        <span>Unsaved changes</span>
      </>
    );
  };

  const saveToneClass =
    saveStatus === 'error'
      ? 'border-rose-500/35 bg-rose-500/10 text-rose-300'
      : saveStatus === 'saving'
        ? 'border-amber-400/30 bg-amber-500/10 text-amber-200'
        : saveStatus === 'saved' && !hasUnsavedChanges
          ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
          : 'border-amber-400/25 bg-amber-500/10 text-amber-300';

  return (
    <header className="z-30 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#232a31] bg-[#12161a] px-3 text-slate-200 select-none">
      {/* Left: Panel Toggle, Brand & Active World */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={() => setLeftPanelOpen(!leftPanelOpen)}
          title={leftPanelOpen ? 'Collapse Asset Library' : 'Expand Asset Library'}
          aria-label={leftPanelOpen ? 'Collapse Asset Library' : 'Expand Asset Library'}
          data-testid="toggle-left-panel"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition ${
            leftPanelOpen
              ? 'border-[#2c353f] bg-[#1b2228] text-slate-200 hover:bg-[#232b32]'
              : 'border-transparent text-slate-400 hover:bg-[#1b2228] hover:text-slate-200'
          }`}
        >
          {leftPanelOpen ? (
            <PanelBottomClose className="h-4 w-4" />
          ) : (
            <PanelBottomOpen className="h-4 w-4" />
          )}
        </button>

        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-600/90 text-white ring-1 ring-emerald-400/30">
            <Castle className="h-3.5 w-3.5" />
          </div>
          <span className="hidden text-sm font-semibold tracking-tight text-slate-100 sm:inline">
            World Builder
          </span>
        </div>

        <div className="h-4 w-px bg-[#252d35]" />

        <button
          type="button"
          onClick={() => setWorldManagerOpen(true)}
          title="Manage saved worlds, rename, export or import JSON"
          data-testid="open-world-manager"
          className="flex min-w-0 items-center gap-2 rounded-md border border-[#262e36] bg-[#181d22] px-2.5 py-1 text-left transition hover:border-[#36414c] hover:bg-[#1e252c]"
        >
          <FolderOpen className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span className="max-w-[150px] truncate text-xs font-medium text-slate-100 md:max-w-[200px]">
            {world.name}
          </span>
          <span className="hidden rounded bg-[#111519] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-slate-400 sm:inline-block">
            {world.objects.length} {world.objects.length === 1 ? 'object' : 'objects'}
          </span>
        </button>
      </div>

      {/* Center: Undo / Redo & Grid + Zoom */}
      <div className="flex items-center gap-2">
        <div className="flex items-center rounded-md border border-[#242b32] bg-[#171c21] p-0.5">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-slate-200 transition hover:bg-[#242c34] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Undo</span>
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className="flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-slate-200 transition hover:bg-[#242c34] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Redo</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setAlwaysShowGrid(!alwaysShowGrid)}
          title="Always Show World Grid"
          aria-label="Toggle persistent grid"
          aria-pressed={alwaysShowGrid}
          className={`hidden h-8 items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition md:flex ${
            alwaysShowGrid
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              : 'border-[#242b32] bg-[#171c21] text-slate-400 hover:bg-[#1f262d] hover:text-slate-200'
          }`}
        >
          <Grid3x3 className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">Grid</span>
        </button>

        <div className="hidden items-center rounded-md border border-[#242b32] bg-[#171c21] p-0.5 sm:flex">
          <button
            type="button"
            onClick={() => cameraActions?.zoomOut()}
            title="Zoom Out"
            aria-label="Zoom out"
            className="flex h-7 w-7 items-center justify-center rounded text-slate-300 transition hover:bg-[#242c34] hover:text-white"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => cameraActions?.resetView()}
            title="Reset Camera View (100%)"
            className="min-w-[46px] rounded px-1.5 py-1 text-center text-xs font-semibold tabular-nums text-slate-200 transition hover:bg-[#242c34]"
          >
            {zoomPercent}%
          </button>
          <button
            type="button"
            onClick={() => cameraActions?.zoomIn()}
            title="Zoom In"
            aria-label="Zoom in"
            className="flex h-7 w-7 items-center justify-center rounded text-slate-300 transition hover:bg-[#242c34] hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Right: Live Clock/Weather, Honest Save State, Save, Export, Settings, Right Panel Toggle */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            if (rightPanelOpen && rightInspectorTab === 'environment') {
              setRightPanelOpen(false);
            } else {
              setRightInspectorTab('environment');
            }
          }}
          data-testid="header-environment-button"
          title="Environment controls: time cycle, weather & effects"
          className={`hidden h-8 items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition md:flex ${
            rightPanelOpen && rightInspectorTab === 'environment'
              ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
              : 'border-[#262e36] bg-[#181d22] text-slate-200 hover:border-[#36414c] hover:bg-[#1f262d]'
          }`}
        >
          {(() => {
            const p = getTimePeriod(env.currentTimeMinutes);
            const TimeIcon =
              p === 'morning' ? Sunrise : p === 'day' ? Sun : p === 'evening' ? Sunset : Moon;
            const WeatherIcon =
              env.weatherType === 'cloudy'
                ? Cloud
                : env.weatherType === 'rainy'
                  ? CloudRain
                  : env.weatherType === 'foggy'
                    ? CloudFog
                    : env.weatherType === 'snowy'
                      ? Snowflake
                      : null;
            return (
              <>
                <TimeIcon className="h-3.5 w-3.5 text-amber-300" />
                <span className="font-mono tabular-nums">
                  {formatClockTime(env.currentTimeMinutes)}
                </span>
                <span className="text-slate-500">•</span>
                <span className="text-slate-300">Day {env.currentDay}</span>
                {WeatherIcon && <WeatherIcon className="h-3.5 w-3.5 text-sky-300" />}
                {!WeatherIcon && (
                  <span className="hidden text-slate-400 xl:inline">
                    {WEATHER_DEFINITIONS[env.weatherType].label}
                  </span>
                )}
              </>
            );
          })()}
        </button>

        <div
          data-testid="save-status-indicator"
          title={
            saveStatus === 'error'
              ? saveError || 'Local save failed'
              : savedTimeText
                ? `Last saved at ${savedTimeText}`
                : 'Local IndexedDB storage'
          }
          className={`hidden items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium xl:flex ${saveToneClass}`}
        >
          {renderSaveState()}
        </div>

        <button
          type="button"
          onClick={() => void persistenceController.saveNow()}
          title="Save World Now (Ctrl+S)"
          aria-label="Save World"
          data-testid="manual-save-button"
          className="flex h-8 items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-600/20 px-2.5 text-xs font-medium text-emerald-200 transition hover:bg-emerald-600/30"
        >
          <Save className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Save</span>
        </button>

        <button
          type="button"
          onClick={handleExportJson}
          title="Export World as JSON"
          aria-label="Export World"
          data-testid="header-export-button"
          className="hidden h-8 items-center gap-1.5 rounded-md border border-[#262e36] bg-[#181d22] px-2.5 text-xs font-medium text-slate-200 transition hover:border-[#36414c] hover:bg-[#1f262d] md:flex"
        >
          <Download className="h-3.5 w-3.5 text-slate-400" />
          <span className="hidden lg:inline">Export</span>
        </button>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          title="Editor Settings"
          aria-label="Settings"
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#262e36] bg-[#181d22] text-slate-300 transition hover:border-[#36414c] hover:bg-[#1f262d] hover:text-white"
        >
          <Settings className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => setRightPanelOpen(!rightPanelOpen)}
          title={rightPanelOpen ? 'Collapse Inspector Panel' : 'Expand Inspector Panel'}
          aria-label={rightPanelOpen ? 'Collapse Inspector Panel' : 'Expand Inspector Panel'}
          data-testid="toggle-right-panel"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition ${
            rightPanelOpen
              ? 'border-[#2c353f] bg-[#1b2228] text-slate-200 hover:bg-[#232b32]'
              : 'border-transparent text-slate-400 hover:bg-[#1b2228] hover:text-slate-200'
          }`}
        >
          {rightPanelOpen ? (
            <PanelRightClose className="h-4 w-4" />
          ) : (
            <PanelRightOpen className="h-4 w-4" />
          )}
        </button>
      </div>
    </header>
  );
};
