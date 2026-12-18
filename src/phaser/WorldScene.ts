import Phaser from 'phaser';
import {
  ASSET_CATALOG,
  ASSET_MAP,
  getAssetById,
  LEGACY_FALLBACK_CATALOG,
  NATURE_BRUSH_PALETTES,
} from '../data/assetCatalog';
import {
  GRASS_VARIANTS,
  grassTextureKey,
  STONE_STEP_VARIANTS,
  stoneStepTextureKey,
  STONE_TERRAIN_ASSETS,
} from '../data/terrainCatalog';
import { computeDepthOrder } from '../engine/depthSort';
import {
  fractionalGridToFreePosition,
  getAssetAnchorWorld,
  getFootprintDiamondCorners,
  getRotatedFootprint,
  getWorldCenterPixel,
  getWorldPixelBounds,
  gridToWorld,
  worldToFractionalGrid,
  worldToGrid,
} from '../engine/isoMath';
import {
  applyCrispAssetTextureFilter,
  ensureWalkingAnimation,
  parseVariantTextureKey,
  queueAssetTextureLoad,
} from './assetLoader';
import {
  evaluateRoadPlacementConnections,
  getDirectionTextureKey,
} from '../engine/roadSystem';
import {
  findObjectAtGridPoint,
  findObjectsInGridRect,
  getWorldTileDimensions,
  isTileInWorld,
  validatePlacement,
} from '../engine/worldModel';
import {
  getBrushAnchorFromWorld,
  getBrushCells,
  TERRAIN_DEFINITIONS,
} from '../engine/terrainSystem';
import { useEditorStore } from '../store/editorStore';
import type {
  AssetDefinition,
  BuildingRotation,
  GridPoint,
  PlacementMode,
  WorldObject,
  WorldPosition,
} from '../types/world';
import { DEFAULT_ENVIRONMENT_SETTINGS } from '../engine/environmentSystem';
import { ChunkedTerrainRenderer } from './TerrainRenderer';
import { LivingWorldController } from './LivingWorldController';

const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.12;
const CAMERA_BOUNDS_PADDING = 360;

const DEPTH_TERRAIN_SKIRT = -10;
const DEPTH_TERRAIN = 0;
const DEPTH_GROUND_TILES_BASE = 10;
const DEPTH_GROUND_WEATHER_BASE = 1200;
const DEPTH_GROUND_OVERLAYS_BASE = 2500;
const DEPTH_GROUND_DECALS_BASE = 3800;
const DEPTH_GRID_OVERLAY = 5000;
const DEPTH_HIGHLIGHT = 5010;
const DEPTH_OBJECTS_BASE = 6000;
const DEPTH_PREVIEW = 100000;
const DEPTH_SELECTION = 100100;

interface RenderedObjectEntry {
  sprite: Phaser.GameObjects.Sprite;
  signature: string;
}

export class WorldScene extends Phaser.Scene {
  private terrainRenderer: ChunkedTerrainRenderer | null = null;
  private livingWorld: LivingWorldController | null = null;
  private skirtGraphics: Phaser.GameObjects.Graphics | null = null;
  private gridGraphics: Phaser.GameObjects.Graphics | null = null;
  private highlightGraphics: Phaser.GameObjects.Graphics | null = null;
  private selectionGraphics: Phaser.GameObjects.Graphics | null = null;
  private previewSprite: Phaser.GameObjects.Sprite | null = null;
  private previewMarkingSprite: Phaser.GameObjects.Image | null = null;

  private objectSprites = new Map<string, RenderedObjectEntry>();
  private roadMarkingSprites = new Map<string, Phaser.GameObjects.Image>();
  private roadWeatherSprites = new Map<string, Phaser.GameObjects.Image>();
  private depthOrder = new Map<string, number>();

  private unsubscribeStore: (() => void) | null = null;
  private spaceKey: Phaser.Input.Keyboard.Key | null = null;
  private keydownHandler: ((e: KeyboardEvent) => void) | null = null;

  // Pointer & interaction tracking
  private isPanning = false;
  private panLastX = 0;
  private panLastY = 0;
  private rightClickDownPos: { x: number; y: number } | null = null;
  private dragMoveCandidate: { id: string; x: number; y: number } | null = null;

  private hoveredWorldPoint: { x: number; y: number } | null = null;
  private hoveredObjectId: string | null = null;
  /** Bulk-erase drag rectangle, as start/end grid cells. */
  private bulkEraseRect: { start: GridPoint; end: GridPoint } | null = null;
  private lastAnimatedObjectId: string | null = null;
  private isPaintingTerrain = false;
  private lastTerrainAnchorKey: string | null = null;
  private isPaintingNature = false;
  private lastNatureAnchorKey: string | null = null;
  private failedAssetKeys = new Set<string>();
  private queuedLoadKeys = new Set<string>();
  private sceneInitialized = false;
  private fileCompleteHandler: ((key: string) => void) | null = null;
  private fileErrorHandler: ((file: { key?: string }) => void) | null = null;
  private lastViewportWidth = 0;
  private lastViewportHeight = 0;
  private clockSyncAccumulatorSec = 0;

  constructor() {
    super({ key: 'WorldScene' });
  }

  preload(): void {
    this.fileErrorHandler = (file: { key?: string }) => {
      if (file?.key) {
        this.queuedLoadKeys.delete(file.key);
        this.failedAssetKeys.add(file.key);
        if (this.sceneInitialized) {
          this.handleTextureReady(file.key);
        }
      }
    };
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, this.fileErrorHandler);

    this.fileCompleteHandler = (key: string) => {
      this.queuedLoadKeys.delete(key);
      applyCrispAssetTextureFilter(this, key);
      if (this.sceneInitialized) {
        this.handleTextureReady(key);
      }
    };
    this.load.on(Phaser.Loader.Events.FILE_COMPLETE, this.fileCompleteHandler);

    const state = useEditorStore.getState();
    const startupNeededIds = new Set<string>();
    for (const obj of state.world.objects) {
      const resolved = getAssetById(obj.assetId);
      if (resolved) {
        startupNeededIds.add(resolved.id);
        const dirKey = getDirectionTextureKey(resolved, obj.rotation);
        if (dirKey !== resolved.id) {
          queueAssetTextureLoad(this, resolved, dirKey);
        }
        if (resolved.markingsOverlay) {
          queueAssetTextureLoad(this, resolved, `${resolved.id}__markings`);
        }
      }
    }
    if (state.selectedAssetId) {
      const selected = getAssetById(state.selectedAssetId);
      if (selected) startupNeededIds.add(selected.id);
    }
    // Preload lightweight starter SVGs + any assets present in the loaded initial world
    for (const asset of ASSET_CATALOG) {
      const isStarter =
        asset.category === 'nature' ||
        asset.id.startsWith('house_00') ||
        startupNeededIds.has(asset.id);
      if (isStarter) {
        queueAssetTextureLoad(this, asset);
      }
    }

    for (const legacyAsset of LEGACY_FALLBACK_CATALOG) {
      queueAssetTextureLoad(this, legacyAsset);
    }

    for (const grass of GRASS_VARIANTS) {
      const key = grassTextureKey(grass.id);
      if (!this.textures.exists(key)) {
        this.load.svg(key, grass.image, { width: 64, height: 32 });
      }
    }

    for (const step of STONE_STEP_VARIANTS) {
      const key = stoneStepTextureKey(step.id);
      if (!this.textures.exists(key)) {
        this.load.svg(key, step.image, { width: 64, height: 32 });
      }
    }

    for (const stone of STONE_TERRAIN_ASSETS) {
      const key = `terrain_${stone.id}`;
      if (!this.textures.exists(key)) {
        this.load.svg(key, stone.image, { width: 64, height: 32 });
      }
    }
  }

  create(): void {
    const state = useEditorStore.getState();

    this.ensureFallbackTexture();
    this.input.mouse?.disableContextMenu();

    // 1. World skirt & terrain chunks
    this.skirtGraphics = this.add.graphics().setDepth(DEPTH_TERRAIN_SKIRT);
    this.drawWorldSkirt(state.world.config);

    this.terrainRenderer = new ChunkedTerrainRenderer(this, DEPTH_TERRAIN);
    this.terrainRenderer.syncWorld(state.world);

    // 2. Overlay graphics layers
    this.gridGraphics = this.add.graphics().setDepth(DEPTH_GRID_OVERLAY);
    this.highlightGraphics = this.add.graphics().setDepth(DEPTH_HIGHLIGHT);
    this.selectionGraphics = this.add.graphics().setDepth(DEPTH_SELECTION);

    // 3. Placement preview sprite & optional road markings overlay preview
    this.previewSprite = this.add
      .sprite(0, 0, ASSET_CATALOG[0]?.id ?? 'house_001')
      .setDepth(DEPTH_PREVIEW)
      .setVisible(false);
    this.previewMarkingSprite = this.add
      .image(0, 0, ASSET_CATALOG[0]?.id ?? 'house_001')
      .setDepth(DEPTH_PREVIEW + 1)
      .setVisible(false);

    // 4. Camera bounds and initial framing & Living World layer
    this.configureCamera(state.world.config);
    this.livingWorld = new LivingWorldController(this);

    // 5. Initial object sync
    this.sceneInitialized = true;
    this.syncObjects(state.world.objects);
    this.refreshOverlays();

    // 6. Input handlers
    this.setupPointerInput();
    this.setupKeyboardInput();

    // 7. Store subscription (only react to relevant changes, never recreate sprites unnecessarily)
    let prevObjects = state.world.objects;
    let prevChunks = state.world.chunks;
    let prevLoadToken = state.worldLoadToken;
    let prevSelectedId = state.selectedObjectId;
    let prevMovingId = state.movingObjectId;
    let prevTool = state.activeTool;
    let prevAssetId = state.selectedAssetId;
    let prevPlacementMode = state.placementMode;
    let prevRotation = state.previewRotation;
    let prevFlipX = state.previewFlipX;
    let prevScale = state.previewScale;
    let prevAlwaysShowGrid = state.alwaysShowGrid;
    let prevTerrain = state.selectedTerrain;
    let prevTerrainCategory = state.terrainBrushCategory;
    let prevBrushSize = state.terrainBrushSize;
    let prevTerrainMode = state.terrainPaintMode;
    let prevGrassVariant = state.selectedGrassVariant;
    let prevGrassMode = state.grassVariationMode;
    let prevStepVariant = state.selectedStoneStepVariant;
    let prevStepMode = state.stoneStepVariationMode;
    let prevNatureBrush = state.natureBrush;

    let prevWeatherType = state.world.environment?.weatherType ?? 'sunny';
    let prevWeatherIntensity = state.world.environment?.weatherIntensity ?? 0;

    this.unsubscribeStore = useEditorStore.subscribe((next) => {
      if (next.worldLoadToken !== prevLoadToken) {
        prevLoadToken = next.worldLoadToken;
        prevChunks = next.world.chunks;
        prevObjects = next.world.objects;
        prevWeatherType = next.world.environment?.weatherType ?? 'sunny';
        prevWeatherIntensity = next.world.environment?.weatherIntensity ?? 0;
        this.lastAnimatedObjectId = null;
        this.dragMoveCandidate = null;
        this.isPaintingTerrain = false;
        this.lastTerrainAnchorKey = null;
        this.isPaintingNature = false;
        this.lastNatureAnchorKey = null;
        this.hoveredObjectId = null;
        this.drawWorldSkirt(next.world.config);
        this.configureCamera(next.world.config);
        this.terrainRenderer?.syncWorld(next.world);
        this.syncObjects(next.world.objects);
        this.refreshOverlays();
        return;
      }

      if (next.world.chunks !== prevChunks) {
        prevChunks = next.world.chunks;
        this.terrainRenderer?.syncWorld(next.world);
      }

      const nextWeatherType = next.world.environment?.weatherType ?? 'sunny';
      const nextWeatherIntensity = next.world.environment?.weatherIntensity ?? 0;
      if (
        next.world.objects !== prevObjects ||
        nextWeatherType !== prevWeatherType ||
        nextWeatherIntensity !== prevWeatherIntensity
      ) {
        prevObjects = next.world.objects;
        prevWeatherType = nextWeatherType;
        prevWeatherIntensity = nextWeatherIntensity;
        this.syncObjects(next.world.objects);
      }

      if (
        next.selectedObjectId !== prevSelectedId ||
        next.movingObjectId !== prevMovingId ||
        next.activeTool !== prevTool ||
        next.selectedAssetId !== prevAssetId ||
        next.placementMode !== prevPlacementMode ||
        next.previewRotation !== prevRotation ||
        next.previewFlipX !== prevFlipX ||
        next.previewScale !== prevScale ||
        next.alwaysShowGrid !== prevAlwaysShowGrid ||
        next.selectedTerrain !== prevTerrain ||
        next.terrainBrushCategory !== prevTerrainCategory ||
        next.terrainBrushSize !== prevBrushSize ||
        next.terrainPaintMode !== prevTerrainMode ||
        next.selectedGrassVariant !== prevGrassVariant ||
        next.grassVariationMode !== prevGrassMode ||
        next.selectedStoneStepVariant !== prevStepVariant ||
        next.stoneStepVariationMode !== prevStepMode ||
        next.natureBrush !== prevNatureBrush ||
        next.world.objects !== prevObjects
      ) {
        prevSelectedId = next.selectedObjectId;
        prevMovingId = next.movingObjectId;
        prevTool = next.activeTool;
        prevAssetId = next.selectedAssetId;
        prevPlacementMode = next.placementMode;
        prevRotation = next.previewRotation;
        prevFlipX = next.previewFlipX;
        prevScale = next.previewScale;
        prevAlwaysShowGrid = next.alwaysShowGrid;
        prevTerrain = next.selectedTerrain;
        prevTerrainCategory = next.terrainBrushCategory;
        prevBrushSize = next.terrainBrushSize;
        prevTerrainMode = next.terrainPaintMode;
        prevGrassVariant = next.selectedGrassVariant;
        prevGrassMode = next.grassVariationMode;
        prevStepVariant = next.selectedStoneStepVariant;
        prevStepMode = next.stoneStepVariationMode;
        prevNatureBrush = next.natureBrush;
        this.refreshOverlays();
      }
    });

    // 8. Register camera actions for TopNavBar buttons
    state.registerCameraActions({
      zoomIn: () => this.adjustZoomAtScreenPoint(ZOOM_STEP, this.scale.width / 2, this.scale.height / 2),
      zoomOut: () => this.adjustZoomAtScreenPoint(-ZOOM_STEP, this.scale.width / 2, this.scale.height / 2),
      resetView: () => this.resetCameraView(),
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleViewportResize, this);
  }

  private handleViewportResize(gameSize: Phaser.Structs.Size): void {
    const cam = this.cameras?.main;
    if (!cam) return;
    const newW = gameSize.width;
    const newH = gameSize.height;
    if (this.lastViewportWidth > 0 && this.lastViewportHeight > 0 && newW > 0 && newH > 0) {
      cam.scrollX -= (newW - this.lastViewportWidth) / 2;
      cam.scrollY -= (newH - this.lastViewportHeight) / 2;
    }
    this.lastViewportWidth = newW;
    this.lastViewportHeight = newH;
  }

  update(_time: number, delta: number): void {
    if (!this.sceneInitialized || !this.livingWorld) return;
    if (typeof document !== 'undefined' && document.hidden) {
      this.clockSyncAccumulatorSec = 0;
      return;
    }

    const dtSec = Math.min(Math.max(delta / 1000, 0), 0.2);
    const store = useEditorStore.getState();
    const env = store.world.environment ?? DEFAULT_ENVIRONMENT_SETTINGS;

    // Throttle React store clock updates cleanly so 60fps animations never spam React renders
    const syncIntervalSec = env.timeSpeed >= 5 ? 0.1 : 0.25;
    this.clockSyncAccumulatorSec += dtSec;
    if (this.clockSyncAccumulatorSec >= syncIntervalSec) {
      const elapsed = this.clockSyncAccumulatorSec;
      this.clockSyncAccumulatorSec = 0;
      store.advanceEnvironmentClock(elapsed);
    }

    const latestEnv = useEditorStore.getState().world.environment ?? DEFAULT_ENVIRONMENT_SETTINGS;
    this.livingWorld.update(latestEnv, dtSec, this.objectSprites);
  }

  private cleanup(): void {
    this.sceneInitialized = false;
    this.isPaintingTerrain = false;
    this.lastTerrainAnchorKey = null;
    this.isPaintingNature = false;
    this.lastNatureAnchorKey = null;
    useEditorStore.getState().endTerrainStroke();
    useEditorStore.getState().endNatureStroke();

    if (this.fileCompleteHandler) {
      this.load.off(Phaser.Loader.Events.FILE_COMPLETE, this.fileCompleteHandler);
      this.fileCompleteHandler = null;
    }
    if (this.fileErrorHandler) {
      this.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, this.fileErrorHandler);
      this.fileErrorHandler = null;
    }
    this.queuedLoadKeys.clear();

    this.unsubscribeStore?.();
    this.unsubscribeStore = null;

    if (this.keydownHandler) {
      window.removeEventListener('keydown', this.keydownHandler);
      this.keydownHandler = null;
    }

    this.scale.off(Phaser.Scale.Events.RESIZE, this.handleViewportResize, this);

    this.terrainRenderer?.destroy();
    this.terrainRenderer = null;
    this.livingWorld?.destroy();
    this.livingWorld = null;

    for (const entry of this.objectSprites.values()) {
      entry.sprite.destroy();
    }
    this.objectSprites.clear();

    for (const sprite of this.roadMarkingSprites.values()) {
      sprite.destroy();
    }
    this.roadMarkingSprites.clear();

    for (const sprite of this.roadWeatherSprites.values()) {
      sprite.destroy();
    }
    this.roadWeatherSprites.clear();

    this.previewMarkingSprite?.destroy();
    this.previewMarkingSprite = null;

    useEditorStore.getState().registerCameraActions(null);
  }

  private configureCamera(config = useEditorStore.getState().world.config): void {
    const cam = this.cameras.main;
    const bounds = getWorldPixelBounds(config);
    cam.setBounds(
      bounds.minX - CAMERA_BOUNDS_PADDING,
      bounds.minY - CAMERA_BOUNDS_PADDING,
      bounds.width + CAMERA_BOUNDS_PADDING * 2,
      bounds.height + CAMERA_BOUNDS_PADDING * 2
    );

    const center = getWorldCenterPixel(config);
    cam.centerOn(center.x, center.y);
    cam.setZoom(1);
    this.lastViewportWidth = cam.width;
    this.lastViewportHeight = cam.height;
    useEditorStore.getState().setZoom(1);
  }

  private resetCameraView(): void {
    const config = useEditorStore.getState().world.config;
    const cam = this.cameras.main;
    const center = getWorldCenterPixel(config);
    cam.setZoom(1);
    cam.centerOn(center.x, center.y);
    useEditorStore.getState().setZoom(1);
  }

  private drawWorldSkirt(config = useEditorStore.getState().world.config): void {
    if (!this.skirtGraphics) return;
    const g = this.skirtGraphics;
    g.clear();

    const dims = getWorldTileDimensions(config);
    const top = gridToWorld(-0.5, -0.5, config);
    const right = gridToWorld(dims.width - 0.5, -0.5, config);
    const bottom = gridToWorld(dims.width - 0.5, dims.height - 0.5, config);
    const left = gridToWorld(-0.5, dims.height - 0.5, config);
    const thickness = 18;

    // Subtle earthy island bevel along the bottom-left and bottom-right edges
    g.fillStyle(0x46392a, 1);
    g.beginPath();
    g.moveTo(left.x, left.y);
    g.lineTo(bottom.x, bottom.y);
    g.lineTo(bottom.x, bottom.y + thickness);
    g.lineTo(left.x, left.y + thickness);
    g.closePath();
    g.fillPath();

    g.fillStyle(0x34291e, 1);
    g.beginPath();
    g.moveTo(bottom.x, bottom.y);
    g.lineTo(right.x, right.y);
    g.lineTo(right.x, right.y + thickness);
    g.lineTo(bottom.x, bottom.y + thickness);
    g.closePath();
    g.fillPath();

    // Soft outer border line
    g.lineStyle(1.5, 0x89ba6e, 0.35);
    g.beginPath();
    g.moveTo(top.x, top.y);
    g.lineTo(right.x, right.y);
    g.lineTo(bottom.x, bottom.y);
    g.lineTo(left.x, left.y);
    g.closePath();
    g.strokePath();
  }

  private setupKeyboardInput(): void {
    if (this.input.keyboard) {
      this.spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE, false);
    }

    this.keydownHandler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      const store = useEditorStore.getState();

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          store.redo();
        } else {
          store.undo();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        store.redo();
        return;
      }

      if (e.key === 'Escape') {
        if (store.movingObjectId) {
          store.startMovingObject(null);
        } else if (store.activeTool !== 'select') {
          store.setActiveTool('select');
        } else if (store.selectedObjectId) {
          store.selectObject(null);
        }
        return;
      }

      if (e.key.toLowerCase() === 'r') {
        if (store.activeTool === 'build' || store.movingObjectId) {
          store.rotatePreview();
        } else if (store.selectedObjectId) {
          store.rotateSelectedObject();
        }
        return;
      }

      if (e.key.toLowerCase() === 'f') {
        if (store.activeTool === 'build' || store.movingObjectId) {
          store.togglePreviewFlip();
        } else if (store.selectedObjectId) {
          store.flipSelectedObject();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        if (store.selectedObjectId && !store.movingObjectId) {
          e.preventDefault();
          store.duplicateSelectedObject();
        }
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (store.selectedObjectId && !store.movingObjectId) {
          e.preventDefault();
          store.deleteObject(store.selectedObjectId);
        }
        return;
      }

      if (e.key.toLowerCase() === 'g' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        store.toggleGridSnapping();
        return;
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'v') {
          store.setActiveTool('select');
        } else if (lower === 'h') {
          store.setActiveTool('move');
        } else if (lower === 'b') {
          store.setActiveTool('build');
          store.setLeftPanelOpen(true);
        } else if (lower === 't') {
          store.setActiveTool('terrain');
          store.setRightPanelOpen(true);
        } else if (lower === 'n') {
          store.setActiveTool('decorate');
          store.setRightPanelOpen(true);
        } else if (lower === 'e') {
          store.setActiveTool('erase');
        } else if (lower === 'x') {
          store.setActiveTool('bulkErase');
        }
      }
    };

    window.addEventListener('keydown', this.keydownHandler);
  }

  private setupPointerInput(): void {
    this.input.on('wheel', (pointer: Phaser.Input.Pointer, _gos: unknown[], _dx: number, deltaY: number) => {
      const delta = deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      this.adjustZoomAtScreenPoint(delta, pointer.x, pointer.y);
    });

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const store = useEditorStore.getState();

      // The canvas can't take focus, so release any focused panel control (e.g. the asset
      // search box); otherwise shortcuts like R / F / Delete keep typing into it.
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && focused !== document.body) focused.blur();

      // Right-click tracking (panning or cancelling active move)
      if (pointer.rightButtonDown()) {
        this.rightClickDownPos = { x: pointer.x, y: pointer.y };
        this.beginPan(pointer);
        return;
      }

      // Middle mouse or Space+Left or Move tool always pans
      if (
        pointer.middleButtonDown() ||
        (pointer.leftButtonDown() && (this.spaceKey?.isDown || store.activeTool === 'move'))
      ) {
        this.beginPan(pointer);
        return;
      }

      if (!pointer.leftButtonDown()) return;

      const worldPt = this.getPointerWorld(pointer);
      this.hoveredWorldPoint = worldPt;

      if (store.activeTool === 'terrain') {
        this.isPaintingTerrain = true;
        this.lastTerrainAnchorKey = null;
        store.beginTerrainStroke();
        this.paintTerrainAtWorldPoint(worldPt);
        this.refreshOverlays();
        return;
      }

      if (store.activeTool === 'decorate') {
        this.isPaintingNature = true;
        this.lastNatureAnchorKey = null;
        store.beginNatureStroke();
        this.paintNatureAtWorldPoint(worldPt);
        this.refreshOverlays();
        return;
      }

      if (store.activeTool === 'build') {
        this.handleBuildClick(worldPt);
        return;
      }

      if (store.activeTool === 'bulkErase') {
        const cell = worldToGrid(worldPt.x, worldPt.y, store.world.config);
        this.bulkEraseRect = { start: cell, end: cell };
        this.refreshOverlays();
        return;
      }

      if (store.activeTool === 'erase') {
        const hit = this.hitTestObject(worldPt);
        if (hit) {
          store.deleteObject(hit.id);
        }
        return;
      }

      if (store.activeTool === 'select') {
        if (store.movingObjectId) {
          this.handleMoveDrop(worldPt);
          return;
        }

        const hit = this.hitTestObject(worldPt);
        if (hit) {
          store.selectObject(hit.id);
          if (!hit.locked) {
            this.dragMoveCandidate = { id: hit.id, x: pointer.x, y: pointer.y };
          }
        } else {
          store.selectObject(null);
        }
      }
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.isPanning) {
        this.updatePan(pointer);
        return;
      }

      // Drag threshold to pick up a selected building smoothly
      if (this.dragMoveCandidate && pointer.leftButtonDown()) {
        const dist = Phaser.Math.Distance.Between(
          this.dragMoveCandidate.x,
          this.dragMoveCandidate.y,
          pointer.x,
          pointer.y
        );
        if (dist > 6) {
          const id = this.dragMoveCandidate.id;
          this.dragMoveCandidate = null;
          useEditorStore.getState().startMovingObject(id);
        }
      }

      const worldPt = this.getPointerWorld(pointer);
      this.hoveredWorldPoint = worldPt;

      const store = useEditorStore.getState();
      if (this.bulkEraseRect) {
        this.bulkEraseRect.end = worldToGrid(worldPt.x, worldPt.y, store.world.config);
      }

      if (this.isPaintingTerrain) {
        if (pointer.leftButtonDown() && store.activeTool === 'terrain') {
          this.paintTerrainAtWorldPoint(worldPt);
        } else {
          this.isPaintingTerrain = false;
          this.lastTerrainAnchorKey = null;
          store.endTerrainStroke();
        }
      }

      if (this.isPaintingNature) {
        if (pointer.leftButtonDown() && store.activeTool === 'decorate') {
          this.paintNatureAtWorldPoint(worldPt);
        } else {
          this.isPaintingNature = false;
          this.lastNatureAnchorKey = null;
          store.endNatureStroke();
        }
      }

      if (store.activeTool !== 'terrain' && store.activeTool !== 'decorate') {
        const hit = this.hitTestObject(worldPt);
        this.hoveredObjectId = hit?.id ?? null;
      } else {
        this.hoveredObjectId = null;
      }

      this.refreshOverlays();
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      this.dragMoveCandidate = null;

      if (this.bulkEraseRect) {
        const { start, end } = this.bulkEraseRect;
        this.bulkEraseRect = null;
        const store = useEditorStore.getState();
        if (store.activeTool === 'bulkErase') store.deleteObjectsInGridRect(start, end);
        this.refreshOverlays();
      }

      if (this.isPaintingTerrain) {
        this.isPaintingTerrain = false;
        this.lastTerrainAnchorKey = null;
        useEditorStore.getState().endTerrainStroke();
      }

      if (this.isPaintingNature) {
        this.isPaintingNature = false;
        this.lastNatureAnchorKey = null;
        useEditorStore.getState().endNatureStroke();
      }

      if (this.isPanning) {
        this.isPanning = false;
      }

      if (this.rightClickDownPos && !pointer.rightButtonDown()) {
        const moved = Phaser.Math.Distance.Between(
          this.rightClickDownPos.x,
          this.rightClickDownPos.y,
          pointer.x,
          pointer.y
        );
        this.rightClickDownPos = null;
        // Quick right-click without drag cancels move or exits build preview
        if (moved < 5) {
          const store = useEditorStore.getState();
          if (store.movingObjectId) {
            store.startMovingObject(null);
          } else if (store.activeTool === 'build') {
            store.setActiveTool('select');
          }
        }
      }
    });
  }

  private beginPan(pointer: Phaser.Input.Pointer): void {
    this.isPanning = true;
    this.panLastX = pointer.x;
    this.panLastY = pointer.y;
  }

  private updatePan(pointer: Phaser.Input.Pointer): void {
    const cam = this.cameras.main;
    const dx = (this.panLastX - pointer.x) / cam.zoom;
    const dy = (this.panLastY - pointer.y) / cam.zoom;
    this.panLastX = pointer.x;
    this.panLastY = pointer.y;

    cam.scrollX += dx;
    cam.scrollY += dy;
    this.clampCameraScroll();
  }

  private adjustZoomAtScreenPoint(delta: number, screenX: number, screenY: number): void {
    const cam = this.cameras.main;
    const oldZoom = cam.zoom;
    const newZoom = Phaser.Math.Clamp(Number((oldZoom + delta).toFixed(3)), MIN_ZOOM, MAX_ZOOM);
    if (Math.abs(newZoom - oldZoom) < 1e-4) return;

    const cx = cam.width / 2;
    const cy = cam.height / 2;
    const worldX = (screenX - cx) / oldZoom + cam.scrollX + cx;
    const worldY = (screenY - cy) / oldZoom + cam.scrollY + cy;

    cam.setZoom(newZoom);
    cam.scrollX = worldX - cx - (screenX - cx) / newZoom;
    cam.scrollY = worldY - cy - (screenY - cy) / newZoom;
    this.clampCameraScroll();

    useEditorStore.getState().setZoom(newZoom);
  }

  private clampCameraScroll(): void {
    const cam = this.cameras.main;
    const bounds = cam.getBounds();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    const halfViewW = cam.width / (2 * cam.zoom);
    const halfViewH = cam.height / (2 * cam.zoom);
    const centerX = cam.scrollX + cam.width / 2;
    const centerY = cam.scrollY + cam.height / 2;

    const minCenterX = bounds.x + Math.min(halfViewW, bounds.width / 2);
    const maxCenterX = bounds.right - Math.min(halfViewW, bounds.width / 2);
    const minCenterY = bounds.y + Math.min(halfViewH, bounds.height / 2);
    const maxCenterY = bounds.bottom - Math.min(halfViewH, bounds.height / 2);

    const clampedCenterX = Phaser.Math.Clamp(centerX, minCenterX, maxCenterX);
    const clampedCenterY = Phaser.Math.Clamp(centerY, minCenterY, maxCenterY);

    cam.scrollX = clampedCenterX - cam.width / 2;
    cam.scrollY = clampedCenterY - cam.height / 2;
  }

  private getPointerWorld(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    const pt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    return { x: pt.x, y: pt.y };
  }

  private computePlacementPosition(
    worldPt: { x: number; y: number },
    asset: AssetDefinition,
    rotation: BuildingRotation,
    mode: PlacementMode
  ): WorldPosition {
    const config = useEditorStore.getState().world.config;
    const fp = getRotatedFootprint(asset.footprint, rotation);
    const offsetCenterX = (fp.width - 1) / 2;
    const offsetCenterY = (fp.height - 1) / 2;

    if (mode === 'grid') {
      const snapped = worldToGrid(worldPt.x, worldPt.y, config);
      return {
        gx: Math.round(snapped.gx - offsetCenterX),
        gy: Math.round(snapped.gy - offsetCenterY),
      };
    }

    const fractional = worldToFractionalGrid(worldPt.x, worldPt.y, config);
    return fractionalGridToFreePosition(
      fractional.gx - offsetCenterX,
      fractional.gy - offsetCenterY
    );
  }

  private handleBuildClick(worldPt: { x: number; y: number }): void {
    const store = useEditorStore.getState();
    const asset = getAssetById(store.selectedAssetId);
    if (!asset) return;

    const pos = this.computePlacementPosition(
      worldPt,
      asset,
      store.previewRotation,
      store.placementMode
    );
    const created = store.placeObject(
      asset.id,
      pos,
      store.previewRotation,
      store.placementMode,
      { flipX: store.previewFlipX, scale: store.previewScale }
    );
    if (created) {
      this.lastAnimatedObjectId = created.id;
      this.playPlacementAnimation(created.id);
    }
  }

  private handleMoveDrop(worldPt: { x: number; y: number }): void {
    const store = useEditorStore.getState();
    if (!store.movingObjectId) return;
    const movingObj = store.world.objects.find((o) => o.id === store.movingObjectId);
    if (!movingObj) return;
    const asset = getAssetById(movingObj.assetId);
    if (!asset) return;

    const pos = this.computePlacementPosition(
      worldPt,
      asset,
      store.previewRotation,
      store.placementMode
    );
    const moved = store.moveObject(
      movingObj.id,
      pos,
      store.previewRotation,
      store.placementMode,
      { flipX: store.previewFlipX }
    );
    if (moved) {
      this.lastAnimatedObjectId = movingObj.id;
      this.playPlacementAnimation(movingObj.id);
    }
  }

  private paintTerrainAtWorldPoint(worldPt: { x: number; y: number }): void {
    const store = useEditorStore.getState();
    const anchor = getBrushAnchorFromWorld(
      worldPt,
      store.terrainBrushSize,
      store.world.config
    );
    const anchorKey = `${anchor.gx},${anchor.gy}`;
    if (anchorKey === this.lastTerrainAnchorKey) {
      return;
    }
    this.lastTerrainAnchorKey = anchorKey;
    store.applyTerrainBrushAt(anchor.gx, anchor.gy);
  }

  private paintNatureAtWorldPoint(worldPt: { x: number; y: number }): void {
    const store = useEditorStore.getState();
    const tile = worldToGrid(worldPt.x, worldPt.y, store.world.config);
    const anchorKey = `${tile.gx},${tile.gy}`;
    if (anchorKey === this.lastNatureAnchorKey) {
      return;
    }
    this.lastNatureAnchorKey = anchorKey;
    store.applyNatureBrushAt(tile.gx, tile.gy);
  }

  private hitTestObject(worldPt: { x: number; y: number }): WorldObject | null {
    const store = useEditorStore.getState();

    // Front-most visible artwork wins, so clicking a wall or roof picks its building
    let best: WorldObject | null = null;
    let bestDepth = -Infinity;
    for (const obj of store.world.objects) {
      const sprite = this.objectSprites.get(obj.id)?.sprite;
      if (!sprite || !sprite.visible || sprite.depth <= bestDepth) continue;
      const local = sprite.getLocalPoint(worldPt.x, worldPt.y);
      const { width, height } = sprite.frame;
      if (local.x < 0 || local.y < 0 || local.x >= width || local.y >= height) continue;
      // flipX mirrors the texture across the sprite, so mirror the sample point back
      const px = Math.floor(sprite.flipX ? width - 1 - local.x : local.x);
      const alpha = this.textures.getPixelAlpha(px, Math.floor(local.y), sprite.texture.key, sprite.frame.name);
      if ((alpha ?? 0) < 96) continue;
      best = obj;
      bestDepth = sprite.depth;
    }
    if (best) return best;

    const fractional = worldToFractionalGrid(worldPt.x, worldPt.y, store.world.config);
    return findObjectAtGridPoint(
      store.world.objects,
      fractional,
      ASSET_MAP,
      this.depthOrder
    );
  }

  private getRequiredTextureKeysForAsset(
    asset: AssetDefinition,
    rotation?: BuildingRotation
  ): string[] {
    const keys = [asset.id];
    if (asset.directionTextures) {
      if (rotation !== undefined) {
        const dirKey = getDirectionTextureKey(asset, rotation);
        if (dirKey !== asset.id) keys.push(dirKey);
      } else {
        for (const dir of ['NE', 'SW', 'NW'] as const) {
          if (asset.directionTextures[dir]) {
            keys.push(`${asset.id}__${dir}`);
          }
        }
      }
    }
    if (asset.markingsOverlay) {
      keys.push(`${asset.id}__markings`);
    }
    const weatherType = useEditorStore.getState().world.environment?.weatherType;
    if (weatherType === 'rainy' && asset.weatherOverlays?.wet) {
      keys.push(`${asset.id}__wet`);
    }
    if (weatherType === 'snowy' && asset.weatherOverlays?.snow) {
      keys.push(`${asset.id}__snow`);
    }
    return keys;
  }

  private ensureAssetTextures(assetIds: Iterable<string>, includeAllDirections = false): void {
    let queuedAny = false;
    for (const rawId of assetIds) {
      const asset = getAssetById(rawId);
      if (!asset) continue;
      const keys = includeAllDirections
        ? this.getRequiredTextureKeysForAsset(asset)
        : this.getRequiredTextureKeysForAsset(asset, 0);
      if (asset.directionTextures && !includeAllDirections) {
        // Also warm other directions for placed objects if needed via explicit rotation pass
        for (const dir of ['NE', 'SW', 'NW'] as const) {
          if (asset.directionTextures[dir]) {
            keys.push(`${asset.id}__${dir}`);
          }
        }
      }
      for (const texKey of new Set(keys)) {
        if (
          this.textures.exists(texKey) ||
          this.failedAssetKeys.has(texKey) ||
          this.queuedLoadKeys.has(texKey)
        ) {
          continue;
        }
        if (queueAssetTextureLoad(this, asset, texKey)) {
          this.queuedLoadKeys.add(texKey);
          queuedAny = true;
        }
      }
    }
    if (queuedAny && !this.load.isLoading()) {
      this.load.start();
    }
  }

  private handleTextureReady(key: string): void {
    if (!this.sys?.isActive()) return;
    const store = useEditorStore.getState();
    const { assetId: readyAssetId, suffix } = parseVariantTextureKey(key);
    let updatedAny = false;

    for (const obj of store.world.objects) {
      const asset = getAssetById(obj.assetId);
      if (!asset || asset.id !== readyAssetId) continue;
      const entry = this.objectSprites.get(obj.id);
      if (!entry) continue;

      if (suffix === 'markings') {
        const marking = this.roadMarkingSprites.get(obj.id);
        if (marking) {
          this.applyCompanionTransform(marking, obj, asset, `${asset.id}__markings`, store.world.config);
          marking.setVisible(true);
        }
      } else if (suffix === 'wet' || suffix === 'snow') {
        const weatherSp = this.roadWeatherSprites.get(obj.id);
        if (weatherSp) {
          this.applyCompanionTransform(weatherSp, obj, asset, key, store.world.config);
          weatherSp.setVisible(true);
        }
      } else {
        this.applyObjectTransform(entry.sprite, obj, asset, store.world.config);
        entry.sprite.setVisible(true);
      }
      updatedAny = true;
    }

    const selectedResolved = store.selectedAssetId ? getAssetById(store.selectedAssetId)?.id : null;
    const movingObj = store.movingObjectId
      ? store.world.objects.find((o) => o.id === store.movingObjectId)
      : null;
    const movingResolved = movingObj ? getAssetById(movingObj.assetId)?.id : null;
    if (updatedAny || selectedResolved === readyAssetId || movingResolved === readyAssetId) {
      this.refreshOverlays();
    }
  }

  private syncObjects(objects: readonly WorldObject[]): void {
    const state = useEditorStore.getState();
    const config = state.world.config;
    const weatherType = state.world.environment?.weatherType ?? 'sunny';
    const weatherIntensity = state.world.environment?.weatherIntensity ?? 0.65;

    this.ensureAssetTextures(objects.map((o) => o.assetId));
    this.depthOrder = computeDepthOrder(
      objects,
      ASSET_MAP,
      DEPTH_OBJECTS_BASE,
      DEPTH_GROUND_TILES_BASE,
      DEPTH_GROUND_OVERLAYS_BASE,
      DEPTH_GROUND_DECALS_BASE
    );

    const activeIds = new Set<string>();

    for (const obj of objects) {
      activeIds.add(obj.id);
      const asset = getAssetById(obj.assetId);
      if (!asset) continue;

      const primaryTexKey = getDirectionTextureKey(asset, obj.rotation);
      const sig = `${obj.assetId}|${obj.position.gx}|${obj.position.gy}|${obj.position.offsetX ?? 0}|${obj.position.offsetY ?? 0}|${obj.rotation}|${obj.flipX ? 1 : 0}|${obj.scale ?? 1}`;
      const depth = this.depthOrder.get(obj.id) ?? DEPTH_OBJECTS_BASE;
      const isPendingTexture =
        !this.textures.exists(primaryTexKey) && !this.failedAssetKeys.has(primaryTexKey);
      const existing = this.objectSprites.get(obj.id);

      if (!existing) {
        const sprite = this.createObjectSprite(obj, asset, config, depth);
        if (isPendingTexture) {
          sprite.setVisible(false);
        }
        this.objectSprites.set(obj.id, { sprite, signature: sig });
        if (!isPendingTexture && this.lastAnimatedObjectId === obj.id) {
          this.playPlacementAnimation(obj.id);
          this.lastAnimatedObjectId = null;
        }
      } else {
        existing.sprite.setDepth(depth);
        existing.sprite.setVisible(!isPendingTexture);
        if (existing.signature !== sig) {
          this.applyObjectTransform(existing.sprite, obj, asset, config);
          existing.signature = sig;
          if (!isPendingTexture && this.lastAnimatedObjectId === obj.id) {
            this.playPlacementAnimation(obj.id);
            this.lastAnimatedObjectId = null;
          }
        }
      }

      // Sync companion road markings overlay sprite (`road_markings` depth tier)
      if (asset.markingsOverlay) {
        const markKey = `${asset.id}__markings`;
        const markPending = !this.textures.exists(markKey) && !this.failedAssetKeys.has(markKey);
        const markDepth = DEPTH_GROUND_OVERLAYS_BASE + (depth - DEPTH_GROUND_TILES_BASE);
        let markSprite = this.roadMarkingSprites.get(obj.id);
        if (!markSprite) {
          markSprite = this.add.image(0, 0, this.resolveSpriteTextureKey(markKey)).setDepth(markDepth);
          this.applyCompanionTransform(markSprite, obj, asset, markKey, config);
          markSprite.setVisible(!markPending);
          this.roadMarkingSprites.set(obj.id, markSprite);
        } else {
          markSprite.setDepth(markDepth);
          this.applyCompanionTransform(markSprite, obj, asset, markKey, config);
          markSprite.setVisible(!markPending);
        }
      } else {
        const oldMark = this.roadMarkingSprites.get(obj.id);
        if (oldMark) {
          oldMark.destroy();
          this.roadMarkingSprites.delete(obj.id);
        }
      }

      // Sync optional road weather overlay sprite (`wet` for rainy, `snow` for snowy)
      const activeWeatherSuffix =
        weatherType === 'rainy' && asset.weatherOverlays?.wet
          ? 'wet'
          : weatherType === 'snowy' && asset.weatherOverlays?.snow
            ? 'snow'
            : null;
      if (activeWeatherSuffix) {
        const weatherKey = `${asset.id}__${activeWeatherSuffix}`;
        const weatherPending =
          !this.textures.exists(weatherKey) && !this.failedAssetKeys.has(weatherKey);
        const weatherDepth = DEPTH_GROUND_WEATHER_BASE + (depth - DEPTH_GROUND_TILES_BASE);
        const weatherAlpha = Math.max(0.35, Math.min(0.95, 0.4 + weatherIntensity * 0.55));
        let weatherSprite = this.roadWeatherSprites.get(obj.id);
        if (!weatherSprite) {
          weatherSprite = this.add
            .image(0, 0, this.resolveSpriteTextureKey(weatherKey))
            .setDepth(weatherDepth);
          this.applyCompanionTransform(weatherSprite, obj, asset, weatherKey, config);
          weatherSprite.setAlpha(weatherAlpha).setVisible(!weatherPending);
          this.roadWeatherSprites.set(obj.id, weatherSprite);
        } else {
          weatherSprite.setDepth(weatherDepth);
          this.applyCompanionTransform(weatherSprite, obj, asset, weatherKey, config);
          weatherSprite.setAlpha(weatherAlpha).setVisible(!weatherPending);
        }
      } else {
        const oldWeather = this.roadWeatherSprites.get(obj.id);
        if (oldWeather) {
          oldWeather.destroy();
          this.roadWeatherSprites.delete(obj.id);
        }
      }
    }

    for (const [id, entry] of this.objectSprites.entries()) {
      if (!activeIds.has(id)) {
        this.tweens.killTweensOf(entry.sprite);
        entry.sprite.destroy();
        this.objectSprites.delete(id);
      }
    }

    for (const [id, markSprite] of this.roadMarkingSprites.entries()) {
      if (!activeIds.has(id)) {
        markSprite.destroy();
        this.roadMarkingSprites.delete(id);
      }
    }

    for (const [id, weatherSprite] of this.roadWeatherSprites.entries()) {
      if (!activeIds.has(id)) {
        weatherSprite.destroy();
        this.roadWeatherSprites.delete(id);
      }
    }

    this.livingWorld?.syncWorldObjects(objects, this.objectSprites, config);
  }

  private ensureFallbackTexture(): void {
    if (this.textures.exists('__missing_asset')) return;
    const canvasTex = this.textures.createCanvas('__missing_asset', 64, 48);
    if (!canvasTex) return;
    const ctx = canvasTex.getContext();
    ctx.fillStyle = 'rgba(244, 63, 94, 0.55)';
    ctx.beginPath();
    ctx.moveTo(32, 8);
    ctx.lineTo(56, 24);
    ctx.lineTo(32, 40);
    ctx.lineTo(8, 24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = 2;
    ctx.stroke();
    canvasTex.refresh();
  }

  private resolveSpriteTextureKey(assetId: string): string {
    if (!this.failedAssetKeys.has(assetId) && this.textures.exists(assetId)) {
      return assetId;
    }
    return '__missing_asset';
  }

  private createObjectSprite(
    obj: WorldObject,
    asset: AssetDefinition,
    config = useEditorStore.getState().world.config,
    depth = DEPTH_OBJECTS_BASE
  ): Phaser.GameObjects.Sprite {
    const texKey = getDirectionTextureKey(asset, obj.rotation);
    const sprite = this.add.sprite(0, 0, this.resolveSpriteTextureKey(texKey)).setDepth(depth);
    this.applyObjectTransform(sprite, obj, asset, config);
    return sprite;
  }

  private applyCompanionTransform(
    sprite: Phaser.GameObjects.Image,
    obj: WorldObject,
    asset: AssetDefinition,
    textureKey: string,
    config = useEditorStore.getState().world.config
  ): void {
    const fp = getRotatedFootprint(asset.footprint, obj.rotation);
    const anchorWorld = getAssetAnchorWorld(
      obj.position,
      fp,
      asset.anchorMode ?? 'bottom',
      config
    );
    const rotFlip = asset.directionTextures ? false : obj.rotation === 90 || obj.rotation === 270;
    const effectiveFlipX = rotFlip !== Boolean(obj.flipX);
    const originX = effectiveFlipX ? 1 - asset.anchor.x : asset.anchor.x;
    const scale = (asset.renderScale ?? 1) * (obj.scale ?? 1);

    sprite
      .setTexture(this.resolveSpriteTextureKey(textureKey))
      .setPosition(anchorWorld.x, anchorWorld.y)
      .setOrigin(originX, asset.anchor.y)
      .setFlipX(effectiveFlipX)
      .setScale(scale);
  }

  private applyObjectTransform(
    sprite: Phaser.GameObjects.Sprite,
    obj: WorldObject,
    asset: AssetDefinition,
    config = useEditorStore.getState().world.config
  ): void {
    const fp = getRotatedFootprint(asset.footprint, obj.rotation);
    const anchorWorld = getAssetAnchorWorld(
      obj.position,
      fp,
      asset.anchorMode ?? 'bottom',
      config
    );
    const texKey = getDirectionTextureKey(asset, obj.rotation);
    const resolvedKey = this.resolveSpriteTextureKey(texKey);
    const rotFlip = asset.directionTextures ? false : obj.rotation === 90 || obj.rotation === 270;
    const effectiveFlipX = rotFlip !== Boolean(obj.flipX);
    const originX = effectiveFlipX ? 1 - asset.anchor.x : asset.anchor.x;
    const scale = (asset.renderScale ?? 1) * (obj.scale ?? 1);

    sprite
      .setTexture(resolvedKey)
      .setPosition(anchorWorld.x, anchorWorld.y)
      .setOrigin(originX, asset.anchor.y)
      .setFlipX(effectiveFlipX)
      .setScale(scale)
      .setData('baseScaleX', scale)
      .setData('baseScaleY', scale);

    if (asset.animation && resolvedKey !== '__missing_asset') {
      const animKey = ensureWalkingAnimation(this, resolvedKey, asset);
      if (animKey && sprite.anims.currentAnim?.key !== animKey) {
        sprite.play(animKey);
      }
    } else if (sprite.anims?.isPlaying) {
      sprite.stop();
    }
  }

  private playPlacementAnimation(objectId: string): void {
    const entry = this.objectSprites.get(objectId);
    if (!entry) return;
    const targetScale = entry.sprite.scaleX;
    this.tweens.killTweensOf(entry.sprite);
    entry.sprite.setScale(targetScale * 0.86, targetScale * 0.8);
    entry.sprite.setAlpha(0.75);
    this.tweens.add({
      targets: entry.sprite,
      scaleX: targetScale,
      scaleY: targetScale,
      alpha: 1,
      duration: 210,
      ease: 'Back.Out',
    });
  }

  private refreshOverlays(): void {
    const store = useEditorStore.getState();
    const { world, activeTool, selectedAssetId, selectedObjectId, movingObjectId, placementMode, previewRotation, alwaysShowGrid } = store;

    // 1. Update sprite visual state for object being moved or hovered with eraser
    const bulkErase = this.bulkEraseRect && activeTool === 'bulkErase' ? this.bulkEraseRect : null;
    const bulkEraseIds = new Set(
      bulkErase ? findObjectsInGridRect(world, bulkErase.start, bulkErase.end).map((o) => o.id) : []
    );
    for (const [id, entry] of this.objectSprites.entries()) {
      if (movingObjectId === id) {
        entry.sprite.setAlpha(0.3);
        entry.sprite.clearTint();
      } else if (
        (activeTool === 'erase' && this.hoveredObjectId === id) ||
        bulkEraseIds.has(id)
      ) {
        entry.sprite.setAlpha(0.88);
        entry.sprite.setTint(0xff6b6b);
      } else {
        entry.sprite.setAlpha(1);
        entry.sprite.clearTint();
      }
    }

    // 2. Grid lines (shown when placing, moving, painting terrain/nature, selecting an object, or alwaysShowGrid)
    this.renderGridOverlay(
      alwaysShowGrid ||
        activeTool === 'build' ||
        activeTool === 'terrain' ||
        activeTool === 'decorate' ||
        Boolean(movingObjectId) ||
        Boolean(selectedObjectId)
    );

    // 3. Highlight & Preview
    this.highlightGraphics?.clear();
    this.selectionGraphics?.clear();

    if (activeTool === 'decorate') {
      this.ensureAssetTextures(NATURE_BRUSH_PALETTES[store.natureBrush.palette].assetIds);
    }

    const previewAsset =
      movingObjectId
        ? getAssetById(world.objects.find((o) => o.id === movingObjectId)?.assetId)
        : activeTool === 'build'
          ? getAssetById(selectedAssetId)
          : undefined;

    if (previewAsset) {
      this.ensureAssetTextures([previewAsset.id], true);
    }

    if (previewAsset && this.hoveredWorldPoint && this.previewSprite) {
      const pos = this.computePlacementPosition(
        this.hoveredWorldPoint,
        previewAsset,
        previewRotation,
        placementMode
      );
      const validation = validatePlacement(
        world,
        previewAsset,
        pos,
        previewRotation,
        placementMode,
        ASSET_MAP,
        movingObjectId ?? undefined
      );

      const fp = getRotatedFootprint(previewAsset.footprint, previewRotation);
      const anchorWorld = getAssetAnchorWorld(
        pos,
        fp,
        previewAsset.anchorMode ?? 'bottom',
        world.config
      );
      const previewTexKey = getDirectionTextureKey(previewAsset, previewRotation);
      const rotFlip = previewAsset.directionTextures
        ? false
        : previewRotation === 90 || previewRotation === 270;
      const effectiveFlipX = rotFlip !== Boolean(store.previewFlipX);
      const originX = effectiveFlipX ? 1 - previewAsset.anchor.x : previewAsset.anchor.x;
      const previewScale = (previewAsset.renderScale ?? 1) * (store.previewScale ?? 1);
      const isPendingPreview =
        !this.textures.exists(previewTexKey) && !this.failedAssetKeys.has(previewTexKey);

      if (isPendingPreview) {
        this.previewSprite.setVisible(false);
        this.previewMarkingSprite?.setVisible(false);
      } else {
        this.previewSprite
          .setTexture(this.resolveSpriteTextureKey(previewTexKey), previewAsset.animation ? 0 : undefined)
          .setPosition(anchorWorld.x, anchorWorld.y)
          .setOrigin(originX, previewAsset.anchor.y)
          .setFlipX(effectiveFlipX)
          .setScale(previewScale)
          .setAlpha(0.68)
          .setTint(validation.valid ? 0x7ef29d : 0xff7070)
          .setVisible(true);

        if (previewAsset.markingsOverlay && this.previewMarkingSprite) {
          const markKey = `${previewAsset.id}__markings`;
          if (this.textures.exists(markKey)) {
            this.previewMarkingSprite
              .setTexture(markKey)
              .setPosition(anchorWorld.x, anchorWorld.y)
              .setOrigin(originX, previewAsset.anchor.y)
              .setFlipX(effectiveFlipX)
              .setScale(previewScale)
              .setAlpha(0.75)
              .setTint(validation.valid ? 0xffffff : 0xff8080)
              .setVisible(true);
          } else {
            this.previewMarkingSprite.setVisible(false);
          }
        } else {
          this.previewMarkingSprite?.setVisible(false);
        }
      }

      this.drawDiamondOutline(
        this.highlightGraphics!,
        pos,
        fp,
        validation.valid ? 0x34d399 : 0xf87171,
        validation.valid ? 0x10b981 : 0xef4444,
        0.24
      );

      if (previewAsset.roadConnections && previewAsset.roadConnections.length > 0) {
        const evals = evaluateRoadPlacementConnections(
          previewAsset,
          pos,
          world.objects,
          ASSET_MAP,
          world.config,
          movingObjectId ?? undefined
        );
        this.drawRoadConnectionMarkers(this.highlightGraphics!, evals);
      }
    } else if (activeTool === 'decorate' && this.hoveredWorldPoint) {
      this.previewSprite?.setVisible(false);
      this.previewMarkingSprite?.setVisible(false);

      const centerTile = worldToGrid(
        this.hoveredWorldPoint.x,
        this.hoveredWorldPoint.y,
        world.config
      );
      if (isTileInWorld(world, centerTile.gx, centerTile.gy)) {
        const radius = store.natureBrush.radius;
        const isErase = store.natureBrush.mode === 'erase';
        const strokeHex = isErase ? 0xf87171 : 0x34d399;
        const fillHex = isErase ? 0xef4444 : 0x10b981;
        const anchorPos = {
          gx: centerTile.gx - radius + 0.5,
          gy: centerTile.gy - radius + 0.5,
        };
        this.drawDiamondOutline(
          this.highlightGraphics!,
          anchorPos,
          { width: radius * 2, height: radius * 2 },
          strokeHex,
          fillHex,
          0.14,
          0.85
        );
      }
    } else if (activeTool === 'terrain' && this.hoveredWorldPoint) {
      this.previewSprite?.setVisible(false);
      this.previewMarkingSprite?.setVisible(false);

      const anchor = getBrushAnchorFromWorld(
        this.hoveredWorldPoint,
        store.terrainBrushSize,
        world.config
      );
      const brushCells = getBrushCells(anchor.gx, anchor.gy, store.terrainBrushSize);
      const validCells = brushCells.filter((c) => isTileInWorld(world, c.gx, c.gy));

      if (validCells.length > 0) {
        const isErase = store.terrainPaintMode === 'erase';
        const isSteps = store.terrainBrushCategory === 'grass_steps';
        const targetTerrain = isErase ? 'grass' : store.selectedTerrain;
        const meta = TERRAIN_DEFINITIONS[targetTerrain];
        const fillHex = isSteps && !isErase
          ? 0x9aa69d
          : Number.parseInt(meta.swatchHex.slice(1), 16);
        const strokeHex = isErase ? 0xfca5a5 : isSteps ? 0xe5e7eb : 0xfef3c7;

        for (const cell of validCells) {
          this.drawDiamondOutline(
            this.highlightGraphics!,
            cell,
            { width: 1, height: 1 },
            fillHex,
            fillHex,
            0.34,
            0.4
          );
        }

        // Outer brush boundary outline when all cells are in-bounds (or around clamped bounds)
        this.drawDiamondOutline(
          this.highlightGraphics!,
          anchor,
          { width: store.terrainBrushSize, height: store.terrainBrushSize },
          strokeHex,
          fillHex,
          0.06,
          0.92
        );
      }
    } else {
      this.previewSprite?.setVisible(false);
      this.previewMarkingSprite?.setVisible(false);

      // Subtle single-tile cursor highlight when hovering ground in select/erase mode
      if (this.hoveredWorldPoint && activeTool !== 'move') {
        const hoveredTile = worldToGrid(
          this.hoveredWorldPoint.x,
          this.hoveredWorldPoint.y,
          world.config
        );
        if (isTileInWorld(world, hoveredTile.gx, hoveredTile.gy)) {
          this.drawDiamondOutline(
            this.highlightGraphics!,
            hoveredTile,
            { width: 1, height: 1 },
            0xffffff,
            0xffffff,
            0.08,
            0.28
          );
        }
      }
    }

    // 4. Selection / Erase outlines
    if (selectedObjectId && !movingObjectId) {
      const selectedObj = world.objects.find((o) => o.id === selectedObjectId);
      const asset = selectedObj ? getAssetById(selectedObj.assetId) : undefined;
      if (selectedObj && asset) {
        const fp = getRotatedFootprint(asset.footprint, selectedObj.rotation);
        this.drawDiamondOutline(
          this.selectionGraphics!,
          selectedObj.position,
          fp,
          0xfbbf24,
          0xf59e0b,
          0.16,
          0.95
        );
        if (asset.roadConnections && asset.roadConnections.length > 0) {
          const evals = evaluateRoadPlacementConnections(
            asset,
            selectedObj.position,
            world.objects,
            ASSET_MAP,
            world.config,
            selectedObj.id
          );
          this.drawRoadConnectionMarkers(this.selectionGraphics!, evals);
        }
      }
    }

    if (bulkErase) {
      const { start, end } = bulkErase;
      this.drawDiamondOutline(
        this.selectionGraphics!,
        { gx: Math.min(start.gx, end.gx), gy: Math.min(start.gy, end.gy) },
        { width: Math.abs(end.gx - start.gx) + 1, height: Math.abs(end.gy - start.gy) + 1 },
        0xf87171,
        0xef4444,
        0.18,
        0.95
      );
    }

    if (activeTool === 'erase' && this.hoveredObjectId) {
      const hoveredObj = world.objects.find((o) => o.id === this.hoveredObjectId);
      const asset = hoveredObj ? getAssetById(hoveredObj.assetId) : undefined;
      if (hoveredObj && asset) {
        const fp = getRotatedFootprint(asset.footprint, hoveredObj.rotation);
        this.drawDiamondOutline(
          this.selectionGraphics!,
          hoveredObj.position,
          fp,
          0xf87171,
          0xef4444,
          0.22,
          0.95
        );
      }
    }
  }

  private renderGridOverlay(visible: boolean): void {
    if (!this.gridGraphics) return;
    const g = this.gridGraphics;
    g.clear();
    if (!visible) return;

    const { world, alwaysShowGrid } = useEditorStore.getState();
    const dims = getWorldTileDimensions(world.config);

    if (alwaysShowGrid) {
      g.lineStyle(1, 0xffffff, 0.11);
      for (let gx = 0; gx <= dims.width; gx++) {
        const start = gridToWorld(gx - 0.5, -0.5, world.config);
        const end = gridToWorld(gx - 0.5, dims.height - 0.5, world.config);
        g.lineBetween(start.x, start.y, end.x, end.y);
      }
      for (let gy = 0; gy <= dims.height; gy++) {
        const start = gridToWorld(-0.5, gy - 0.5, world.config);
        const end = gridToWorld(dims.width - 0.5, gy - 0.5, world.config);
        g.lineBetween(start.x, start.y, end.x, end.y);
      }
      return;
    }

    // Contextual local grid around hovered tile or selected object so the landscape stays clean
    let centerTile = this.hoveredWorldPoint
      ? worldToGrid(this.hoveredWorldPoint.x, this.hoveredWorldPoint.y, world.config)
      : null;

    if (!centerTile) {
      const selId = useEditorStore.getState().selectedObjectId;
      const sel = world.objects.find((o) => o.id === selId);
      if (sel) {
        centerTile = { gx: sel.position.gx, gy: sel.position.gy };
      }
    }

    if (!centerTile) return;

    const radius = 6;
    const minX = Math.max(0, centerTile.gx - radius);
    const maxX = Math.min(dims.width, centerTile.gx + radius + 1);
    const minY = Math.max(0, centerTile.gy - radius);
    const maxY = Math.min(dims.height, centerTile.gy + radius + 1);

    g.lineStyle(1, 0xfefefe, 0.18);
    for (let gx = minX; gx <= maxX; gx++) {
      const start = gridToWorld(gx - 0.5, minY - 0.5, world.config);
      const end = gridToWorld(gx - 0.5, maxY - 0.5, world.config);
      g.lineBetween(start.x, start.y, end.x, end.y);
    }
    for (let gy = minY; gy <= maxY; gy++) {
      const start = gridToWorld(minX - 0.5, gy - 0.5, world.config);
      const end = gridToWorld(maxX - 0.5, gy - 0.5, world.config);
      g.lineBetween(start.x, start.y, end.x, end.y);
    }
  }

  private drawRoadConnectionMarkers(
    graphics: Phaser.GameObjects.Graphics,
    evaluations: ReturnType<typeof evaluateRoadPlacementConnections>
  ): void {
    for (const item of evaluations) {
      const { x, y } = item.worldPoint;
      const fillColor =
        item.status === 'matched'
          ? 0x10b981
          : item.status === 'class_mismatch'
            ? 0xf43f5e
            : 0xf59e0b;
      const strokeColor =
        item.status === 'matched'
          ? 0xa7f3d0
          : item.status === 'class_mismatch'
            ? 0xfecdd3
            : 0xfef08a;
      const fillAlpha = item.status === 'open' ? 0.65 : 0.92;

      graphics.fillStyle(fillColor, fillAlpha);
      graphics.lineStyle(1.5, strokeColor, 0.95);
      graphics.fillCircle(x, y, 4);
      graphics.strokeCircle(x, y, 4);
    }
  }

  private drawDiamondOutline(
    graphics: Phaser.GameObjects.Graphics,
    position: WorldPosition,
    footprint: { width: number; height: number },
    strokeColor: number,
    fillColor: number,
    fillAlpha: number,
    strokeAlpha = 0.9
  ): void {
    const config = useEditorStore.getState().world.config;
    const [top, right, bottom, left] = getFootprintDiamondCorners(position, footprint, config);

    graphics.fillStyle(fillColor, fillAlpha);
    graphics.beginPath();
    graphics.moveTo(top.x, top.y);
    graphics.lineTo(right.x, right.y);
    graphics.lineTo(bottom.x, bottom.y);
    graphics.lineTo(left.x, left.y);
    graphics.closePath();
    graphics.fillPath();

    graphics.lineStyle(2, strokeColor, strokeAlpha);
    graphics.beginPath();
    graphics.moveTo(top.x, top.y);
    graphics.lineTo(right.x, right.y);
    graphics.lineTo(bottom.x, bottom.y);
    graphics.lineTo(left.x, left.y);
    graphics.closePath();
    graphics.strokePath();
  }
}
