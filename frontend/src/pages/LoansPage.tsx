import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useTripStore } from '../stores/tripStore';
import { formatINR } from '../utils/financialEngine';

export function LoansPage() {
  const { id } = useParams<{ id: string }>();
  const { currentBundle, fetchTripBundle } = useTripStore();

  useEffect(() => {
    if (id && (!currentBundle || currentBundle.trip.id !== id)) {
      fetchTripBundle(id);
    }
  }, [id, currentBundle, fetchTripBundle]);

  if (!id) return null;
  const summary = currentBundle?.summary;
  const nameMap = new Map((summary?.participants ?? []).map((p) => [p.participantId, p.name]));

  const personalLoans = summary?.loans.filter((l) => l.loanType === 'PERSONAL_LOAN') ?? [];
  const advances = summary?.loans.filter((l) => l.loanType === 'FUND_ADVANCE') ?? [];

  return (
    <AppShell title="LOANS & ADVANCES" backTo={`/trips/${id}`} tripId={id}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Outstanding Personal Loans</p>
            <p className="text-xl font-extrabold text-slate-900 mt-1">
              {formatINR(summary?.totalOutstandingPersonalLoansPaise ?? 0)}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Outstanding Fund Advances</p>
            <p className="text-xl font-extrabold text-amber-700 mt-1">
              {formatINR(summary?.totalOutstandingAdvancesPaise ?? 0)}
            </p>
          </div>
        </div>

        <Link
          to={`/trips/${id}/add?type=LOAN`}
          className="w-full py-3 rounded-xl bg-teal-700 text-white font-bold text-sm flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> ADD LOAN OR ADVANCE
        </Link>

        <div className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Personal Loans</h2>
          {personalLoans.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 text-sm text-slate-500">
              No personal loans recorded.
            </div>
          ) : (
            personalLoans.map((l) => (
              <div key={l.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 text-sm">
                <div className="flex justify-between font-bold">
                  <span>
                    {l.lenderId ? nameMap.get(l.lenderId) : ''} → {nameMap.get(l.borrowerId)}
                  </span>
                  <span className={l.pendingPaise > 0 ? 'text-rose-700' : 'text-emerald-700'}>
                    {l.status}
                  </span>
                </div>
                {l.purpose && <p className="text-xs text-slate-500">Purpose: {l.purpose}</p>}
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Original: {formatINR(l.principalPaise)}</span>
                  <span>Repaid: {formatINR(l.repaidPaise)}</span>
                  <span className="font-bold text-slate-900">Pending: {formatINR(l.pendingPaise)}</span>
                </div>
                {l.pendingPaise > 0 && (
                  <Link
                    to={`/trips/${id}/add?type=REPAYMENT`}
                    className="block w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-bold text-center"
                  >
                    RECORD REPAYMENT
                  </Link>
                )}
              </div>
            ))
          )}
        </div>

        <div className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Common Fund Advances
          </h2>
          {advances.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 text-sm text-slate-500">
              No common fund advances recorded.
            </div>
          ) : (
            advances.map((l) => (
              <div key={l.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 text-sm">
                <div className="flex justify-between font-bold">
                  <span>Common Fund → {nameMap.get(l.borrowerId)}</span>
                  <span className={l.pendingPaise > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                    {l.status}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Original: {formatINR(l.principalPaise)}</span>
                  <span>Repaid: {formatINR(l.repaidPaise)}</span>
                  <span className="font-bold text-slate-900">Pending: {formatINR(l.pendingPaise)}</span>
                </div>
                {l.pendingPaise > 0 && (
                  <Link
                    to={`/trips/${id}/add?type=REPAYMENT`}
                    className="block w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-bold text-center"
                  >
                    RECORD ADVANCE REPAYMENT
                  </Link>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}
