import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ASSET_CATALOG,
  buildCategoryTree,
  CATEGORY_TREE,
} from '../../data/assetCatalog';
import { createWorldStorage } from '../../persistence/indexedDbStorage';
import { createPersistenceController } from '../../persistence/persistenceController';
import {
  exportWorldToJson,
  parseImportedWorldJson,
} from '../../persistence/worldSerializer';
import { useEditorStore } from '../../store/editorStore';

describe('UI Redesign Studio State & Metadata Derivation', () => {
  beforeEach(() => {
    useEditorStore.getState().resetStoreForTesting();
  });

  it('derives categories and nested subcategories dynamically from ASSET_CATALOG metadata', () => {
    const tree = buildCategoryTree(ASSET_CATALOG);
    expect(tree).toHaveLength(CATEGORY_TREE.length);
    const totalCount = tree.reduce((sum, cat) => sum + cat.count, 0);
    expect(totalCount).toBe(ASSET_CATALOG.length);

    const residential = tree.find((c) => c.id === 'residential')!;
    expect(residential.count).toBe(73);
    expect(residential.subcategories.some((s) => s.id === 'mansions_estates')).toBe(true);
    expect(residential.subcategories.some((s) => s.id === 'old_world')).toBe(true);

    const infrastructure = tree.find((c) => c.id === 'infrastructure')!;
    expect(infrastructure.count).toBe(52);
    expect(infrastructure.subcategories.map((s) => s.id)).toContain('roads');
    expect(infrastructure.subcategories.map((s) => s.id)).toContain('bridges');
  });

  it('enforces object lock protection and supports undoable scale transforms and JSON round-trip', () => {
    const store = useEditorStore.getState();
    const placed = store.placeObject('house_mansion_01', { gx: 10, gy: 10 }, 0, 'grid');
    expect(placed).not.toBeNull();
    const objId = placed!.id;
    store.selectObject(objId);

    // Scale clamps cleanly & records undo history
    expect(store.setObjectScale(objId, 1.25)).toBe(true);
    expect(useEditorStore.getState().world.objects[0]?.scale).toBe(1.25);

    expect(store.setObjectScale(objId, 9.9)).toBe(true);
    expect(useEditorStore.getState().world.objects[0]?.scale).toBe(1.5);

    // Lock prevents rotate, flip, move, scale, and delete
    expect(store.toggleObjectLock(objId)).toBe(true);
    expect(useEditorStore.getState().world.objects[0]?.locked).toBe(true);

    expect(store.rotateSelectedObject()).toBe(false);
    expect(store.flipSelectedObject()).toBe(false);
    expect(store.setObjectScale(objId, 1.0)).toBe(false);
    expect(store.moveObject(objId, { gx: 12, gy: 12 }, 0, 'grid')).toBe(false);
    expect(store.deleteObject(objId)).toBe(false);
    expect(useEditorStore.getState().world.objects).toHaveLength(1);

    // JSON export/import preserves lock & scale
    const { json } = exportWorldToJson(useEditorStore.getState().world);
    const parsed = parseImportedWorldJson(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.world.objects[0]?.locked).toBe(true);
    expect(parsed.world.objects[0]?.scale).toBe(1.5);

    // Unlock allows editing & deletion again
    expect(store.toggleObjectLock(objId)).toBe(true);
    expect(store.deleteObject(objId)).toBe(true);
    expect(useEditorStore.getState().world.objects).toHaveLength(0);
  });

  it('persists panel widths, visibility, density, favourites, and recents without triggering world saves', async () => {
    const idb = new IDBFactory();
    const storage = createWorldStorage(idb);
    await storage.init();
    const saveSpy = vi.spyOn(storage, 'saveWorld');
    const controller = createPersistenceController(storage, { debounceMs: 50 });
    controller.start();

    try {
      const s = useEditorStore.getState();
      s.setAssetSheetHeight(420);
      s.setRightPanelWidth(340);
      s.setThumbnailDensity('spacious');
      s.setLeftPanelOpen(false);
      s.toggleFavoriteAsset('house_mansion_01');
      s.selectAsset('shop_bakery_01');

      await new Promise((r) => setTimeout(r, 80));
      expect(saveSpy).not.toHaveBeenCalled();

      // Reload preferences via fresh controller startup
      controller.stop();
      useEditorStore.getState().resetStoreForTesting();

      const controller2 = createPersistenceController(storage, { debounceMs: 50 });
      await controller2.initializeOnStartup();

      const restored = useEditorStore.getState();
      expect(restored.assetSheetHeight).toBe(420);
      expect(restored.rightPanelWidth).toBe(340);
      expect(restored.thumbnailDensity).toBe('spacious');
      expect(restored.leftPanelOpen).toBe(false);
      expect(restored.favoriteAssetIds).toEqual(['house_mansion_01']);
      expect(restored.recentAssetIds).toContain('shop_bakery_01');
    } finally {
      storage.close();
    }
  });
});
