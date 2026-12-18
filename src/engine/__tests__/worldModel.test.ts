import { beforeEach, describe, expect, it } from 'vitest';
import { ASSET_MAP } from '../../data/assetCatalog';
import { useEditorStore } from '../../store/editorStore';
import type { AssetDefinition, WorldObject } from '../../types/world';
import { computeDepthOrder } from '../depthSort';
import {
  addChunkToWorld,
  createInitialWorld,
  findObjectAtGridPoint,
  getTerrainAt,
  getTerrainTileAt,
  isTileInWorld,
  paintTerrainBrush,
  validatePlacement,
} from '../worldModel';

describe('worldModel & placement', () => {
  beforeEach(() => {
    useEditorStore.getState().resetStoreForTesting();
  });

  it('initializes a 2x2 chunk world of 32x32 grass tiles', () => {
    const world = createInitialWorld('Test Village');
    expect(Object.keys(world.chunks)).toHaveLength(4);
    expect(isTileInWorld(world, 0, 0)).toBe(true);
    expect(isTileInWorld(world, 63, 63)).toBe(true);
    expect(isTileInWorld(world, -1, 0)).toBe(false);
    expect(isTileInWorld(world, 64, 0)).toBe(false);

    const terrain = getTerrainAt(world, 10, 10);
    expect(terrain).toBe('grass');
  });

  it('bulk-erases every unlocked object overlapping a dragged grid box in one undo step', () => {
    const store = useEditorStore.getState();
    const a = store.placeObject('house_001', { gx: 10, gy: 10 }, 0, 'grid')!; // 2x2: 10..11
    const b = store.placeObject('house_001', { gx: 14, gy: 10 }, 0, 'grid')!;
    const locked = store.placeObject('house_001', { gx: 10, gy: 14 }, 0, 'grid')!;
    const outside = store.placeObject('house_001', { gx: 20, gy: 20 }, 0, 'grid')!;
    useEditorStore.getState().toggleObjectLock(locked.id);

    // Box from (11,11) to (14,14) touches a, b and locked by one tile each; outside is untouched
    expect(useEditorStore.getState().deleteObjectsInGridRect({ gx: 14, gy: 14 }, { gx: 11, gy: 11 })).toBe(2);
    const ids = () => useEditorStore.getState().world.objects.map((o) => o.id).sort();
    expect(ids()).toEqual([locked.id, outside.id].sort());

    useEditorStore.getState().undo();
    expect(ids()).toEqual([a.id, b.id, locked.id, outside.id].sort());
  });

  it('terrain erase restores grass that blends with the untouched ground (no leftover marks)', () => {
    const erase = { grassVariationMode: 'auto', restoreWorldGrass: true } as const;
    const variantsAround = (w: ReturnType<typeof createInitialWorld>) => {
      const out: (string | undefined)[] = [];
      for (let gx = 16; gx <= 24; gx++)
        for (let gy = 16; gy <= 24; gy++) out.push(getTerrainTileAt(w, gx, gy)!.grassVariant);
      return out;
    };

    // Fresh world: erasing painted dirt brings back the exact auto-varied grass
    const fresh = createInitialWorld();
    const dirt = paintTerrainBrush(fresh, 20, 20, 5, 'dirt').world;
    expect(variantsAround(paintTerrainBrush(dirt, 20, 20, 5, 'grass', erase).world)).toEqual(variantsAround(fresh));

    // Older saves load as uniform 'fresh' grass: erased tiles must stay 'fresh' instead of auto-varied patches
    const legacy = createInitialWorld();
    for (const chunk of Object.values(legacy.chunks)) for (const t of chunk.tiles) t.grassVariant = 'fresh';
    const legacyDirt = paintTerrainBrush(legacy, 20, 20, 5, 'dirt').world;
    const restored = variantsAround(paintTerrainBrush(legacyDirt, 20, 20, 5, 'grass', erase).world);
    expect(new Set(restored)).toEqual(new Set(['fresh']));
  });

  it('supports adding additional chunks for future world expansion', () => {
    const world = createInitialWorld();
    const expanded = addChunkToWorld(world, 2, 0);
    expect(Object.keys(expanded.chunks)).toHaveLength(5);
    expect(isTileInWorld(expanded, 64, 0)).toBe(true);
    expect(isTileInWorld(expanded, 95, 31)).toBe(true);
  });

  it('rejects building placement outside world boundaries', () => {
    const world = createInitialWorld();
    const house1 = ASSET_MAP.get('house_001'); // 2x2

    expect(
      validatePlacement(world, house1, { gx: -1, gy: 5 }, 0, 'grid', ASSET_MAP).valid
    ).toBe(false);
    expect(
      validatePlacement(world, house1, { gx: 63, gy: 5 }, 0, 'grid', ASSET_MAP)
    ).toMatchObject({ valid: false, reason: 'out_of_bounds' });

    // Free placement overhanging negative boundary is also rejected
    expect(
      validatePlacement(
        world,
        house1,
        { gx: 0, gy: 0, offsetX: -0.25, offsetY: 0 },
        0,
        'free',
        ASSET_MAP
      )
    ).toMatchObject({ valid: false, reason: 'out_of_bounds' });

    // Placing flush against bottom-right edge (62, 62 for 2x2) is valid
    expect(
      validatePlacement(world, house1, { gx: 62, gy: 62 }, 0, 'grid', ASSET_MAP).valid
    ).toBe(true);
  });

  it('detects footprint collisions and allows adjacent non-overlapping placement', () => {
    const store = useEditorStore.getState();
    const first = store.placeObject('house_002', { gx: 10, gy: 10 }, 0, 'grid'); // 3x3: [10..12]
    expect(first).not.toBeNull();

    // Overlapping at (12, 12) should fail
    const overlapping = store.placeObject('house_001', { gx: 12, gy: 12 }, 0, 'grid');
    expect(overlapping).toBeNull();

    // Adjacent at (13, 10) should succeed
    const adjacent = store.placeObject('house_001', { gx: 13, gy: 10 }, 0, 'grid');
    expect(adjacent).not.toBeNull();
  });

  it('allows overlapping only for free-placed assets that permit overlap', () => {
    const world = createInitialWorld();
    const decorAsset: AssetDefinition = {
      id: 'bush_001',
      name: 'Garden Bush',
      category: 'decorations',
      image: '/assets/bush.svg',
      footprint: { width: 1, height: 1 },
      anchor: { x: 0.5, y: 0.9 },
      placement: 'free',
      rotatable: false,
      allowOverlap: true,
      spriteSize: { width: 48, height: 48 },
    };
    const extendedMap = new Map(ASSET_MAP);
    extendedMap.set(decorAsset.id, decorAsset);

    const houseObj: WorldObject = {
      id: 'obj_house',
      assetId: 'house_001',
      position: { gx: 5, gy: 5 },
      placementMode: 'grid',
      rotation: 0,
      createdAt: 1,
    };
    const occupiedWorld = { ...world, objects: [houseObj] };

    const res = validatePlacement(
      occupiedWorld,
      decorAsset,
      { gx: 5, gy: 5, offsetX: 0.2, offsetY: -0.1 },
      0,
      'free',
      extendedMap
    );
    expect(res.valid).toBe(true);
  });

  it('selects, moves, rotates, deletes, and undoes/redoes buildings via store', () => {
    const store = useEditorStore.getState();
    const placed = store.placeObject('house_003', { gx: 10, gy: 10 }, 0, 'grid'); // 4x3
    expect(placed).not.toBeNull();

    // Hit test inside 4x3 footprint
    const hit = findObjectAtGridPoint(
      useEditorStore.getState().world.objects,
      { gx: 12.2, gy: 11.4 },
      ASSET_MAP
    );
    expect(hit?.id).toBe(placed!.id);

    // Select & rotate (4x3 -> 3x4)
    useEditorStore.getState().selectObject(placed!.id);
    expect(useEditorStore.getState().selectedObjectId).toBe(placed!.id);
    expect(useEditorStore.getState().rotateSelectedObject()).toBe(true);
    expect(useEditorStore.getState().world.objects[0]?.rotation).toBe(90);

    // Move in free mode
    expect(
      useEditorStore
        .getState()
        .moveObject(placed!.id, { gx: 20, gy: 22, offsetX: 0.25, offsetY: -0.15 }, 90, 'free')
    ).toBe(true);
    expect(useEditorStore.getState().world.objects[0]?.position).toEqual({
      gx: 20,
      gy: 22,
      offsetX: 0.25,
      offsetY: -0.15,
    });

    // Delete & verify undo/redo
    expect(useEditorStore.getState().deleteObject(placed!.id)).toBe(true);
    expect(useEditorStore.getState().world.objects).toHaveLength(0);
    expect(useEditorStore.getState().selectedObjectId).toBeNull();

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().world.objects).toHaveLength(1);

    useEditorStore.getState().redo();
    expect(useEditorStore.getState().world.objects).toHaveLength(0);
  });

  it('orders asymmetric buildings accurately back-to-front in isometric depth sort', () => {
    const backBuilding: WorldObject = {
      id: 'back_4x3',
      assetId: 'house_003', // 4x3 -> [10..14, 10..13]
      position: { gx: 10, gy: 10 },
      placementMode: 'grid',
      rotation: 0,
      createdAt: 100,
    };
    const frontLeftBuilding: WorldObject = {
      id: 'front_left_2x2',
      assetId: 'house_001', // 2x2 -> [10..12, 13..15], strictly +gy in front of back_4x3
      position: { gx: 10, gy: 13 },
      placementMode: 'grid',
      rotation: 0,
      createdAt: 50, // Created earlier to verify sorting ignores creation order
    };

    const depths = computeDepthOrder([frontLeftBuilding, backBuilding], ASSET_MAP);
    expect(depths.get('back_4x3')!).toBeLessThan(depths.get('front_left_2x2')!);
  });
});
