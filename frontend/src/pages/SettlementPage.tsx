import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Download } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { exportTripPdf } from '../services/reportExport';
import { useTripStore } from '../stores/tripStore';
import { formatINR, type MoneySource, type PaymentMethod } from '../utils/financialEngine';

interface PendingSettlementAction {
  settlementType: 'GROUP_SETTLEMENT' | 'PERSONAL_LOAN_SETTLEMENT' | 'SELF_RETAIN';
  payerId: string;
  receiverId: string;
  amountPaise: number;
  moneySource: MoneySource;
  loanId?: string;
  description: string;
}

export function SettlementPage() {
  const { id } = useParams<{ id: string }>();
  const { currentBundle, fetchTripBundle, submitFinancialOp } = useTripStore();

  const [pendingAction, setPendingAction] = useState<PendingSettlementAction | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (id && (!currentBundle || currentBundle.trip.id !== id)) {
      fetchTripBundle(id);
    }
  }, [id, currentBundle, fetchTripBundle]);

  if (!id) return null;
  const summary = currentBundle?.summary;
  const trip = currentBundle?.trip;
  const nameMap = new Map((summary?.participants ?? []).map((p) => [p.participantId, p.name]));

  async function handleConfirmSettlement() {
    if (!pendingAction) return;
    setSubmitting(true);
    setError('');
    try {
      await submitFinancialOp('SETTLEMENT', '/api/settlements', id!, {
        settlementType: pendingAction.settlementType,
        payerId: pendingAction.payerId,
        receiverId: pendingAction.receiverId,
        amountPaise: pendingAction.amountPaise,
        moneySource: pendingAction.moneySource,
        paymentMethod,
        date: new Date().toISOString().slice(0, 10),
        loanId: pendingAction.loanId,
      });
      setPendingAction(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record settlement');
      setPendingAction(null);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell title="FINAL SETTLEMENT" backTo={`/trips/${id}`} tripId={id}>
      {!summary || !trip ? (
        <div className="p-8 text-center text-sm text-slate-500">Calculating settlements...</div>
      ) : (
        <div className="space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
              {error}
            </div>
          )}

          {summary.isSettled && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3 text-emerald-800">
              <CheckCircle2 className="w-6 h-6 shrink-0" />
              <div>
                <p className="font-bold text-sm">Trip Financial Status: SETTLED</p>
                <p className="text-xs">
                  Common fund, pending group balances, and personal loans are all cleared.
                </p>
              </div>
            </div>
          )}

          {(summary.totalPendingBillsPaise > 0 || summary.totalOutstandingAdvancesPaise > 0) && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-amber-900 text-xs">
              <AlertTriangle className="w-5 h-5 shrink-0 text-amber-700" />
              <div className="space-y-1">
                <p className="font-bold text-sm">Unresolved Liabilities Exist</p>
                {summary.totalPendingBillsPaise > 0 && (
                  <p>Pending Unpaid Bills: {formatINR(summary.totalPendingBillsPaise)}</p>
                )}
                {summary.totalOutstandingAdvancesPaise > 0 && (
                  <p>Outstanding Common Fund Advances: {formatINR(summary.totalOutstandingAdvancesPaise)}</p>
                )}
                <p>Clear pending bills and fund advances before final complete settlement.</p>
              </div>
            </div>
          )}

          {/* Group Settlement Balances */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex justify-between items-center">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
                Group Settlement
              </h2>
              <span className="text-xs font-bold text-teal-700">
                Common Fund: {formatINR(summary.remainingCommonFundPaise)}
              </span>
            </div>
            <div className="divide-y divide-slate-100 text-sm">
              {summary.participants.map((p) => (
                <div key={p.participantId} className="py-2 flex justify-between items-center">
                  <span className="font-medium text-slate-800">{p.name}</span>
                  {p.netGroupBalancePaise > 0 ? (
                    <span className="font-bold text-emerald-700">
                      Receives {formatINR(p.netGroupBalancePaise)}
                    </span>
                  ) : p.netGroupBalancePaise < 0 ? (
                    <span className="font-bold text-rose-700">
                      Pays {formatINR(Math.abs(p.netGroupBalancePaise))}
                    </span>
                  ) : (
                    <span className="text-slate-400 font-semibold">Settled (Rs.0)</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Suggested Group Transfers */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600">
              Suggested Settlements
            </h3>
            {summary.suggestedGroupSettlements.length === 0 ? (
              <p className="text-sm text-slate-500">No group settlement transfers pending.</p>
            ) : (
              <div className="space-y-2.5">
                {summary.suggestedGroupSettlements.map((s, idx) => {
                  const payer = nameMap.get(s.payerId) ?? 'Participant';
                  const receiver = nameMap.get(s.receiverId) ?? 'Participant';
                  const label =
                    s.type === 'SELF_RETAIN'
                      ? `${payer} Retains ${formatINR(s.amountPaise)}`
                      : `${payer} Pays ${receiver} ${formatINR(s.amountPaise)}`;
                  return (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900">{label}</p>
                        <p className="text-xs text-slate-500">
                          Source: {s.moneySource === 'COMMON_FUND' ? 'Common Fund' : 'Personal Money'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAction({
                            settlementType:
                              s.type === 'SELF_RETAIN' ? 'SELF_RETAIN' : 'GROUP_SETTLEMENT',
                            payerId: s.payerId,
                            receiverId: s.receiverId,
                            amountPaise: s.amountPaise,
                            moneySource: s.moneySource,
                            description: `Confirm recording: ${label}`,
                          })
                        }
                        className="px-3 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold shrink-0"
                      >
                        RECORD
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Separate Personal Loan Settlement */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600">
              Personal Loan Settlement (Separate)
            </h3>
            {summary.suggestedPersonalLoanSettlements.length === 0 ? (
              <p className="text-sm text-slate-500">No pending personal loans.</p>
            ) : (
              <div className="space-y-2.5">
                {summary.suggestedPersonalLoanSettlements.map((loan) => {
                  const payer = nameMap.get(loan.payerId) ?? 'Borrower';
                  const receiver = nameMap.get(loan.receiverId) ?? 'Lender';
                  const label = `${payer} Pays ${receiver} ${formatINR(loan.amountPaise)}`;
                  return (
                    <div
                      key={loan.loanId}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900">{label}</p>
                        {loan.purpose && (
                          <p className="text-xs text-slate-500">Loan: {loan.purpose}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAction({
                            settlementType: 'PERSONAL_LOAN_SETTLEMENT',
                            payerId: loan.payerId,
                            receiverId: loan.receiverId,
                            amountPaise: loan.amountPaise,
                            moneySource: 'PERSONAL_MONEY',
                            loanId: loan.loanId,
                            description: `Confirm recording personal loan settlement: ${label}`,
                          })
                        }
                        className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold shrink-0"
                      >
                        RECORD
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              exportTripPdf({
                tripName: trip.tripName,
                status: trip.status,
                startDate: trip.startDate,
                endDate: trip.endDate,
                summary,
                transactions: currentBundle?.recentTransactions ?? [],
                reportTitle: `${trip.tripName} - Settlement Report`,
              })
            }
            className="w-full py-3.5 rounded-xl border border-teal-700 text-teal-700 bg-white font-bold text-sm flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            EXPORT SETTLEMENT REPORT (PDF)
          </button>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title="Confirm Settlement Record"
        description={pendingAction?.description ?? ''}
        confirmLabel="CONFIRM RECORD"
        loading={submitting}
        extraContent={
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-600">Payment Method</label>
            <div className="grid grid-cols-2 gap-2">
              {(['UPI', 'CASH'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={`py-2 rounded-xl text-xs font-bold border ${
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
        }
        onConfirm={handleConfirmSettlement}
        onCancel={() => setPendingAction(null)}
      />
    </AppShell>
  );
}
