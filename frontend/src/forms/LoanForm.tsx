import React, { useState } from 'react';
import { useTripStore } from '../stores/tripStore';
import { formatINR, rupeesToPaise, type LoanType, type PaymentMethod, type TripFinancialSummary } from '../utils/financialEngine';

export function LoanForm({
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

  const [loanType, setLoanType] = useState<LoanType>('PERSONAL_LOAN');
  const [lenderId, setLenderId] = useState(participants[0]?.participantId ?? '');
  const [custodianId, setCustodianId] = useState(
    participants.find((p) => p.commonMoneyHeldPaise > 0)?.participantId ?? participants[0]?.participantId ?? ''
  );
  const [borrowerId, setBorrowerId] = useState(participants[1]?.participantId ?? participants[0]?.participantId ?? '');
  const [amount, setAmount] = useState('');
  const [purpose, setPurpose] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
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

    if (loanType === 'PERSONAL_LOAN' && lenderId === borrowerId) {
      setError('Lender and borrower cannot be the same participant.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitFinancialOp('LOAN', '/api/loans', tripId, {
        loanType,
        lenderId: loanType === 'PERSONAL_LOAN' ? lenderId : null,
        custodianId: loanType === 'FUND_ADVANCE' ? custodianId : null,
        borrowerId,
        amountPaise,
        purpose: purpose.trim(),
        paymentMethod,
        date,
      });
      onDone(res.offlineQueued);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save loan');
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
        <label className="block text-sm font-semibold text-slate-700">Loan Source</label>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setLoanType('PERSONAL_LOAN')}
            className={`py-2.5 px-3 rounded-xl font-semibold text-sm border transition ${
              loanType === 'PERSONAL_LOAN'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            Personal Money
          </button>
          <button
            type="button"
            onClick={() => setLoanType('FUND_ADVANCE')}
            className={`py-2.5 px-3 rounded-xl font-semibold text-sm border transition ${
              loanType === 'FUND_ADVANCE'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            Common Fund
          </button>
        </div>
      </div>

      {loanType === 'PERSONAL_LOAN' ? (
        <div className="space-y-1.5">
          <label className="block text-sm font-semibold text-slate-700">Lender</label>
          <select
            value={lenderId}
            onChange={(e) => setLenderId(e.target.value)}
            className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base bg-white"
          >
            {participants.map((p) => (
              <option key={p.participantId} value={p.participantId}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="space-y-1.5">
          <label className="block text-sm font-semibold text-slate-700">Common Fund Custodian</label>
          <select
            value={custodianId}
            onChange={(e) => setCustodianId(e.target.value)}
            className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base bg-white"
          >
            {participants.map((p) => (
              <option key={p.participantId} value={p.participantId}>
                {p.name} (Holds {formatINR(p.commonMoneyHeldPaise)})
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="space-y-1.5">
        <label className="block text-sm font-semibold text-slate-700">Borrower</label>
        <select
          value={borrowerId}
          onChange={(e) => setBorrowerId(e.target.value)}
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
          placeholder="e.g., 500"
          className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base"
        />
      </div>

      <div className="space-y-1.5">
        <label className="block text-sm font-semibold text-slate-700">Purpose</label>
        <input
          type="text"
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          placeholder="e.g., Personal Shopping"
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

      <button
        type="submit"
        disabled={submitting}
        className="w-full py-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-base disabled:opacity-60"
      >
        {submitting ? 'SAVING...' : 'SAVE LOAN'}
      </button>
    </form>
  );
}
