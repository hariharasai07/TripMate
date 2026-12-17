import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { useTripStore } from '../stores/tripStore';
import {
  formatINR,
  rupeesToPaise,
  type MoneySource,
  type PaymentMethod,
} from '../utils/financialEngine';

export function PendingBillsPage() {
  const { id } = useParams<{ id: string }>();
  const { currentBundle, fetchTripBundle, submitFinancialOp } = useTripStore();

  const [payingExpenseId, setPayingExpenseId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [payerId, setPayerId] = useState('');
  const [moneySource, setMoneySource] = useState<MoneySource>('COMMON_FUND');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (id && (!currentBundle || currentBundle.trip.id !== id)) {
      fetchTripBundle(id);
    }
  }, [id, currentBundle, fetchTripBundle]);

  if (!id) return null;
  const summary = currentBundle?.summary;
  const pendingBills = summary?.expenses.filter((e) => e.pendingPaise > 0) ?? [];
  const activeBill = pendingBills.find((b) => b.id === payingExpenseId);

  function openPaymentModal(expId: string, pendingPaise: number) {
    setPayingExpenseId(expId);
    setAmount((pendingPaise / 100).toFixed(pendingPaise % 100 === 0 ? 0 : 2));
    setPayerId(summary?.participants[0]?.participantId ?? '');
    setError('');
  }

  async function handlePay(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBill) return;
    setError('');
    let amountPaise = 0;
    try {
      amountPaise = rupeesToPaise(amount);
      if (amountPaise <= 0) throw new Error('Payment must be greater than zero');
      if (amountPaise > activeBill.pendingPaise) {
        throw new Error('Payment exceeds pending bill balance');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enter a valid amount');
      return;
    }

    setSubmitting(true);
    try {
      await submitFinancialOp('BILL_PAYMENT', `/api/expenses/${activeBill.id}/payments`, id!, {
        expenseTransactionId: activeBill.id,
        payerId,
        amountPaise,
        moneySource,
        paymentMethod,
        date,
      });
      setPayingExpenseId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record bill payment');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell title="PENDING BILLS" backTo={`/trips/${id}`} tripId={id}>
      <div className="space-y-4">
        {pendingBills.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-600">
            No pending bills. All recorded bills are fully paid.
          </div>
        ) : (
          pendingBills.map((bill) => (
            <div key={bill.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-bold text-slate-900">{bill.purpose}</h3>
                  <p className="text-xs text-slate-500">
                    {bill.txnCode} • {new Date(bill.date).toLocaleDateString('en-IN')}
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700">
                  Pending
                </span>
              </div>
              <div className="text-sm space-y-1 pt-1 border-t border-slate-100">
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Bill:</span>
                  <span className="font-bold">{formatINR(bill.netAmountPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Paid:</span>
                  <span className="font-bold text-emerald-700">{formatINR(bill.netPaidPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Pending:</span>
                  <span className="font-extrabold text-rose-700">{formatINR(bill.pendingPaise)}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openPaymentModal(bill.id, bill.pendingPaise)}
                className="w-full py-2.5 rounded-xl bg-teal-700 text-white font-bold text-sm hover:bg-teal-800"
              >
                RECORD PAYMENT
              </button>
            </div>
          ))
        )}
      </div>

      {activeBill && summary && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handlePay}
            className="w-full max-w-md bg-white rounded-2xl p-5 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900">Record Bill Payment</h3>
            <p className="text-xs text-slate-600">
              Bill: <strong>{activeBill.purpose}</strong> • Pending:{' '}
              <strong>{formatINR(activeBill.pendingPaise)}</strong>
            </p>
            {error && (
              <div className="p-2.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold">
                {error}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Amount (Rs.)</label>
              <input
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-base font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Paid By</label>
              <select
                value={payerId}
                onChange={(e) => setPayerId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {summary.participants.map((p) => (
                  <option key={p.participantId} value={p.participantId}>
                    {p.name} (Holds {formatINR(p.commonMoneyHeldPaise)})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={moneySource}
                onChange={(e) => setMoneySource(e.target.value as MoneySource)}
                className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-white"
              >
                <option value="COMMON_FUND">Common Fund</option>
                <option value="PERSONAL_MONEY">Personal Money</option>
              </select>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-white"
              >
                <option value="UPI">UPI</option>
                <option value="CASH">CASH</option>
              </select>
            </div>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPayingExpenseId(null)}
                className="py-2.5 rounded-xl border border-slate-300 font-semibold text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="py-2.5 rounded-xl bg-teal-700 text-white font-bold text-sm"
              >
                {submitting ? 'Saving...' : 'SAVE PAYMENT'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
