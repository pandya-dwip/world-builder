import { create } from 'zustand';
import { ASSET_MAP, getAssetById } from '../data/assetCatalog';
import {
  cloneEnvironmentSettings,
  DEFAULT_ENVIRONMENT_SETTINGS,
  stepEnvironmentClock,
} from '../engine/environmentSystem';
import {
  DEFAULT_NATURE_BRUSH_CONFIG,
  findObjectsInBrushRadius,
  generateNatureBrushObjects,
} from '../engine/natureBrush';
import {
  computeWorldSeed,
  DEFAULT_VARIATION_SETTINGS,
} from '../engine/terrainSystem';
import {
  createInitialWorld,
  findObjectsInGridRect,
  paintTerrainBrush,
  validatePlacement,
} from '../engine/worldModel';
import { getNextOrientationVariantId } from '../engine/roadSystem';
import type { SavedWorldSummary } from '../persistence/indexedDbStorage';
import type {
  AssetCategory,
  AssetLibraryViewMode,
  AssetSubcategory,
  AssetTypeFilter,
  BuildingRotation,
  EditorTool,
  EnvironmentEffectsConfig,
  EnvironmentSettings,
  GridPoint,
  GrassVariantId,
  NatureBrushConfig,
  PlacementMode,
  RightInspectorTab,
  StoneStepVariantId,
  TerrainBrushCategory,
  TerrainBrushSize,
  TerrainPaintMode,
  TerrainType,
  ThumbnailDensity,
  VariationMode,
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

interface PendingNatureStroke {
  snapshot: HistorySnapshot;
  changed: boolean;
  step: number;
}

export interface EditorState {
  world: WorldData;
  worldRevision: number;
  worldLoadToken: number;
  activeTool: EditorTool;
  selectedCategory: AssetCategory;
  assetTypeFilter: AssetTypeFilter;
  assetSubcategoryFilter: AssetSubcategory | 'all';
  selectedAssetId: string | null;
  selectedObjectId: string | null;
  movingObjectId: string | null;
  placementMode: PlacementMode;
  gridSnapping: boolean;
  previewRotation: BuildingRotation;
  previewFlipX: boolean;
  previewScale: number;
  alwaysShowGrid: boolean;
  assetPanelOpen: boolean;
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
  rightInspectorTab: RightInspectorTab;
  assetSheetHeight: number;
  rightPanelWidth: number;
  thumbnailDensity: ThumbnailDensity;
  assetLibraryViewMode: AssetLibraryViewMode;
  favoriteAssetIds: string[];
  recentAssetIds: string[];
  searchQuery: string;
  zoom: number;
  settingsOpen: boolean;
  worldManagerOpen: boolean;
  lastError: string | null;

  // Persistence UI state (Milestone 02B)
  saveStatus: SaveStatus;
  hasUnsavedChanges: boolean;
  lastSavedAt: number | null;
  saveError: string | null;
  recoveryMessage: string | null;
  storageAvailable: boolean;
  savedWorlds: SavedWorldSummary[];
  isHydratingWorld: boolean;

  // Terrain tool state (Milestone 02A + Grass/Stone-Steps Enhancement)
  selectedTerrain: TerrainType;
  terrainBrushCategory: TerrainBrushCategory;
  terrainBrushSize: TerrainBrushSize;
  terrainPaintMode: TerrainPaintMode;
  grassVariationMode: VariationMode;
  selectedGrassVariant: GrassVariantId;
  stoneStepVariationMode: VariationMode;
  selectedStoneStepVariant: StoneStepVariantId;
  pendingTerrainStroke: PendingTerrainStroke | null;

  // Nature brush state (Milestone 02C)
  natureBrush: NatureBrushConfig;
  pendingNatureStroke: PendingNatureStroke | null;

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
  setAssetTypeFilter: (filter: AssetTypeFilter) => void;
  setAssetSubcategoryFilter: (subcategory: AssetSubcategory | 'all') => void;
  selectAsset: (assetId: string | null) => void;
  selectObject: (objectId: string | null) => void;
  startMovingObject: (objectId: string | null) => void;
  setPlacementMode: (mode: PlacementMode) => void;
  toggleGridSnapping: () => void;
  rotatePreview: () => void;
  togglePreviewFlip: () => void;
  setAlwaysShowGrid: (show: boolean) => void;
  setAssetPanelOpen: (open: boolean) => void;
  setLeftPanelOpen: (open: boolean) => void;
  setRightPanelOpen: (open: boolean) => void;
  setRightInspectorTab: (tab: RightInspectorTab) => void;
  setAssetSheetHeight: (height: number) => void;
  setRightPanelWidth: (width: number) => void;
  resetPanelLayout: () => void;
  setThumbnailDensity: (density: ThumbnailDensity) => void;
  setAssetLibraryViewMode: (mode: AssetLibraryViewMode) => void;
  toggleFavoriteAsset: (assetId: string) => void;
  setFavoriteAssetIds: (ids: string[]) => void;
  setRecentAssetIds: (ids: string[]) => void;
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
    | 'hasUnsavedChanges'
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

  // Terrain actions (Milestone 02A + Grass/Stone-Steps Enhancement)
  setSelectedTerrain: (terrain: TerrainType) => void;
  setTerrainBrushCategory: (category: TerrainBrushCategory) => void;
  setTerrainBrushSize: (size: TerrainBrushSize) => void;
  setTerrainPaintMode: (mode: TerrainPaintMode) => void;
  setGrassVariationMode: (mode: VariationMode) => void;
  setSelectedGrassVariant: (variant: GrassVariantId, switchToManual?: boolean) => void;
  setStoneStepVariationMode: (mode: VariationMode) => void;
  setSelectedStoneStepVariant: (variant: StoneStepVariantId, switchToManual?: boolean) => void;
  beginTerrainStroke: () => void;
  applyTerrainBrushAt: (anchorGx: number, anchorGy: number) => number;
  endTerrainStroke: () => void;

  placeObject: (
    assetId: string,
    position: WorldPosition,
    rotation: BuildingRotation,
    placementMode: PlacementMode,
    options?: { flipX?: boolean; scale?: number }
  ) => WorldObject | null;

  moveObject: (
    objectId: string,
    position: WorldPosition,
    rotation: BuildingRotation,
    placementMode: PlacementMode,
    options?: { flipX?: boolean }
  ) => boolean;

  rotateSelectedObject: () => boolean;
  flipSelectedObject: () => boolean;
  toggleObjectLock: (objectId: string) => boolean;
  setObjectScale: (objectId: string, scale: number) => boolean;
  duplicateSelectedObject: () => boolean;
  deleteObject: (objectId: string) => boolean;
  /** Deletes every unlocked object overlapping the grid rectangle between two corner cells, as one undo step. */
  deleteObjectsInGridRect: (a: GridPoint, b: GridPoint) => number;

  // Nature brush actions (Milestone 02C)
  setNatureBrushConfig: (partial: Partial<NatureBrushConfig>) => void;
  beginNatureStroke: () => void;
  applyNatureBrushAt: (centerGx: number, centerGy: number) => number;
  endNatureStroke: () => void;

  // Environment actions (Milestone 05)
  updateEnvironment: (partial: Partial<EnvironmentSettings>) => void;
  updateEnvironmentEffects: (partial: Partial<EnvironmentEffectsConfig>) => void;
  setEnvironmentTime: (minutes: number, switchToManual?: boolean) => void;
  clearWeather: () => void;
  advanceEnvironmentClock: (deltaSeconds: number) => void;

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
  assetTypeFilter: 'all',
  assetSubcategoryFilter: 'all',
  selectedAssetId: 'house_001',
  selectedObjectId: null,
  movingObjectId: null,
  placementMode: 'grid',
  gridSnapping: true,
  previewRotation: 0,
  previewFlipX: false,
  previewScale: 1,
  alwaysShowGrid: false,
  assetPanelOpen: true,
  leftPanelOpen: true,
  rightPanelOpen: true,
  rightInspectorTab: 'inspector',
  assetSheetHeight: 320,
  rightPanelWidth: 300,
  thumbnailDensity: 'comfortable',
  assetLibraryViewMode: 'all',
  favoriteAssetIds: [],
  recentAssetIds: [],
  searchQuery: '',
  zoom: 1,
  settingsOpen: false,
  worldManagerOpen: false,
  lastError: null,

  saveStatus: 'idle',
  hasUnsavedChanges: false,
  lastSavedAt: null,
  saveError: null,
  recoveryMessage: null,
  storageAvailable: true,
  savedWorlds: [],
  isHydratingWorld: false,

  selectedTerrain: 'dirt',
  terrainBrushCategory: 'dirt',
  terrainBrushSize: 1,
  terrainPaintMode: 'paint',
  grassVariationMode: DEFAULT_VARIATION_SETTINGS.grassMode,
  selectedGrassVariant: DEFAULT_VARIATION_SETTINGS.grassVariant,
  stoneStepVariationMode: DEFAULT_VARIATION_SETTINGS.stoneStepMode,
  selectedStoneStepVariant: DEFAULT_VARIATION_SETTINGS.stoneStepVariant,
  pendingTerrainStroke: null,
  natureBrush: { ...DEFAULT_NATURE_BRUSH_CONFIG },
  pendingNatureStroke: null,

  historyPast: [],
  historyFuture: [],
  cameraActions: null,

  registerCameraActions: (actions) => set({ cameraActions: actions }),

  setActiveTool: (tool) => {
    const state = get();
    if (state.pendingTerrainStroke) {
      state.endTerrainStroke();
    }
    if (state.pendingNatureStroke) {
      state.endNatureStroke();
    }
    set((curr) => ({
      activeTool: tool,
      movingObjectId: null,
      selectedObjectId: tool === 'select' ? curr.selectedObjectId : null,
      lastError: null,
    }));
  },

  setSelectedCategory: (category) =>
    set({ selectedCategory: category, assetSubcategoryFilter: 'all' }),

  setAssetTypeFilter: (filter) => set({ assetTypeFilter: filter }),

  setAssetSubcategoryFilter: (subcategory) =>
    set({ assetSubcategoryFilter: subcategory }),

  selectAsset: (assetId) => {
    const asset = getAssetById(assetId);
    const defaultMode: PlacementMode = asset?.placement ?? 'grid';
    set((state) => ({
      selectedAssetId: assetId,
      activeTool: assetId ? 'build' : 'select',
      selectedObjectId: null,
      movingObjectId: null,
      previewRotation: asset?.defaultRotation ?? 0,
      previewFlipX: false,
      previewScale: 1,
      placementMode: defaultMode,
      gridSnapping: defaultMode === 'grid',
      recentAssetIds: asset
        ? [asset.id, ...state.recentAssetIds.filter((id) => id !== asset.id)].slice(0, 18)
        : state.recentAssetIds,
      lastError: null,
    }));
  },

  selectObject: (objectId) =>
    set((state) => ({
      selectedObjectId: objectId,
      movingObjectId: null,
      rightInspectorTab: objectId ? 'inspector' : state.rightInspectorTab,
      lastError: null,
    })),

  startMovingObject: (objectId) =>
    set((state) => {
      if (!objectId) {
        return { movingObjectId: null };
      }
      const existing = state.world.objects.find((o) => o.id === objectId);
      if (!existing) return {};
      if (existing.locked) {
        return { lastError: 'Object is locked. Unlock it in the Inspector to move.' };
      }
      return {
        activeTool: 'select',
        selectedObjectId: objectId,
        movingObjectId: objectId,
        previewRotation: existing.rotation,
        previewFlipX: Boolean(existing.flipX),
        previewScale: existing.scale ?? 1,
        placementMode: existing.placementMode,
        gridSnapping: existing.placementMode === 'grid',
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
    set((state) => {
      const activeAsset = state.movingObjectId
        ? getAssetById(
            state.world.objects.find((o) => o.id === state.movingObjectId)?.assetId
          )
        : getAssetById(state.selectedAssetId);

      // For modular road/marking/plate pieces, cycling orientationVariants swaps cleanly to the next oriented piece
      if (!state.movingObjectId && activeAsset?.orientationVariants && activeAsset.orientationVariants.length > 1) {
        const nextVariantId = getNextOrientationVariantId(activeAsset);
        if (nextVariantId && getAssetById(nextVariantId)) {
          return {
            selectedAssetId: nextVariantId,
            previewRotation: 0,
          };
        }
      }

      if (activeAsset && !activeAsset.rotatable) {
        return {};
      }
      return {
        previewRotation: nextRotationMap[state.previewRotation],
      };
    }),

  togglePreviewFlip: () =>
    set((state) => {
      const activeAsset = state.movingObjectId
        ? getAssetById(
            state.world.objects.find((o) => o.id === state.movingObjectId)?.assetId
          )
        : getAssetById(state.selectedAssetId);
      if (activeAsset && activeAsset.flippable === false) {
        return {};
      }
      return {
        previewFlipX: !state.previewFlipX,
      };
    }),

  setAlwaysShowGrid: (show) => set({ alwaysShowGrid: show }),
  setAssetPanelOpen: (open) => set({ assetPanelOpen: open, leftPanelOpen: open }),
  setLeftPanelOpen: (open) => set({ leftPanelOpen: open, assetPanelOpen: open }),
  setRightPanelOpen: (open) => set({ rightPanelOpen: open }),
  setRightInspectorTab: (tab) => set({ rightInspectorTab: tab, rightPanelOpen: true }),
  setAssetSheetHeight: (height) =>
    set({ assetSheetHeight: Math.max(200, Math.min(720, Math.round(height))) }),
  setRightPanelWidth: (width) =>
    set({ rightPanelWidth: Math.max(240, Math.min(440, Math.round(width))) }),
  resetPanelLayout: () =>
    set({
      leftPanelOpen: true,
      assetPanelOpen: true,
      rightPanelOpen: true,
      assetSheetHeight: 320,
      rightPanelWidth: 300,
    }),
  setThumbnailDensity: (density) => set({ thumbnailDensity: density }),
  setAssetLibraryViewMode: (mode) => set({ assetLibraryViewMode: mode }),
  toggleFavoriteAsset: (assetId) =>
    set((state) => {
      const exists = state.favoriteAssetIds.includes(assetId);
      return {
        favoriteAssetIds: exists
          ? state.favoriteAssetIds.filter((id) => id !== assetId)
          : [assetId, ...state.favoriteAssetIds],
      };
    }),
  setFavoriteAssetIds: (ids) => set({ favoriteAssetIds: ids }),
  setRecentAssetIds: (ids) => set({ recentAssetIds: ids }),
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
    set((state) => {
      const variation = world.variationSettings ?? DEFAULT_VARIATION_SETTINGS;
      const environment = cloneEnvironmentSettings(world.environment);
      const hydratedWorld: WorldData = {
        ...world,
        seed: world.seed ?? computeWorldSeed(world.id),
        variationSettings: { ...variation },
        environment,
      };
      return {
        world: hydratedWorld,
        worldLoadToken: state.worldLoadToken + 1,
        selectedObjectId: null,
        movingObjectId: null,
        pendingTerrainStroke: null,
        historyPast: [],
        historyFuture: [],
        lastError: null,
        grassVariationMode: variation.grassMode,
        selectedGrassVariant: variation.grassVariant,
        stoneStepVariationMode: variation.stoneStepMode,
        selectedStoneStepVariant: variation.stoneStepVariant,
        recoveryMessage: options?.recoveryMessage ?? null,
        ...(options?.markSavedAt !== undefined
          ? {
              saveStatus: 'saved' as const,
              lastSavedAt: options.markSavedAt,
              saveError: null,
            }
          : {}),
      };
    }),

  setSelectedTerrain: (terrain) =>
    set({
      selectedTerrain: terrain,
      terrainBrushCategory: terrain,
      terrainPaintMode: 'paint',
      lastError: null,
    }),

  setTerrainBrushCategory: (category) =>
    set({
      terrainBrushCategory: category,
      selectedTerrain: category === 'grass_steps' ? 'grass' : category,
      terrainPaintMode: 'paint',
      lastError: null,
    }),

  setTerrainBrushSize: (size) => set({ terrainBrushSize: size }),

  setTerrainPaintMode: (mode) => set({ terrainPaintMode: mode }),

  setGrassVariationMode: (mode) =>
    set((state) => ({
      grassVariationMode: mode,
      terrainBrushCategory:
        state.terrainBrushCategory === 'grass_steps' ? 'grass_steps' : 'grass',
      selectedTerrain: 'grass',
      terrainPaintMode: 'paint',
      world: {
        ...state.world,
        variationSettings: {
          ...(state.world.variationSettings ?? DEFAULT_VARIATION_SETTINGS),
          grassMode: mode,
        },
      },
      worldRevision: state.worldRevision + 1,
    })),

  setSelectedGrassVariant: (variant, switchToManual = true) =>
    set((state) => {
      const nextMode: VariationMode = switchToManual ? 'manual' : state.grassVariationMode;
      return {
        selectedGrassVariant: variant,
        grassVariationMode: nextMode,
        terrainBrushCategory:
          state.terrainBrushCategory === 'grass_steps' ? 'grass_steps' : 'grass',
        selectedTerrain: 'grass',
        terrainPaintMode: 'paint',
        world: {
          ...state.world,
          variationSettings: {
            ...(state.world.variationSettings ?? DEFAULT_VARIATION_SETTINGS),
            grassVariant: variant,
            grassMode: nextMode,
          },
        },
        worldRevision: state.worldRevision + 1,
      };
    }),

  setStoneStepVariationMode: (mode) =>
    set((state) => ({
      stoneStepVariationMode: mode,
      terrainBrushCategory: 'grass_steps',
      selectedTerrain: 'grass',
      terrainPaintMode: 'paint',
      world: {
        ...state.world,
        variationSettings: {
          ...(state.world.variationSettings ?? DEFAULT_VARIATION_SETTINGS),
          stoneStepMode: mode,
        },
      },
      worldRevision: state.worldRevision + 1,
    })),

  setSelectedStoneStepVariant: (variant, switchToManual = true) =>
    set((state) => {
      const nextMode: VariationMode = switchToManual ? 'manual' : state.stoneStepVariationMode;
      return {
        selectedStoneStepVariant: variant,
        stoneStepVariationMode: nextMode,
        terrainBrushCategory: 'grass_steps',
        selectedTerrain: 'grass',
        terrainPaintMode: 'paint',
        world: {
          ...state.world,
          variationSettings: {
            ...(state.world.variationSettings ?? DEFAULT_VARIATION_SETTINGS),
            stoneStepVariant: variant,
            stoneStepMode: nextMode,
          },
        },
        worldRevision: state.worldRevision + 1,
      };
    }),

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
    const isErase = state.terrainPaintMode === 'erase';
    const isStepsErase = isErase && state.terrainBrushCategory === 'grass_steps';

    const targetTerrain: TerrainType = isErase ? 'grass' : state.selectedTerrain;

    const result = paintTerrainBrush(
      state.world,
      anchorGx,
      anchorGy,
      state.terrainBrushSize,
      targetTerrain,
      isStepsErase
        ? { eraseStoneStepsOnly: true }
        : isErase
          ? { grassVariationMode: 'auto', restoreWorldGrass: true }
          : state.terrainBrushCategory === 'grass_steps'
            ? {
                paintStoneSteps: true,
                grassVariationMode: state.grassVariationMode,
                grassVariant: state.selectedGrassVariant,
                stoneStepMode: state.stoneStepVariationMode,
                stoneStepVariant: state.selectedStoneStepVariant,
              }
            : state.terrainBrushCategory === 'grass'
              ? {
                  grassVariationMode: state.grassVariationMode,
                  grassVariant: state.selectedGrassVariant,
                }
              : {}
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

  placeObject: (assetId, position, rotation, placementMode, options) => {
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

    const assetKind = asset?.assetType ?? 'individual';
    const newObject: WorldObject = {
      id: createId('obj'),
      assetId,
      assetType: assetKind,
      position: { ...position },
      placementMode,
      rotation,
      ...(options?.flipX ? { flipX: true } : {}),
      ...(options?.scale !== undefined && options.scale !== 1 ? { scale: options.scale } : {}),
      ...(assetKind === 'cluster' && asset ? { clusterId: asset.id } : {}),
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

  moveObject: (objectId, position, rotation, placementMode, options) => {
    const state = get();
    const existing = state.world.objects.find((o) => o.id === objectId);
    if (!existing) return false;
    if (existing.locked) {
      set({ movingObjectId: null, lastError: 'Object is locked. Unlock it in the Inspector to move.' });
      return false;
    }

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
            ...(options?.flipX !== undefined ? { flipX: options.flipX } : {}),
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
    if (existing.locked) {
      set({ lastError: 'Object is locked. Unlock it in the Inspector first.' });
      return false;
    }

    const asset = getAssetById(existing.assetId);
    if (!asset?.rotatable) return false;

    const nextVariantId = getNextOrientationVariantId(asset);
    const nextAsset = nextVariantId ? getAssetById(nextVariantId) : undefined;

    if (nextAsset) {
      const validation = validatePlacement(
        state.world,
        nextAsset,
        existing.position,
        0,
        existing.placementMode,
        ASSET_MAP,
        existing.id
      );

      if (!validation.valid) {
        set({ lastError: 'Not enough space to rotate road piece here.' });
        return false;
      }

      const snapshot = createSnapshot(state.world);
      const nextObjects = state.world.objects.map((obj) =>
        obj.id === existing.id ? { ...obj, assetId: nextAsset.id, rotation: 0 as BuildingRotation } : obj
      );

      set({
        world: { ...state.world, objects: nextObjects },
        worldRevision: state.worldRevision + 1,
        selectedAssetId: nextAsset.id,
        previewRotation: 0,
        historyPast: pushSnapshot(state.historyPast, snapshot),
        historyFuture: [],
        lastError: null,
      });
      return true;
    }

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
      set({ lastError: 'Not enough space to rotate object here.' });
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

  flipSelectedObject: () => {
    const state = get();
    if (!state.selectedObjectId) return false;
    const existing = state.world.objects.find((o) => o.id === state.selectedObjectId);
    if (!existing) return false;
    if (existing.locked) {
      set({ lastError: 'Object is locked. Unlock it in the Inspector first.' });
      return false;
    }

    const asset = getAssetById(existing.assetId);
    if (asset?.flippable === false) return false;

    const nextFlip = !existing.flipX;
    const snapshot = createSnapshot(state.world);
    const nextObjects = state.world.objects.map((obj) =>
      obj.id === existing.id ? { ...obj, flipX: nextFlip } : obj
    );

    set({
      world: { ...state.world, objects: nextObjects },
      worldRevision: state.worldRevision + 1,
      previewFlipX: nextFlip,
      historyPast: pushSnapshot(state.historyPast, snapshot),
      historyFuture: [],
      lastError: null,
    });
    return true;
  },

  toggleObjectLock: (objectId) => {
    const state = get();
    const existing = state.world.objects.find((o) => o.id === objectId);
    if (!existing) return false;

    const nextLocked = !existing.locked;
    const snapshot = createSnapshot(state.world);
    const nextObjects = state.world.objects.map((obj) =>
      obj.id === objectId
        ? nextLocked
          ? { ...obj, locked: true }
          : { ...obj, locked: undefined }
        : obj
    );

    set({
      world: { ...state.world, objects: nextObjects },
      worldRevision: state.worldRevision + 1,
      movingObjectId: nextLocked && state.movingObjectId === objectId ? null : state.movingObjectId,
      historyPast: pushSnapshot(state.historyPast, snapshot),
      historyFuture: [],
      lastError: null,
    });
    return true;
  },

  setObjectScale: (objectId, scale) => {
    const state = get();
    const existing = state.world.objects.find((o) => o.id === objectId);
    if (!existing) return false;
    if (existing.locked) {
      set({ lastError: 'Object is locked. Unlock it in the Inspector first.' });
      return false;
    }
    const clamped = Math.round(Math.max(0.5, Math.min(1.5, scale)) * 100) / 100;
    if ((existing.scale ?? 1) === clamped) return true;

    const snapshot = createSnapshot(state.world);
    const nextObjects = state.world.objects.map((obj) =>
      obj.id === objectId ? { ...obj, scale: clamped } : obj
    );

    set({
      world: { ...state.world, objects: nextObjects },
      worldRevision: state.worldRevision + 1,
      previewScale: clamped,
      historyPast: pushSnapshot(state.historyPast, snapshot),
      historyFuture: [],
      lastError: null,
    });
    return true;
  },

  duplicateSelectedObject: () => {
    const state = get();
    if (!state.selectedObjectId) return false;
    const existing = state.world.objects.find((o) => o.id === state.selectedObjectId);
    if (!existing) return false;

    const asset = getAssetById(existing.assetId);
    if (!asset) return false;

    set({
      selectedAssetId: existing.assetId,
      selectedCategory: asset.category,
      activeTool: 'build',
      selectedObjectId: null,
      movingObjectId: null,
      previewRotation: existing.rotation,
      previewFlipX: Boolean(existing.flipX),
      previewScale: existing.scale ?? 1,
      placementMode: existing.placementMode,
      gridSnapping: existing.placementMode === 'grid',
      lastError: null,
    });
    return true;
  },

  deleteObject: (objectId) => {
    const state = get();
    const existing = state.world.objects.find((o) => o.id === objectId);
    if (!existing) return false;
    if (existing.locked) {
      set({ lastError: 'Object is locked. Unlock it in the Inspector to delete.' });
      return false;
    }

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

  deleteObjectsInGridRect: (a, b) => {
    const state = get();
    const hits = findObjectsInGridRect(state.world, a, b);
    const ids = new Set(hits.filter((o) => !o.locked).map((o) => o.id));
    const lockedCount = hits.length - ids.size;
    if (ids.size === 0) {
      set({ lastError: lockedCount ? 'Locked objects were not deleted.' : null });
      return 0;
    }

    set({
      world: { ...state.world, objects: state.world.objects.filter((o) => !ids.has(o.id)) },
      worldRevision: state.worldRevision + 1,
      selectedObjectId: state.selectedObjectId && ids.has(state.selectedObjectId) ? null : state.selectedObjectId,
      movingObjectId: state.movingObjectId && ids.has(state.movingObjectId) ? null : state.movingObjectId,
      historyPast: pushSnapshot(state.historyPast, createSnapshot(state.world)),
      historyFuture: [],
      lastError: lockedCount ? `${lockedCount} locked object(s) were kept.` : null,
    });
    return ids.size;
  },

  setNatureBrushConfig: (partial) =>
    set((state) => ({
      natureBrush: { ...state.natureBrush, ...partial },
    })),

  beginNatureStroke: () => {
    const state = get();
    set({
      pendingNatureStroke: {
        snapshot: createSnapshot(state.world),
        changed: false,
        step: 0,
      },
    });
  },

  applyNatureBrushAt: (centerGx, centerGy) => {
    const state = get();
    const cfg = state.natureBrush;
    const strokeStep = state.pendingNatureStroke?.step ?? 0;

    if (cfg.mode === 'erase') {
      const toDelete = new Set(
        findObjectsInBrushRadius(
          state.world.objects,
          centerGx,
          centerGy,
          cfg.radius,
          ASSET_MAP
        )
      );
      if (toDelete.size === 0) return 0;

      const nextObjects = state.world.objects.filter((o) => !toDelete.has(o.id));
      const nextWorld = { ...state.world, objects: nextObjects };

      if (state.pendingNatureStroke) {
        set({
          world: nextWorld,
          pendingNatureStroke: {
            ...state.pendingNatureStroke,
            changed: true,
            step: strokeStep + 1,
          },
          lastError: null,
        });
      } else {
        set({
          world: nextWorld,
          worldRevision: state.worldRevision + 1,
          historyPast: pushSnapshot(state.historyPast, createSnapshot(state.world)),
          historyFuture: [],
          lastError: null,
        });
      }
      return toDelete.size;
    }

    const generated = generateNatureBrushObjects(
      state.world,
      centerGx,
      centerGy,
      cfg,
      { strokeStep, assetLookup: ASSET_MAP }
    );
    if (generated.length === 0) return 0;

    const nextWorld: WorldData = {
      ...state.world,
      objects: [...state.world.objects, ...generated],
    };

    if (state.pendingNatureStroke) {
      set({
        world: nextWorld,
        pendingNatureStroke: {
          ...state.pendingNatureStroke,
          changed: true,
          step: strokeStep + 1,
        },
        lastError: null,
      });
    } else {
      set({
        world: nextWorld,
        worldRevision: state.worldRevision + 1,
        historyPast: pushSnapshot(state.historyPast, createSnapshot(state.world)),
        historyFuture: [],
        lastError: null,
      });
    }

    return generated.length;
  },

  endNatureStroke: () => {
    const state = get();
    const pending = state.pendingNatureStroke;
    if (!pending) return;

    if (pending.changed) {
      set({
        pendingNatureStroke: null,
        worldRevision: state.worldRevision + 1,
        historyPast: pushSnapshot(state.historyPast, pending.snapshot),
        historyFuture: [],
      });
    } else {
      set({ pendingNatureStroke: null });
    }
  },

  updateEnvironment: (partial) =>
    set((state) => {
      const current = state.world.environment ?? DEFAULT_ENVIRONMENT_SETTINGS;
      const nextEnv = cloneEnvironmentSettings({
        ...current,
        ...partial,
        effects: partial.effects
          ? { ...current.effects, ...partial.effects }
          : current.effects,
      });
      return {
        world: { ...state.world, environment: nextEnv },
        worldRevision: state.worldRevision + 1,
      };
    }),

  updateEnvironmentEffects: (partial) =>
    set((state) => {
      const current = state.world.environment ?? DEFAULT_ENVIRONMENT_SETTINGS;
      const nextEnv = cloneEnvironmentSettings({
        ...current,
        effects: { ...current.effects, ...partial },
      });
      return {
        world: { ...state.world, environment: nextEnv },
        worldRevision: state.worldRevision + 1,
      };
    }),

  setEnvironmentTime: (minutes, switchToManual = false) =>
    set((state) => {
      const current = state.world.environment ?? DEFAULT_ENVIRONMENT_SETTINGS;
      const nextEnv = cloneEnvironmentSettings({
        ...current,
        currentTimeMinutes: minutes,
        ...(switchToManual ? { cycleMode: 'manual' as const } : {}),
      });
      return {
        world: { ...state.world, environment: nextEnv },
        worldRevision: state.worldRevision + 1,
      };
    }),

  clearWeather: () =>
    set((state) => {
      const current = state.world.environment ?? DEFAULT_ENVIRONMENT_SETTINGS;
      const nextEnv = cloneEnvironmentSettings({
        ...current,
        weatherType: 'sunny',
      });
      return {
        world: { ...state.world, environment: nextEnv },
        worldRevision: state.worldRevision + 1,
      };
    }),

  advanceEnvironmentClock: (deltaSeconds) =>
    set((state) => {
      const current = state.world.environment ?? DEFAULT_ENVIRONMENT_SETTINGS;
      const stepped = stepEnvironmentClock(current, deltaSeconds);
      if (stepped === current) return {};
      return {
        world: { ...state.world, environment: stepped },
      };
    }),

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
      assetTypeFilter: 'all',
      assetSubcategoryFilter: 'all',
      selectedAssetId: 'house_001',
      selectedObjectId: null,
      movingObjectId: null,
      placementMode: 'grid',
      gridSnapping: true,
      previewRotation: 0,
      previewFlipX: false,
      previewScale: 1,
      alwaysShowGrid: false,
      assetPanelOpen: true,
      leftPanelOpen: true,
      rightPanelOpen: true,
      rightInspectorTab: 'inspector',
      assetSheetHeight: 320,
      rightPanelWidth: 300,
      thumbnailDensity: 'comfortable',
      assetLibraryViewMode: 'all',
      favoriteAssetIds: [],
      recentAssetIds: [],
      searchQuery: '',
      zoom: 1,
      settingsOpen: false,
      worldManagerOpen: false,
      lastError: null,
      saveStatus: 'idle',
      hasUnsavedChanges: false,
      lastSavedAt: null,
      saveError: null,
      recoveryMessage: null,
      storageAvailable: true,
      savedWorlds: [],
      isHydratingWorld: false,
      selectedTerrain: 'dirt',
      terrainBrushCategory: 'dirt',
      terrainBrushSize: 1,
      terrainPaintMode: 'paint',
      grassVariationMode: DEFAULT_VARIATION_SETTINGS.grassMode,
      selectedGrassVariant: DEFAULT_VARIATION_SETTINGS.grassVariant,
      stoneStepVariationMode: DEFAULT_VARIATION_SETTINGS.stoneStepMode,
      selectedStoneStepVariant: DEFAULT_VARIATION_SETTINGS.stoneStepVariant,
      pendingTerrainStroke: null,
      natureBrush: { ...DEFAULT_NATURE_BRUSH_CONFIG },
      pendingNatureStroke: null,
      historyPast: [],
      historyFuture: [],
    }),
}));
