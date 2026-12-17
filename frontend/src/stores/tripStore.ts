import { create } from 'zustand';
import { apiRequest, ApiError } from '../services/api';
import { offlineDb } from '../services/offlineDb';
import { enqueueOfflineOperation, newIdempotencyKey, runSyncQueue } from '../services/syncService';
import type { OfflineSyncOperation, SyncOpType, TripBundle, TripListItem } from '../types/models';

interface TripStoreState {
  trips: TripListItem[];
  currentBundle: TripBundle | null;
  pendingOps: OfflineSyncOperation[];
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncAt: string | null;
  loadingTrips: boolean;
  loadingBundle: boolean;
  error: string | null;
  setOnline: (online: boolean) => void;
  refreshPendingOps: () => Promise<void>;
  fetchTrips: (includeDeleted?: boolean) => Promise<void>;
  fetchTripBundle: (tripId: string) => Promise<void>;
  submitFinancialOp: (
    opType: SyncOpType,
    endpoint: string,
    tripId: string,
    payload: Record<string, unknown>
  ) => Promise<{ offlineQueued: boolean; deduplicated?: boolean }>;
  syncNow: () => Promise<{ syncedCount: number; failedCount: number; conflictCount: number }>;
  discardFailedOp: (operationId: string) => Promise<void>;
}

export const useTripStore = create<TripStoreState>((set, get) => ({
  trips: [],
  currentBundle: null,
  pendingOps: [],
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  isSyncing: false,
  lastSyncAt: null,
  loadingTrips: false,
  loadingBundle: false,
  error: null,

  setOnline: (online) => {
    set({ isOnline: online });
    if (online) {
      get().syncNow();
    }
  },

  refreshPendingOps: async () => {
    const ops = await offlineDb.getPendingOperations();
    const lastSyncAt = (await offlineDb.getMeta<string>('lastSyncAt')) ?? null;
    set({ pendingOps: ops, lastSyncAt });
  },

  fetchTrips: async (includeDeleted = false) => {
    set({ loadingTrips: true, error: null });
    try {
      const res = await apiRequest<{ trips: TripListItem[] }>(
        `/api/trips${includeDeleted ? '?includeDeleted=true' : ''}`
      );
      if (!includeDeleted) {
        await offlineDb.saveTrips(res.trips);
      }
      set({ trips: res.trips, loadingTrips: false });
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkError) {
        const cached = await offlineDb.getTrips();
        set({ trips: cached, loadingTrips: false });
      } else {
        set({
          loadingTrips: false,
          error: err instanceof Error ? err.message : 'Failed to load trips',
        });
      }
    }
  },

  fetchTripBundle: async (tripId: string) => {
    set({ loadingBundle: true, error: null });
    try {
      const bundle = await apiRequest<TripBundle>(`/api/trips/${tripId}`);
      await offlineDb.saveTripBundle(tripId, bundle);
      set({ currentBundle: bundle, loadingBundle: false });
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkError) {
        const cached = await offlineDb.getTripBundle(tripId);
        if (cached) {
          set({ currentBundle: cached, loadingBundle: false });
          return;
        }
      }
      set({
        loadingBundle: false,
        error: err instanceof Error ? err.message : 'Failed to load trip details',
      });
    }
  },

  submitFinancialOp: async (opType, endpoint, tripId, payload) => {
    const idempotencyKey = newIdempotencyKey();
    const fullPayload = { ...payload, tripId, idempotencyKey };

    if (!navigator.onLine) {
      await enqueueOfflineOperation(opType, tripId, fullPayload, idempotencyKey);
      await get().refreshPendingOps();
      return { offlineQueued: true };
    }

    try {
      const res = await apiRequest<{ summary?: TripBundle['summary']; deduplicated?: boolean }>(
        endpoint,
        {
          method: 'POST',
          body: JSON.stringify(fullPayload),
        }
      );
      const now = new Date().toISOString();
      await offlineDb.setMeta('lastSyncAt', now);
      set({ lastSyncAt: now });
      await get().fetchTripBundle(tripId);
      return { offlineQueued: false, deduplicated: res.deduplicated };
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkError) {
        await enqueueOfflineOperation(opType, tripId, fullPayload, idempotencyKey);
        await get().refreshPendingOps();
        return { offlineQueued: true };
      }
      throw err;
    }
  },

  syncNow: async () => {
    if (get().isSyncing) {
      return { syncedCount: 0, failedCount: 0, conflictCount: 0 };
    }
    set({ isSyncing: true });
    try {
      const result = await runSyncQueue();
      await get().refreshPendingOps();
      const cur = get().currentBundle;
      if (result.syncedCount > 0 && cur) {
        await get().fetchTripBundle(cur.trip.id);
      }
      set({ isSyncing: false, lastSyncAt: result.lastSyncAt });
      return result;
    } catch {
      set({ isSyncing: false });
      return { syncedCount: 0, failedCount: 0, conflictCount: 0 };
    }
  },

  discardFailedOp: async (operationId: string) => {
    await offlineDb.removeOperation(operationId);
    await get().refreshPendingOps();
  },
}));
