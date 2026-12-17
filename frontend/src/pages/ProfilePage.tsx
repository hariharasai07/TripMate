import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { apiRequest } from '../services/api';
import { useAuthStore } from '../stores/authStore';
import { useTripStore } from '../stores/tripStore';
import type { TripListItem } from '../types/models';

export function ProfilePage() {
  const navigate = useNavigate();
  const { admin, logout } = useAuthStore();
  const { pendingOps, isSyncing, lastSyncAt, syncNow, discardFailedOp, fetchTrips } = useTripStore();

  const [showChangePassword, setShowChangePassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwError, setPwError] = useState('');

  const [allTrips, setAllTrips] = useState<TripListItem[]>([]);
  const [tripDrawer, setTripDrawer] = useState<'COMPLETED' | 'ARCHIVED' | 'DELETED' | null>(null);

  useEffect(() => {
    apiRequest<{ trips: TripListItem[] }>('/api/trips?includeDeleted=true')
      .then((res) => setAllTrips(res.trips))
      .catch(() => {});
  }, []);

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg('');
    setPwError('');
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPwMsg('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setShowChangePassword(false);
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Failed to update password');
    }
  }

  async function handleRestoreTrip(tripId: string) {
    await apiRequest(`/api/trips/${tripId}/restore`, { method: 'POST' });
    const res = await apiRequest<{ trips: TripListItem[] }>('/api/trips?includeDeleted=true');
    setAllTrips(res.trips);
    await fetchTrips();
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  const drawerTrips = tripDrawer ? allTrips.filter((t) => t.status === tripDrawer) : [];

  return (
    <AppShell title="PROFILE & SETTINGS" backTo="/">
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase text-slate-400">Administrator</p>
              <p className="text-lg font-bold text-slate-900">{admin?.username ?? 'admin'}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowChangePassword(!showChangePassword)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-800"
            >
              CHANGE PASSWORD
            </button>
          </div>

          {pwMsg && <p className="text-xs font-semibold text-emerald-700">{pwMsg}</p>}
          {pwError && <p className="text-xs font-semibold text-rose-700">{pwError}</p>}

          {showChangePassword && (
            <form onSubmit={handleChangePassword} className="space-y-2.5 pt-2 border-t border-slate-100">
              <input
                type="password"
                placeholder="Current Password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="password"
                placeholder="New Password (min 6 chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-teal-700 text-white text-xs font-bold"
              >
                UPDATE PASSWORD
              </button>
            </form>
          )}
        </div>

        {/* Data Management & Sync */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Data Management</h2>
          <div className="text-sm space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-600">Sync Status:</span>
              <span className="font-bold text-slate-900">
                {pendingOps.length === 0 ? 'All Synced' : `${pendingOps.length} Pending`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Last Sync:</span>
              <span className="text-slate-700">
                {lastSyncAt ? new Date(lastSyncAt).toLocaleString('en-IN') : 'Not synced yet'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => syncNow()}
            disabled={isSyncing}
            className="w-full py-3 rounded-xl bg-teal-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'SYNCHRONIZING...' : 'SYNC NOW'}
          </button>

          {pendingOps.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <p className="text-xs font-bold text-slate-600">Offline Sync Queue</p>
              {pendingOps.map((op) => (
                <div
                  key={op.operationId}
                  className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900">
                      {op.operationType} ({op.syncStatus})
                    </p>
                    {op.lastError && <p className="text-rose-700 truncate">{op.lastError}</p>}
                  </div>
                  {(op.syncStatus === 'CONFLICT' || op.syncStatus === 'FAILED') && (
                    <button
                      type="button"
                      onClick={() => discardFailedOp(op.operationId)}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                      title="Discard queued item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Trip Archives & Trash */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Trip Management</h2>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setTripDrawer('COMPLETED')}
              className="py-2.5 rounded-xl border border-slate-300 text-xs font-bold"
            >
              COMPLETED
            </button>
            <button
              type="button"
              onClick={() => setTripDrawer('ARCHIVED')}
              className="py-2.5 rounded-xl border border-slate-300 text-xs font-bold"
            >
              ARCHIVED
            </button>
            <button
              type="button"
              onClick={() => setTripDrawer('DELETED')}
              className="py-2.5 rounded-xl border border-rose-300 text-rose-700 text-xs font-bold"
            >
              TRASH
            </button>
          </div>

          {tripDrawer && (
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <p className="text-xs font-bold text-slate-500">{tripDrawer} TRIPS</p>
              {drawerTrips.length === 0 ? (
                <p className="text-xs text-slate-500">No trips in {tripDrawer.toLowerCase()}.</p>
              ) : (
                drawerTrips.map((t) => (
                  <div
                    key={t.id}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                  >
                    <Link to={`/trips/${t.id}`} className="font-bold text-slate-900 hover:underline">
                      {t.tripName}
                    </Link>
                    {t.status === 'DELETED' && (
                      <button
                        type="button"
                        onClick={() => handleRestoreTrip(t.id)}
                        className="px-2.5 py-1 rounded-lg bg-teal-700 text-white font-bold flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> Restore
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500">Application Version: Web 1.0</span>
          <button
            type="button"
            onClick={handleLogout}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" /> LOGOUT
          </button>
        </div>
      </div>
    </AppShell>
  );
}
