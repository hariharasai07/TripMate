import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { OfflineSyncOperation, TripBundle, TripListItem } from '../types/models';

interface TripMateDB extends DBSchema {
  trips: {
    key: string;
    value: TripListItem;
  };
  tripBundles: {
    key: string;
    value: TripBundle & { id: string; cachedAt: string };
  };
  syncQueue: {
    key: string;
    value: OfflineSyncOperation;
    indexes: { 'by-status': string; 'by-trip': string };
  };
  meta: {
    key: string;
    value: { key: string; value: unknown };
  };
}

let dbPromise: Promise<IDBPDatabase<TripMateDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<TripMateDB>('tripmate-offline-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('trips')) {
          db.createObjectStore('trips', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('tripBundles')) {
          db.createObjectStore('tripBundles', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('syncQueue')) {
          const store = db.createObjectStore('syncQueue', { keyPath: 'operationId' });
          store.createIndex('by-status', 'syncStatus');
          store.createIndex('by-trip', 'tripId');
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export const offlineDb = {
  async saveTrips(trips: TripListItem[]) {
    const db = await getDb();
    const tx = db.transaction('trips', 'readwrite');
    await tx.store.clear();
    for (const trip of trips) {
      await tx.store.put(trip);
    }
    await tx.done;
  },

  async getTrips(): Promise<TripListItem[]> {
    const db = await getDb();
    return db.getAll('trips');
  },

  async saveTripBundle(tripId: string, bundle: TripBundle) {
    const db = await getDb();
    await db.put('tripBundles', { ...bundle, id: tripId, cachedAt: new Date().toISOString() });
  },

  async getTripBundle(tripId: string): Promise<TripBundle | undefined> {
    const db = await getDb();
    return db.get('tripBundles', tripId);
  },

  async enqueueOperation(op: OfflineSyncOperation) {
    const db = await getDb();
    await db.put('syncQueue', op);
  },

  async updateOperation(op: OfflineSyncOperation) {
    const db = await getDb();
    await db.put('syncQueue', op);
  },

  async removeOperation(operationId: string) {
    const db = await getDb();
    await db.delete('syncQueue', operationId);
  },

  async getPendingOperations(): Promise<OfflineSyncOperation[]> {
    const db = await getDb();
    const all = await db.getAll('syncQueue');
    return all
      .filter((op) => op.syncStatus !== 'SYNCED')
      .sort((a, b) => a.localCreatedAt.localeCompare(b.localCreatedAt));
  },

  async clearSyncedOperations() {
    const db = await getDb();
    const all = await db.getAll('syncQueue');
    const tx = db.transaction('syncQueue', 'readwrite');
    for (const op of all) {
      if (op.syncStatus === 'SYNCED') {
        await tx.store.delete(op.operationId);
      }
    }
    await tx.done;
  },

  async setMeta(key: string, value: unknown) {
    const db = await getDb();
    await db.put('meta', { key, value });
  },

  async getMeta<T>(key: string): Promise<T | undefined> {
    const db = await getDb();
    const row = await db.get('meta', key);
    return row?.value as T | undefined;
  },

  async clearAllLocal() {
    const db = await getDb();
    await Promise.all([
      db.clear('trips'),
      db.clear('tripBundles'),
      db.clear('syncQueue'),
      db.clear('meta'),
    ]);
  },
};
