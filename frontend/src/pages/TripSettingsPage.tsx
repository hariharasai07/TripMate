import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Archive, CheckCircle2, Download, RotateCcw, Trash2, XCircle } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { apiDownloadBlob, apiRequest } from '../services/api';
import { useTripStore } from '../stores/tripStore';
import { StatusPill } from './HomePage';

export function TripSettingsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { currentBundle, fetchTripBundle, fetchTrips } = useTripStore();

  const [showSoftDelete, setShowSoftDelete] = useState(false);
  const [showPermanentPurge, setShowPermanentPurge] = useState(false);
  const [confirmName, setConfirmName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (id && (!currentBundle || currentBundle.trip.id !== id)) {
      fetchTripBundle(id);
    }
  }, [id, currentBundle, fetchTripBundle]);

  if (!id) return null;
  const trip = currentBundle?.trip;
  const summary = currentBundle?.summary;

  async function updateStatus(status: 'PLANNING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'ARCHIVED') {
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/api/trips/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await fetchTripBundle(id!);
      await fetchTrips();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setBusy(false);
    }
  }

  async function handleExportBackup() {
    if (!trip) return;
    try {
      const blob = await apiDownloadBlob(`/api/trips/${id}/backup`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tripmate-backup-${trip.tripName.replace(/[^a-z0-9]/gi, '_')}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup export failed');
    }
  }

  async function handleSoftDelete() {
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/api/trips/${id}`, { method: 'DELETE' });
      setShowSoftDelete(false);
      await fetchTrips();
      navigate('/', { replace: true });
    } catch (err) {
      setShowSoftDelete(false);
      setError(err instanceof Error ? err.message : 'Failed to delete team');
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore() {
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/api/trips/${id}/restore`, { method: 'POST' });
      await fetchTripBundle(id!);
      await fetchTrips();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to restore team');
    } finally {
      setBusy(false);
    }
  }

  async function handlePermanentPurge() {
    if (!trip || confirmName.trim() !== trip.tripName) {
      setError(`Type "${trip?.tripName}" exactly to confirm permanent deletion.`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await apiRequest(
        `/api/trips/${id}?permanent=true&confirmName=${encodeURIComponent(confirmName.trim())}`,
        { method: 'DELETE' }
      );
      setShowPermanentPurge(false);
      await fetchTrips();
      navigate('/', { replace: true });
    } catch (err) {
      setShowPermanentPurge(false);
      setError(err instanceof Error ? err.message : 'Permanent deletion failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell title="TRIP SETTINGS" backTo={`/trips/${id}`} tripId={id}>
      {!trip || !summary ? (
        <div className="p-8 text-center text-sm text-slate-500">Loading settings...</div>
      ) : (
        <div className="space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
              {error}
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-900">{trip.tripName}</h2>
              <p className="text-xs text-slate-500">{summary.participants.length} Participants (Locked)</p>
            </div>
            <StatusPill status={trip.status} />
          </div>

          {trip.status === 'DELETED' ? (
            <div className="bg-rose-50 rounded-2xl border border-rose-200 p-4 space-y-3">
              <p className="text-sm font-bold text-rose-900">This team is in Trash</p>
              <p className="text-xs text-rose-800">
                You can restore all financial records or permanently purge this team.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleRestore}
                  disabled={busy}
                  className="py-2.5 rounded-xl bg-teal-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" /> RESTORE TEAM
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmName('');
                    setShowPermanentPurge(true);
                  }}
                  disabled={busy}
                  className="py-2.5 rounded-xl bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" /> PURGE FOREVER
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Manage Trip Status
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                {trip.status !== 'COMPLETED' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateStatus('COMPLETED')}
                    className="py-2.5 px-3 rounded-xl border border-emerald-600 text-emerald-700 font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" /> COMPLETE TRIP
                  </button>
                )}
                {trip.status !== 'ACTIVE' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateStatus('ACTIVE')}
                    className="py-2.5 px-3 rounded-xl border border-teal-600 text-teal-700 font-bold text-xs"
                  >
                    REOPEN ACTIVE
                  </button>
                )}
                {trip.status !== 'CANCELLED' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateStatus('CANCELLED')}
                    className="py-2.5 px-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    <XCircle className="w-4 h-4" /> CANCEL TRIP
                  </button>
                )}
                {trip.status !== 'ARCHIVED' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateStatus('ARCHIVED')}
                    className="py-2.5 px-3 rounded-xl border border-amber-500 text-amber-700 font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    <Archive className="w-4 h-4" /> ARCHIVE TRIP
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Backup & Data Protection
            </h3>
            <button
              type="button"
              onClick={handleExportBackup}
              className="w-full py-3 rounded-xl border border-slate-300 text-slate-800 font-bold text-sm flex items-center justify-center gap-2 hover:bg-slate-50"
            >
              <Download className="w-4 h-4" />
              EXPORT FULL TRIP BACKUP (JSON)
            </button>
          </div>

          {trip.status !== 'DELETED' && (
            <div className="bg-white rounded-2xl border border-rose-200 p-4 space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-rose-700">Danger Zone</h3>
              <p className="text-xs text-slate-600">
                Deleting a team moves it to Trash so financial records can still be recovered or
                exported before permanent removal.
              </p>
              <button
                type="button"
                onClick={() => setShowSoftDelete(true)}
                className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm flex items-center justify-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                DELETE TEAM
              </button>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={showSoftDelete}
        title="DELETE TEAM"
        description={`Team Name: ${trip?.tripName}\nParticipants: ${summary?.participants.length}\n\nWarning: This team contains financial records.\nExport a backup if needed before moving to Trash. You can restore it later from Profile > Deleted Trips.`}
        confirmLabel="MOVE TO TRASH"
        danger
        loading={busy}
        extraContent={
          <button
            type="button"
            onClick={handleExportBackup}
            className="w-full py-2 rounded-xl border border-teal-700 text-teal-700 text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export Backup Before Deleting
          </button>
        }
        onConfirm={handleSoftDelete}
        onCancel={() => setShowSoftDelete(false)}
      />

      <ConfirmDialog
        open={showPermanentPurge}
        title="Permanently Purge Team?"
        description={`This will permanently erase "${trip?.tripName}" and all its transactions, ledger entries, and audit history. This cannot be undone.\n\nType "${trip?.tripName}" below to confirm:`}
        confirmLabel="PERMANENTLY DELETE"
        danger
        loading={busy}
        extraContent={
          <input
            type="text"
            value={confirmName}
            onChange={(e) => setConfirmName(e.target.value)}
            placeholder={trip?.tripName}
            className="w-full px-3 py-2 rounded-xl border border-rose-300 text-sm"
          />
        }
        onConfirm={handlePermanentPurge}
        onCancel={() => setShowPermanentPurge(false)}
      />
    </AppShell>
  );
}
