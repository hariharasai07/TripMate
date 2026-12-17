import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { useTripStore } from '../stores/tripStore';
import {
  formatINR,
  rupeesToPaise,
  splitEquallyPaise,
  type MoneySource,
  type PaymentMethod,
  type SplitMethod,
  type TripFinancialSummary,
} from '../utils/financialEngine';

interface PayerRow {
  payerId: string;
  moneySource: MoneySource;
  amount: string;
  paymentMethod: PaymentMethod;
}

export function ExpenseForm({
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
  const defaultPayerId =
    participants.find((p) => p.commonMoneyHeldPaise > 0)?.participantId ??
    adminPart?.participantId ??
    '';

  const [amount, setAmount] = useState('');
  const [purpose, setPurpose] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [moneySource, setMoneySource] = useState<MoneySource>('COMMON_FUND');
  const [paidById, setPaidById] = useState(defaultPayerId);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');

  const [selectedIds, setSelectedIds] = useState<string[]>(participants.map((p) => p.participantId));
  const [splitMethod, setSplitMethod] = useState<SplitMethod>('EQUAL');
  const [individualAmounts, setIndividualAmounts] = useState<Record<string, string>>({});

  // Collapsed Additional Options
  const [showAdditional, setShowAdditional] = useState(false);
  const [useMultiplePayers, setUseMultiplePayers] = useState(false);
  const [multiplePayers, setMultiplePayers] = useState<PayerRow[]>([
    { payerId: defaultPayerId, moneySource: 'COMMON_FUND', amount: '', paymentMethod: 'UPI' },
  ]);
  const [isPendingBill, setIsPendingBill] = useState(false);
  const [paidNowAmount, setPaidNowAmount] = useState('');
  const [useRestaurantBill, setUseRestaurantBill] = useState(false);
  const [restaurantName, setRestaurantName] = useState('');
  const [extraCharges, setExtraCharges] = useState('0');
  const [notes, setNotes] = useState('');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const allSelected = selectedIds.length === participants.length;

  function toggleAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(participants.map((p) => p.participantId));
    }
  }

  function toggleParticipant(pid: string) {
    setSelectedIds((prev) =>
      prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid]
    );
  }

  const safePaise = (val: string): number => {
    try {
      if (!val.trim()) return 0;
      return rupeesToPaise(val);
    } catch {
      return 0;
    }
  };

  // Compute restaurant subtotal & total if enabled
  const restaurantFoodSubtotalPaise = participants.reduce(
    (s, p) => s + safePaise(individualAmounts[p.participantId] ?? ''),
    0
  );
  const extraChargesPaise = useRestaurantBill ? safePaise(extraCharges) : 0;
  const effectiveTotalPaise = useRestaurantBill
    ? restaurantFoodSubtotalPaise + extraChargesPaise
    : safePaise(amount);

  const orderedSelected = participants
    .filter((p) => selectedIds.includes(p.participantId))
    .map((p) => p.participantId);

  const equalPreview =
    splitMethod === 'EQUAL' && !useRestaurantBill && effectiveTotalPaise > 0 && orderedSelected.length > 0
      ? splitEquallyPaise(effectiveTotalPaise, orderedSelected)
      : [];

  const individualAllocatedPaise = participants.reduce(
    (s, p) => s + safePaise(individualAmounts[p.participantId] ?? ''),
    0
  );

  const restaurantFoodParticipants = participants.filter(
    (p) => safePaise(individualAmounts[p.participantId] ?? '') > 0
  );
  const restaurantExtraSplits =
    useRestaurantBill && restaurantFoodParticipants.length > 0
      ? splitEquallyPaise(
          extraChargesPaise,
          restaurantFoodParticipants.map((p) => p.participantId)
        )
      : [];
  const restaurantExtraMap = new Map(restaurantExtraSplits.map((x) => [x.participantId, x.amountPaise]));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!purpose.trim()) {
      setError('Expense purpose is required.');
      return;
    }
    if (effectiveTotalPaise <= 0) {
      setError('Expense amount must be greater than zero.');
      return;
    }

    let finalSplitMethod: SplitMethod = useRestaurantBill ? 'RESTAURANT' : splitMethod;
    let beneficiaryIds = orderedSelected;
    let indivPayload: Array<{ participantId: string; amountPaise: number }> | undefined;

    if (finalSplitMethod === 'EQUAL') {
      if (beneficiaryIds.length === 0) {
        setError('Select at least one participant who shares this expense.');
        return;
      }
    } else if (finalSplitMethod === 'INDIVIDUAL') {
      const items = participants.map((p) => ({
        participantId: p.participantId,
        amountPaise: safePaise(individualAmounts[p.participantId] ?? ''),
      }));
      const sum = items.reduce((s, i) => s + i.amountPaise, 0);
      if (sum !== effectiveTotalPaise) {
        setError(
          `Sum of individual amounts (${formatINR(sum)}) must equal total amount (${formatINR(
            effectiveTotalPaise
          )}).`
        );
        return;
      }
      indivPayload = items;
      beneficiaryIds = items.filter((i) => i.amountPaise > 0).map((i) => i.participantId);
    } else {
      const items = participants.map((p) => ({
        participantId: p.participantId,
        amountPaise: safePaise(individualAmounts[p.participantId] ?? ''),
      }));
      const nonZero = items.filter((i) => i.amountPaise > 0);
      if (nonZero.length === 0) {
        setError('Enter individual food amounts for at least one participant.');
        return;
      }
      indivPayload = items;
      beneficiaryIds = nonZero.map((i) => i.participantId);
    }

    let paymentsPayload: Array<{
      payerId: string;
      amountPaise: number;
      moneySource: MoneySource;
      paymentMethod: PaymentMethod;
    }> = [];

    if (useMultiplePayers) {
      for (const row of multiplePayers) {
        const pAmt = safePaise(row.amount);
        if (pAmt <= 0) {
          setError('Every payment row must have an amount greater than zero.');
          return;
        }
        paymentsPayload.push({
          payerId: row.payerId,
          amountPaise: pAmt,
          moneySource: row.moneySource,
          paymentMethod: row.paymentMethod,
        });
      }
    } else {
      const pAmt = isPendingBill ? safePaise(paidNowAmount) : effectiveTotalPaise;
      if (pAmt > 0) {
        paymentsPayload.push({
          payerId: paidById,
          amountPaise: pAmt,
          moneySource,
          paymentMethod,
        });
      }
    }

    const totalPaid = paymentsPayload.reduce((s, p) => s + p.amountPaise, 0);
    if (totalPaid > effectiveTotalPaise) {
      setError('Total paid amount cannot exceed total bill amount.');
      return;
    }
    if (!isPendingBill && totalPaid !== effectiveTotalPaise) {
      setError(
        `Total payment (${formatINR(totalPaid)}) must equal total bill (${formatINR(
          effectiveTotalPaise
        )}) unless marked as Pending Bill.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitFinancialOp('EXPENSE', '/api/expenses', tripId, {
        amountPaise: effectiveTotalPaise,
        purpose: purpose.trim(),
        date,
        notes: notes.trim(),
        splitMethod: finalSplitMethod,
        beneficiaryIds,
        individualAllocations: indivPayload,
        restaurantName: useRestaurantBill ? restaurantName.trim() : undefined,
        extraChargesPaise: useRestaurantBill ? extraChargesPaise : 0,
        payments: paymentsPayload,
        allowPendingBill: isPendingBill,
      });
      onDone(res.offlineQueued);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {error}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
        {!useRestaurantBill && (
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700">Amount (Rs.)</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g., 2500"
              className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-lg font-bold"
            />
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-sm font-semibold text-slate-700">Purpose</label>
          <input
            type="text"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="e.g., Train Tickets, Hotel, Snacks"
            className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base"
          />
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
      </div>

      {/* Payment Source & Payer */}
      {!useMultiplePayers && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700">Money Source</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMoneySource('COMMON_FUND')}
                className={`py-2.5 px-3 rounded-xl text-sm font-bold border transition ${
                  moneySource === 'COMMON_FUND'
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                Common Fund
              </button>
              <button
                type="button"
                onClick={() => setMoneySource('PERSONAL_MONEY')}
                className={`py-2.5 px-3 rounded-xl text-sm font-bold border transition ${
                  moneySource === 'PERSONAL_MONEY'
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                Personal Money
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700">Paid By</label>
            <select
              value={paidById}
              onChange={(e) => setPaidById(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base bg-white"
            >
              {participants.map((p) => (
                <option key={p.participantId} value={p.participantId}>
                  {p.name}
                  {moneySource === 'COMMON_FUND'
                    ? ` (Holds ${formatINR(p.commonMoneyHeldPaise)})`
                    : ''}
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
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Beneficiaries & Split */}
      {!useRestaurantBill && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800">Who Shares This Expense?</h3>
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700 cursor-pointer">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                className="w-4 h-4 accent-teal-700"
              />
              All Participants
            </label>
          </div>

          {splitMethod === 'EQUAL' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {participants.map((p) => {
                const checked = selectedIds.includes(p.participantId);
                return (
                  <label
                    key={p.participantId}
                    className={`flex items-center gap-2 p-2.5 rounded-xl border text-sm font-medium cursor-pointer transition ${
                      checked
                        ? 'bg-teal-50 border-teal-500 text-teal-900'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleParticipant(p.participantId)}
                      className="w-4 h-4 accent-teal-700"
                    />
                    <span className="truncate">{p.name}</span>
                  </label>
                );
              })}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700">Split Method</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setSplitMethod('EQUAL')}
                className={`py-2.5 rounded-xl text-sm font-bold border transition ${
                  splitMethod === 'EQUAL'
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                Equal Split
              </button>
              <button
                type="button"
                onClick={() => setSplitMethod('INDIVIDUAL')}
                className={`py-2.5 rounded-xl text-sm font-bold border transition ${
                  splitMethod === 'INDIVIDUAL'
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                Individual Amounts
              </button>
            </div>
          </div>

          {splitMethod === 'EQUAL' && equalPreview.length > 0 && (
            <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-sm space-y-1">
              <p className="font-bold text-teal-900">
                Selected: {orderedSelected.length} | Share Per Person:{' '}
                {formatINR(equalPreview[0].amountPaise)}
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-teal-800">
                {equalPreview.map((item) => {
                  const name = participants.find((p) => p.participantId === item.participantId)?.name;
                  return (
                    <span key={item.participantId}>
                      {name}: {formatINR(item.amountPaise)}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {splitMethod === 'INDIVIDUAL' && (
            <div className="space-y-2.5 pt-1">
              {participants.map((p) => (
                <div key={p.participantId} className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-slate-800 truncate">{p.name}</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0"
                    value={individualAmounts[p.participantId] ?? ''}
                    onChange={(e) =>
                      setIndividualAmounts({ ...individualAmounts, [p.participantId]: e.target.value })
                    }
                    className="w-32 px-3 py-2 rounded-xl border border-slate-300 text-sm text-right font-semibold"
                  />
                </div>
              ))}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex justify-between font-bold">
                <span>Allocated: {formatINR(individualAllocatedPaise)}</span>
                <span
                  className={
                    effectiveTotalPaise - individualAllocatedPaise === 0
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }
                >
                  Remaining: {formatINR(effectiveTotalPaise - individualAllocatedPaise)}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Collapsed Additional Options */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdditional(!showAdditional)}
          className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          <span>Additional Options</span>
          {showAdditional ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showAdditional && (
          <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-4">
            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={useMultiplePayers}
                onChange={(e) => {
                  setUseMultiplePayers(e.target.checked);
                  if (e.target.checked) setIsPendingBill(false);
                }}
                className="w-4 h-4 accent-teal-700"
              />
              Multiple Payers
            </label>

            {useMultiplePayers && (
              <div className="space-y-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                {multiplePayers.map((row, idx) => (
                  <div key={idx} className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500">Payment {idx + 1}</span>
                      {multiplePayers.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setMultiplePayers(multiplePayers.filter((_, i) => i !== idx))
                          }
                          className="text-rose-600 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={row.payerId}
                        onChange={(e) => {
                          const next = [...multiplePayers];
                          next[idx].payerId = e.target.value;
                          setMultiplePayers(next);
                        }}
                        className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                      >
                        {participants.map((p) => (
                          <option key={p.participantId} value={p.participantId}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={row.moneySource}
                        onChange={(e) => {
                          const next = [...multiplePayers];
                          next[idx].moneySource = e.target.value as MoneySource;
                          setMultiplePayers(next);
                        }}
                        className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                      >
                        <option value="COMMON_FUND">Common Fund</option>
                        <option value="PERSONAL_MONEY">Personal Money</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Amount (Rs.)"
                        value={row.amount}
                        onChange={(e) => {
                          const next = [...multiplePayers];
                          next[idx].amount = e.target.value;
                          setMultiplePayers(next);
                        }}
                        className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                      />
                      <select
                        value={row.paymentMethod}
                        onChange={(e) => {
                          const next = [...multiplePayers];
                          next[idx].paymentMethod = e.target.value as PaymentMethod;
                          setMultiplePayers(next);
                        }}
                        className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                      >
                        <option value="UPI">UPI</option>
                        <option value="CASH">CASH</option>
                      </select>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setMultiplePayers([
                      ...multiplePayers,
                      {
                        payerId: defaultPayerId,
                        moneySource: 'PERSONAL_MONEY',
                        amount: '',
                        paymentMethod: 'UPI',
                      },
                    ])
                  }
                  className="w-full py-2 rounded-lg border border-dashed border-teal-600 text-teal-700 text-xs font-bold flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> ADD PAYMENT
                </button>
                <div className="text-xs font-bold flex justify-between pt-1">
                  <span>
                    Total Paid:{' '}
                    {formatINR(multiplePayers.reduce((s, r) => s + safePaise(r.amount), 0))}
                  </span>
                  <span>
                    Pending:{' '}
                    {formatINR(
                      Math.max(
                        0,
                        effectiveTotalPaise -
                          multiplePayers.reduce((s, r) => s + safePaise(r.amount), 0)
                      )
                    )}
                  </span>
                </div>
              </div>
            )}

            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={isPendingBill}
                onChange={(e) => setIsPendingBill(e.target.checked)}
                className="w-4 h-4 accent-teal-700"
              />
              Pending / Partially Paid Bill
            </label>

            {isPendingBill && !useMultiplePayers && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                <label className="block text-xs font-semibold text-amber-900">
                  Amount Paid Now (Rs.) — leave 0 if unpaid
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0"
                  value={paidNowAmount}
                  onChange={(e) => setPaidNowAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-amber-300 text-sm bg-white"
                />
                <p className="text-xs text-amber-800 font-semibold">
                  Pending Balance: {formatINR(Math.max(0, effectiveTotalPaise - safePaise(paidNowAmount)))}
                </p>
              </div>
            )}

            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={useRestaurantBill}
                onChange={(e) => setUseRestaurantBill(e.target.checked)}
                className="w-4 h-4 accent-teal-700"
              />
              Restaurant Bill Details
            </label>

            {useRestaurantBill && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <input
                  type="text"
                  placeholder="Restaurant Name"
                  value={restaurantName}
                  onChange={(e) => setRestaurantName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                />
                <p className="text-xs font-bold text-slate-600">Individual Food Amounts (Rs.)</p>
                {participants.map((p) => (
                  <div key={p.participantId} className="flex items-center justify-between gap-2">
                    <span className="text-sm text-slate-800">{p.name}</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0"
                      value={individualAmounts[p.participantId] ?? ''}
                      onChange={(e) =>
                        setIndividualAmounts({
                          ...individualAmounts,
                          [p.participantId]: e.target.value,
                        })
                      }
                      className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm text-right bg-white"
                    />
                  </div>
                ))}
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
                  <span className="text-sm font-semibold text-slate-700">Tax / Extra Charges (Rs.)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={extraCharges}
                    onChange={(e) => setExtraCharges(e.target.value)}
                    className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm text-right bg-white"
                  />
                </div>
                <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span>Food Subtotal:</span>
                    <span className="font-bold">{formatINR(restaurantFoodSubtotalPaise)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Total Bill (Food + Extra):</span>
                    <span className="font-bold text-teal-700">{formatINR(effectiveTotalPaise)}</span>
                  </div>
                  {restaurantFoodParticipants.map((p) => {
                    const food = safePaise(individualAmounts[p.participantId] ?? '');
                    const extra = restaurantExtraMap.get(p.participantId) ?? 0;
                    return (
                      <div key={p.participantId} className="flex justify-between text-slate-600">
                        <span>{p.name} Final Share:</span>
                        <span>{formatINR(food + extra)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-600">Additional Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note or bill reference"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full py-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-base shadow-sm disabled:opacity-60"
      >
        {submitting ? 'SAVING EXPENSE...' : 'SAVE EXPENSE'}
      </button>
    </form>
  );
}
