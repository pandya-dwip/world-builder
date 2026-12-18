import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ASSET_CATALOG,
  ASSET_CATEGORIES,
  ASSET_MAP,
  detectAssetFormat,
  getAssetById,
  getAssetsByCategory,
  getAssetsByFilter,
} from '../../data/assetCatalog';
import { createWorldStorage } from '../../persistence/indexedDbStorage';
import {
  exportWorldToJson,
  parseImportedWorldJson,
} from '../../persistence/worldSerializer';
import { useEditorStore } from '../../store/editorStore';
import type { WorldObject } from '../../types/world';
import { computeDepthOrder } from '../depthSort';
import { createInitialWorld, validatePlacement } from '../worldModel';

describe('M3-B Nature_Asset_Pack_02 & Architectural Integration', () => {
  beforeEach(() => {
    useEditorStore.getState().resetStoreForTesting();
  });

  it('registers all 307 baseline assets plus Nature Pack 03 and Roads Pack 03 uniquely across 17 enabled categories', () => {
    expect(ASSET_CATALOG).toHaveLength(869);
    expect(ASSET_CATEGORIES).toHaveLength(17);
    expect(ASSET_CATEGORIES.every((c) => c.available)).toBe(true);

    expect(getAssetsByCategory('residential')).toHaveLength(73);
    expect(getAssetsByCategory('commercial')).toHaveLength(35);
    expect(getAssetsByCategory('public')).toHaveLength(14);
    expect(getAssetsByCategory('infrastructure')).toHaveLength(52);
    expect(getAssetsByCategory('landscapes')).toHaveLength(16);
    expect(getAssetsByCategory('water')).toHaveLength(27);
    expect(getAssetsByCategory('jungle')).toHaveLength(28);
    expect(getAssetsByCategory('nature')).toHaveLength(16);
    expect(getAssetsByCategory('farming')).toHaveLength(22);
    expect(getAssetsByCategory('landmarks')).toHaveLength(20);
    expect(getAssetsByCategory('decorations')).toHaveLength(97);
    expect(getAssetsByCategory('environments')).toHaveLength(16);

    const uniqueIds = new Set(ASSET_CATALOG.map((a) => a.id));
    expect(uniqueIds.size).toBe(ASSET_CATALOG.length);

    // Every asset should have non-empty image path, sprite dimensions, and positive footprint
    for (const asset of ASSET_CATALOG) {
      expect(asset.image.startsWith('/assets/')).toBe(true);
      expect(asset.spriteSize.width).toBeGreaterThan(0);
      expect(asset.spriteSize.height).toBeGreaterThan(0);
      expect(asset.footprint.width).toBeGreaterThanOrEqual(1);
      expect(asset.footprint.height).toBeGreaterThanOrEqual(1);
    }
  });

  it('exposes modular connection metadata and accurate format/scale metadata', () => {
    const mansion = getAssetById('house_mansion_01')!;
    expect(mansion).toBeDefined();
    expect(detectAssetFormat(mansion)).toBe('png');
    expect(mansion.renderScale).toBe(0.4631); // fitted so its lawn spans exactly the 4-tile footprint
    expect(mansion.footprint).toEqual({ width: 4, height: 3 });
    expect(mansion.anchorMode).toBe('center');
    expect(mansion.rotatable).toBe(true);

    const straightRoad = getAssetById('road_straight_nwse_01')!;
    expect(straightRoad.assetType).toBe('modular');
    expect(detectAssetFormat(straightRoad)).toBe('svg');
    expect(straightRoad.surfaceLayer).toBe('ground');
    expect(straightRoad.connections?.edges).toEqual(['NW', 'SE']);
    expect(straightRoad.rotatable).toBe(false); // Separate variant files

    const woodenBridge = getAssetById('bridge_wooden_01')!;
    expect(woodenBridge.assetType).toBe('modular');
    expect(woodenBridge.connections?.edges).toEqual(['NW', 'SE']);
    expect(woodenBridge.rotatable).toBe(true);

    expect(getAssetsByFilter({ typeFilter: 'modular' }).length).toBe(373); // 82 Pack 02 + 5 Nature Pack 03 + 286 Roads Pack 03
    expect(getAssetsByFilter({ typeFilter: 'cluster' }).length).toBe(36); // 18 prior + 5 Estates + 8 Residential + 5 Pedestrian Groups
  });

  it('enforces large mansion and composition footprints across chunk boundaries', () => {
    const world = createInitialWorld('Estate Test');
    const mansion = getAssetById('house_mansion_01')!; // 4x3
    const envVillage = getAssetById('env_mountain_village_01')!; // 8x8

    // Span chunk boundary between chunk_0_0 (0..31) and chunk_1_1 (32..63)
    const crossChunkValid = validatePlacement(
      world,
      mansion,
      { gx: 30, gy: 30 },
      0,
      'grid',
      ASSET_MAP
    );
    expect(crossChunkValid.valid).toBe(true);
    expect(crossChunkValid.occupiedCells).toHaveLength(12);

    // Place mansion at (30, 30) and confirm rotated overlap is blocked
    const worldWithMansion = {
      ...world,
      objects: [
        {
          id: 'obj_mansion',
          assetId: 'house_mansion_01',
          assetType: 'individual' as const,
          position: { gx: 30, gy: 30 },
          placementMode: 'grid' as const,
          rotation: 0 as const,
          createdAt: 1,
        },
      ],
    };

    const overlappingRot = validatePlacement(
      worldWithMansion,
      mansion,
      { gx: 32, gy: 29 },
      90, // swaps to 3x4 (x: 32..34, y: 29..32) which overlaps x=32..33, y=30..32
      'grid',
      ASSET_MAP
    );
    expect(overlappingRot.valid).toBe(false);
    expect(overlappingRot.reason).toBe('occupied');

    // Out-of-bounds test for large 8x8 environment composition
    const outOfBounds = validatePlacement(
      world,
      envVillage,
      { gx: 58, gy: 58 },
      0,
      'grid',
      ASSET_MAP
    );
    expect(outOfBounds.valid).toBe(false);
    expect(outOfBounds.reason).toBe('out_of_bounds');
  });

  it('allows bridges to span compatible river ground tiles while sorting rivers strictly below bridges and buildings', () => {
    const store = useEditorStore.getState();

    // Place 2 river tiles at (10, 10) and (10, 11)
    const river1 = store.placeObject('river_straight_nesw_01', { gx: 10, gy: 10 }, 0, 'grid');
    const river2 = store.placeObject('river_straight_nesw_01', { gx: 10, gy: 11 }, 0, 'grid');
    expect(river1).not.toBeNull();
    expect(river2).not.toBeNull();

    // Place a 2x1 wooden bridge spanning across (10, 10) -> occupies (10,10) and (11,10)
    const bridge = store.placeObject('bridge_wooden_01', { gx: 10, gy: 10 }, 0, 'grid');
    expect(bridge).not.toBeNull();

    // Placing a house over the river or bridge must still fail
    const blockedHouse = store.placeObject('house_japanese_01', { gx: 9, gy: 10 }, 0, 'grid');
    expect(blockedHouse).toBeNull();

    // Place tall mountain & mansion behind/in front to verify ground-anchor sorting
    const mountain = store.placeObject('mountain_snow_01', { gx: 4, gy: 4 }, 0, 'grid');
    const mansion = store.placeObject('house_mansion_01', { gx: 12, gy: 12 }, 0, 'grid');
    const pagoda = store.placeObject('temple_pagoda_01', { gx: 8, gy: 13 }, 0, 'grid');
    expect(mountain && mansion && pagoda).toBeTruthy();

    const objects = useEditorStore.getState().world.objects;
    const depth = computeDepthOrder(objects, ASSET_MAP, 6000, 10);

    // Ground tiles strictly below structures & bridges
    expect(depth.get(river1!.id)!).toBeLessThan(6000);
    expect(depth.get(river2!.id)!).toBeLessThan(6000);
    expect(depth.get(bridge!.id)!).toBeGreaterThanOrEqual(6000);

    // Back-to-front painter's order on structures: mountain (4,4) < bridge (10,10) < pagoda (10,13) & mansion (12,12)
    expect(depth.get(mountain!.id)!).toBeLessThan(depth.get(bridge!.id)!);
    expect(depth.get(bridge!.id)!).toBeLessThan(depth.get(mansion!.id)!);
    expect(depth.get(bridge!.id)!).toBeLessThan(depth.get(pagoda!.id)!);
  });

  it('persists and round-trips Pack 02 buildings, modular tiles, and compositions through JSON and IndexedDB', async () => {
    const store = useEditorStore.getState();

    store.placeObject('house_mansion_01', { gx: 8, gy: 8 }, 90, 'grid', { flipX: true });
    store.placeObject('shop_bakery_01', { gx: 14, gy: 10 }, 0, 'grid');
    store.placeObject('town_hall_01', { gx: 18, gy: 8 }, 0, 'grid');
    store.placeObject('road_straight_nwse_01', { gx: 14, gy: 13 }, 0, 'grid');
    store.placeObject('mountain_waterfall_01' in ASSET_MAP ? 'mountain_waterfall_01' : 'waterfall_large_01', { gx: 24, gy: 6 }, 0, 'grid');
    store.placeObject('env_jungle_road_01', { gx: 30, gy: 20 }, 0, 'grid');

    const world = useEditorStore.getState().world;
    expect(world.objects).toHaveLength(6);

    // JSON export/import round-trip
    const { json } = exportWorldToJson(world);
    const parsed = parseImportedWorldJson(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.world.objects).toHaveLength(6);
    expect(parsed.world.objects.find((o) => o.assetId === 'house_mansion_01')?.rotation).toBe(90);
    expect(parsed.world.objects.find((o) => o.assetId === 'road_straight_nwse_01')?.assetType).toBe('modular');
    expect(parsed.world.objects.find((o) => o.assetId === 'env_jungle_road_01')?.assetType).toBe('cluster');

    // IndexedDB save/load round-trip
    const storage = createWorldStorage(new IDBFactory());
    await storage.init();
    const saved = await storage.saveWorld(world);
    expect(saved.id).toBe(world.id);
    expect(saved.objectCount).toBe(6);

    const loaded = await storage.loadWorld(world.id);
    expect(loaded.recoveredFromBackup).toBe(false);
    expect(loaded.world.objects).toHaveLength(6);
    const restoredObjects: WorldObject[] = loaded.world.objects;
    expect(restoredObjects.map((o) => o.assetId)).toEqual(world.objects.map((o) => o.assetId));
    storage.close();
  });
});
