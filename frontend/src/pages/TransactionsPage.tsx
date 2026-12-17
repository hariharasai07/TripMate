import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { apiRequest } from '../services/api';
import { useTripStore } from '../stores/tripStore';
import type { TransactionRecord } from '../types/models';
import { formatINR } from '../utils/financialEngine';

interface TransactionDetailResponse {
  transaction: TransactionRecord;
  auditLogs: Array<{
    _id: string;
    action: string;
    reason?: string;
    timestamp: string;
  }>;
}

export function TransactionsPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { fetchTripBundle, currentBundle } = useTripStore();

  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const selectedId = searchParams.get('selected');
  const [detail, setDetail] = useState<TransactionDetailResponse | null>(null);
  const [editing, setEditing] = useState(false);
  const [editPurpose, setEditPurpose] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editReason, setEditReason] = useState('');
  const [showReverseConfirm, setShowReverseConfirm] = useState(false);
  const [reverseReason, setReverseReason] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadTransactions() {
    if (!id) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (typeFilter !== 'ALL') qs.set('type', typeFilter);
      if (search.trim()) qs.set('search', search.trim());
      if (dateFilter) {
        qs.set('from', dateFilter);
        qs.set('to', dateFilter);
      }
      const res = await apiRequest<{ transactions: TransactionRecord[] }>(
        `/api/trips/${id}/transactions?${qs.toString()}`
      );
      setTransactions(res.transactions);
    } catch {
      if (currentBundle?.recentTransactions) {
        setTransactions(currentBundle.recentTransactions);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTransactions();
  }, [id, typeFilter, dateFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    apiRequest<TransactionDetailResponse>(`/api/transactions/${selectedId}`)
      .then((res) => {
        setDetail(res);
        setEditPurpose(res.transaction.purpose);
        setEditNotes(res.transaction.notes ?? '');
        setEditDate(new Date(res.transaction.transactionDate).toISOString().slice(0, 10));
        setActionError('');
      })
      .catch(() => setDetail(null));
  }, [selectedId]);

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    setActionError('');
    try {
      await apiRequest(`/api/transactions/${detail.transaction._id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          expectedVersion: detail.transaction.version,
          purpose: editPurpose.trim(),
          notes: editNotes.trim(),
          transactionDate: editDate,
          reason: editReason.trim() || 'Edited by admin',
        }),
      });
      setEditing(false);
      await loadTransactions();
      if (id) await fetchTripBundle(id);
      const refreshed = await apiRequest<TransactionDetailResponse>(
        `/api/transactions/${detail.transaction._id}`
      );
      setDetail(refreshed);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update transaction');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmReverse() {
    if (!detail) return;
    setBusy(true);
    setActionError('');
    try {
      await apiRequest(`/api/transactions/${detail.transaction._id}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason: reverseReason.trim() || 'Cancelled by admin' }),
      });
      setShowReverseConfirm(false);
      await loadTransactions();
      if (id) await fetchTripBundle(id);
      const refreshed = await apiRequest<TransactionDetailResponse>(
        `/api/transactions/${detail.transaction._id}`
      );
      setDetail(refreshed);
    } catch (err) {
      setShowReverseConfirm(false);
      setActionError(err instanceof Error ? err.message : 'Failed to cancel transaction');
    } finally {
      setBusy(false);
    }
  }

  if (!id) return null;

  // Group by formatted date
  const grouped = new Map<string, TransactionRecord[]>();
  for (const t of transactions) {
    const key = new Date(t.transactionDate).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    const list = grouped.get(key) ?? [];
    list.push(t);
    grouped.set(key, list);
  }

  return (
    <AppShell title="TRANSACTIONS" backTo={`/trips/${id}`} tripId={id}>
      <div className="space-y-4">
        {/* Search & Filters */}
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadTransactions()}
                placeholder="Search purpose or TXN code..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={loadTransactions}
              className="px-3.5 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold"
            >
              Search
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
            >
              <option value="ALL">All Transactions</option>
              <option value="EXPENSE">Expense</option>
              <option value="CONTRIBUTION">Contribution</option>
              <option value="PERSONAL_LOAN">Personal Loan</option>
              <option value="FUND_ADVANCE">Fund Advance</option>
              <option value="LOAN_REPAYMENT">Loan Repayment</option>
              <option value="ADVANCE_REPAYMENT">Advance Repayment</option>
              <option value="FUND_TRANSFER">Fund Transfer</option>
              <option value="REFUND">Refund</option>
              <option value="BILL_PAYMENT">Bill Payment</option>
              <option value="GROUP_SETTLEMENT">Settlement</option>
            </select>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading transactions...</div>
        ) : transactions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            No matching transactions found.
          </div>
        ) : (
          Array.from(grouped.entries()).map(([dateLabel, items]) => (
            <div key={dateLabel} className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                {dateLabel}
              </h3>
              <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
                {items.map((txn) => (
                  <div
                    key={txn._id}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {txn.purpose}
                        {txn.status !== 'ACTIVE' && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px]">
                            {txn.status}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500">
                        {txn.txnCode} • {txn.transactionType.replace(/_/g, ' ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-sm font-extrabold ${
                          txn.status !== 'ACTIVE' ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {formatINR(txn.amountPaise)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSearchParams({ selected: txn._id })}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200"
                      >
                        VIEW
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Transaction Detail Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl p-5 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Transaction Details</h3>
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setSearchParams({});
                }}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {actionError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {actionError}
              </div>
            )}

            {!editing ? (
              <>
                <div className="bg-slate-50 rounded-xl border border-slate-200 p-3.5 text-sm space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">ID:</span>
                    <span className="font-bold">{detail.transaction.txnCode}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Type:</span>
                    <span className="font-semibold">
                      {detail.transaction.transactionType.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Purpose:</span>
                    <span className="font-semibold">{detail.transaction.purpose}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Amount:</span>
                    <span className="font-extrabold text-teal-700">
                      {formatINR(detail.transaction.amountPaise)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Date:</span>
                    <span>
                      {new Date(detail.transaction.transactionDate).toLocaleDateString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Status:</span>
                    <span className="font-bold">{detail.transaction.status}</span>
                  </div>
                  {detail.transaction.notes && (
                    <div className="pt-1 border-t border-slate-200 text-xs text-slate-600">
                      Notes: {detail.transaction.notes}
                    </div>
                  )}
                </div>

                {detail.transaction.status === 'ACTIVE' && (
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      className="py-2.5 rounded-xl border border-slate-300 font-bold text-xs text-slate-800"
                    >
                      EDIT RECORD
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowReverseConfirm(true)}
                      className="py-2.5 rounded-xl bg-rose-600 text-white font-bold text-xs"
                    >
                      CANCEL RECORD
                    </button>
                  </div>
                )}

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Change / Audit History
                  </h4>
                  {detail.auditLogs.length === 0 ? (
                    <p className="text-xs text-slate-500">No audit entries.</p>
                  ) : (
                    <div className="space-y-2">
                      {detail.auditLogs.map((log) => (
                        <div
                          key={log._id}
                          className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                        >
                          <div className="flex justify-between font-bold text-slate-800">
                            <span>{log.action}</span>
                            <span className="text-slate-500 font-normal">
                              {new Date(log.timestamp).toLocaleString('en-IN')}
                            </span>
                          </div>
                          {log.reason && <p className="text-slate-600 mt-0.5">{log.reason}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <form onSubmit={handleSaveEdit} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose</label>
                  <input
                    type="text"
                    value={editPurpose}
                    onChange={(e) => setEditPurpose(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                  <textarea
                    rows={2}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reason for Change (Audit Trail)
                  </label>
                  <input
                    type="text"
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="Optional audit note"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="py-2.5 rounded-xl border border-slate-300 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="py-2.5 rounded-xl bg-teal-700 text-white text-xs font-bold"
                  >
                    {busy ? 'Saving...' : 'SAVE CHANGES'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={showReverseConfirm}
        title="Cancel / Reverse Transaction?"
        description="Cancelling this record will reverse its financial effect in the ledger while preserving full audit history."
        confirmLabel="REVERSE RECORD"
        danger
        loading={busy}
        extraContent={
          <input
            type="text"
            value={reverseReason}
            onChange={(e) => setReverseReason(e.target.value)}
            placeholder="Reason for reversal (optional)"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        }
        onConfirm={handleConfirmReverse}
        onCancel={() => setShowReverseConfirm(false)}
      />
    </AppShell>
  );
}
