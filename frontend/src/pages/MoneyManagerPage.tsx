import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeftRight, PiggyBank, Receipt, HandCoins } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useTripStore } from '../stores/tripStore';
import { formatINR } from '../utils/financialEngine';

export function MoneyManagerPage() {
  const { id } = useParams<{ id: string }>();
  const { currentBundle, fetchTripBundle } = useTripStore();

  useEffect(() => {
    if (id && (!currentBundle || currentBundle.trip.id !== id)) {
      fetchTripBundle(id);
    }
  }, [id, currentBundle, fetchTripBundle]);

  if (!id) return null;
  const summary = currentBundle?.summary;

  return (
    <AppShell title="COMMON FUND" backTo={`/trips/${id}`} tripId={id}>
      {!summary ? (
        <div className="p-8 text-center text-sm text-slate-500">Loading fund details...</div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex justify-between items-center text-sm">
              <span className="text-slate-600">Total Contributions</span>
              <span className="font-bold text-slate-900">
                {formatINR(summary.totalContributionsPaise)}
              </span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-slate-600">Net Common Fund Expenses</span>
              <span className="font-bold text-slate-900">
                {formatINR(summary.netCommonFundExpensesPaise)}
              </span>
            </div>
            <div className="flex justify-between items-center text-base pt-2 border-t border-slate-100">
              <span className="font-bold text-slate-800">Remaining Common Fund</span>
              <span className="font-extrabold text-teal-700 text-lg">
                {formatINR(summary.remainingCommonFundPaise)}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
              Who Holds Common Money?
            </h2>
            <div className="divide-y divide-slate-100">
              {summary.participants.map((p) => (
                <div key={p.participantId} className="py-2.5 flex justify-between text-sm">
                  <span className="font-medium text-slate-800">
                    {p.name} {p.isAdminParticipant ? '(Admin)' : ''}
                  </span>
                  <span
                    className={`font-bold ${
                      p.commonMoneyHeldPaise > 0 ? 'text-teal-700' : 'text-slate-500'
                    }`}
                  >
                    {formatINR(p.commonMoneyHeldPaise)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Link
              to={`/trips/${id}/add?type=CONTRIBUTION`}
              className="py-3 px-3 rounded-xl bg-teal-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <PiggyBank className="w-4 h-4" /> ADD CONTRIBUTION
            </Link>
            <Link
              to={`/trips/${id}/add?type=FUND_TRANSFER`}
              className="py-3 px-3 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <ArrowLeftRight className="w-4 h-4" /> TRANSFER FUND
            </Link>
            <Link
              to={`/trips/${id}/loans`}
              className="py-3 px-3 rounded-xl bg-white border border-slate-300 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <HandCoins className="w-4 h-4" /> LOANS & ADVANCES
            </Link>
            <Link
              to={`/trips/${id}/pending-bills`}
              className="py-3 px-3 rounded-xl bg-white border border-slate-300 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <Receipt className="w-4 h-4" /> PENDING BILLS
            </Link>
          </div>
        </div>
      )}
    </AppShell>
  );
}
