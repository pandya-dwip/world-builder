import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ASSET_CATALOG,
  ASSET_MAP,
  detectAssetFormat,
  getAssetsByCategory,
  getAssetsByFilter,
  LEGACY_ASSET_ID_MAP,
  mapLegacyAssetId,
} from '../../data/assetCatalog';
import { createWorldStorage } from '../../persistence/indexedDbStorage';
import {
  deserializeWorld,
  exportWorldToJson,
  parseImportedWorldJson,
  serializeWorld,
} from '../../persistence/worldSerializer';
import { useEditorStore } from '../../store/editorStore';
import type { WorldObject } from '../../types/world';
import { computeDepthOrder } from '../depthSort';
import {
  getAssetAnchorWorld,
  getFootprintBottomCornerWorld,
  getFootprintGroundCenterWorld,
  getRotatedFootprint,
  gridToWorld,
} from '../isoMath';
import {
  DEFAULT_NATURE_BRUSH_CONFIG,
  findObjectsInBrushRadius,
  generateNatureBrushObjects,
} from '../natureBrush';
import { createInitialWorld, validatePlacement } from '../worldModel';

describe('Nature_Asset_Pack_01 & decoration system', () => {
  beforeEach(() => {
    useEditorStore.getState().resetStoreForTesting();
  });

  it('integrates all 20 Nature_Asset_Pack_01 assets cleanly without duplicate or obsolete active entries', () => {
    const natureAll = getAssetsByCategory('nature', '', 'all');
    const natureIndividuals = getAssetsByCategory('nature', '', 'individual');
    const natureClusters = getAssetsByCategory('nature', '', 'cluster');
    const decorationsAll = getAssetsByCategory('decorations', '', 'all');

    // 3 residential + 20 Nature_Asset_Pack_01 assets = 23 active catalog assets
    expect(ASSET_CATALOG).toHaveLength(23);
    expect(natureIndividuals).toHaveLength(12); // 5 trees + 3 bushes/grass + 1 flowers + 3 rocks
    expect(natureClusters).toHaveLength(4); // 3 forest clusters + 1 rocks&veg cluster
    expect(natureAll).toHaveLength(16);
    expect(decorationsAll).toHaveLength(4); // fence + lantern + bench + garden cluster

    // Subcategory grouping checks
    expect(getAssetsByFilter({ subcategory: 'trees' })).toHaveLength(5);
    expect(getAssetsByFilter({ subcategory: 'bushes_plants' })).toHaveLength(3);
    expect(getAssetsByFilter({ subcategory: 'flowers' })).toHaveLength(1);
    expect(getAssetsByFilter({ subcategory: 'rocks' })).toHaveLength(3);
    expect(getAssetsByFilter({ subcategory: 'decorations' })).toHaveLength(3);
    expect(getAssetsByFilter({ subcategory: 'forest_clusters' })).toHaveLength(3);
    expect(getAssetsByFilter({ subcategory: 'mixed_clusters' })).toHaveLength(2);

    const ids = new Set(ASSET_CATALOG.map((a) => a.id));
    expect(ids.size).toBe(ASSET_CATALOG.length);
  });

  it('supports SVG, PNG, and WebP format detection and center vs bottom ground anchors', () => {
    expect(detectAssetFormat({ image: '/assets/a.svg' })).toBe('svg');
    expect(detectAssetFormat({ image: '/assets/a.png' })).toBe('png');
    expect(detectAssetFormat({ image: '/assets/a.webp' })).toBe('webp');

    // Center anchor for Nature_Asset_Pack_01 vs Bottom anchor for buildings
    expect(
      getAssetAnchorWorld({ gx: 10, gy: 10 }, { width: 3, height: 2 }, 'center')
    ).toEqual(getFootprintGroundCenterWorld({ gx: 10, gy: 10 }, { width: 3, height: 2 }));

    expect(
      getAssetAnchorWorld({ gx: 10, gy: 10 }, { width: 3, height: 2 }, 'bottom')
    ).toEqual(getFootprintBottomCornerWorld({ gx: 10, gy: 10 }, { width: 3, height: 2 }));
  });

  it('places, moves, flips, duplicates, and deletes individual Nature_Asset_Pack_01 assets', () => {
    const store = useEditorStore.getState();
    const lantern = store.placeObject('lantern_wood_001', { gx: 10, gy: 10 }, 0, 'free', {
      flipX: true,
      scale: 1.05,
    });
    expect(lantern).not.toBeNull();
    expect(lantern?.assetType).toBe('individual');
    expect(lantern?.flipX).toBe(true);

    store.selectObject(lantern!.id);
    expect(useEditorStore.getState().flipSelectedObject()).toBe(true);
    expect(useEditorStore.getState().world.objects[0]?.flipX).toBe(false);

    expect(
      useEditorStore.getState().moveObject(lantern!.id, { gx: 12, gy: 13 }, 0, 'free')
    ).toBe(true);
    expect(useEditorStore.getState().world.objects[0]?.position).toEqual({ gx: 12, gy: 13 });

    // Duplicate prepares build tool with exact asset/flip/scale
    expect(useEditorStore.getState().duplicateSelectedObject()).toBe(true);
    expect(useEditorStore.getState().activeTool).toBe('build');
    expect(useEditorStore.getState().selectedAssetId).toBe('lantern_wood_001');

    expect(useEditorStore.getState().deleteObject(lantern!.id)).toBe(true);
    expect(useEditorStore.getState().world.objects).toHaveLength(0);
  });

  it('places pack clusters as single objects using their manifest logical footprint and anchor', () => {
    const store = useEditorStore.getState();
    const forestPatch = ASSET_MAP.get('cluster_forest_005')!; // 3x2 logical footprint, 184x180 SVG
    expect(forestPatch.assetType).toBe('cluster');
    expect(forestPatch.footprint).toEqual({ width: 3, height: 2 });
    expect(forestPatch.anchorMode).toBe('center');

    const placed = store.placeObject('cluster_forest_005', { gx: 10, gy: 10 }, 0, 'grid');
    expect(placed).not.toBeNull();
    expect(placed?.assetType).toBe('cluster');
    expect(placed?.clusterId).toBe('cluster_forest_005');
    expect(useEditorStore.getState().world.objects).toHaveLength(1);

    // Overlapping logical footprint (12, 11) is rejected
    const collision = validatePlacement(
      useEditorStore.getState().world,
      ASSET_MAP.get('tree_oak_001'),
      { gx: 12, gy: 11 },
      0,
      'grid',
      ASSET_MAP
    );
    expect(collision.valid).toBe(false);

    // Adjacent cell just outside 3x2 footprint (13, 10) is valid
    const adjacent = validatePlacement(
      useEditorStore.getState().world,
      ASSET_MAP.get('tree_oak_001'),
      { gx: 13, gy: 10 },
      0,
      'grid',
      ASSET_MAP
    );
    expect(adjacent.valid).toBe(true);

    // Verify ground center anchor coordinate
    expect(
      getAssetAnchorWorld(
        placed!.position,
        getRotatedFootprint(forestPatch.footprint, placed!.rotation),
        forestPatch.anchorMode
      )
    ).toEqual(gridToWorld(11, 10.5));
  });

  it('distributes individual pack assets via Nature Brush without clusters and enforces spacing & density', () => {
    const world = createInitialWorld('Forest Valley');

    const lowDensity = generateNatureBrushObjects(world, 20, 20, {
      ...DEFAULT_NATURE_BRUSH_CONFIG,
      palette: 'mixed',
      radius: 3,
      density: 2,
      minSpacing: 1.5,
    });
    const lowDensityRepeat = generateNatureBrushObjects(world, 20, 20, {
      ...DEFAULT_NATURE_BRUSH_CONFIG,
      palette: 'mixed',
      radius: 3,
      density: 2,
      minSpacing: 1.5,
    });
    expect(lowDensity.map((o) => ({ assetId: o.assetId, pos: o.position }))).toEqual(
      lowDensityRepeat.map((o) => ({ assetId: o.assetId, pos: o.position }))
    );

    // Verify no cluster assets are spawned by the brush
    for (const obj of lowDensity) {
      expect(obj.assetType).toBe('individual');
    }

    const highDensity = generateNatureBrushObjects(world, 20, 20, {
      ...DEFAULT_NATURE_BRUSH_CONFIG,
      palette: 'flowers',
      radius: 3,
      density: 9,
      minSpacing: 0.5,
    });
    expect(highDensity.length).toBeGreaterThan(lowDensity.length);

    for (let i = 0; i < lowDensity.length; i++) {
      for (let j = i + 1; j < lowDensity.length; j++) {
        const a = lowDensity[i]!;
        const b = lowDensity[j]!;
        const ax = a.position.gx + (a.position.offsetX ?? 0);
        const ay = a.position.gy + (a.position.offsetY ?? 0);
        const bx = b.position.gx + (b.position.offsetX ?? 0);
        const by = b.position.gy + (b.position.offsetY ?? 0);
        expect(Math.hypot(ax - bx, ay - by)).toBeGreaterThanOrEqual(1.49);
      }
    }
  });

  it('groups continuous nature brush paint & erase strokes into single undo/redo steps', () => {
    const store = useEditorStore.getState();
    store.setNatureBrushConfig({
      palette: 'bushes',
      mode: 'paint',
      radius: 2,
      density: 6,
      minSpacing: 0.75,
    });

    store.beginNatureStroke();
    const count1 = store.applyNatureBrushAt(15, 15);
    const count2 = store.applyNatureBrushAt(18, 15);
    store.endNatureStroke();

    expect(count1 + count2).toBeGreaterThan(0);
    expect(useEditorStore.getState().historyPast).toHaveLength(1);
    const totalAfterPaint = useEditorStore.getState().world.objects.length;

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().world.objects).toHaveLength(0);

    useEditorStore.getState().redo();
    expect(useEditorStore.getState().world.objects).toHaveLength(totalAfterPaint);

    const inRadius = findObjectsInBrushRadius(
      useEditorStore.getState().world.objects,
      15,
      15,
      2
    );
    expect(inRadius.length).toBeGreaterThan(0);

    useEditorStore.getState().setNatureBrushConfig({ mode: 'erase', radius: 3 });
    useEditorStore.getState().beginNatureStroke();
    useEditorStore.getState().applyNatureBrushAt(15, 15);
    useEditorStore.getState().endNatureStroke();
    expect(useEditorStore.getState().world.objects.length).toBeLessThan(totalAfterPaint);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().world.objects).toHaveLength(totalAfterPaint);
  });

  it('depth-sorts tall pack trees, clusters, and buildings by ground position', () => {
    const backHouse: WorldObject = {
      id: 'house_back',
      assetId: 'house_003', // 4x3 -> [10..14, 10..13]
      position: { gx: 10, gy: 10 },
      placementMode: 'grid',
      rotation: 0,
      createdAt: 100,
    };
    const frontTree: WorldObject = {
      id: 'tree_front',
      assetId: 'tree_wild_001', // 1x1 in front of house_back
      position: { gx: 11, gy: 13 },
      placementMode: 'free',
      rotation: 0,
      createdAt: 10,
    };
    const backCluster: WorldObject = {
      id: 'cluster_back',
      assetId: 'cluster_forest_005', // 3x2 behind house_back
      position: { gx: 7, gy: 8 },
      placementMode: 'grid',
      rotation: 0,
      createdAt: 200,
    };

    const depths = computeDepthOrder([frontTree, backCluster, backHouse], ASSET_MAP);
    expect(depths.get('cluster_back')!).toBeLessThan(depths.get('house_back')!);
    expect(depths.get('house_back')!).toBeLessThan(depths.get('tree_front')!);
  });

  it('persists new pack assets and migrates/retains legacy worlds cleanly', async () => {
    const idb = new IDBFactory();
    const storage = createWorldStorage(idb);
    await storage.init();

    const store = useEditorStore.getState();
    store.placeObject('cluster_garden_001', { gx: 8, gy: 8 }, 0, 'grid', {
      flipX: true,
    });
    store.setNatureBrushConfig({
      palette: 'trees',
      mode: 'paint',
      radius: 2,
      density: 4,
      minSpacing: 1.5,
    });
    store.beginNatureStroke();
    store.applyNatureBrushAt(22, 22);
    store.endNatureStroke();

    const worldBeforeSave = useEditorStore.getState().world;
    await storage.saveWorld(worldBeforeSave);
    const loaded = await storage.loadWorld(worldBeforeSave.id);
    expect(loaded.world.objects).toHaveLength(worldBeforeSave.objects.length);

    const { json } = exportWorldToJson(worldBeforeSave);
    const parsed = parseImportedWorldJson(json, ASSET_MAP);
    expect(parsed.ok).toBe(true);

    // Test legacy migration & unmapped fallback retention
    expect(mapLegacyAssetId('tree_oak')).toBe('tree_oak_001');
    expect(Object.keys(LEGACY_ASSET_ID_MAP).length).toBeGreaterThanOrEqual(20);

    const legacyWorld = createInitialWorld('Legacy Export');
    legacyWorld.objects = [
      {
        id: 'old_oak',
        assetId: 'tree_oak',
        position: { gx: 5, gy: 5 },
        placementMode: 'grid',
        rotation: 0,
        createdAt: 1,
      },
      {
        id: 'old_palm',
        assetId: 'tree_palm', // unmapped -> retained with fallback + warning
        position: { gx: 10, gy: 10 },
        placementMode: 'free',
        rotation: 0,
        createdAt: 2,
      },
    ];

    const serializedLegacy = serializeWorld(legacyWorld);
    const migrated = deserializeWorld(serializedLegacy, ASSET_MAP);
    expect(migrated.ok).toBe(true);
    if (migrated.ok) {
      expect(migrated.world.objects).toHaveLength(2);
      expect(migrated.world.objects[0]?.assetId).toBe('tree_oak_001');
      expect(migrated.world.objects[1]?.assetId).toBe('tree_palm');
      expect(migrated.warnings.length).toBe(2);
    }

    storage.close();
  });
});
