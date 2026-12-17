import type { WorldData } from '../types/world';
import {
  deserializeWorld,
  serializeWorld,
  WORLD_SCHEMA_VERSION,
  type SerializedWorldData,
} from './worldSerializer';

export const DB_NAME = 'IsometricWorldBuilder';
export const DB_VERSION = 1;
export const STORE_WORLDS = 'worlds';
export const STORE_PREFERENCES = 'preferences';

export interface SavedWorldSummary {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  schemaVersion: number;
  objectCount: number;
  corrupted?: boolean;
}

export interface StoredWorldRecord {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  schemaVersion: number;
  worldData: SerializedWorldData;
  backupWorldData?: SerializedWorldData;
}

export interface StoredPreferenceRecord<T = unknown> {
  key: string;
  value: T;
}

export interface LoadWorldResult {
  world: WorldData;
  summary: SavedWorldSummary;
  recoveredFromBackup: boolean;
  recoveryMessage?: string;
}

export class StoragePersistenceError extends Error {
  readonly code:
    | 'unavailable'
    | 'init_failed'
    | 'not_found'
    | 'corrupted'
    | 'validation_failed'
    | 'write_failed';

  constructor(
    code: StoragePersistenceError['code'],
    message: string
  ) {
    super(message);
    this.name = 'StoragePersistenceError';
    this.code = code;
  }
}

export interface WorldStorageService {
  isAvailable(): boolean;
  init(): Promise<void>;
  saveWorld(world: WorldData): Promise<SavedWorldSummary>;
  loadWorld(worldId: string): Promise<LoadWorldResult>;
  listWorlds(): Promise<SavedWorldSummary[]>;
  deleteWorld(worldId: string): Promise<void>;
  renameWorld(worldId: string, newName: string): Promise<SavedWorldSummary>;
  getPreference<T>(key: string): Promise<T | null>;
  setPreference<T>(key: string, value: T): Promise<void>;
  close(): void;
}

export function createWorldStorage(
  idbFactory?: IDBFactory | null
): WorldStorageService {
  const resolvedFactory: IDBFactory | null =
    idbFactory !== undefined
      ? idbFactory
      : typeof globalThis !== 'undefined' && 'indexedDB' in globalThis
        ? globalThis.indexedDB
        : null;

  let dbPromise: Promise<IDBDatabase> | null = null;
  let openDb: IDBDatabase | null = null;

  const isAvailable = (): boolean => Boolean(resolvedFactory);

  const init = async (): Promise<void> => {
    await getDb();
  };

  const getDb = (): Promise<IDBDatabase> => {
    if (!resolvedFactory) {
      return Promise.reject(
        new StoragePersistenceError(
          'unavailable',
          'Browser IndexedDB storage is unavailable in this environment.'
        )
      );
    }

    if (openDb) {
      return Promise.resolve(openDb);
    }
    if (dbPromise) {
      return dbPromise;
    }

    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      let request: IDBOpenDBRequest;
      try {
        request = resolvedFactory.open(DB_NAME, DB_VERSION);
      } catch (err) {
        dbPromise = null;
        reject(
          new StoragePersistenceError(
            'init_failed',
            err instanceof Error ? err.message : 'Failed to open IndexedDB.'
          )
        );
        return;
      }

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_WORLDS)) {
          const worldStore = db.createObjectStore(STORE_WORLDS, { keyPath: 'id' });
          worldStore.createIndex('by_name', 'name', { unique: false });
          worldStore.createIndex('by_updatedAt', 'updatedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_PREFERENCES)) {
          db.createObjectStore(STORE_PREFERENCES, { keyPath: 'key' });
        }
      };

      request.onsuccess = () => {
        openDb = request.result;
        openDb.onversionchange = () => {
          openDb?.close();
          openDb = null;
          dbPromise = null;
        };
        resolve(openDb);
      };

      request.onerror = () => {
        dbPromise = null;
        reject(
          new StoragePersistenceError(
            'init_failed',
            request.error?.message || 'Failed to initialize IndexedDB database.'
          )
        );
      };

      request.onblocked = () => {
        dbPromise = null;
        reject(
          new StoragePersistenceError(
            'init_failed',
            'IndexedDB upgrade was blocked by another open tab.'
          )
        );
      };
    });

    return dbPromise;
  };

  const saveWorld = async (world: WorldData): Promise<SavedWorldSummary> => {
    const serialized = serializeWorld(world);
    const selfCheck = deserializeWorld(serialized);
    if (!selfCheck.ok) {
      throw new StoragePersistenceError(
        'validation_failed',
        `Refused to save invalid world data: ${selfCheck.error}`
      );
    }

    const db = await getDb();

    return new Promise<SavedWorldSummary>((resolve, reject) => {
      let tx: IDBTransaction;
      try {
        tx = db.transaction([STORE_WORLDS], 'readwrite');
      } catch (err) {
        reject(
          new StoragePersistenceError(
            'write_failed',
            err instanceof Error ? err.message : 'Failed to start save transaction.'
          )
        );
        return;
      }

      const store = tx.objectStore(STORE_WORLDS);
      const getReq = store.get(world.id);
      let savedRecord: StoredWorldRecord | null = null;

      getReq.onsuccess = () => {
        const existing = getReq.result as StoredWorldRecord | undefined;
        const now = Date.now();
        let backupWorldData = existing?.backupWorldData;

        // Preserve previous valid snapshot before replacing worldData
        if (existing?.worldData) {
          const prevCheck = deserializeWorld(existing.worldData);
          if (prevCheck.ok) {
            backupWorldData = existing.worldData;
          }
        }

        savedRecord = {
          id: world.id,
          name: world.name.trim() || 'Untitled World',
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
          schemaVersion: WORLD_SCHEMA_VERSION,
          worldData: serialized,
          backupWorldData,
        };

        try {
          store.put(savedRecord);
        } catch (err) {
          reject(
            new StoragePersistenceError(
              'write_failed',
              err instanceof Error ? err.message : 'Failed to queue world save.'
            )
          );
        }
      };

      getReq.onerror = () => {
        reject(
          new StoragePersistenceError(
            'write_failed',
            getReq.error?.message || 'Failed reading existing world record before save.'
          )
        );
      };

      tx.oncomplete = () => {
        if (!savedRecord) {
          reject(new StoragePersistenceError('write_failed', 'Save did not produce a record.'));
          return;
        }
        resolve(toSummary(savedRecord));
      };

      tx.onerror = () => {
        reject(
          new StoragePersistenceError(
            'write_failed',
            tx.error?.message || 'IndexedDB save transaction failed.'
          )
        );
      };

      tx.onabort = () => {
        reject(
          new StoragePersistenceError(
            'write_failed',
            tx.error?.message || 'IndexedDB save transaction was aborted.'
          )
        );
      };
    });
  };

  const loadWorld = async (worldId: string): Promise<LoadWorldResult> => {
    const db = await getDb();

    const record = await new Promise<StoredWorldRecord | undefined>((resolve, reject) => {
      const tx = db.transaction([STORE_WORLDS], 'readonly');
      const req = tx.objectStore(STORE_WORLDS).get(worldId);
      req.onsuccess = () => resolve(req.result as StoredWorldRecord | undefined);
      req.onerror = () =>
        reject(
          new StoragePersistenceError(
            'corrupted',
            req.error?.message || 'Failed to read saved world from IndexedDB.'
          )
        );
    });

    if (!record) {
      throw new StoragePersistenceError(
        'not_found',
        `Saved world "${worldId}" was not found.`
      );
    }

    const primary = deserializeWorld(record.worldData);
    if (primary.ok) {
      const legacyNotice =
        primary.warnings.length > 0
          ? Array.from(new Set(primary.warnings)).slice(0, 3).join(' ')
          : undefined;
      return {
        world: primary.world,
        summary: toSummary(record),
        recoveredFromBackup: false,
        ...(legacyNotice ? { recoveryMessage: legacyNotice } : {}),
      };
    }

    // Attempt recovery from previous valid snapshot
    if (record.backupWorldData) {
      const backup = deserializeWorld(record.backupWorldData);
      if (backup.ok) {
        return {
          world: backup.world,
          summary: toSummary(record),
          recoveredFromBackup: true,
          recoveryMessage: `Primary save data for "${record.name}" was corrupted (${primary.error}). Restored from the previous valid snapshot.`,
        };
      }
    }

    throw new StoragePersistenceError(
      'corrupted',
      `Saved world "${record.name}" is corrupted or incompatible: ${primary.error}`
    );
  };

  const listWorlds = async (): Promise<SavedWorldSummary[]> => {
    const db = await getDb();

    const records = await new Promise<StoredWorldRecord[]>((resolve, reject) => {
      const tx = db.transaction([STORE_WORLDS], 'readonly');
      const req = tx.objectStore(STORE_WORLDS).getAll();
      req.onsuccess = () => resolve((req.result as StoredWorldRecord[]) ?? []);
      req.onerror = () =>
        reject(
          new StoragePersistenceError(
            'init_failed',
            req.error?.message || 'Failed to list saved worlds.'
          )
        );
    });

    return records
      .map((rec) => {
        const valid = deserializeWorld(rec.worldData).ok || (rec.backupWorldData ? deserializeWorld(rec.backupWorldData).ok : false);
        return {
          ...toSummary(rec),
          corrupted: !valid,
        };
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  };

  const deleteWorld = async (worldId: string): Promise<void> => {
    const db = await getDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_WORLDS], 'readwrite');
      tx.objectStore(STORE_WORLDS).delete(worldId);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new StoragePersistenceError(
            'write_failed',
            tx.error?.message || 'Failed to delete saved world.'
          )
        );
    });
  };

  const renameWorld = async (
    worldId: string,
    newName: string
  ): Promise<SavedWorldSummary> => {
    const trimmed = newName.trim() || 'Untitled World';
    const loaded = await loadWorld(worldId);
    const updatedWorld: WorldData = {
      ...loaded.world,
      name: trimmed,
    };
    return saveWorld(updatedWorld);
  };

  const getPreference = async <T>(key: string): Promise<T | null> => {
    const db = await getDb();
    return new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction([STORE_PREFERENCES], 'readonly');
      const req = tx.objectStore(STORE_PREFERENCES).get(key);
      req.onsuccess = () => {
        const rec = req.result as StoredPreferenceRecord<T> | undefined;
        resolve(rec ? rec.value : null);
      };
      req.onerror = () =>
        reject(
          new StoragePersistenceError(
            'init_failed',
            req.error?.message || `Failed to read preference "${key}".`
          )
        );
    });
  };

  const setPreference = async <T>(key: string, value: T): Promise<void> => {
    const db = await getDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_PREFERENCES], 'readwrite');
      tx.objectStore(STORE_PREFERENCES).put({ key, value } satisfies StoredPreferenceRecord<T>);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new StoragePersistenceError(
            'write_failed',
            tx.error?.message || `Failed to save preference "${key}".`
          )
        );
    });
  };

  const close = (): void => {
    openDb?.close();
    openDb = null;
    dbPromise = null;
  };

  return {
    isAvailable,
    init,
    saveWorld,
    loadWorld,
    listWorlds,
    deleteWorld,
    renameWorld,
    getPreference,
    setPreference,
    close,
  };
}

function toSummary(record: StoredWorldRecord): SavedWorldSummary {
  return {
    id: record.id,
    name: record.name,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    schemaVersion: record.schemaVersion,
    objectCount: record.worldData?.objects?.length ?? 0,
  };
}

export const defaultWorldStorage = createWorldStorage();
