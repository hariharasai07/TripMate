import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  FileBarChart2,
  HandCoins,
  History,
  Plus,
  Receipt,
  Scale,
  Settings,
  Users,
  Wallet,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useTripStore } from '../stores/tripStore';
import { formatINR } from '../utils/financialEngine';
import { StatusPill } from './HomePage';

export function TripDashboardPage() {
  const { id } = useParams<{ id: string }>();
  const { currentBundle, loadingBundle, fetchTripBundle, error } = useTripStore();

  useEffect(() => {
    if (id) fetchTripBundle(id);
  }, [id, fetchTripBundle]);

  if (!id) return null;

  const trip = currentBundle?.trip;
  const summary = currentBundle?.summary;
  const recent = currentBundle?.recentTransactions ?? [];

  return (
    <AppShell
      title={trip?.tripName ?? 'Trip Dashboard'}
      backTo="/"
      tripId={id}
      rightAction={
        <Link
          to={`/trips/${id}/settings`}
          className="p-2 rounded-xl text-slate-600 hover:bg-slate-100"
          aria-label="Trip Settings"
        >
          <Settings className="w-5 h-5" />
        </Link>
      }
    >
      {loadingBundle && !summary ? (
        <div className="p-8 text-center text-slate-500 text-sm">Loading trip financial data...</div>
      ) : error && !summary ? (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      ) : trip && summary ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white px-4 py-3 rounded-2xl border border-slate-200">
            <div className="text-xs text-slate-600 font-medium">
              {summary.participants.length} Participants •{' '}
              {new Date(trip.startDate).toLocaleDateString('en-IN')} –{' '}
              {new Date(trip.endDate).toLocaleDateString('en-IN')}
            </div>
            <StatusPill status={trip.status} />
          </div>

          {summary.isSettled && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold text-center">
              Trip Financial Status: SETTLED (All balances & loans cleared)
            </div>
          )}

          {/* Core KPI Cards */}
          <div className="grid grid-cols-2 gap-3">
            <KpiCard label="Total Contributions" value={formatINR(summary.totalContributionsPaise)} />
            <KpiCard label="Total Expenses" value={formatINR(summary.totalExpensesPaise)} />
            <KpiCard
              label="Remaining Common Fund"
              value={formatINR(summary.remainingCommonFundPaise)}
              highlight="teal"
            />
            <KpiCard
              label="Pending Personal Loans"
              value={formatINR(summary.totalOutstandingPersonalLoansPaise)}
              highlight={summary.totalOutstandingPersonalLoansPaise > 0 ? 'amber' : undefined}
            />
            <KpiCard
              label="Pending Bills"
              value={formatINR(summary.totalPendingBillsPaise)}
              highlight={summary.totalPendingBillsPaise > 0 ? 'rose' : undefined}
              className="col-span-2"
            />
          </div>

          {/* Primary Add Record CTA */}
          {trip.status !== 'ARCHIVED' && trip.status !== 'DELETED' && (
            <Link
              to={`/trips/${id}/add`}
              className="w-full py-4 px-4 rounded-2xl bg-teal-700 hover:bg-teal-800 active:bg-teal-900 text-white font-bold text-base flex items-center justify-center gap-2 shadow-sm transition"
            >
              <Plus className="w-5 h-5" />
              ADD RECORD
            </Link>
          )}

          {/* Navigation Menu Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <MenuLink
              to={`/trips/${id}/participants`}
              icon={<Users className="w-5 h-5 text-teal-700" />}
              title="VIEW PARTICIPANTS"
              subtitle="Individual financial perspectives"
            />
            <MenuLink
              to={`/trips/${id}/transactions`}
              icon={<History className="w-5 h-5 text-teal-700" />}
              title="VIEW TRANSACTIONS"
              subtitle="History, edit & reversal audit"
            />
            <MenuLink
              to={`/trips/${id}/money`}
              icon={<Wallet className="w-5 h-5 text-teal-700" />}
              title="COMMON FUND DETAILS"
              subtitle="Who holds common money"
            />
            <MenuLink
              to={`/trips/${id}/loans`}
              icon={<HandCoins className="w-5 h-5 text-teal-700" />}
              title="LOANS & ADVANCES"
              subtitle="Personal loans & fund advances"
            />
            <MenuLink
              to={`/trips/${id}/pending-bills`}
              icon={<Receipt className="w-5 h-5 text-teal-700" />}
              title="PENDING BILLS"
              subtitle={`${summary.expenses.filter((e) => e.pendingPaise > 0).length} unpaid bill(s)`}
            />
            <MenuLink
              to={`/trips/${id}/settlement`}
              icon={<Scale className="w-5 h-5 text-teal-700" />}
              title="SETTLEMENT"
              subtitle="Suggested & recorded payouts"
            />
            <MenuLink
              to={`/trips/${id}/reports`}
              icon={<FileBarChart2 className="w-5 h-5 text-teal-700" />}
              title="REPORTS"
              subtitle="Day-wise, participant, Excel & PDF"
            />
            <MenuLink
              to={`/trips/${id}/settings`}
              icon={<Settings className="w-5 h-5 text-slate-600" />}
              title="TRIP SETTINGS"
              subtitle="Status, backup & delete team"
            />
          </div>

          {/* Recent Transactions */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                Recent Transactions
              </h3>
              <Link to={`/trips/${id}/transactions`} className="text-xs font-semibold text-teal-700">
                See all
              </Link>
            </div>
            {recent.length === 0 ? (
              <p className="text-sm text-slate-500 py-2">
                No records yet. Tap ADD RECORD to add contributions or expenses.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recent.slice(0, 6).map((txn) => (
                  <Link
                    key={txn._id}
                    to={`/trips/${id}/transactions?selected=${txn._id}`}
                    className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 -mx-2 px-2 rounded-xl transition"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {txn.purpose}
                        {txn.status !== 'ACTIVE' && (
                          <span className="ml-2 text-xs text-rose-600">({txn.status})</span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500">
                        {txn.transactionType.replace(/_/g, ' ')} •{' '}
                        {new Date(txn.transactionDate).toLocaleDateString('en-IN')}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-slate-900 shrink-0">
                      {formatINR(txn.amountPaise)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}

function KpiCard({
  label,
  value,
  highlight,
  className = '',
}: {
  label: string;
  value: string;
  highlight?: 'teal' | 'amber' | 'rose';
  className?: string;
}) {
  const color =
    highlight === 'teal'
      ? 'text-teal-700'
      : highlight === 'amber'
        ? 'text-amber-700'
        : highlight === 'rose'
          ? 'text-rose-700'
          : 'text-slate-900';
  return (
    <div className={`bg-white rounded-2xl border border-slate-200 p-4 shadow-xs ${className}`}>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`text-xl font-extrabold mt-1 ${color}`}>{value}</p>
    </div>
  );
}

function MenuLink({
  to,
  icon,
  title,
  subtitle,
}: {
  to: string;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
}) {
  return (
    <Link
      to={to}
      className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-3 hover:border-teal-600 transition shadow-xs"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-teal-50 flex items-center justify-center shrink-0">
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-900 truncate">{title}</p>
          <p className="text-xs text-slate-500 truncate">{subtitle}</p>
        </div>
      </div>
      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
    </Link>
  );
}
