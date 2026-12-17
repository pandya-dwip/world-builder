import { create } from 'zustand';
import { ASSET_MAP, getAssetById } from '../data/assetCatalog';
import {
  createInitialWorld,
  paintTerrainBrush,
  validatePlacement,
} from '../engine/worldModel';
import type { SavedWorldSummary } from '../persistence/indexedDbStorage';
import type {
  AssetCategory,
  BuildingRotation,
  EditorTool,
  PlacementMode,
  TerrainBrushSize,
  TerrainPaintMode,
  TerrainType,
  WorldChunk,
  WorldData,
  WorldObject,
  WorldPosition,
} from '../types/world';

const MAX_HISTORY = 50;

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface HistorySnapshot {
  objects: WorldObject[];
  chunks: Record<string, WorldChunk>;
}

interface PendingTerrainStroke {
  snapshot: HistorySnapshot;
  changed: boolean;
}

export interface EditorState {
  world: WorldData;
  worldRevision: number;
  worldLoadToken: number;
  activeTool: EditorTool;
  selectedCategory: AssetCategory;
  selectedAssetId: string | null;
  selectedObjectId: string | null;
  movingObjectId: string | null;
  placementMode: PlacementMode;
  gridSnapping: boolean;
  previewRotation: BuildingRotation;
  alwaysShowGrid: boolean;
  assetPanelOpen: boolean;
  searchQuery: string;
  zoom: number;
  settingsOpen: boolean;
  worldManagerOpen: boolean;
  lastError: string | null;

  // Persistence UI state (Milestone 02B)
  saveStatus: SaveStatus;
  lastSavedAt: number | null;
  saveError: string | null;
  recoveryMessage: string | null;
  storageAvailable: boolean;
  savedWorlds: SavedWorldSummary[];
  isHydratingWorld: boolean;

  // Terrain tool state (Milestone 02A)
  selectedTerrain: TerrainType;
  terrainBrushSize: TerrainBrushSize;
  terrainPaintMode: TerrainPaintMode;
  pendingTerrainStroke: PendingTerrainStroke | null;

  historyPast: HistorySnapshot[];
  historyFuture: HistorySnapshot[];

  // Camera action bridge (registered by Phaser scene)
  cameraActions: {
    zoomIn: () => void;
    zoomOut: () => void;
    resetView: () => void;
  } | null;
  registerCameraActions: (actions: EditorState['cameraActions']) => void;

  // Actions
  setActiveTool: (tool: EditorTool) => void;
  setSelectedCategory: (category: AssetCategory) => void;
  selectAsset: (assetId: string | null) => void;
  selectObject: (objectId: string | null) => void;
  startMovingObject: (objectId: string | null) => void;
  setPlacementMode: (mode: PlacementMode) => void;
  toggleGridSnapping: () => void;
  rotatePreview: () => void;
  setAlwaysShowGrid: (show: boolean) => void;
  setAssetPanelOpen: (open: boolean) => void;
  setSearchQuery: (query: string) => void;
  setZoom: (zoom: number) => void;
  setSettingsOpen: (open: boolean) => void;
  setWorldManagerOpen: (open: boolean) => void;
  setWorldName: (name: string) => void;
  clearError: () => void;
  clearRecoveryMessage: () => void;

  // Persistence state setters
  setPersistenceMeta: (meta: Partial<Pick<
    EditorState,
    | 'saveStatus'
    | 'lastSavedAt'
    | 'saveError'
    | 'recoveryMessage'
    | 'storageAvailable'
    | 'savedWorlds'
    | 'isHydratingWorld'
  >>) => void;

  hydrateWorld: (
    world: WorldData,
    options?: {
      recoveryMessage?: string | null;
      markSavedAt?: number | null;
    }
  ) => void;

  // Terrain actions (Milestone 02A)
  setSelectedTerrain: (terrain: TerrainType) => void;
  setTerrainBrushSize: (size: TerrainBrushSize) => void;
  setTerrainPaintMode: (mode: TerrainPaintMode) => void;
  beginTerrainStroke: () => void;
  applyTerrainBrushAt: (anchorGx: number, anchorGy: number) => number;
  endTerrainStroke: () => void;

  placeObject: (
    assetId: string,
    position: WorldPosition,
    rotation: BuildingRotation,
    placementMode: PlacementMode
  ) => WorldObject | null;

  moveObject: (
    objectId: string,
    position: WorldPosition,
    rotation: BuildingRotation,
    placementMode: PlacementMode
  ) => boolean;

  rotateSelectedObject: () => boolean;
  deleteObject: (objectId: string) => boolean;

  undo: () => void;
  redo: () => void;
  resetStoreForTesting: () => void;
}

function createId(prefix = 'obj'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function cloneChunks(chunks: Record<string, WorldChunk>): Record<string, WorldChunk> {
  const cloned: Record<string, WorldChunk> = {};
  for (const [key, chunk] of Object.entries(chunks)) {
    cloned[key] = {
      ...chunk,
      tiles: [...chunk.tiles],
    };
  }
  return cloned;
}

function createSnapshot(world: WorldData): HistorySnapshot {
  return {
    objects: world.objects.map((o) => ({ ...o, position: { ...o.position } })),
    chunks: cloneChunks(world.chunks),
  };
}

function pushSnapshot(
  past: HistorySnapshot[],
  snapshot: HistorySnapshot
): HistorySnapshot[] {
  const next = [...past, snapshot];
  if (next.length > MAX_HISTORY) {
    return next.slice(next.length - MAX_HISTORY);
  }
  return next;
}

const nextRotationMap: Record<BuildingRotation, BuildingRotation> = {
  0: 90,
  90: 180,
  180: 270,
  270: 0,
};

export const useEditorStore = create<EditorState>((set, get) => ({
  world: createInitialWorld('My First Village'),
  worldRevision: 0,
  worldLoadToken: 0,
  activeTool: 'select',
  selectedCategory: 'residential',
  selectedAssetId: 'house_001',
  selectedObjectId: null,
  movingObjectId: null,
  placementMode: 'grid',
  gridSnapping: true,
  previewRotation: 0,
  alwaysShowGrid: false,
  assetPanelOpen: true,
  searchQuery: '',
  zoom: 1,
  settingsOpen: false,
  worldManagerOpen: false,
  lastError: null,

  saveStatus: 'idle',
  lastSavedAt: null,
  saveError: null,
  recoveryMessage: null,
  storageAvailable: true,
  savedWorlds: [],
  isHydratingWorld: false,

  selectedTerrain: 'dirt',
  terrainBrushSize: 1,
  terrainPaintMode: 'paint',
  pendingTerrainStroke: null,

  historyPast: [],
  historyFuture: [],
  cameraActions: null,

  registerCameraActions: (actions) => set({ cameraActions: actions }),

  setActiveTool: (tool) => {
    const state = get();
    if (state.pendingTerrainStroke) {
      state.endTerrainStroke();
    }
    set((curr) => ({
      activeTool: tool,
      movingObjectId: null,
      selectedObjectId: tool === 'select' ? curr.selectedObjectId : null,
      lastError: null,
    }));
  },

  setSelectedCategory: (category) => set({ selectedCategory: category }),

  selectAsset: (assetId) =>
    set({
      selectedAssetId: assetId,
      activeTool: assetId ? 'build' : 'select',
      selectedObjectId: null,
      movingObjectId: null,
      previewRotation: 0,
      lastError: null,
    }),

  selectObject: (objectId) =>
    set({
      selectedObjectId: objectId,
      movingObjectId: null,
      lastError: null,
    }),

  startMovingObject: (objectId) =>
    set((state) => {
      if (!objectId) {
        return { movingObjectId: null };
      }
      const existing = state.world.objects.find((o) => o.id === objectId);
      if (!existing) return {};
      return {
        activeTool: 'select',
        selectedObjectId: objectId,
        movingObjectId: objectId,
        previewRotation: existing.rotation,
        lastError: null,
      };
    }),

  setPlacementMode: (mode) =>
    set({
      placementMode: mode,
      gridSnapping: mode === 'grid',
    }),

  toggleGridSnapping: () =>
    set((state) => {
      const nextSnapping = !state.gridSnapping;
      return {
        gridSnapping: nextSnapping,
        placementMode: nextSnapping ? 'grid' : 'free',
      };
    }),

  rotatePreview: () =>
    set((state) => ({
      previewRotation: nextRotationMap[state.previewRotation],
    })),

  setAlwaysShowGrid: (show) => set({ alwaysShowGrid: show }),
  setAssetPanelOpen: (open) => set({ assetPanelOpen: open }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  setZoom: (zoom) => set({ zoom }),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setWorldManagerOpen: (open) => set({ worldManagerOpen: open }),

  setWorldName: (name) =>
    set((state) => {
      const trimmed = name.trim() || 'My First Village';
      if (trimmed === state.world.name) return {};
      return {
        world: { ...state.world, name: trimmed },
        worldRevision: state.worldRevision + 1,
      };
    }),

  clearError: () => set({ lastError: null }),
  clearRecoveryMessage: () => set({ recoveryMessage: null }),

  setPersistenceMeta: (meta) => set(meta),

  hydrateWorld: (world, options) =>
    set((state) => ({
      world,
      worldLoadToken: state.worldLoadToken + 1,
      selectedObjectId: null,
      movingObjectId: null,
      pendingTerrainStroke: null,
      historyPast: [],
      historyFuture: [],
      lastError: null,
      recoveryMessage: options?.recoveryMessage ?? null,
      ...(options?.markSavedAt !== undefined
        ? {
            saveStatus: 'saved' as const,
            lastSavedAt: options.markSavedAt,
            saveError: null,
          }
        : {}),
    })),

  setSelectedTerrain: (terrain) =>
    set({
      selectedTerrain: terrain,
      terrainPaintMode: 'paint',
      lastError: null,
    }),

  setTerrainBrushSize: (size) => set({ terrainBrushSize: size }),

  setTerrainPaintMode: (mode) => set({ terrainPaintMode: mode }),

  beginTerrainStroke: () => {
    const state = get();
    set({
      pendingTerrainStroke: {
        snapshot: createSnapshot(state.world),
        changed: false,
      },
    });
  },

  applyTerrainBrushAt: (anchorGx, anchorGy) => {
    const state = get();
    const targetTerrain: TerrainType =
      state.terrainPaintMode === 'erase' ? 'grass' : state.selectedTerrain;

    const result = paintTerrainBrush(
      state.world,
      anchorGx,
      anchorGy,
      state.terrainBrushSize,
      targetTerrain
    );

    if (result.changedCount === 0) {
      return 0;
    }

    if (state.pendingTerrainStroke) {
      set({
        world: result.world,
        pendingTerrainStroke: {
          ...state.pendingTerrainStroke,
          changed: true,
        },
        lastError: null,
      });
    } else {
      // Single-shot brush paint outside an explicit begin/end stroke commits immediately
      set({
        world: result.world,
        worldRevision: state.worldRevision + 1,
        historyPast: pushSnapshot(state.historyPast, createSnapshot(state.world)),
        historyFuture: [],
        lastError: null,
      });
    }

    return result.changedCount;
  },

  endTerrainStroke: () => {
    const state = get();
    const pending = state.pendingTerrainStroke;
    if (!pending) return;

    if (pending.changed) {
      set({
        pendingTerrainStroke: null,
        worldRevision: state.worldRevision + 1,
        historyPast: pushSnapshot(state.historyPast, pending.snapshot),
        historyFuture: [],
      });
    } else {
      set({ pendingTerrainStroke: null });
    }
  },

  placeObject: (assetId, position, rotation, placementMode) => {
    const state = get();
    const asset = getAssetById(assetId);
    const validation = validatePlacement(
      state.world,
      asset,
      position,
      rotation,
      placementMode,
      ASSET_MAP
    );

    if (!validation.valid) {
      set({
        lastError:
          validation.reason === 'out_of_bounds'
            ? 'Cannot place outside world boundaries.'
            : 'Tiles are already occupied.',
      });
      return null;
    }

    const newObject: WorldObject = {
      id: createId('obj'),
      assetId,
      position: { ...position },
      placementMode,
      rotation,
      createdAt: Date.now(),
    };

    const snapshot = createSnapshot(state.world);
    set({
      world: {
        ...state.world,
        objects: [...state.world.objects, newObject],
      },
      worldRevision: state.worldRevision + 1,
      historyPast: pushSnapshot(state.historyPast, snapshot),
      historyFuture: [],
      lastError: null,
    });

    return newObject;
  },

  moveObject: (objectId, position, rotation, placementMode) => {
    const state = get();
    const existing = state.world.objects.find((o) => o.id === objectId);
    if (!existing) return false;

    const asset = getAssetById(existing.assetId);
    const validation = validatePlacement(
      state.world,
      asset,
      position,
      rotation,
      placementMode,
      ASSET_MAP,
      objectId
    );

    if (!validation.valid) {
      set({
        lastError:
          validation.reason === 'out_of_bounds'
            ? 'Cannot move outside world boundaries.'
            : 'Target tiles are already occupied.',
      });
      return false;
    }

    const snapshot = createSnapshot(state.world);
    const nextObjects = state.world.objects.map((obj) =>
      obj.id === objectId
        ? {
            ...obj,
            position: { ...position },
            rotation,
            placementMode,
          }
        : obj
    );

    set({
      world: { ...state.world, objects: nextObjects },
      worldRevision: state.worldRevision + 1,
      movingObjectId: null,
      historyPast: pushSnapshot(state.historyPast, snapshot),
      historyFuture: [],
      lastError: null,
    });
    return true;
  },

  rotateSelectedObject: () => {
    const state = get();
    if (!state.selectedObjectId) return false;
    const existing = state.world.objects.find((o) => o.id === state.selectedObjectId);
    if (!existing) return false;

    const asset = getAssetById(existing.assetId);
    if (!asset?.rotatable) return false;

    const nextRotation = nextRotationMap[existing.rotation];
    const validation = validatePlacement(
      state.world,
      asset,
      existing.position,
      nextRotation,
      existing.placementMode,
      ASSET_MAP,
      existing.id
    );

    if (!validation.valid) {
      set({ lastError: 'Not enough space to rotate building here.' });
      return false;
    }

    const snapshot = createSnapshot(state.world);
    const nextObjects = state.world.objects.map((obj) =>
      obj.id === existing.id ? { ...obj, rotation: nextRotation } : obj
    );

    set({
      world: { ...state.world, objects: nextObjects },
      worldRevision: state.worldRevision + 1,
      previewRotation: nextRotation,
      historyPast: pushSnapshot(state.historyPast, snapshot),
      historyFuture: [],
      lastError: null,
    });
    return true;
  },

  deleteObject: (objectId) => {
    const state = get();
    const exists = state.world.objects.some((o) => o.id === objectId);
    if (!exists) return false;

    const snapshot = createSnapshot(state.world);
    const nextObjects = state.world.objects.filter((o) => o.id !== objectId);
    set({
      world: { ...state.world, objects: nextObjects },
      worldRevision: state.worldRevision + 1,
      selectedObjectId: state.selectedObjectId === objectId ? null : state.selectedObjectId,
      movingObjectId: state.movingObjectId === objectId ? null : state.movingObjectId,
      historyPast: pushSnapshot(state.historyPast, snapshot),
      historyFuture: [],
      lastError: null,
    });
    return true;
  },

  undo: () =>
    set((state) => {
      if (state.historyPast.length === 0) return {};
      const previous = state.historyPast[state.historyPast.length - 1]!;
      const nextPast = state.historyPast.slice(0, -1);
      const nextFuture = [createSnapshot(state.world), ...state.historyFuture];
      const stillHasSelected = previous.objects.some((o) => o.id === state.selectedObjectId);

      // Bump revision on chunks whose tiles changed so renderer repaints only affected chunks
      const restoredChunks: Record<string, WorldChunk> = {};
      for (const [key, prevChunk] of Object.entries(previous.chunks)) {
        const currentChunk = state.world.chunks[key];
        const changed = currentChunk !== prevChunk && currentChunk?.tiles !== prevChunk.tiles;
        restoredChunks[key] = changed
          ? { ...prevChunk, revision: (currentChunk?.revision ?? prevChunk.revision) + 1 }
          : prevChunk;
      }

      return {
        world: {
          ...state.world,
          objects: previous.objects,
          chunks: restoredChunks,
        },
        worldRevision: state.worldRevision + 1,
        pendingTerrainStroke: null,
        historyPast: nextPast,
        historyFuture: nextFuture,
        selectedObjectId: stillHasSelected ? state.selectedObjectId : null,
        movingObjectId: null,
        lastError: null,
      };
    }),

  redo: () =>
    set((state) => {
      if (state.historyFuture.length === 0) return {};
      const next = state.historyFuture[0]!;
      const nextFuture = state.historyFuture.slice(1);
      const nextPast = pushSnapshot(state.historyPast, createSnapshot(state.world));
      const stillHasSelected = next.objects.some((o) => o.id === state.selectedObjectId);

      const restoredChunks: Record<string, WorldChunk> = {};
      for (const [key, nextChunk] of Object.entries(next.chunks)) {
        const currentChunk = state.world.chunks[key];
        const changed = currentChunk !== nextChunk && currentChunk?.tiles !== nextChunk.tiles;
        restoredChunks[key] = changed
          ? { ...nextChunk, revision: (currentChunk?.revision ?? nextChunk.revision) + 1 }
          : nextChunk;
      }

      return {
        world: {
          ...state.world,
          objects: next.objects,
          chunks: restoredChunks,
        },
        worldRevision: state.worldRevision + 1,
        pendingTerrainStroke: null,
        historyPast: nextPast,
        historyFuture: nextFuture,
        selectedObjectId: stillHasSelected ? state.selectedObjectId : null,
        movingObjectId: null,
        lastError: null,
      };
    }),

  resetStoreForTesting: () =>
    set({
      world: createInitialWorld('My First Village'),
      worldRevision: 0,
      worldLoadToken: 0,
      activeTool: 'select',
      selectedCategory: 'residential',
      selectedAssetId: 'house_001',
      selectedObjectId: null,
      movingObjectId: null,
      placementMode: 'grid',
      gridSnapping: true,
      previewRotation: 0,
      alwaysShowGrid: false,
      assetPanelOpen: true,
      searchQuery: '',
      zoom: 1,
      settingsOpen: false,
      worldManagerOpen: false,
      lastError: null,
      saveStatus: 'idle',
      lastSavedAt: null,
      saveError: null,
      recoveryMessage: null,
      storageAvailable: true,
      savedWorlds: [],
      isHydratingWorld: false,
      selectedTerrain: 'dirt',
      terrainBrushSize: 1,
      terrainPaintMode: 'paint',
      pendingTerrainStroke: null,
      historyPast: [],
      historyFuture: [],
    }),
}));
