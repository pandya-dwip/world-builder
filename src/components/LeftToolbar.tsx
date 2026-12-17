import React from 'react';
import {
  Eraser,
  Hand,
  Home,
  Mountain,
  MousePointer2,
  Sparkles,
} from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import type { EditorTool } from '../types/world';

interface ToolButtonDef {
  id: EditorTool;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  enabled: boolean;
  hint: string;
}

const TOOLS: ToolButtonDef[] = [
  {
    id: 'select',
    label: 'Select',
    icon: MousePointer2,
    enabled: true,
    hint: 'Select or drag buildings',
  },
  {
    id: 'move',
    label: 'Move / Pan',
    icon: Hand,
    enabled: true,
    hint: 'Pan camera around world',
  },
  {
    id: 'terrain',
    label: 'Terrain',
    icon: Mountain,
    enabled: true,
    hint: 'Paint grass, dirt, sand & stone terrain',
  },
  {
    id: 'build',
    label: 'Build',
    icon: Home,
    enabled: true,
    hint: 'Place buildings from library',
  },
  {
    id: 'decorate',
    label: 'Nature',
    icon: Sparkles,
    enabled: true,
    hint: 'Nature brush: paint trees, bushes, flowers & rocks',
  },
  {
    id: 'erase',
    label: 'Eraser',
    icon: Eraser,
    enabled: true,
    hint: 'Click a building to delete',
  },
];

export const LeftToolbar: React.FC = () => {
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const setAssetPanelOpen = useEditorStore((s) => s.setAssetPanelOpen);

  const handleSelectTool = (tool: ToolButtonDef) => {
    if (!tool.enabled) return;
    setActiveTool(tool.id);
    if (tool.id === 'build') {
      setAssetPanelOpen(true);
    }
  };

  return (
    <aside
      aria-label="Editor tools"
      className="pointer-events-auto absolute top-4 left-4 z-10 flex flex-col gap-1.5 rounded-2xl border border-white/10 bg-[#171e1a]/90 p-1.5 shadow-xl backdrop-blur-md"
    >
      {TOOLS.map((tool) => {
        const Icon = tool.icon;
        const isActive = activeTool === tool.id;
        return (
          <button
            key={tool.id}
            type="button"
            disabled={!tool.enabled}
            onClick={() => handleSelectTool(tool)}
            title={tool.hint}
            aria-label={tool.label}
            aria-pressed={isActive}
            className={`group relative flex h-11 w-11 flex-col items-center justify-center rounded-xl transition ${
              !tool.enabled
                ? 'cursor-not-allowed text-stone-500/50'
                : isActive
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/50'
                  : 'text-stone-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Icon className="h-4.5 w-4.5" />
            <span className="mt-0.5 text-[9px] font-medium leading-none tracking-tight">
              {tool.label.split(' ')[0]}
            </span>
            {!tool.enabled && (
              <span className="absolute -top-1 -right-1 rounded-full border border-stone-600/60 bg-stone-800 px-1 py-px text-[8px] font-semibold uppercase tracking-wider text-stone-400">
                Soon
              </span>
            )}
          </button>
        );
      })}
    </aside>
  );
};
