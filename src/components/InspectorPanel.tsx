import React, { useRef, useState } from 'react';
import {
  Compass,
  Grid3x3,
  Keyboard,
  Layers,
  PanelRightClose,
  RotateCcw,
  SunMoon,
} from 'lucide-react';
import { getAssetById } from '../data/assetCatalog';
import { getWorldTileDimensions } from '../engine/worldModel';
import { useEditorStore } from '../store/editorStore';
import { AssetThumbnail } from './AssetThumbnail';
import { EnvironmentPanel } from './EnvironmentPanel';
import { NatureBrushPanel } from './NatureBrushPanel';
import { ObjectProperties } from './ObjectProperties';
import { TerrainPanel } from './TerrainPanel';

const TOOL_LABELS: Record<string, string> = {
  select: 'Select & Edit',
  move: 'Hand / Camera Pan',
  build: 'Place Asset',
  terrain: 'Terrain Paint',
  decorate: 'Nature Brush',
  erase: 'Object Eraser',
  bulkErase: 'Bulk Eraser',
};

const SHORTCUTS: Array<[string, string]> = [
  ['V / H / B', 'Select / Pan / Place'],
  ['T / N / E', 'Terrain / Nature / Eraser'],
  ['X', 'Bulk erase (drag a box)'],
  ['R / F', 'Rotate / Flip object'],
  ['G', 'Toggle Grid Snap / Free'],
  ['Ctrl+D', 'Duplicate selected'],
  ['Del', 'Delete selected'],
  ['Ctrl+Z / Y', 'Undo / Redo'],
  ['Ctrl+S', 'Save world'],
];

export const InspectorPanel: React.FC = () => {
  const isOpen = useEditorStore((s) => s.rightPanelOpen);
  const rightInspectorTab = useEditorStore((s) => s.rightInspectorTab);
  const panelWidth = useEditorStore((s) => s.rightPanelWidth);
  const world = useEditorStore((s) => s.world);
  const activeTool = useEditorStore((s) => s.activeTool);
  const selectedObjectId = useEditorStore((s) => s.selectedObjectId);
  const selectedAssetId = useEditorStore((s) => s.selectedAssetId);
  const placementMode = useEditorStore((s) => s.placementMode);
  const alwaysShowGrid = useEditorStore((s) => s.alwaysShowGrid);
  const zoom = useEditorStore((s) => s.zoom);
  const cameraActions = useEditorStore((s) => s.cameraActions);

  const setRightPanelOpen = useEditorStore((s) => s.setRightPanelOpen);
  const setRightInspectorTab = useEditorStore((s) => s.setRightInspectorTab);
  const setRightPanelWidth = useEditorStore((s) => s.setRightPanelWidth);
  const setAlwaysShowGrid = useEditorStore((s) => s.setAlwaysShowGrid);
  const toggleGridSnapping = useEditorStore((s) => s.toggleGridSnapping);

  const [isResizing, setIsResizing] = useState(false);
  const startXRef = useRef(0);
  const startWidthRef = useRef(panelWidth);

  if (!isOpen) {
    return null;
  }

  const selectedObject = selectedObjectId
    ? world.objects.find((o) => o.id === selectedObjectId)
    : undefined;
  const activeBuildAsset = activeTool === 'build' ? getAssetById(selectedAssetId) : undefined;
  const dims = getWorldTileDimensions(world.config);

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    startXRef.current = e.clientX;
    startWidthRef.current = panelWidth;
    setIsResizing(true);

    const onMove = (moveEvent: PointerEvent) => {
      const delta = startXRef.current - moveEvent.clientX;
      setRightPanelWidth(startWidthRef.current + delta);
    };

    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <aside
      aria-label="Inspector Panel"
      data-testid="inspector-panel"
      style={{ width: `${panelWidth}px` }}
      className="relative z-20 flex h-full shrink-0 flex-col border-l border-[#222930] bg-[#14181c] text-slate-200 max-lg:fixed max-lg:top-12 max-lg:right-0 max-lg:bottom-0 max-lg:shadow-2xl"
    >
      {/* Left Resize Handle (Desktop) */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize Inspector Panel"
        onPointerDown={handleResizePointerDown}
        className={`absolute top-0 bottom-0 -left-1 z-30 hidden w-2 cursor-col-resize transition lg:block ${
          isResizing ? 'bg-emerald-500/45' : 'hover:bg-emerald-500/30'
        }`}
      />

      {/* Panel Header + Mode Tabs */}
      <div className="shrink-0 border-b border-[#222930] px-3 pt-2.5 pb-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-xs font-semibold uppercase tracking-wider text-slate-200">
              {rightInspectorTab === 'environment'
                ? 'Living World'
                : selectedObject
                  ? 'Object Inspector'
                  : activeTool === 'terrain'
                    ? 'Terrain Inspector'
                    : activeTool === 'decorate'
                      ? 'Brush Inspector'
                      : 'World Inspector'}
            </h2>
            <p className="truncate text-[11px] text-slate-400">
              {rightInspectorTab === 'environment'
                ? 'Day cycle, weather & effects'
                : selectedObject
                  ? 'Properties & transforms'
                  : TOOL_LABELS[activeTool] ?? 'Editor overview'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRightPanelOpen(false)}
            title="Collapse Inspector Panel"
            aria-label="Collapse Inspector Panel"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-400 transition hover:bg-[#1f262d] hover:text-slate-100"
          >
            <PanelRightClose className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-2 grid grid-cols-2 gap-1 rounded-md border border-[#242b32] bg-[#0f1316] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setRightInspectorTab('inspector')}
            data-testid="tab-inspector"
            className={`rounded py-1 font-medium transition ${
              rightInspectorTab === 'inspector'
                ? 'bg-[#1f272e] text-slate-100 ring-1 ring-[#34404b]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Inspector
          </button>
          <button
            type="button"
            onClick={() => setRightInspectorTab('environment')}
            data-testid="tab-environment"
            className={`flex items-center justify-center gap-1 rounded py-1 font-medium transition ${
              rightInspectorTab === 'environment'
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/35'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <SunMoon className="h-3 w-3" />
            <span>Environment</span>
          </button>
        </div>
      </div>

      {/* Contextual Body */}
      {rightInspectorTab === 'environment' ? (
        <EnvironmentPanel />
      ) : selectedObject ? (
        <ObjectProperties object={selectedObject} />
      ) : activeTool === 'terrain' ? (
        <TerrainPanel embedded />
      ) : activeTool === 'decorate' ? (
        <NatureBrushPanel embedded />
      ) : (
        <div className="flex-1 space-y-3.5 overflow-y-auto p-3.5">
          {/* Active Mode Summary */}
          <div className="space-y-2 rounded-lg border border-[#222930] bg-[#111519] p-3">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              <Compass className="h-3.5 w-3.5 text-emerald-400" />
              <span>Editing Mode</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Active Tool</span>
              <span className="font-medium text-emerald-300">
                {TOOL_LABELS[activeTool] ?? activeTool}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Snapping</span>
              <button
                type="button"
                onClick={toggleGridSnapping}
                className="rounded border border-[#283038] bg-[#171c21] px-2 py-0.5 text-[11px] font-medium text-slate-200 hover:bg-[#20272e]"
              >
                {placementMode === 'grid' ? 'Grid Snap' : 'Free Mode'}
              </button>
            </div>
            {activeBuildAsset && (
              <div className="mt-1 flex items-center gap-2 rounded border border-[#20272e] bg-[#161b20] p-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center">
                  <AssetThumbnail asset={activeBuildAsset} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11px] font-medium text-slate-100">
                    {activeBuildAsset.name}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {activeBuildAsset.footprint.width}×{activeBuildAsset.footprint.height} tiles
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* World Information */}
          <div className="space-y-2 rounded-lg border border-[#222930] bg-[#111519] p-3">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              <Layers className="h-3.5 w-3.5 text-emerald-400" />
              <span>World Info</span>
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">World Name</span>
                <span className="max-w-[140px] truncate font-medium text-slate-100">
                  {world.name}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Map Size</span>
                <span className="tabular-nums text-slate-200">
                  {dims.width}×{dims.height} tiles
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Chunks</span>
                <span className="tabular-nums text-slate-200">
                  {world.config.chunksX}×{world.config.chunksY} ({world.config.chunkSize}² each)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Placed Objects</span>
                <span className="font-medium tabular-nums text-slate-200">
                  {world.objects.length}
                </span>
              </div>
            </div>
          </div>

          {/* Grid & Camera */}
          <div className="space-y-2 rounded-lg border border-[#222930] bg-[#111519] p-3">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              <Grid3x3 className="h-3.5 w-3.5 text-emerald-400" />
              <span>Grid & Camera</span>
            </div>
            <label className="flex cursor-pointer items-center justify-between text-xs text-slate-300">
              <span>Always Show Grid</span>
              <input
                type="checkbox"
                checked={alwaysShowGrid}
                onChange={(e) => setAlwaysShowGrid(e.target.checked)}
                className="h-3.5 w-3.5 accent-emerald-500"
              />
            </label>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Zoom Level</span>
              <div className="flex items-center gap-1.5">
                <span className="font-semibold tabular-nums text-slate-200">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => cameraActions?.resetView()}
                  title="Reset camera to 100%"
                  className="inline-flex items-center gap-1 rounded border border-[#283038] bg-[#171c21] px-1.5 py-0.5 text-[10.5px] text-slate-300 hover:bg-[#20272e]"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          </div>

          {/* Shortcuts */}
          <div className="space-y-2 rounded-lg border border-[#222930] bg-[#111519] p-3">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              <Keyboard className="h-3.5 w-3.5 text-emerald-400" />
              <span>Shortcuts</span>
            </div>
            <div className="space-y-1 text-[11px]">
              {SHORTCUTS.map(([keys, desc]) => (
                <div key={keys} className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">{desc}</span>
                  <kbd className="rounded border border-[#262e36] bg-[#171c21] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                    {keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
