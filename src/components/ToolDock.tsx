import React from 'react';
import {
  AlertCircle,
  SquareDashedMousePointer,
  Eraser,
  Grid3x3,
  Hand,
  Home,
  Mountain,
  MousePointer2,
  Sparkles,
  X,
} from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import type { EditorTool } from '../types/world';

interface ToolDef {
  id: EditorTool;
  label: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
  hint: string;
}

const TOOLS: ToolDef[] = [
  {
    id: 'select',
    label: 'Select',
    shortcut: 'V',
    icon: MousePointer2,
    hint: 'Select, inspect or drag objects (V)',
  },
  {
    id: 'move',
    label: 'Pan',
    shortcut: 'H',
    icon: Hand,
    hint: 'Pan camera view (H or Space+drag)',
  },
  {
    id: 'build',
    label: 'Place',
    shortcut: 'B',
    icon: Home,
    hint: 'Place selected asset (B)',
  },
  {
    id: 'terrain',
    label: 'Terrain',
    shortcut: 'T',
    icon: Mountain,
    hint: 'Paint terrain & stone steps (T)',
  },
  {
    id: 'decorate',
    label: 'Nature',
    shortcut: 'N',
    icon: Sparkles,
    hint: 'Scatter trees, plants & rocks (N)',
  },
  {
    id: 'erase',
    label: 'Eraser',
    shortcut: 'E',
    icon: Eraser,
    hint: 'Click any object to delete (E)',
  },
  {
    id: 'bulkErase',
    label: 'Bulk Erase',
    shortcut: 'X',
    icon: SquareDashedMousePointer,
    hint: 'Drag a box to delete every object inside it (X)',
  },
];

export const ToolDock: React.FC = () => {
  const activeTool = useEditorStore((s) => s.activeTool);
  const gridSnapping = useEditorStore((s) => s.gridSnapping);
  const placementMode = useEditorStore((s) => s.placementMode);
  const movingObjectId = useEditorStore((s) => s.movingObjectId);
  const lastError = useEditorStore((s) => s.lastError);

  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const setLeftPanelOpen = useEditorStore((s) => s.setLeftPanelOpen);
  const setRightInspectorTab = useEditorStore((s) => s.setRightInspectorTab);
  const toggleGridSnapping = useEditorStore((s) => s.toggleGridSnapping);
  const startMovingObject = useEditorStore((s) => s.startMovingObject);
  const clearError = useEditorStore((s) => s.clearError);

  const handleSelectTool = (tool: ToolDef) => {
    setActiveTool(tool.id);
    if (tool.id === 'build') {
      setLeftPanelOpen(true);
    } else if (tool.id === 'terrain' || tool.id === 'decorate') {
      setRightInspectorTab('inspector');
    }
  };

  return (
    <>
      {/* Status notices: top-centre of the canvas */}
      <div className="pointer-events-none absolute top-3 right-0 left-0 z-30 flex flex-col items-center gap-2 px-4 select-none">
        {lastError && (
          <div
            role="status"
            className="pointer-events-auto flex items-center gap-2 rounded-lg border border-rose-500/40 bg-[#231417] px-3 py-1.5 text-xs font-medium text-rose-200 shadow-lg"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
            <span>{lastError}</span>
            <button
              type="button"
              onClick={clearError}
              aria-label="Dismiss error"
              className="rounded p-0.5 hover:bg-white/10"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {movingObjectId && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-[#121917] px-3 py-1 text-xs text-emerald-200 shadow-lg">
            <span>Click on the world to drop moved object (Esc to cancel)</span>
            <button
              type="button"
              onClick={() => startMovingObject(null)}
              className="rounded bg-white/10 px-1.5 py-0.5 text-[10.5px] text-slate-200 hover:bg-white/15"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Vertical tool rail on the left of the canvas */}
      <nav
        aria-label="Editor tools"
        data-testid="tool-dock"
        className="absolute top-3 left-3 z-30 flex max-h-[calc(100%-1.5rem)] w-[60px] flex-col items-stretch gap-1 overflow-y-auto rounded-xl border border-[#262e36] bg-[#13171b]/95 p-1 shadow-xl select-none"
      >
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          const isActive = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => handleSelectTool(tool)}
              title={tool.hint}
              aria-label={tool.label}
              aria-pressed={isActive}
              data-testid={`tool-${tool.id}`}
              className={`group relative flex h-12 shrink-0 flex-col items-center justify-center rounded-lg px-1 transition ${
                isActive
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/45'
                  : 'text-slate-300 hover:bg-[#1e252c] hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="mt-1 text-center text-[9.5px] font-medium leading-tight">
                {tool.label}
              </span>
            </button>
          );
        })}

        <div className="mx-1 my-0.5 h-px shrink-0 bg-[#242b33]" />

        <button
          type="button"
          onClick={toggleGridSnapping}
          title="Toggle Grid Snapping / Free Placement (G)"
          aria-pressed={gridSnapping}
          data-testid="dock-grid-snap"
          className={`flex h-12 shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-1 text-[9.5px] font-medium leading-tight transition ${
            gridSnapping
              ? 'bg-[#1a2220] text-emerald-300 ring-1 ring-emerald-500/35'
              : 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/35'
          }`}
        >
          <Grid3x3 className="h-3.5 w-3.5" />
          <span>{placementMode === 'grid' ? 'Snap' : 'Free'}</span>
        </button>
      </nav>
    </>
  );
};
