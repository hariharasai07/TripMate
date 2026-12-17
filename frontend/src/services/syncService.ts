import { apiRequest, ApiError } from './api';
import { offlineDb } from './offlineDb';
import type { OfflineSyncOperation, SyncOpType } from '../types/models';

export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tm-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function enqueueOfflineOperation(
  operationType: SyncOpType,
  tripId: string,
  payload: Record<string, unknown>,
  idempotencyKey = newIdempotencyKey()
): Promise<OfflineSyncOperation> {
  const op: OfflineSyncOperation = {
    operationId: newIdempotencyKey(),
    idempotencyKey,
    operationType,
    tripId,
    payload,
    localCreatedAt: new Date().toISOString(),
    syncStatus: 'PENDING',
    retryCount: 0,
    lastError: null,
  };
  await offlineDb.enqueueOperation(op);
  return op;
}

export interface SyncRunResult {
  syncedCount: number;
  failedCount: number;
  conflictCount: number;
  pendingCount: number;
  lastSyncAt: string | null;
}

export async function runSyncQueue(): Promise<SyncRunResult> {
  const pending = await offlineDb.getPendingOperations();
  if (pending.length === 0) {
    const lastSyncAt = (await offlineDb.getMeta<string>('lastSyncAt')) ?? null;
    return { syncedCount: 0, failedCount: 0, conflictCount: 0, pendingCount: 0, lastSyncAt };
  }

  for (const op of pending) {
    await offlineDb.updateOperation({ ...op, syncStatus: 'SYNCING' });
  }

  try {
    const res = await apiRequest<{
      results: Array<{
        operationId: string;
        status: 'SYNCED' | 'CONFLICT' | 'FAILED';
        error?: string;
        serverData?: unknown;
      }>;
    }>('/api/sync', {
      method: 'POST',
      body: JSON.stringify({
        operations: pending.map((op) => ({
          operationId: op.operationId,
          idempotencyKey: op.idempotencyKey,
          operationType: op.operationType,
          payload: op.payload,
        })),
      }),
    });

    let syncedCount = 0;
    let failedCount = 0;
    let conflictCount = 0;

    for (const op of pending) {
      const match = res.results.find((r) => r.operationId === op.operationId);
      if (!match) continue;
      if (match.status === 'SYNCED') {
        syncedCount += 1;
        await offlineDb.removeOperation(op.operationId);
      } else if (match.status === 'CONFLICT') {
        conflictCount += 1;
        await offlineDb.updateOperation({
          ...op,
          syncStatus: 'CONFLICT',
          retryCount: op.retryCount + 1,
          lastError: match.error ?? 'Synchronization conflict',
          serverData: match.serverData,
        });
      } else {
        failedCount += 1;
        await offlineDb.updateOperation({
          ...op,
          syncStatus: 'FAILED',
          retryCount: op.retryCount + 1,
          lastError: match.error ?? 'Synchronization failed',
        });
      }
    }

    const now = new Date().toISOString();
    await offlineDb.setMeta('lastSyncAt', now);
    const remaining = await offlineDb.getPendingOperations();
    return {
      syncedCount,
      failedCount,
      conflictCount,
      pendingCount: remaining.length,
      lastSyncAt: now,
    };
  } catch (err) {
    const msg = err instanceof ApiError ? err.message : 'Network error during synchronization';
    for (const op of pending) {
      await offlineDb.updateOperation({
        ...op,
        syncStatus: 'PENDING',
        retryCount: op.retryCount + 1,
        lastError: msg,
      });
    }
    const remaining = await offlineDb.getPendingOperations();
    const lastSyncAt = (await offlineDb.getMeta<string>('lastSyncAt')) ?? null;
    return {
      syncedCount: 0,
      failedCount: remaining.length,
      conflictCount: 0,
      pendingCount: remaining.length,
      lastSyncAt,
    };
  }
}
