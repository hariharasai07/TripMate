import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { apiRequest } from '../services/api';

export function CreateTripPage() {
  const navigate = useNavigate();
  const today = new Date().toISOString().slice(0, 10);

  const [tripName, setTripName] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [participants, setParticipants] = useState<Array<{ name: string; isAdminParticipant: boolean }>>([
    { name: '', isAdminParticipant: true },
    { name: '', isAdminParticipant: false },
  ]);
  const [error, setError] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  function addRow() {
    setParticipants([...participants, { name: '', isAdminParticipant: false }]);
  }

  function removeRow(index: number) {
    if (participants.length <= 1) return;
    const next = participants.filter((_, i) => i !== index);
    if (!next.some((p) => p.isAdminParticipant) && next[0]) {
      next[0].isAdminParticipant = true;
    }
    setParticipants(next);
  }

  function validate(): boolean {
    setError('');
    if (!tripName.trim()) {
      setError('Trip / Team name is required.');
      return false;
    }
    if (!startDate || !endDate) {
      setError('Start and end dates are required.');
      return false;
    }
    if (new Date(endDate) < new Date(startDate)) {
      setError('End date must not precede start date.');
      return false;
    }
    const seen = new Set<string>();
    for (let i = 0; i < participants.length; i++) {
      const name = participants[i].name.trim();
      if (!name) {
        setError(`Participant ${i + 1} name cannot be empty.`);
        return false;
      }
      const norm = name.toLowerCase();
      if (seen.has(norm)) {
        setError(`Duplicate participant name "${name}". Names must be distinguishable.`);
        return false;
      }
      seen.add(norm);
    }
    return true;
  }

  function handlePreSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (validate()) {
      setShowConfirm(true);
    }
  }

  async function handleConfirmCreate() {
    setSubmitting(true);
    setError('');
    try {
      const res = await apiRequest<{ trip: { id: string } }>('/api/trips', {
        method: 'POST',
        body: JSON.stringify({
          tripName: tripName.trim(),
          startDate,
          endDate,
          status: 'ACTIVE',
          participants: participants.map((p) => ({
            name: p.name.trim(),
            isAdminParticipant: p.isAdminParticipant,
          })),
        }),
      });
      navigate(`/trips/${res.trip.id}`, { replace: true });
    } catch (err) {
      setShowConfirm(false);
      setError(err instanceof Error ? err.message : 'Failed to create team');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell title="CREATE NEW TRIP" backTo="/">
      <form onSubmit={handlePreSubmit} className="space-y-5">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
            {error}
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700">Trip / Team Name</label>
            <input
              type="text"
              value={tripName}
              onChange={(e) => setTripName(e.target.value)}
              placeholder="e.g., Kerala Trip"
              className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-slate-700">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-slate-700">End Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
              Participants ({participants.length})
            </h2>
            <span className="text-xs text-slate-500">Tap radio to mark Admin</span>
          </div>

          <div className="space-y-2.5">
            {participants.map((p, index) => (
              <div key={index} className="flex items-center gap-2">
                <span className="w-6 text-sm font-bold text-slate-400 text-right">{index + 1}.</span>
                <input
                  type="radio"
                  name="adminParticipant"
                  checked={p.isAdminParticipant}
                  onChange={() =>
                    setParticipants(
                      participants.map((item, i) => ({ ...item, isAdminParticipant: i === index }))
                    )
                  }
                  title="Admin participant"
                  className="w-4 h-4 accent-teal-700 shrink-0"
                />
                <input
                  type="text"
                  value={p.name}
                  onChange={(e) => {
                    const next = [...participants];
                    next[index].name = e.target.value;
                    setParticipants(next);
                  }}
                  placeholder={p.isAdminParticipant ? 'Person A - Admin' : `Participant ${index + 1}`}
                  className="flex-1 px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                {participants.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRow(index)}
                    className="p-2 text-slate-400 hover:text-rose-600 rounded-lg"
                    aria-label="Remove participant row"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addRow}
            className="w-full py-2.5 rounded-xl border border-dashed border-teal-600 text-teal-700 font-semibold text-sm flex items-center justify-center gap-1.5 hover:bg-teal-50 transition"
          >
            <Plus className="w-4 h-4" />
            ADD PARTICIPANT
          </button>

          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
            <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <p>
              <strong>Important:</strong> All participants must be added now. Participants cannot be
              added or removed after creating the team.
            </p>
          </div>
        </div>

        <button
          type="submit"
          className="w-full py-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-base shadow-sm transition"
        >
          CREATE TEAM
        </button>
      </form>

      <ConfirmDialog
        open={showConfirm}
        title="Confirm Team Creation"
        description={`Team Name: ${tripName.trim()}\nParticipants (${participants.length}): ${participants
          .map((p) => p.name.trim())
          .join(', ')}\n\nOnce created, you cannot add or remove individual participants.`}
        confirmLabel="CONFIRM CREATE"
        cancelLabel="GO BACK"
        loading={submitting}
        onConfirm={handleConfirmCreate}
        onCancel={() => setShowConfirm(false)}
      />
    </AppShell>
  );
}
