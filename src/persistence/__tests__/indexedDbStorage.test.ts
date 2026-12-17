import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialWorld, getTerrainAt, paintTerrainBrush } from '../../engine/worldModel';
import { useEditorStore } from '../../store/editorStore';
import {
  createWorldStorage,
  DB_NAME,
  DB_VERSION,
  STORE_WORLDS,
  type StoredWorldRecord,
  type WorldStorageService,
} from '../indexedDbStorage';
import {
  createPersistenceController,
  PREF_ACTIVE_WORLD_ID,
} from '../persistenceController';
import { serializeWorld } from '../worldSerializer';

describe('indexedDbStorage & persistenceController', () => {
  let idb: IDBFactory;
  let storage: WorldStorageService;

  beforeEach(() => {
    idb = new IDBFactory();
    storage = createWorldStorage(idb);
    useEditorStore.getState().resetStoreForTesting();
  });

  afterEach(() => {
    storage.close();
    vi.useRealTimers();
  });

  it('supports IndexedDB create, read, update, rename, list, and delete operations', async () => {
    await storage.init();

    let world = createInitialWorld('Village Alpha');
    world.id = 'world_alpha';
    world = paintTerrainBrush(world, 4, 4, 2, 'dirt').world;
    world = {
      ...world,
      objects: [
        {
          id: 'b1',
          assetId: 'house_001',
          position: { gx: 12, gy: 12 },
          placementMode: 'grid',
          rotation: 0,
          createdAt: 1000,
        },
      ],
    };

    const saved = await storage.saveWorld(world);
    expect(saved.id).toBe('world_alpha');
    expect(saved.name).toBe('Village Alpha');
    expect(saved.objectCount).toBe(1);

    const list = await storage.listWorlds();
    expect(list).toHaveLength(1);

    const loaded = await storage.loadWorld('world_alpha');
    expect(loaded.recoveredFromBackup).toBe(false);
    expect(loaded.world.objects).toHaveLength(1);
    expect(getTerrainAt(loaded.world, 4, 4)).toBe('dirt');

    // Rename & verify update
    const renamed = await storage.renameWorld('world_alpha', 'Village Beta');
    expect(renamed.name).toBe('Village Beta');

    // Delete & verify empty
    await storage.deleteWorld('world_alpha');
    expect(await storage.listWorlds()).toHaveLength(0);
  });

  it('recovers from corrupted primary world data using the preserved backup snapshot', async () => {
    await storage.init();

    let world = createInitialWorld('Safe Village');
    world.id = 'world_safe';
    world = paintTerrainBrush(world, 8, 8, 1, 'sand').world;
    await storage.saveWorld(world);

    // Second valid save so backupWorldData holds the first valid snapshot
    world = paintTerrainBrush(world, 9, 9, 1, 'stone').world;
    await storage.saveWorld(world);

    // Simulate corruption of primary worldData directly inside IndexedDB
    await new Promise<void>((resolve, reject) => {
      const req = idb.open(DB_NAME, DB_VERSION);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction([STORE_WORLDS], 'readwrite');
        const store = tx.objectStore(STORE_WORLDS);
        const getReq = store.get('world_safe');
        getReq.onsuccess = () => {
          const rec = getReq.result as StoredWorldRecord;
          rec.worldData = { broken: true } as unknown as StoredWorldRecord['worldData'];
          store.put(rec);
        };
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });

    const loaded = await storage.loadWorld('world_safe');
    expect(loaded.recoveredFromBackup).toBe(true);
    expect(loaded.recoveryMessage).toContain('Restored from the previous valid snapshot');
    expect(getTerrainAt(loaded.world, 8, 8)).toBe('sand');
  });

  it('debounces rapid edits and continuous terrain strokes into a single autosave write', async () => {
    vi.useFakeTimers();
    const saveSpy = vi.spyOn(storage, 'saveWorld');
    const controller = createPersistenceController(storage, { debounceMs: 500 });
    controller.start();

    try {
      // Unrelated UI state changes must NOT trigger saves
      useEditorStore.getState().setActiveTool('build');
      useEditorStore.getState().selectAsset('house_002');
      useEditorStore.getState().setZoom(1.5);
      await vi.advanceTimersByTimeAsync(1000);
      expect(saveSpy).not.toHaveBeenCalled();

      // Continuous terrain stroke should NOT save mid-drag
      useEditorStore.getState().beginTerrainStroke();
      useEditorStore.getState().applyTerrainBrushAt(2, 2);
      useEditorStore.getState().applyTerrainBrushAt(3, 2);
      useEditorStore.getState().applyTerrainBrushAt(4, 2);
      expect(saveSpy).not.toHaveBeenCalled();

      // Commit stroke + place building rapidly -> grouped by debounce
      useEditorStore.getState().endTerrainStroke();
      useEditorStore.getState().placeObject('house_001', { gx: 20, gy: 20 }, 0, 'grid');
      expect(useEditorStore.getState().saveStatus).toBe('saving');
      expect(saveSpy).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(550);
      expect(saveSpy).toHaveBeenCalledTimes(1);
      expect(useEditorStore.getState().saveStatus).toBe('saved');
      expect(useEditorStore.getState().lastSavedAt).not.toBeNull();

      // Undo triggers autosave as well
      useEditorStore.getState().undo();
      await vi.advanceTimersByTimeAsync(550);
      expect(saveSpy).toHaveBeenCalledTimes(2);
    } finally {
      controller.stop();
    }
  });

  it('supports manual save and handles save failures honestly', async () => {
    const controller = createPersistenceController(storage, { debounceMs: 1000 });
    controller.start();

    try {
      useEditorStore.getState().placeObject('house_001', { gx: 10, gy: 10 }, 0, 'grid');
      const ok = await controller.saveNow();
      expect(ok).toBe(true);
      expect(useEditorStore.getState().saveStatus).toBe('saved');
      expect(useEditorStore.getState().savedWorlds).toHaveLength(1);

      // Force a storage write error
      vi.spyOn(storage, 'saveWorld').mockRejectedValueOnce(new Error('QuotaExceededError'));
      const failed = await controller.saveNow();
      expect(failed).toBe(false);
      expect(useEditorStore.getState().saveStatus).toBe('error');
      expect(useEditorStore.getState().saveError).toContain('QuotaExceededError');
    } finally {
      controller.stop();
    }
  });

  it('handles unavailable IndexedDB gracefully without crashing', async () => {
    const noStorage = createWorldStorage(null);
    const controller = createPersistenceController(noStorage);

    await controller.initializeOnStartup();
    expect(useEditorStore.getState().storageAvailable).toBe(false);
    expect(useEditorStore.getState().saveStatus).toBe('error');
    expect(await controller.saveNow()).toBe(false);
  });

  it('restores active world on startup and switches worlds cleanly with empty undo history', async () => {
    // Seed two saved worlds directly in IndexedDB
    let worldA = createInitialWorld('First Saved');
    worldA.id = 'world_a';
    worldA = paintTerrainBrush(worldA, 15, 15, 1, 'stone').world;
    await storage.saveWorld(worldA);

    const worldB = createInitialWorld('Second Saved');
    worldB.id = 'world_b';
    worldB.objects = [
      {
        id: 'house_b',
        assetId: 'house_002',
        position: { gx: 10, gy: 10 },
        placementMode: 'grid',
        rotation: 0,
        createdAt: 2000,
      },
    ];
    await storage.saveWorld(worldB);
    await storage.setPreference(PREF_ACTIVE_WORLD_ID, 'world_b');

    const controller = createPersistenceController(storage);
    controller.start();

    try {
      await controller.initializeOnStartup();
      expect(useEditorStore.getState().world.id).toBe('world_b');
      expect(useEditorStore.getState().world.objects).toHaveLength(1);
      expect(useEditorStore.getState().historyPast).toHaveLength(0);

      // Edit world_b, then switch to world_a -> flushes pending save before switching
      useEditorStore.getState().placeObject('house_001', { gx: 25, gy: 25 }, 0, 'grid');
      const loadedA = await controller.loadSavedWorld('world_a');
      expect(loadedA).toBe(true);
      expect(useEditorStore.getState().world.id).toBe('world_a');
      expect(useEditorStore.getState().world.objects).toHaveLength(0);
      expect(getTerrainAt(useEditorStore.getState().world, 15, 15)).toBe('stone');
      expect(useEditorStore.getState().historyPast).toHaveLength(0);

      // Confirm world_b retained both buildings from the flushed save
      const reloadedB = await storage.loadWorld('world_b');
      expect(reloadedB.world.objects).toHaveLength(2);

      // Import serialized world as new world
      const serializedA = serializeWorld(worldA);
      expect(serializedA.id).toBe('world_a');
      const importedOk = await controller.importWorld(
        { ...worldA, name: 'Imported Copy' },
        'new'
      );
      expect(importedOk).toBe(true);
      expect(useEditorStore.getState().world.id).not.toBe('world_a');
      expect(useEditorStore.getState().world.name).toBe('Imported Copy');
      expect(useEditorStore.getState().historyPast).toHaveLength(0);
    } finally {
      controller.stop();
    }
  });
});
