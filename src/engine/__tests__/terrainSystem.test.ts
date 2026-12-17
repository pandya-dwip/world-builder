import { beforeEach, describe, expect, it } from 'vitest';
import { GRASS_VARIANTS, STONE_STEP_VARIANTS } from '../../data/terrainCatalog';
import { useEditorStore } from '../../store/editorStore';
import type { GrassVariantId, StoneStepVariantId, TerrainType } from '../../types/world';
import { DEFAULT_WORLD_CONFIG, gridToWorld, screenToWorld, worldToScreen } from '../isoMath';
import {
  getBrushAnchorFromWorld,
  getBrushCells,
  resolveTileTransitions,
  selectAutoGrassVariant,
  selectAutoStoneStepVariant,
  shouldFeatherNeighborOntoTile,
} from '../terrainSystem';
import {
  chunkKey,
  createInitialWorld,
  getTerrainAt,
  getTerrainTileAt,
  paintTerrainBrush,
} from '../worldModel';

describe('terrainSystem & terrain painting', () => {
  beforeEach(() => {
    useEditorStore.getState().resetStoreForTesting();
  });

  it('computes brush cells accurately for 1x1, 2x2, 3x3 and 5x5 brushes', () => {
    expect(getBrushCells(10, 10, 1)).toEqual([{ gx: 10, gy: 10 }]);
    expect(getBrushCells(10, 10, 2)).toHaveLength(4);
    expect(getBrushCells(10, 10, 3)).toHaveLength(9);
    expect(getBrushCells(10, 10, 5)).toHaveLength(25);

    const cells3 = getBrushCells(10, 10, 3);
    expect(cells3).toContainEqual({ gx: 10, gy: 10 });
    expect(cells3).toContainEqual({ gx: 12, gy: 12 });

    // Anchor centering from world pixel coordinates
    const center10 = gridToWorld(10, 10);
    expect(getBrushAnchorFromWorld(center10, 1)).toEqual({ gx: 10, gy: 10 });
    expect(getBrushAnchorFromWorld(center10, 3)).toEqual({ gx: 9, gy: 9 });
    expect(getBrushAnchorFromWorld(center10, 5)).toEqual({ gx: 8, gy: 8 });
  });

  it('paints individual tiles for all four terrain types', () => {
    let world = createInitialWorld();
    const terrains: TerrainType[] = ['dirt', 'sand', 'stone', 'grass'];

    terrains.forEach((terrain, idx) => {
      const res = paintTerrainBrush(world, 4 + idx, 4, 1, terrain);
      world = res.world;
      expect(getTerrainAt(world, 4 + idx, 4)).toBe(terrain);
      const tile = getTerrainTileAt(world, 4 + idx, 4);
      expect(tile?.gx).toBe(4 + idx);
      expect(tile?.gy).toBe(4);
      expect(tile?.variation).toBeGreaterThanOrEqual(0);
      expect(tile?.variation).toBeLessThanOrEqual(3);
    });
  });

  it('paints multiple tiles with 3x3 and 5x5 brushes and clips cleanly at world edges', () => {
    const world = createInitialWorld();
    const res3 = paintTerrainBrush(world, 10, 10, 3, 'sand');
    expect(res3.changedCount).toBe(9);
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        expect(getTerrainAt(res3.world, 10 + dx, 10 + dy)).toBe('sand');
      }
    }

    // 5x5 brush anchored at (-1, -1) clips to 4x4 = 16 in-bounds tiles
    const resEdge = paintTerrainBrush(res3.world, -1, -1, 5, 'stone');
    expect(resEdge.changedCount).toBe(16);
    expect(getTerrainAt(resEdge.world, 0, 0)).toBe('stone');
    expect(getTerrainAt(resEdge.world, 3, 3)).toBe('stone');
    expect(getTerrainAt(resEdge.world, -1, 0)).toBeNull();
  });

  it('updates ONLY affected chunks when painting inside a chunk vs across chunk boundaries', () => {
    const initial = createInitialWorld();

    // Interior paint strictly inside chunk (0,0) -> only chunk (0,0) should update
    const interior = paintTerrainBrush(initial, 10, 10, 3, 'dirt');
    expect(interior.affectedChunkKeys).toEqual([chunkKey(0, 0)]);
    expect(interior.world.chunks[chunkKey(0, 0)]?.revision).toBe(1);
    expect(interior.world.chunks[chunkKey(1, 0)]).toBe(initial.chunks[chunkKey(1, 0)]);
    expect(interior.world.chunks[chunkKey(0, 1)]).toBe(initial.chunks[chunkKey(0, 1)]);
    expect(interior.world.chunks[chunkKey(1, 1)]).toBe(initial.chunks[chunkKey(1, 1)]);

    // Cross-boundary paint bridging chunk (0,0) and chunk (1,0) at gx=31..32
    const cross = paintTerrainBrush(interior.world, 31, 10, 2, 'sand');
    expect(cross.changedCount).toBe(4);
    expect(new Set(cross.affectedChunkKeys)).toEqual(
      new Set([chunkKey(0, 0), chunkKey(1, 0)])
    );
    expect(cross.world.chunks[chunkKey(0, 1)]).toBe(initial.chunks[chunkKey(0, 1)]);
    expect(cross.world.chunks[chunkKey(1, 1)]).toBe(initial.chunks[chunkKey(1, 1)]);
    expect(getTerrainAt(cross.world, 31, 10)).toBe('sand');
    expect(getTerrainAt(cross.world, 32, 10)).toBe('sand');
  });

  it('erases painted terrain back to default grass', () => {
    const store = useEditorStore.getState();
    store.setSelectedTerrain('stone');
    store.setTerrainBrushSize(2);
    store.applyTerrainBrushAt(6, 6);
    expect(getTerrainAt(useEditorStore.getState().world, 6, 6)).toBe('stone');

    store.setTerrainPaintMode('erase');
    store.applyTerrainBrushAt(6, 6);
    expect(getTerrainAt(useEditorStore.getState().world, 6, 6)).toBe('grass');
    expect(getTerrainAt(useEditorStore.getState().world, 7, 7)).toBe('grass');
  });

  it('resolves deterministic terrain transitions for all six terrain pair combinations', () => {
    const pairs: Array<[TerrainType, TerrainType]> = [
      ['grass', 'dirt'],
      ['grass', 'sand'],
      ['grass', 'stone'],
      ['dirt', 'sand'],
      ['dirt', 'stone'],
      ['sand', 'stone'],
    ];

    for (const [a, b] of pairs) {
      const aOverB = shouldFeatherNeighborOntoTile(b, a);
      const bOverA = shouldFeatherNeighborOntoTile(a, b);
      // Exactly one direction feathers per distinct pair
      expect(aOverB !== bOverA).toBe(true);
    }

    expect(shouldFeatherNeighborOntoTile('grass', 'grass')).toBe(false);
    expect(shouldFeatherNeighborOntoTile('dirt', null)).toBe(false);

    // Verify full 4-neighbor transition edges on a dirt tile surrounded by grass & sand
    let world = createInitialWorld();
    world = paintTerrainBrush(world, 10, 10, 1, 'dirt').world;
    world = paintTerrainBrush(world, 11, 10, 1, 'sand').world; // east
    const tile = getTerrainTileAt(world, 10, 10)!;
    expect(tile.transitions).toEqual({
      north: 'grass',
      east: 'sand',
      south: 'grass',
      west: 'grass',
    });

    // Direct resolver check
    const direct = resolveTileTransitions('stone', 5, 5, (gx, gy) =>
      gx === 5 && gy === 4 ? 'dirt' : 'stone'
    );
    expect(direct).toEqual({ north: 'dirt' });
  });

  it('groups a continuous drag stroke into a single undo/redo history step and preserves building history', () => {
    const store = useEditorStore.getState();

    // 1. Place a building first
    const house = store.placeObject('house_001', { gx: 20, gy: 20 }, 0, 'grid');
    expect(house).not.toBeNull();
    expect(useEditorStore.getState().historyPast).toHaveLength(1);

    // 2. Perform a multi-tile continuous drag stroke (including duplicate calls on same anchor)
    store.setSelectedTerrain('sand');
    store.setTerrainBrushSize(1);
    store.beginTerrainStroke();
    store.applyTerrainBrushAt(5, 5);
    expect(store.applyTerrainBrushAt(5, 5)).toBe(0); // duplicate over same tile is a no-op
    store.applyTerrainBrushAt(6, 5);
    store.applyTerrainBrushAt(7, 5);
    store.endTerrainStroke();

    // Entire stroke counts as 1 logical history action
    expect(useEditorStore.getState().historyPast).toHaveLength(2);
    expect(getTerrainAt(useEditorStore.getState().world, 5, 5)).toBe('sand');
    expect(getTerrainAt(useEditorStore.getState().world, 7, 5)).toBe('sand');

    // Undo reverts the entire terrain stroke while keeping the house
    useEditorStore.getState().undo();
    expect(getTerrainAt(useEditorStore.getState().world, 5, 5)).toBe('grass');
    expect(getTerrainAt(useEditorStore.getState().world, 7, 5)).toBe('grass');
    expect(useEditorStore.getState().world.objects).toHaveLength(1);

    // Redo restores the entire terrain stroke
    useEditorStore.getState().redo();
    expect(getTerrainAt(useEditorStore.getState().world, 5, 5)).toBe('sand');
    expect(getTerrainAt(useEditorStore.getState().world, 7, 5)).toBe('sand');

    // Undo twice also undoes the house placement
    useEditorStore.getState().undo();
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().world.objects).toHaveLength(0);
  });

  it('maintains terrain brush coordinate accuracy across camera zoom and pan levels', () => {
    const cameras = [
      { scrollX: 0, scrollY: 0, zoom: 0.45, width: 1280, height: 720 },
      { scrollX: 340, scrollY: 210, zoom: 1.0, width: 1280, height: 720 },
      { scrollX: -180, scrollY: 420, zoom: 2.2, width: 1440, height: 900 },
    ];

    for (const cam of cameras) {
      const targetTile = { gx: 28, gy: 19 };
      const worldPt = gridToWorld(targetTile.gx, targetTile.gy, DEFAULT_WORLD_CONFIG);
      const screenPt = worldToScreen(worldPt.x, worldPt.y, cam);
      const recoveredWorld = screenToWorld(screenPt.x, screenPt.y, cam);

      expect(getBrushAnchorFromWorld(recoveredWorld, 1, DEFAULT_WORLD_CONFIG)).toEqual(
        targetTile
      );
      expect(getBrushAnchorFromWorld(recoveredWorld, 3, DEFAULT_WORLD_CONFIG)).toEqual({
        gx: 27,
        gy: 18,
      });
    }
  });

  it('deterministically selects automatic grass and stone-step variations without identical clusters', () => {
    const g1 = selectAutoGrassVariant(12, 18, 4242);
    const g2 = selectAutoGrassVariant(12, 18, 4242);
    expect(g1).toBe(g2);

    // Anti-clustering: if west & north neighbors share the raw candidate, shifts away
    const antiCluster = selectAutoGrassVariant(12, 18, 4242, () => g1);
    expect(antiCluster).not.toBe(g1);

    // Automatic stone steps avoid repeating immediate neighbors
    const s1 = selectAutoStoneStepVariant(10, 10, 4242);
    const sNeighbor = selectAutoStoneStepVariant(11, 10, 4242, (nx, ny) =>
      nx === 10 && ny === 10 ? s1 : null
    );
    expect(sNeighbor).not.toBe(s1);
  });

  it('paints all 7 manual grass variations and all 10 stone-step shapes on a grass base', () => {
    const store = useEditorStore.getState();

    // Paint all 7 grass variations manually
    expect(GRASS_VARIANTS).toHaveLength(7);
    GRASS_VARIANTS.forEach((gv, idx) => {
      store.setTerrainBrushCategory('grass');
      store.setSelectedGrassVariant(gv.id, true);
      store.applyTerrainBrushAt(2 + idx, 3);
      const tile = getTerrainTileAt(useEditorStore.getState().world, 2 + idx, 3);
      expect(tile?.type).toBe('grass');
      expect(tile?.grassVariant).toBe(gv.id);
      expect(tile?.grassVariationMode).toBe('manual');
    });

    // Paint all 10 stone-step shapes manually over mossy grass while keeping underlying grass
    expect(STONE_STEP_VARIANTS).toHaveLength(10);
    store.setTerrainBrushCategory('grass');
    store.setSelectedGrassVariant('mossy', true);
    store.setTerrainBrushSize(1);
    STONE_STEP_VARIANTS.forEach((_step, idx) => {
      store.applyTerrainBrushAt(5 + idx, 8);
    });

    store.setTerrainBrushCategory('grass_steps');
    STONE_STEP_VARIANTS.forEach((step, idx) => {
      store.setSelectedStoneStepVariant(step.id as StoneStepVariantId, true);
      store.applyTerrainBrushAt(5 + idx, 8);
      const tile = getTerrainTileAt(useEditorStore.getState().world, 5 + idx, 8);
      expect(tile?.type).toBe('grass');
      expect(tile?.grassVariant).toBe('mossy');
      expect(tile?.stoneStep).toBe(step.id);
      expect(tile?.stoneStepMode).toBe('manual');
    });

    // Verify chunk isolation when painting stone steps inside chunk (0,0)
    const beforeWorld = useEditorStore.getState().world;
    store.applyTerrainBrushAt(10, 10);
    const afterWorld = useEditorStore.getState().world;
    expect(afterWorld.chunks[chunkKey(1, 0)]).toBe(beforeWorld.chunks[chunkKey(1, 0)]);

    // Erasing while on grass_steps removes stone steps while preserving mossy grass base
    store.setTerrainPaintMode('erase');
    store.applyTerrainBrushAt(5, 8);
    const erasedTile = getTerrainTileAt(useEditorStore.getState().world, 5, 8);
    expect(erasedTile?.type).toBe('grass');
    expect(erasedTile?.grassVariant).toBe('mossy');
    expect(erasedTile?.stoneStep).toBeUndefined();
  });

  it('preserves manual grass variations when switching back from auto mode', () => {
    const store = useEditorStore.getState();
    store.setTerrainBrushCategory('grass');
    store.setSelectedGrassVariant('flowering', true);
    store.applyTerrainBrushAt(4, 4);

    const manualTile = getTerrainTileAt(useEditorStore.getState().world, 4, 4);
    expect(manualTile?.grassVariant).toBe('flowering');

    store.setGrassVariationMode('auto');
    store.applyTerrainBrushAt(5, 4);
    const autoTile = getTerrainTileAt(useEditorStore.getState().world, 5, 4);
    expect(autoTile?.grassVariationMode).toBe('auto');
    // Previously painted manual tile remains flowering
    expect(getTerrainTileAt(useEditorStore.getState().world, 4, 4)?.grassVariant).toBe(
      'flowering' as GrassVariantId
    );
  });
});
