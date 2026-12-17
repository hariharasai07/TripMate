import React, { useState } from 'react';
import { useTripStore } from '../stores/tripStore';
import { formatINR, rupeesToPaise, type PaymentMethod, type TripFinancialSummary } from '../utils/financialEngine';

export function FundTransferForm({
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
  const defaultSender =
    participants.find((p) => p.commonMoneyHeldPaise > 0)?.participantId ??
    participants[0]?.participantId ??
    '';

  const [senderId, setSenderId] = useState(defaultSender);
  const [receiverId, setReceiverId] = useState(
    participants.find((p) => p.participantId !== defaultSender)?.participantId ??
      participants[0]?.participantId ??
      ''
  );
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const sender = participants.find((p) => p.participantId === senderId);
  const receiver = participants.find((p) => p.participantId === receiverId);

  let parsedPaise = 0;
  try {
    if (amount.trim()) parsedPaise = rupeesToPaise(amount);
  } catch {
    parsedPaise = 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (senderId === receiverId) {
      setError('Sender and receiver cannot be the same participant.');
      return;
    }
    let amountPaise = 0;
    try {
      amountPaise = rupeesToPaise(amount);
      if (amountPaise <= 0) throw new Error('Transfer amount must be greater than zero');
      if (sender && amountPaise > sender.commonMoneyHeldPaise) {
        throw new Error('Transfer amount cannot exceed available common fund held by sender');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enter a valid amount');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitFinancialOp('FUND_TRANSFER', '/api/fund-transfers', tripId, {
        senderId,
        receiverId,
        amountPaise,
        paymentMethod,
        date,
      });
      onDone(res.offlineQueued);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save fund transfer');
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
        <label className="block text-sm font-semibold text-slate-700">Transfer From</label>
        <select
          value={senderId}
          onChange={(e) => setSenderId(e.target.value)}
          className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base bg-white"
        >
          {participants.map((p) => (
            <option key={p.participantId} value={p.participantId}>
              {p.name} (Available: {formatINR(p.commonMoneyHeldPaise)})
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <label className="block text-sm font-semibold text-slate-700">Transfer To</label>
        <select
          value={receiverId}
          onChange={(e) => setReceiverId(e.target.value)}
          className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base bg-white"
        >
          {participants.map((p) => (
            <option key={p.participantId} value={p.participantId}>
              {p.name} (Holds: {formatINR(p.commonMoneyHeldPaise)})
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
          placeholder="e.g., 1000"
          className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base"
        />
      </div>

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

      <div className="space-y-1.5">
        <label className="block text-sm font-semibold text-slate-700">Date</label>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
        />
      </div>

      {sender && receiver && parsedPaise > 0 && (
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm space-y-1">
          <p className="font-bold text-slate-700 text-xs uppercase">After Transfer Preview</p>
          <div className="flex justify-between">
            <span>{sender.name} Holds:</span>
            <span className="font-bold">{formatINR(sender.commonMoneyHeldPaise - parsedPaise)}</span>
          </div>
          <div className="flex justify-between">
            <span>{receiver.name} Holds:</span>
            <span className="font-bold">{formatINR(receiver.commonMoneyHeldPaise + parsedPaise)}</span>
          </div>
          <div className="flex justify-between text-teal-700 pt-1 border-t border-slate-200">
            <span>Total Common Fund (Unchanged):</span>
            <span className="font-bold">{formatINR(summary.remainingCommonFundPaise)}</span>
          </div>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full py-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-base disabled:opacity-60"
      >
        {submitting ? 'SAVING...' : 'SAVE TRANSFER'}
      </button>
    </form>
  );
}
