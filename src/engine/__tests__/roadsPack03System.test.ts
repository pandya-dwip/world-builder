import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ASSET_CATALOG,
  ASSET_MAP,
  CATEGORY_TREE,
  detectAssetFormat,
  getAssetById,
  getAssetsByCategory,
  getSubcategoriesForCategory,
} from '../../data/assetCatalog';
import { createWorldStorage } from '../../persistence/indexedDbStorage';
import { exportWorldToJson, parseImportedWorldJson } from '../../persistence/worldSerializer';
import { useEditorStore } from '../../store/editorStore';
import { computeDepthOrder } from '../depthSort';
import { getAssetAnchorWorld, gridToWorld } from '../isoMath';
import {
  evaluateRoadPlacementConnections,
  getDirectionTextureKey,
  getNextOrientationVariantId,
  rotationToIsoDirection,
} from '../roadSystem';
import { createInitialWorld, validatePlacement } from '../worldModel';

describe('Roads_Transportation_Asset_Pack_03 (M6) Integration', () => {
  beforeEach(() => {
    useEditorStore.getState().resetStoreForTesting();
  });

  it('registers all 453 playable Pack 03 assets with unique IDs, formats, and dynamic categories', () => {
    const pack03 = ASSET_CATALOG.filter((a) => a.image.startsWith('/assets/roads-pack-03/'));
    expect(pack03).toHaveLength(453);
    expect(pack03.filter((a) => detectAssetFormat(a) === 'svg')).toHaveLength(54);
    expect(pack03.filter((a) => detectAssetFormat(a) === 'png')).toHaveLength(399);

    const uniqueIds = new Set(ASSET_CATALOG.map((a) => a.id));
    expect(uniqueIds.size).toBe(ASSET_CATALOG.length);

    const categoryIds = CATEGORY_TREE.map((c) => c.id);
    expect(categoryIds).toContain('roads');
    expect(categoryIds).toContain('vehicles');
    expect(categoryIds).toContain('pedestrians');
    expect(categoryIds).toContain('roadside_objects');
    expect(categoryIds).toContain('transport_facilities');

    expect(getAssetsByCategory('roads')).toHaveLength(267);
    expect(getAssetsByCategory('vehicles')).toHaveLength(57);
    expect(getAssetsByCategory('pedestrians')).toHaveLength(36);
    expect(getAssetsByCategory('roadside_objects')).toHaveLength(64);
    expect(getAssetsByCategory('transport_facilities')).toHaveLength(29);

    const roadSubs = getSubcategoriesForCategory('roads').map((s) => s.id);
    expect(roadSubs).toEqual(
      expect.arrayContaining([
        'basic',
        'corners',
        'junctions',
        'roundabouts',
        'sidewalks',
        'crossings',
        'road_markings',
        'surface_variants',
      ])
    );

    const walkingCycles = getAssetsByCategory('pedestrians', '', 'all', 'walking_cycles');
    expect(walkingCycles).toHaveLength(8);
    expect(walkingCycles[0]!.animation).toBeDefined();
    expect(walkingCycles[0]!.animation?.frames).toBe(4);
    expect(walkingCycles[0]!.animation?.suggestedFps).toBe(6);
  });

  it('resolves north-corner anchors for roads and plates at world grid corners', () => {
    const road = getAssetById('road_town_straight_NW-SE')!;
    expect(road.anchorMode).toBe('north');
    expect(road.renderScale).toBe(0.25);

    const anchor = getAssetAnchorWorld({ gx: 10, gy: 12 }, road.footprint, road.anchorMode);
    expect(anchor).toEqual(gridToWorld(9.5, 11.5));

    const multiRoad = getAssetById('road_city_straight_long3_NW-SE')!;
    expect(multiRoad.footprint).toEqual({ width: 3, height: 2 });
    expect(multiRoad.anchorMode).toBe('north');
    expect(
      getAssetAnchorWorld({ gx: 10, gy: 12 }, multiRoad.footprint, multiRoad.anchorMode)
    ).toEqual(gridToWorld(9.5, 11.5));
  });

  it('evaluates modular road connectivity points across matching and mismatched neighbors', () => {
    const roadAsset = getAssetById('road_town_straight_NW-SE')!;
    const villageRoadAsset = getAssetById('road_village_straight_NW-SE')!;

    const placedRoad = {
      id: 'road_a',
      assetId: roadAsset.id,
      position: { gx: 10, gy: 10 },
      rotation: 0 as const,
      placementMode: 'grid' as const,
      createdAt: 1,
    };

    const adjacentMatch = evaluateRoadPlacementConnections(
      roadAsset,
      { gx: 11, gy: 10 },
      [placedRoad],
      ASSET_MAP
    );
    expect(adjacentMatch.find((c) => c.connection.edge === 'NW')?.status).toBe('matched');
    expect(adjacentMatch.find((c) => c.connection.edge === 'SE')?.status).toBe('open');

    const classMismatch = evaluateRoadPlacementConnections(
      villageRoadAsset,
      { gx: 11, gy: 10 },
      [placedRoad],
      ASSET_MAP
    );
    expect(classMismatch.some((c) => c.status === 'class_mismatch')).toBe(true);
  });

  it('allows markings, decals, vehicles, and pedestrians on road cells while blocking invalid overlaps', () => {
    const world = createInitialWorld('Traffic Test');
    const road = getAssetById('road_town_straight_NW-SE')!;
    const marking = getAssetById('marking_lane_separator_dashed_white_NW-SE')!;
    const manhole = getAssetById('prop_manhole_cover')!;
    const car = getAssetById('vehicle_compact_car_01')!;
    const pedestrian = getAssetById('ped_adult_man_walk')!;
    const house = getAssetById('house_001')!;

    world.objects.push({
      id: 'road_1',
      assetId: road.id,
      position: { gx: 8, gy: 8 },
      rotation: 0,
      placementMode: 'grid',
      createdAt: 1,
    });

    // Markings and manholes share road tiles cleanly
    expect(
      validatePlacement(world, marking, { gx: 8, gy: 8 }, 0, 'grid', ASSET_MAP).valid
    ).toBe(true);
    expect(
      validatePlacement(world, manhole, { gx: 8, gy: 8 }, 0, 'grid', ASSET_MAP).valid
    ).toBe(true);

    // Vehicles and pedestrians share road tiles cleanly
    expect(
      validatePlacement(world, car, { gx: 8, gy: 8 }, 0, 'grid', ASSET_MAP).valid
    ).toBe(true);
    expect(
      validatePlacement(world, pedestrian, { gx: 8, gy: 8 }, 0, 'grid', ASSET_MAP).valid
    ).toBe(true);

    // Buildings cannot be placed on top of a road cell in grid mode
    expect(
      validatePlacement(world, house, { gx: 8, gy: 8 }, 0, 'grid', ASSET_MAP).valid
    ).toBe(false);

    // Once a vehicle is grid-placed on (8, 8), another grid-snapped vehicle cannot occupy (8, 8),
    // but free-mode overlap still allows multi-lane / pedestrian co-location
    world.objects.push({
      id: 'car_1',
      assetId: car.id,
      position: { gx: 8, gy: 8 },
      rotation: 0,
      placementMode: 'grid',
      createdAt: 2,
    });
    expect(
      validatePlacement(world, car, { gx: 8, gy: 8 }, 0, 'grid', ASSET_MAP).valid
    ).toBe(false);
    expect(
      validatePlacement(world, car, { gx: 8, gy: 8, offsetX: 0.25, offsetY: -0.15 }, 0, 'free', ASSET_MAP).valid
    ).toBe(true);
  });

  it('sorts roads < markings < decals < vehicles/pedestrians/buildings in depth order', () => {
    const world = createInitialWorld('Depth Test');
    world.objects = [
      { id: 'car_front', assetId: 'vehicle_compact_car_01', position: { gx: 10, gy: 10 }, rotation: 0, placementMode: 'grid', createdAt: 4 },
      { id: 'road_bg', assetId: 'road_town_straight_NW-SE', position: { gx: 10, gy: 10 }, rotation: 0, placementMode: 'grid', createdAt: 1 },
      { id: 'marking_mid', assetId: 'marking_lane_separator_dashed_white_NW-SE', position: { gx: 10, gy: 10 }, rotation: 0, placementMode: 'grid', createdAt: 2 },
      { id: 'decal_top', assetId: 'prop_manhole_cover', position: { gx: 10, gy: 10 }, rotation: 0, placementMode: 'grid', createdAt: 3 },
      { id: 'car_behind', assetId: 'vehicle_sedan_01', position: { gx: 9, gy: 10 }, rotation: 0, placementMode: 'grid', createdAt: 5 },
    ];

    const order = computeDepthOrder(world.objects, ASSET_MAP, 6000, 10, 2500, 3800);
    expect(order.get('road_bg')!).toBeLessThan(order.get('marking_mid')!);
    expect(order.get('marking_mid')!).toBeLessThan(order.get('decal_top')!);
    expect(order.get('decal_top')!).toBeLessThan(order.get('car_behind')!);
    expect(order.get('car_behind')!).toBeLessThan(order.get('car_front')!);
  });

  it('supports directional sprite rotation and orientationVariant cycling with undo/redo and persistence', async () => {
    const car = getAssetById('vehicle_compact_car_01')!;
    expect(rotationToIsoDirection(0)).toBe('SE');
    expect(rotationToIsoDirection(90)).toBe('SW');
    expect(rotationToIsoDirection(180)).toBe('NW');
    expect(rotationToIsoDirection(270)).toBe('NE');
    expect(getDirectionTextureKey(car, 0)).toBe('vehicle_compact_car_01');
    expect(getDirectionTextureKey(car, 90)).toBe('vehicle_compact_car_01__SW');
    expect(getDirectionTextureKey(car, 270)).toBe('vehicle_compact_car_01__NE');

    const roadAsset = getAssetById('road_city_straight_NW-SE')!;
    expect(getNextOrientationVariantId(roadAsset)).toBe('road_city_straight_NE-SW');

    const store = useEditorStore.getState();
    store.selectAsset('road_city_straight_NW-SE');
    const roadObj = store.placeObject('road_city_straight_NW-SE', { gx: 12, gy: 12 }, 0, 'grid');
    expect(roadObj).toBeTruthy();

    // Rotate 1x2 city road to 2x1 NE-SW variant via orientationVariants
    store.selectObject(roadObj!.id);
    expect(store.rotateSelectedObject()).toBe(true);
    expect(useEditorStore.getState().world.objects.find((o) => o.id === roadObj!.id)?.assetId).toBe(
      'road_city_straight_NE-SW'
    );

    // Undo restores NW-SE variant, redo restores NE-SW variant
    store.undo();
    expect(useEditorStore.getState().world.objects.find((o) => o.id === roadObj!.id)?.assetId).toBe(
      'road_city_straight_NW-SE'
    );
    store.redo();
    expect(useEditorStore.getState().world.objects.find((o) => o.id === roadObj!.id)?.assetId).toBe(
      'road_city_straight_NE-SW'
    );

    // Place directional vehicle and walking pedestrian, then round-trip JSON + IndexedDB
    store.selectAsset('vehicle_city_bus_01');
    const busObj = store.placeObject('vehicle_city_bus_01', { gx: 12, gy: 12 }, 0, 'grid');
    expect(busObj).toBeTruthy();
    store.selectObject(busObj!.id);
    expect(store.rotateSelectedObject()).toBe(true); // 90 deg -> SW

    store.selectAsset('ped_adult_man_walk');
    const pedObj = store.placeObject('ped_adult_man_walk', { gx: 14, gy: 12 }, 0, 'grid');
    expect(pedObj).toBeTruthy();

    const { json } = exportWorldToJson(useEditorStore.getState().world);
    const parsed = parseImportedWorldJson(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.world.objects).toHaveLength(3);
    expect(parsed.world.objects.find((o) => o.id === busObj!.id)?.rotation).toBe(90);

    const storage = createWorldStorage(new IDBFactory());
    await storage.init();
    await storage.saveWorld(parsed.world);
    const loaded = await storage.loadWorld(parsed.world.id);
    expect(loaded.world.objects).toHaveLength(3);
    expect(loaded.world.objects.map((o) => o.assetId)).toEqual(
      expect.arrayContaining(['road_city_straight_NE-SW', 'vehicle_city_bus_01', 'ped_adult_man_walk'])
    );
    storage.close();
  });
});
