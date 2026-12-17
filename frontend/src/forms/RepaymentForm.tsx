import React, { useState } from 'react';
import { useTripStore } from '../stores/tripStore';
import { formatINR, rupeesToPaise, type PaymentMethod, type TripFinancialSummary } from '../utils/financialEngine';

export function RepaymentForm({
  tripId,
  summary,
  preselectedLoanId,
  onDone,
}: {
  tripId: string;
  summary: TripFinancialSummary;
  preselectedLoanId?: string;
  onDone: (offlineQueued: boolean) => void;
}) {
  const { submitFinancialOp } = useTripStore();
  const openLoans = summary.loans.filter((l) => l.pendingPaise > 0);
  const nameMap = new Map(summary.participants.map((p) => [p.participantId, p.name]));

  const [loanId, setLoanId] = useState(preselectedLoanId ?? openLoans[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [receivedById, setReceivedById] = useState(
    summary.participants.find((p) => p.isAdminParticipant)?.participantId ??
      summary.participants[0]?.participantId ??
      ''
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedLoan = openLoans.find((l) => l.id === loanId);
  let parsedPaise = 0;
  try {
    if (amount.trim()) parsedPaise = rupeesToPaise(amount);
  } catch {
    parsedPaise = 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!selectedLoan) {
      setError('Select an outstanding loan.');
      return;
    }
    let amountPaise = 0;
    try {
      amountPaise = rupeesToPaise(amount);
      if (amountPaise <= 0) throw new Error('Repayment must be greater than zero');
      if (amountPaise > selectedLoan.pendingPaise) {
        throw new Error('Repayment cannot exceed pending loan amount');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enter a valid amount');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitFinancialOp('REPAYMENT', `/api/loans/${selectedLoan.id}/repayments`, tripId, {
        loanId: selectedLoan.id,
        amountPaise,
        paymentMethod,
        receivedById:
          selectedLoan.loanType === 'FUND_ADVANCE' ? receivedById : selectedLoan.lenderId,
        date,
      });
      onDone(res.offlineQueued);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save repayment');
    } finally {
      setSubmitting(false);
    }
  }

  if (openLoans.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-600">
        No outstanding personal loans or common fund advances found.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <label className="block text-sm font-semibold text-slate-700">Select Outstanding Loan</label>
        <select
          value={loanId}
          onChange={(e) => setLoanId(e.target.value)}
          className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base bg-white"
        >
          {openLoans.map((l) => (
            <option key={l.id} value={l.id}>
              {nameMap.get(l.borrowerId)} borrowed from{' '}
              {l.loanType === 'PERSONAL_LOAN' && l.lenderId ? nameMap.get(l.lenderId) : 'Common Fund'} (
              {formatINR(l.pendingPaise)} pending)
            </option>
          ))}
        </select>
      </div>

      {selectedLoan && (
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm space-y-1">
          <div className="flex justify-between">
            <span className="text-slate-600">Original Loan:</span>
            <span className="font-bold">{formatINR(selectedLoan.principalPaise)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Already Repaid:</span>
            <span className="font-bold">{formatINR(selectedLoan.repaidPaise)}</span>
          </div>
          <div className="flex justify-between text-teal-700">
            <span className="font-semibold">Pending Amount:</span>
            <span className="font-bold">{formatINR(selectedLoan.pendingPaise)}</span>
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <label className="block text-sm font-semibold text-slate-700">Repayment Amount (Rs.)</label>
        <input
          type="number"
          step="0.01"
          min="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="e.g., 300"
          className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base"
        />
      </div>

      {selectedLoan?.loanType === 'FUND_ADVANCE' && (
        <div className="space-y-1.5">
          <label className="block text-sm font-semibold text-slate-700">Returned To (Custodian)</label>
          <select
            value={receivedById}
            onChange={(e) => setReceivedById(e.target.value)}
            className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base bg-white"
          >
            {summary.participants.map((p) => (
              <option key={p.participantId} value={p.participantId}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}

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

      {selectedLoan && parsedPaise > 0 && (
        <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-sm flex justify-between font-semibold text-teal-900">
          <span>Remaining After Payment:</span>
          <span>{formatINR(Math.max(0, selectedLoan.pendingPaise - parsedPaise))}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full py-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-base disabled:opacity-60"
      >
        {submitting ? 'SAVING...' : 'SAVE REPAYMENT'}
      </button>
    </form>
  );
}
