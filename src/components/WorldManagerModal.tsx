import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  FolderOpen,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { persistenceController } from '../persistence/persistenceController';
import {
  exportWorldToJson,
  parseImportedWorldJson,
} from '../persistence/worldSerializer';
import { useEditorStore } from '../store/editorStore';
import type { WorldData } from '../types/world';

function formatDate(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const WorldManagerModal: React.FC = () => {
  const isOpen = useEditorStore((s) => s.worldManagerOpen);
  const world = useEditorStore((s) => s.world);
  const savedWorlds = useEditorStore((s) => s.savedWorlds);
  const storageAvailable = useEditorStore((s) => s.storageAvailable);
  const setWorldManagerOpen = useEditorStore((s) => s.setWorldManagerOpen);

  const [renameInput, setRenameInput] = useState(world.name);
  const [newWorldName, setNewWorldName] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [pendingLoadId, setPendingLoadId] = useState<string | null>(null);
  const [pendingImportWorld, setPendingImportWorld] = useState<WorldData | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setRenameInput(world.name);
      setPendingDeleteId(null);
      setPendingLoadId(null);
      setPendingImportWorld(null);
      setImportError(null);
      void persistenceController.refreshWorldList();
    }
  }, [isOpen, world.name]);

  if (!isOpen) return null;

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameInput.trim()) return;
    setBusyAction(true);
    try {
      await persistenceController.renameSavedWorld(world.id, renameInput);
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateWorld = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const targetName = newWorldName.trim() || `Village ${savedWorlds.length + 1}`;
      await persistenceController.createNewWorld(targetName);
      setNewWorldName('');
    } finally {
      setBusyAction(false);
    }
  };

  const handleLoadWorld = async (worldId: string) => {
    setBusyAction(true);
    try {
      const ok = await persistenceController.loadSavedWorld(worldId);
      if (ok) {
        setPendingLoadId(null);
        setWorldManagerOpen(false);
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteWorld = async (worldId: string) => {
    setBusyAction(true);
    try {
      await persistenceController.deleteSavedWorld(worldId);
      setPendingDeleteId(null);
    } finally {
      setBusyAction(false);
    }
  };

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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportError(null);
    setPendingImportWorld(null);

    try {
      const text = await file.text();
      const parsed = parseImportedWorldJson(text);
      if (!parsed.ok) {
        setImportError(parsed.error);
        return;
      }
      setPendingImportWorld(parsed.world);
    } catch {
      setImportError('Could not read the selected JSON file.');
    }
  };

  const handleConfirmImport = async (mode: 'replace' | 'new') => {
    if (!pendingImportWorld) return;
    setBusyAction(true);
    try {
      const ok = await persistenceController.importWorld(pendingImportWorld, mode);
      if (ok) {
        setPendingImportWorld(null);
        setWorldManagerOpen(false);
      }
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="World Management"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#18201b] text-stone-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <FolderOpen className="h-4.5 w-4.5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-semibold">Saved Worlds & Transfer</h3>
              <p className="text-[11px] text-stone-400">
                Manage local browser worlds, export backups, or import JSON files
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setWorldManagerOpen(false)}
            aria-label="Close World Management"
            className="rounded-lg p-1 text-stone-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!storageAvailable && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                IndexedDB storage is unavailable in this browser session. You can still export and import JSON files manually.
              </span>
            </div>
          )}

          {/* Active World Rename + Export/Import */}
          <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <form onSubmit={handleRename} className="flex min-w-[240px] flex-1 items-end gap-2">
                <div className="flex-1">
                  <label
                    htmlFor="rename-active-world"
                    className="mb-1 block text-[11px] font-medium text-stone-400"
                  >
                    Active World Name
                  </label>
                  <input
                    id="rename-active-world"
                    type="text"
                    value={renameInput}
                    onChange={(e) => setRenameInput(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-1.5 text-xs text-stone-100 focus:border-emerald-500/60 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyAction || !renameInput.trim() || renameInput.trim() === world.name}
                  className="rounded-xl border border-white/10 bg-white/10 px-3 py-1.5 text-xs font-medium text-stone-100 transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Rename
                </button>
              </form>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportJson}
                  data-testid="export-world-button"
                  className="flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/25"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export JSON</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  data-testid="import-world-button"
                  className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-stone-200 transition hover:bg-white/10"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Import JSON</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
            </div>

            {importError && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-xl border border-rose-400/35 bg-rose-500/15 p-2.5 text-xs text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <div className="flex-1">
                  <p className="font-semibold">Import validation failed</p>
                  <p className="mt-0.5 text-[11px] text-rose-200/90">{importError}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setImportError(null)}
                  className="rounded p-0.5 hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {pendingImportWorld && (
              <div className="mt-3 rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3 text-xs">
                <p className="font-semibold text-emerald-200">
                  Ready to import “{pendingImportWorld.name}”
                </p>
                <p className="mt-0.5 text-[11px] text-stone-300">
                  {pendingImportWorld.config.chunksX * pendingImportWorld.config.chunkSize}×
                  {pendingImportWorld.config.chunksY * pendingImportWorld.config.chunkSize} tiles •{' '}
                  {pendingImportWorld.objects.length} buildings. Choose how to load this world:
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleConfirmImport('new')}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
                  >
                    Import as New World
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleConfirmImport('replace')}
                    className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-500/25"
                  >
                    Replace Current World
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingImportWorld(null)}
                    className="rounded-lg px-2.5 py-1.5 text-xs text-stone-400 hover:bg-white/10 hover:text-stone-200"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Create New World */}
          <form
            onSubmit={handleCreateWorld}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/20 p-3"
          >
            <input
              type="text"
              value={newWorldName}
              onChange={(e) => setNewWorldName(e.target.value)}
              placeholder="New world name (e.g. Riverfront Town)"
              className="flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-100 placeholder:text-stone-500 focus:border-emerald-500/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busyAction}
              data-testid="create-world-button"
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create New World</span>
            </button>
          </form>

          {/* Saved Worlds List */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-300">
                Saved Worlds ({savedWorlds.length})
              </h4>
            </div>

            {savedWorlds.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 bg-black/15 p-6 text-center text-xs text-stone-400">
                No saved worlds found yet. Click Save to store the active world locally.
              </div>
            ) : (
              <div className="space-y-2">
                {savedWorlds.map((item) => {
                  const isActive = item.id === world.id;
                  const confirmingDelete = pendingDeleteId === item.id;
                  const confirmingLoad = pendingLoadId === item.id;

                  return (
                    <div
                      key={item.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 transition ${
                        isActive
                          ? 'border-emerald-400/50 bg-emerald-500/10'
                          : 'border-white/10 bg-black/20'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-semibold text-stone-100">
                            {item.name}
                          </span>
                          {isActive && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                              <Check className="h-2.5 w-2.5" />
                              Active
                            </span>
                          )}
                          {item.corrupted && (
                            <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                              Corrupted
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-stone-400">
                          <span>{item.objectCount} buildings</span>
                          <span>Created: {formatDate(item.createdAt)}</span>
                          <span>Updated: {formatDate(item.updatedAt)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {!isActive && !confirmingDelete && (
                          confirmingLoad ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => void handleLoadWorld(item.id)}
                                className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                              >
                                Confirm Load
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingLoadId(null)}
                                className="rounded-lg px-2 py-1 text-[11px] text-stone-400 hover:bg-white/10"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busyAction || item.corrupted}
                              onClick={() => setPendingLoadId(item.id)}
                              className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-stone-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              Load
                            </button>
                          )
                        )}

                        {!confirmingLoad && (
                          confirmingDelete ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => void handleDeleteWorld(item.id)}
                                className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(null)}
                                className="rounded-lg px-2 py-1 text-[11px] text-stone-400 hover:bg-white/10"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => setPendingDeleteId(item.id)}
                              title="Delete saved world"
                              aria-label={`Delete ${item.name}`}
                              className="rounded-lg p-1.5 text-stone-400 transition hover:bg-rose-500/20 hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/10 bg-black/20 px-5 py-3 text-[11px] text-stone-400">
          <span>
            Worlds are saved in your browser&apos;s local IndexedDB and can be cleared if you clear site data.
          </span>
          <button
            type="button"
            onClick={() => setWorldManagerOpen(false)}
            className="rounded-xl bg-white/10 px-3.5 py-1.5 text-xs font-medium text-stone-200 transition hover:bg-white/15"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
