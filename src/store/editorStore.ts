import { create } from 'zustand';
import { ASSET_MAP, getAssetById } from '../data/assetCatalog';
import {
  createInitialWorld,
  validatePlacement,
} from '../engine/worldModel';
import type {
  AssetCategory,
  BuildingRotation,
  EditorTool,
  PlacementMode,
  WorldData,
  WorldObject,
  WorldPosition,
} from '../types/world';

const MAX_HISTORY = 50;

export interface EditorState {
  world: WorldData;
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
  lastError: string | null;

  historyPast: WorldObject[][];
  historyFuture: WorldObject[][];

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
  setWorldName: (name: string) => void;
  clearError: () => void;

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

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `obj_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `obj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function pushHistory(
  past: WorldObject[][],
  currentObjects: WorldObject[]
): WorldObject[][] {
  const next = [...past, currentObjects.map((o) => ({ ...o, position: { ...o.position } }))];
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
  lastError: null,
  historyPast: [],
  historyFuture: [],
  cameraActions: null,

  registerCameraActions: (actions) => set({ cameraActions: actions }),

  setActiveTool: (tool) =>
    set((state) => ({
      activeTool: tool,
      movingObjectId: null,
      selectedObjectId: tool === 'select' ? state.selectedObjectId : null,
      lastError: null,
    })),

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
  setWorldName: (name) =>
    set((state) => ({
      world: { ...state.world, name: name.trim() || 'My First Village' },
    })),
  clearError: () => set({ lastError: null }),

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
      id: createId(),
      assetId,
      position: { ...position },
      placementMode,
      rotation,
      createdAt: Date.now(),
    };

    set({
      world: {
        ...state.world,
        objects: [...state.world.objects, newObject],
      },
      historyPast: pushHistory(state.historyPast, state.world.objects),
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
      movingObjectId: null,
      historyPast: pushHistory(state.historyPast, state.world.objects),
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

    const nextObjects = state.world.objects.map((obj) =>
      obj.id === existing.id ? { ...obj, rotation: nextRotation } : obj
    );

    set({
      world: { ...state.world, objects: nextObjects },
      previewRotation: nextRotation,
      historyPast: pushHistory(state.historyPast, state.world.objects),
      historyFuture: [],
      lastError: null,
    });
    return true;
  },

  deleteObject: (objectId) => {
    const state = get();
    const exists = state.world.objects.some((o) => o.id === objectId);
    if (!exists) return false;

    const nextObjects = state.world.objects.filter((o) => o.id !== objectId);
    set({
      world: { ...state.world, objects: nextObjects },
      selectedObjectId: state.selectedObjectId === objectId ? null : state.selectedObjectId,
      movingObjectId: state.movingObjectId === objectId ? null : state.movingObjectId,
      historyPast: pushHistory(state.historyPast, state.world.objects),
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
      const nextFuture = [
        state.world.objects.map((o) => ({ ...o, position: { ...o.position } })),
        ...state.historyFuture,
      ];
      const stillHasSelected = previous.some((o) => o.id === state.selectedObjectId);
      return {
        world: { ...state.world, objects: previous },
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
      const nextPast = pushHistory(state.historyPast, state.world.objects);
      const stillHasSelected = next.some((o) => o.id === state.selectedObjectId);
      return {
        world: { ...state.world, objects: next },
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
      lastError: null,
      historyPast: [],
      historyFuture: [],
    }),
}));
