import React, { useState } from 'react';
import { useTripStore } from '../stores/tripStore';
import { rupeesToPaise, type PaymentMethod, type TripFinancialSummary } from '../utils/financialEngine';

export function ContributionForm({
  tripId,
  summary,
  onDone,
}: {
  tripId: string;
  summary: TripFinancialSummary;
  onDone: (offlineQueued: boolean) => void;
}) {
  const { submitFinancialOp } = useTripStore();
  const participants = summary.participants;
  const adminPart = participants.find((p) => p.isAdminParticipant) ?? participants[0];

  const [contributorId, setContributorId] = useState(participants[0]?.participantId ?? '');
  const [receivedById, setReceivedById] = useState(adminPart?.participantId ?? '');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    let amountPaise = 0;
    try {
      amountPaise = rupeesToPaise(amount);
      if (amountPaise <= 0) throw new Error('Amount must be greater than zero');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enter a valid amount');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitFinancialOp('CONTRIBUTION', '/api/contributions', tripId, {
        contributorId,
        receivedById,
        amountPaise,
        paymentMethod,
        date,
      });
      onDone(res.offlineQueued);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save contribution');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <label className="block text-sm font-semibold text-slate-700">Contributed By</label>
        <select
          value={contributorId}
          onChange={(e) => setContributorId(e.target.value)}
          className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base bg-white"
        >
          {participants.map((p) => (
            <option key={p.participantId} value={p.participantId}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <label className="block text-sm font-semibold text-slate-700">Amount (Rs.)</label>
        <input
          type="number"
          step="0.01"
          min="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="e.g., 2000"
          className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base"
        />
      </div>

      <div className="space-y-1.5">
        <label className="block text-sm font-semibold text-slate-700">Received By (Custodian)</label>
        <select
          value={receivedById}
          onChange={(e) => setReceivedById(e.target.value)}
          className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base bg-white"
        >
          {participants.map((p) => (
            <option key={p.participantId} value={p.participantId}>
              {p.name} {p.isAdminParticipant ? '(Admin)' : ''}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <label className="block text-sm font-semibold text-slate-700">Payment Method</label>
        <div className="grid grid-cols-2 gap-3">
          {(['CASH', 'UPI'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setPaymentMethod(m)}
              className={`py-2.5 rounded-xl font-bold text-sm border transition ${
                paymentMethod === m
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="block text-sm font-semibold text-slate-700">Date</label>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full py-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-base disabled:opacity-60"
      >
        {submitting ? 'SAVING...' : 'SAVE CONTRIBUTION'}
      </button>
    </form>
  );
}
