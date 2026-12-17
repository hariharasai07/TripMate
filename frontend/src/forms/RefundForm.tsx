import React, { useEffect, useState } from 'react';
import { useTripStore } from '../stores/tripStore';
import {
  allocateProportionallyPaise,
  formatINR,
  rupeesToPaise,
  splitEquallyPaise,
  type PaymentMethod,
  type TripFinancialSummary,
} from '../utils/financialEngine';

export function RefundForm({
  tripId,
  summary,
  onDone,
}: {
  tripId: string;
  summary: TripFinancialSummary;
  onDone: (offlineQueued: boolean) => void;
}) {
  const { submitFinancialOp } = useTripStore();
  const refundableExpenses = summary.expenses.filter((e) =>
    e.payments.some((p) => p.refundableRemainingPaise > 0)
  );
  const nameMap = new Map(summary.participants.map((p) => [p.participantId, p.name]));

  const [expenseId, setExpenseId] = useState(refundableExpenses[0]?.id ?? '');
  const selectedExpense = refundableExpenses.find((e) => e.id === expenseId);

  const refundablePayments =
    selectedExpense?.payments.filter((p) => p.refundableRemainingPaise > 0) ?? [];
  const [paymentId, setPaymentId] = useState(refundablePayments[0]?.id ?? '');
  const selectedPayment = refundablePayments.find((p) => p.id === paymentId) ?? refundablePayments[0];

  const [amount, setAmount] = useState('');
  const [receivedById, setReceivedById] = useState(
    summary.participants.find((p) => p.isAdminParticipant)?.participantId ??
      summary.participants[0]?.participantId ??
      ''
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [customShares, setCustomShares] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (refundablePayments.length > 0 && !refundablePayments.some((p) => p.id === paymentId)) {
      setPaymentId(refundablePayments[0].id);
    }
  }, [expenseId, refundablePayments, paymentId]);

  useEffect(() => {
    if (selectedPayment?.moneySource === 'PERSONAL_MONEY') {
      setReceivedById(selectedPayment.payerId);
    }
  }, [selectedPayment]);

  let parsedPaise = 0;
  try {
    if (amount.trim()) parsedPaise = rupeesToPaise(amount);
  } catch {
    parsedPaise = 0;
  }

  // Pre-compute suggested participant refund reductions when amount changes
  useEffect(() => {
    if (!selectedExpense || parsedPaise <= 0) {
      setCustomShares({});
      return;
    }
    const eligible = selectedExpense.allocations.filter((a) => a.netSharePaise > 0);
    const splits =
      selectedExpense.splitMethod === 'EQUAL'
        ? splitEquallyPaise(
            Math.min(parsedPaise, eligible.reduce((s, a) => s + a.netSharePaise, 0)),
            eligible.map((a) => a.participantId)
          )
        : allocateProportionallyPaise(
            Math.min(parsedPaise, eligible.reduce((s, a) => s + a.netSharePaise, 0)),
            eligible.map((a) => ({ participantId: a.participantId, weightPaise: a.netSharePaise }))
          );
    const next: Record<string, string> = {};
    for (const s of splits) {
      next[s.participantId] = (s.amountPaise / 100).toFixed(s.amountPaise % 100 === 0 ? 0 : 2);
    }
    setCustomShares(next);
  }, [expenseId, parsedPaise]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!selectedExpense || !selectedPayment) {
      setError('Select an expense and original payment to refund.');
      return;
    }
    let amountPaise = 0;
    try {
      amountPaise = rupeesToPaise(amount);
      if (amountPaise <= 0) throw new Error('Refund must be greater than zero');
      if (amountPaise > selectedPayment.refundableRemainingPaise) {
        throw new Error('Refund cannot exceed remaining refundable payment amount');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enter a valid amount');
      return;
    }

    const adjustments = selectedExpense.allocations.map((alloc) => {
      const val = customShares[alloc.participantId] ?? '0';
      const paise = val.trim() ? rupeesToPaise(val) : 0;
      return { participantId: alloc.participantId, amountPaise: paise };
    });

    const adjSum = adjustments.reduce((s, a) => s + a.amountPaise, 0);
    if (adjSum !== amountPaise) {
      setError(
        `Participant refund share reductions (${formatINR(adjSum)}) must equal refund amount (${formatINR(
          amountPaise
        )}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitFinancialOp('REFUND', '/api/refunds', tripId, {
        expenseTransactionId: selectedExpense.id,
        originalPaymentId: selectedPayment.id,
        amountPaise,
        receivedById,
        paymentMethod,
        date,
        allocationAdjustments: adjustments,
      });
      onDone(res.offlineQueued);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save refund');
    } finally {
      setSubmitting(false);
    }
  }

  if (refundableExpenses.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-600">
        No refundable paid expenses available.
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
        <label className="block text-sm font-semibold text-slate-700">Select Original Expense</label>
        <select
          value={expenseId}
          onChange={(e) => setExpenseId(e.target.value)}
          className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base bg-white"
        >
          {refundableExpenses.map((exp) => (
            <option key={exp.id} value={exp.id}>
              {exp.purpose} ({formatINR(exp.netAmountPaise)})
            </option>
          ))}
        </select>
      </div>

      {selectedExpense && (
        <>
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700">Original Payment Refunded</label>
            <select
              value={paymentId}
              onChange={(e) => setPaymentId(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {refundablePayments.map((p) => (
                <option key={p.id} value={p.id}>
                  {nameMap.get(p.payerId)} • {p.moneySource === 'COMMON_FUND' ? 'Common Fund' : 'Personal Money'} •{' '}
                  {formatINR(p.refundableRemainingPaise)} refundable
                </option>
              ))}
            </select>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-600">Original Expense:</span>
              <span className="font-bold">{formatINR(selectedExpense.originalAmountPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Previous Refunds:</span>
              <span className="font-bold">{formatINR(selectedExpense.refundedAmountPaise)}</span>
            </div>
            <div className="flex justify-between text-teal-700">
              <span className="font-semibold">Refundable on Payment:</span>
              <span className="font-bold">
                {formatINR(selectedPayment?.refundableRemainingPaise ?? 0)}
              </span>
            </div>
          </div>
        </>
      )}

      <div className="space-y-1.5">
        <label className="block text-sm font-semibold text-slate-700">Refund Amount (Rs.)</label>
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

      {selectedExpense && parsedPaise > 0 && (
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <p className="text-xs font-bold uppercase text-slate-600">
            Participant Expense Share Reduction ({selectedExpense.splitMethod})
          </p>
          {selectedExpense.allocations.map((alloc) => (
            <div key={alloc.participantId} className="flex items-center justify-between gap-2">
              <span className="text-sm text-slate-700">
                {nameMap.get(alloc.participantId)} (Net {formatINR(alloc.netSharePaise)})
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={customShares[alloc.participantId] ?? '0'}
                onChange={(e) =>
                  setCustomShares({ ...customShares, [alloc.participantId]: e.target.value })
                }
                className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm text-right bg-white"
              />
            </div>
          ))}
        </div>
      )}

      <div className="space-y-1.5">
        <label className="block text-sm font-semibold text-slate-700">
          {selectedPayment?.moneySource === 'COMMON_FUND'
            ? 'Received By (Added to Common Fund Custody)'
            : 'Received By'}
        </label>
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

      {selectedExpense && parsedPaise > 0 && (
        <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-sm flex justify-between font-semibold text-teal-900">
          <span>Updated Net Expense:</span>
          <span>{formatINR(Math.max(0, selectedExpense.netAmountPaise - parsedPaise))}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full py-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-base disabled:opacity-60"
      >
        {submitting ? 'SAVING...' : 'SAVE REFUND'}
      </button>
    </form>
  );
}
