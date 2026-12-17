import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { apiRequest } from '../services/api';
import { exportParticipantPdf } from '../services/reportExport';
import { useTripStore } from '../stores/tripStore';
import { formatINR, type ParticipantFinancialSummary } from '../utils/financialEngine';

interface ParticipantPerspectiveResponse {
  trip: { id: string; tripName: string };
  participant: ParticipantFinancialSummary;
  loans: Array<{
    id: string;
    loanType: string;
    lenderName: string;
    borrowerName: string;
    principalPaise: number;
    repaidPaise: number;
    pendingPaise: number;
    purpose: string;
  }>;
}

export function ParticipantDetailsPage() {
  const { id, pid } = useParams<{ id: string; pid: string }>();
  const { currentBundle, fetchTripBundle } = useTripStore();
  const [detail, setDetail] = useState<ParticipantPerspectiveResponse | null>(null);

  useEffect(() => {
    if (!id || !pid) return;
    if (!currentBundle || currentBundle.trip.id !== id) {
      fetchTripBundle(id);
    }
    apiRequest<ParticipantPerspectiveResponse>(`/api/trips/${id}/participants/${pid}`)
      .then(setDetail)
      .catch(() => {
        // Offline fallback from cached bundle
        const cached = currentBundle?.summary.participants.find((p) => p.participantId === pid);
        if (cached && currentBundle) {
          const nameMap = new Map(
            currentBundle.summary.participants.map((p) => [p.participantId, p.name])
          );
          setDetail({
            trip: { id: currentBundle.trip.id, tripName: currentBundle.trip.tripName },
            participant: cached,
            loans: currentBundle.summary.loans
              .filter((l) => l.borrowerId === pid || l.lenderId === pid)
              .map((l) => ({
                id: l.id,
                loanType: l.loanType,
                lenderName: l.lenderId ? nameMap.get(l.lenderId) ?? 'Unknown' : 'Common Fund',
                borrowerName: nameMap.get(l.borrowerId) ?? 'Unknown',
                principalPaise: l.principalPaise,
                repaidPaise: l.repaidPaise,
                pendingPaise: l.pendingPaise,
                purpose: l.purpose,
              })),
          });
        }
      });
  }, [id, pid, currentBundle, fetchTripBundle]);

  if (!id || !pid) return null;
  const p = detail?.participant;

  return (
    <AppShell title={p?.name ?? 'Participant Statement'} backTo={`/trips/${id}/participants`} tripId={id}>
      {!p || !detail ? (
        <div className="p-8 text-center text-sm text-slate-500">Loading financial statement...</div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <p className="text-xs font-semibold text-slate-500 uppercase">Trip: {detail.trip.tripName}</p>
            <div className="divide-y divide-slate-100 text-sm">
              <Row label="CONTRIBUTION" value={formatINR(p.totalContributionPaise)} />
              <Row label="PERSONAL MONEY PAID FOR GROUP" value={formatINR(p.personalPaymentForGroupPaise)} />
              <Row label="TOTAL EXPENSE SHARE" value={formatINR(p.totalExpenseSharePaise)} />
              <Row
                label={p.netGroupBalancePaise >= 0 ? 'GROUP MONEY TO RECEIVE' : 'GROUP MONEY TO PAY'}
                value={formatINR(Math.abs(p.netGroupBalancePaise))}
                highlight={p.netGroupBalancePaise >= 0 ? 'emerald' : 'rose'}
              />
              <Row
                label="PERSONAL LOAN TO PAY"
                value={formatINR(p.personalLoanPayablePaise)}
                highlight={p.personalLoanPayablePaise > 0 ? 'rose' : undefined}
              />
              <Row
                label="PERSONAL LOAN TO RECEIVE"
                value={formatINR(p.personalLoanReceivablePaise)}
                highlight={p.personalLoanReceivablePaise > 0 ? 'emerald' : undefined}
              />
              <Row label="COMMON FUND ADVANCE" value={formatINR(p.commonFundAdvanceOwedPaise)} />
              <Row label="COMMON MONEY CURRENTLY HELD" value={formatINR(p.commonMoneyHeldPaise)} />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600">
              Expense Breakdown
            </h3>
            {p.expenseBreakdown.length === 0 ? (
              <p className="text-sm text-slate-500">No shared or personal expenses yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-sm">
                {p.expenseBreakdown.map((item) => (
                  <div key={item.expenseId} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">{item.purpose}</p>
                      <p className="text-xs text-slate-500">
                        {new Date(item.date).toLocaleDateString('en-IN')}
                        {item.refundedSharePaise > 0 &&
                          ` • Refunded ${formatINR(item.refundedSharePaise)}`}
                      </p>
                    </div>
                    <span className="font-bold text-slate-900">{formatINR(item.netSharePaise)}</span>
                  </div>
                ))}
                <div className="pt-2.5 flex justify-between font-extrabold text-slate-900">
                  <span>Total</span>
                  <span>{formatINR(p.totalExpenseSharePaise)}</span>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600">Loan Details</h3>
            {detail.loans.length === 0 ? (
              <p className="text-sm text-slate-500">No personal loans or advances.</p>
            ) : (
              <div className="space-y-2.5">
                {detail.loans.map((l) => (
                  <div key={l.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm space-y-1">
                    <div className="flex justify-between font-bold">
                      <span>{l.loanType === 'FUND_ADVANCE' ? 'Common Fund Advance' : 'Personal Loan'}</span>
                      <span>Pending: {formatINR(l.pendingPaise)}</span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {l.borrowerName} borrowed from {l.lenderName} • Original {formatINR(l.principalPaise)} •
                      Repaid {formatINR(l.repaidPaise)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Link
              to={`/trips/${id}/transactions`}
              className="py-3 rounded-xl border border-slate-300 bg-white text-slate-800 font-bold text-sm text-center"
            >
              VIEW TRANSACTIONS
            </Link>
            <button
              type="button"
              onClick={() => exportParticipantPdf(detail.trip.tripName, p, detail.loans)}
              className="py-3 rounded-xl bg-teal-700 text-white font-bold text-sm flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              EXPORT STATEMENT
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function Row({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: 'emerald' | 'rose';
}) {
  const color =
    highlight === 'emerald'
      ? 'text-emerald-700'
      : highlight === 'rose'
        ? 'text-rose-700'
        : 'text-slate-900';
  return (
    <div className="py-2.5 flex items-center justify-between gap-2">
      <span className="text-xs font-bold text-slate-500">{label}</span>
      <span className={`font-extrabold ${color}`}>{value}</span>
    </div>
  );
}
