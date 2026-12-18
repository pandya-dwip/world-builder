import { computeWorldSeed } from '../engine/terrainSystem';
import { createInitialWorld } from '../engine/worldModel';
import { useEditorStore } from '../store/editorStore';
import type { ThumbnailDensity, WorldData } from '../types/world';
import {
  defaultWorldStorage,
  StoragePersistenceError,
  type SavedWorldSummary,
  type WorldStorageService,
} from './indexedDbStorage';

export const PREF_ACTIVE_WORLD_ID = 'activeWorldId';
export const PREF_ALWAYS_SHOW_GRID = 'alwaysShowGrid';
export const PREF_UI_LAYOUT = 'uiLayoutPrefs';
export const PREF_FAVORITES = 'favoriteAssetIds';
export const PREF_RECENT = 'recentAssetIds';
export const DEFAULT_AUTOSAVE_DEBOUNCE_MS = 1000;

interface UiLayoutPref {
  leftPanelOpen?: boolean;
  rightPanelOpen?: boolean;
  assetSheetHeight?: number;
  rightPanelWidth?: number;
  thumbnailDensity?: ThumbnailDensity;
}

export interface PersistenceController {
  start(): void;
  stop(): void;
  initializeOnStartup(): Promise<void>;
  saveNow(): Promise<boolean>;
  flushPendingSave(): Promise<boolean>;
  refreshWorldList(): Promise<SavedWorldSummary[]>;
  createNewWorld(name: string): Promise<boolean>;
  loadSavedWorld(worldId: string): Promise<boolean>;
  deleteSavedWorld(worldId: string): Promise<boolean>;
  renameSavedWorld(worldId: string, newName: string): Promise<boolean>;
  importWorld(world: WorldData, mode: 'replace' | 'new'): Promise<boolean>;
}

function generateWorldId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `world_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `world_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createPersistenceController(
  storage: WorldStorageService = defaultWorldStorage,
  options: { debounceMs?: number } = {}
): PersistenceController {
  const debounceMs = options.debounceMs ?? DEFAULT_AUTOSAVE_DEBOUNCE_MS;

  let started = false;
  let unsubscribeStore: (() => void) | null = null;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let inFlightSave: Promise<boolean> | null = null;
  let dirtyPending = false;

  let pageHideHandler: (() => void) | null = null;
  let visibilityHandler: (() => void) | null = null;

  const clearDebounce = () => {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  };

  const refreshWorldList = async (): Promise<SavedWorldSummary[]> => {
    if (!storage.isAvailable()) return [];
    try {
      const worlds = await storage.listWorlds();
      useEditorStore.getState().setPersistenceMeta({ savedWorlds: worlds });
      return worlds;
    } catch {
      return [];
    }
  };

  const executeSave = async (): Promise<boolean> => {
    const store = useEditorStore.getState();
    if (!storage.isAvailable()) {
      store.setPersistenceMeta({
        storageAvailable: false,
        saveStatus: 'error',
        saveError: 'Browser IndexedDB storage is unavailable.',
      });
      return false;
    }

    const revisionAtStart = store.worldRevision;
    const worldSnapshot = store.world;
    dirtyPending = false;

    store.setPersistenceMeta({
      saveStatus: 'saving',
      saveError: null,
    });

    try {
      const summary = await storage.saveWorld(worldSnapshot);
      await storage.setPreference(PREF_ACTIVE_WORLD_ID, worldSnapshot.id);
      const list = await storage.listWorlds();

      const latestRev = useEditorStore.getState().worldRevision;
      if (latestRev !== revisionAtStart || dirtyPending) {
        // Another edit occurred while saving; schedule/continue saving latest revision
        useEditorStore.getState().setPersistenceMeta({
          saveStatus: 'saving',
          savedWorlds: list,
          storageAvailable: true,
        });
        return executeSave();
      }

      useEditorStore.getState().setPersistenceMeta({
        saveStatus: 'saved',
        hasUnsavedChanges: false,
        lastSavedAt: summary.updatedAt,
        saveError: null,
        savedWorlds: list,
        storageAvailable: true,
      });
      return true;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to save world to IndexedDB.';
      useEditorStore.getState().setPersistenceMeta({
        saveStatus: 'error',
        saveError: message,
      });
      return false;
    }
  };

  const saveNow = async (): Promise<boolean> => {
    clearDebounce();
    dirtyPending = false;

    if (inFlightSave) {
      await inFlightSave;
      if (!dirtyPending && useEditorStore.getState().saveStatus === 'saved') {
        return true;
      }
    }

    const promise = executeSave().finally(() => {
      if (inFlightSave === promise) {
        inFlightSave = null;
      }
    });
    inFlightSave = promise;
    return promise;
  };

  const flushPendingSave = async (): Promise<boolean> => {
    if (debounceTimer !== null || dirtyPending) {
      return saveNow();
    }
    if (inFlightSave) {
      return inFlightSave;
    }
    return true;
  };

  const scheduleAutosave = () => {
    if (!storage.isAvailable()) {
      useEditorStore.getState().setPersistenceMeta({
        storageAvailable: false,
        saveStatus: 'error',
        saveError: 'Browser storage unavailable; changes are kept in memory only.',
      });
      return;
    }

    dirtyPending = true;
    useEditorStore.getState().setPersistenceMeta({
      saveStatus: 'saving',
      hasUnsavedChanges: true,
      saveError: null,
    });

    clearDebounce();
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void saveNow();
    }, debounceMs);
  };

  const start = (): void => {
    if (started) return;
    started = true;

    let prevRevision = useEditorStore.getState().worldRevision;
    let prevAlwaysShowGrid = useEditorStore.getState().alwaysShowGrid;
    let prevLeftOpen = useEditorStore.getState().leftPanelOpen;
    let prevRightOpen = useEditorStore.getState().rightPanelOpen;
    let prevSheetHeight = useEditorStore.getState().assetSheetHeight;
    let prevRightWidth = useEditorStore.getState().rightPanelWidth;
    let prevDensity = useEditorStore.getState().thumbnailDensity;
    let prevFavorites = useEditorStore.getState().favoriteAssetIds;
    let prevRecents = useEditorStore.getState().recentAssetIds;

    unsubscribeStore = useEditorStore.subscribe((next) => {
      if (next.alwaysShowGrid !== prevAlwaysShowGrid) {
        prevAlwaysShowGrid = next.alwaysShowGrid;
        if (storage.isAvailable() && !next.isHydratingWorld) {
          void storage.setPreference(PREF_ALWAYS_SHOW_GRID, next.alwaysShowGrid).catch(() => {});
        }
      }

      if (
        next.leftPanelOpen !== prevLeftOpen ||
        next.rightPanelOpen !== prevRightOpen ||
        next.assetSheetHeight !== prevSheetHeight ||
        next.rightPanelWidth !== prevRightWidth ||
        next.thumbnailDensity !== prevDensity
      ) {
        prevLeftOpen = next.leftPanelOpen;
        prevRightOpen = next.rightPanelOpen;
        prevSheetHeight = next.assetSheetHeight;
        prevRightWidth = next.rightPanelWidth;
        prevDensity = next.thumbnailDensity;
        if (storage.isAvailable() && !next.isHydratingWorld) {
          const layoutPref: UiLayoutPref = {
            leftPanelOpen: next.leftPanelOpen,
            rightPanelOpen: next.rightPanelOpen,
            assetSheetHeight: next.assetSheetHeight,
            rightPanelWidth: next.rightPanelWidth,
            thumbnailDensity: next.thumbnailDensity,
          };
          void storage.setPreference(PREF_UI_LAYOUT, layoutPref).catch(() => {});
        }
      }

      if (next.favoriteAssetIds !== prevFavorites) {
        prevFavorites = next.favoriteAssetIds;
        if (storage.isAvailable() && !next.isHydratingWorld) {
          void storage.setPreference(PREF_FAVORITES, next.favoriteAssetIds).catch(() => {});
        }
      }

      if (next.recentAssetIds !== prevRecents) {
        prevRecents = next.recentAssetIds;
        if (storage.isAvailable() && !next.isHydratingWorld) {
          void storage.setPreference(PREF_RECENT, next.recentAssetIds).catch(() => {});
        }
      }

      if (next.worldRevision !== prevRevision) {
        prevRevision = next.worldRevision;
        if (!next.isHydratingWorld) {
          scheduleAutosave();
        }
      }
    });

    if (typeof window !== 'undefined') {
      pageHideHandler = () => {
        if (debounceTimer !== null || dirtyPending) {
          void flushPendingSave();
        }
      };
      window.addEventListener('pagehide', pageHideHandler);

      if (typeof document !== 'undefined') {
        visibilityHandler = () => {
          if (document.visibilityState === 'hidden' && (debounceTimer !== null || dirtyPending)) {
            void flushPendingSave();
          }
        };
        document.addEventListener('visibilitychange', visibilityHandler);
      }
    }
  };

  const stop = (): void => {
    started = false;
    clearDebounce();
    unsubscribeStore?.();
    unsubscribeStore = null;

    if (typeof window !== 'undefined' && pageHideHandler) {
      window.removeEventListener('pagehide', pageHideHandler);
      pageHideHandler = null;
    }
    if (typeof document !== 'undefined' && visibilityHandler) {
      document.removeEventListener('visibilitychange', visibilityHandler);
      visibilityHandler = null;
    }
  };

  const initializeOnStartup = async (): Promise<void> => {
    const store = useEditorStore.getState();

    if (!storage.isAvailable()) {
      store.setPersistenceMeta({
        storageAvailable: false,
        saveStatus: 'error',
        saveError: 'IndexedDB is unavailable in this browser. Worlds will not persist across reloads.',
      });
      return;
    }

    store.setPersistenceMeta({ isHydratingWorld: true });

    try {
      await storage.init();

      const savedGridPref = await storage.getPreference<boolean>(PREF_ALWAYS_SHOW_GRID);
      if (typeof savedGridPref === 'boolean') {
        useEditorStore.getState().setAlwaysShowGrid(savedGridPref);
      }

      const savedLayout = await storage.getPreference<UiLayoutPref>(PREF_UI_LAYOUT);
      if (savedLayout && typeof savedLayout === 'object') {
        const s = useEditorStore.getState();
        if (typeof savedLayout.leftPanelOpen === 'boolean') s.setLeftPanelOpen(savedLayout.leftPanelOpen);
        if (typeof savedLayout.rightPanelOpen === 'boolean') s.setRightPanelOpen(savedLayout.rightPanelOpen);
        if (typeof savedLayout.assetSheetHeight === 'number') s.setAssetSheetHeight(savedLayout.assetSheetHeight);
        if (typeof savedLayout.rightPanelWidth === 'number') s.setRightPanelWidth(savedLayout.rightPanelWidth);
        if (
          savedLayout.thumbnailDensity === 'compact' ||
          savedLayout.thumbnailDensity === 'comfortable' ||
          savedLayout.thumbnailDensity === 'spacious'
        ) {
          s.setThumbnailDensity(savedLayout.thumbnailDensity);
        }
      }

      const savedFavorites = await storage.getPreference<string[]>(PREF_FAVORITES);
      if (Array.isArray(savedFavorites)) {
        useEditorStore.getState().setFavoriteAssetIds(savedFavorites.filter((x) => typeof x === 'string'));
      }

      const savedRecents = await storage.getPreference<string[]>(PREF_RECENT);
      if (Array.isArray(savedRecents)) {
        useEditorStore.getState().setRecentAssetIds(savedRecents.filter((x) => typeof x === 'string'));
      }

      const worlds = await storage.listWorlds();
      const activeId = await storage.getPreference<string>(PREF_ACTIVE_WORLD_ID);

      const candidateIds: string[] = [];
      if (activeId && worlds.some((w) => w.id === activeId)) {
        candidateIds.push(activeId);
      }
      for (const w of worlds) {
        if (!candidateIds.includes(w.id)) {
          candidateIds.push(w.id);
        }
      }

      let restored = false;
      const recoveryNotices: string[] = [];

      for (const id of candidateIds) {
        try {
          const loaded = await storage.loadWorld(id);
          useEditorStore.getState().hydrateWorld(loaded.world, {
            markSavedAt: loaded.summary.updatedAt,
            recoveryMessage: loaded.recoveryMessage ?? null,
          });
          await storage.setPreference(PREF_ACTIVE_WORLD_ID, loaded.world.id);
          restored = true;
          if (loaded.recoveryMessage) {
            recoveryNotices.push(loaded.recoveryMessage);
          }
          break;
        } catch (err) {
          if (err instanceof StoragePersistenceError) {
            recoveryNotices.push(err.message);
          }
        }
      }

      if (!restored) {
        // Initialize starter world and persist it
        const starter = createInitialWorld('My First Village');
        useEditorStore.getState().hydrateWorld(starter, {
          recoveryMessage:
            recoveryNotices.length > 0
              ? `Saved world could not be restored (${recoveryNotices[0]}). Started a fresh village.`
              : null,
        });
        await saveNow();
      } else if (recoveryNotices.length > 0) {
        useEditorStore.getState().setPersistenceMeta({
          recoveryMessage: recoveryNotices[0]!,
        });
      }

      await refreshWorldList();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to initialize local world storage.';
      useEditorStore.getState().setPersistenceMeta({
        storageAvailable: false,
        saveStatus: 'error',
        saveError: msg,
        recoveryMessage: `Local storage unavailable (${msg}). Running in temporary in-memory mode.`,
      });
    } finally {
      useEditorStore.getState().setPersistenceMeta({ isHydratingWorld: false });
    }
  };

  const createNewWorld = async (name: string): Promise<boolean> => {
    await flushPendingSave();
    const store = useEditorStore.getState();
    store.setPersistenceMeta({ isHydratingWorld: true });

    try {
      const nextId = generateWorldId();
      const fresh = createInitialWorld(
        name.trim() || 'New Village',
        undefined,
        computeWorldSeed(nextId)
      );
      fresh.id = nextId;

      store.hydrateWorld(fresh);
      store.setPersistenceMeta({ isHydratingWorld: false });
      return await saveNow();
    } finally {
      useEditorStore.getState().setPersistenceMeta({ isHydratingWorld: false });
    }
  };

  const loadSavedWorld = async (worldId: string): Promise<boolean> => {
    await flushPendingSave();
    const store = useEditorStore.getState();
    store.setPersistenceMeta({ isHydratingWorld: true });

    try {
      const loaded = await storage.loadWorld(worldId);
      store.hydrateWorld(loaded.world, {
        markSavedAt: loaded.summary.updatedAt,
        recoveryMessage: loaded.recoveryMessage ?? null,
      });
      await storage.setPreference(PREF_ACTIVE_WORLD_ID, loaded.world.id);
      await refreshWorldList();
      return true;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to load selected world.';
      store.setPersistenceMeta({
        saveStatus: 'error',
        saveError: message,
      });
      return false;
    } finally {
      useEditorStore.getState().setPersistenceMeta({ isHydratingWorld: false });
    }
  };

  const deleteSavedWorld = async (worldId: string): Promise<boolean> => {
    const currentId = useEditorStore.getState().world.id;
    if (currentId === worldId) {
      clearDebounce();
      dirtyPending = false;
    }

    try {
      await storage.deleteWorld(worldId);
      const remaining = await refreshWorldList();

      if (currentId === worldId) {
        if (remaining.length > 0 && remaining[0]) {
          return await loadSavedWorld(remaining[0].id);
        }
        return await createNewWorld('My First Village');
      }
      return true;
    } catch (err) {
      useEditorStore.getState().setPersistenceMeta({
        saveStatus: 'error',
        saveError: err instanceof Error ? err.message : 'Failed to delete world.',
      });
      return false;
    }
  };

  const renameSavedWorld = async (
    worldId: string,
    newName: string
  ): Promise<boolean> => {
    const trimmed = newName.trim() || 'Untitled World';
    const currentWorld = useEditorStore.getState().world;

    if (worldId === currentWorld.id) {
      useEditorStore.getState().setWorldName(trimmed);
      return await saveNow();
    }

    try {
      await storage.renameWorld(worldId, trimmed);
      await refreshWorldList();
      return true;
    } catch (err) {
      useEditorStore.getState().setPersistenceMeta({
        saveStatus: 'error',
        saveError: err instanceof Error ? err.message : 'Failed to rename world.',
      });
      return false;
    }
  };

  const importWorld = async (
    world: WorldData,
    mode: 'replace' | 'new'
  ): Promise<boolean> => {
    await flushPendingSave();
    const store = useEditorStore.getState();
    store.setPersistenceMeta({ isHydratingWorld: true });

    try {
      const targetWorld: WorldData =
        mode === 'new'
          ? {
              ...world,
              id: generateWorldId(),
            }
          : {
              ...world,
              id: store.world.id,
            };

      store.hydrateWorld(targetWorld);
      store.setPersistenceMeta({ isHydratingWorld: false });
      return await saveNow();
    } finally {
      useEditorStore.getState().setPersistenceMeta({ isHydratingWorld: false });
    }
  };

  return {
    start,
    stop,
    initializeOnStartup,
    saveNow,
    flushPendingSave,
    refreshWorldList,
    createNewWorld,
    loadSavedWorld,
    deleteSavedWorld,
    renameSavedWorld,
    importWorld,
  };
}

export const persistenceController = createPersistenceController(defaultWorldStorage);
