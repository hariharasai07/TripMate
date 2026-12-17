import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Plus, Users, ArrowRight } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useTripStore } from '../stores/tripStore';
import { formatINR } from '../utils/financialEngine';

export function HomePage() {
  const { trips, loadingTrips, fetchTrips, error } = useTripStore();
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED'>('ALL');

  useEffect(() => {
    fetchTrips(false);
  }, [fetchTrips]);

  const visibleTrips = trips.filter((t) => {
    if (filter === 'ALL') return t.status !== 'ARCHIVED' && t.status !== 'DELETED';
    return t.status === filter;
  });

  return (
    <AppShell title="TRIPMATE">
      <div className="space-y-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Welcome!</h2>
            <p className="text-sm text-slate-600">Manage your trip finances in one place.</p>
          </div>
          <Link
            to="/trips/new"
            className="w-full py-3.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-base flex items-center justify-center gap-2 shadow-sm transition"
          >
            <Plus className="w-5 h-5" />
            CREATE NEW TRIP
          </Link>
        </div>

        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">Your Trips</h3>
          <div className="flex gap-1.5 overflow-x-auto">
            {(['ALL', 'ACTIVE', 'COMPLETED', 'ARCHIVED'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                  filter === tab
                    ? 'bg-teal-700 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab === 'ALL' ? 'Active & Open' : tab}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        {loadingTrips && trips.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">Loading your trips...</div>
        ) : visibleTrips.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center space-y-2">
            <p className="text-base font-semibold text-slate-700">No trips found</p>
            <p className="text-sm text-slate-500">
              Tap Create New Trip above to set up your group and start recording transactions.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleTrips.map((trip) => (
              <div
                key={trip.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-lg font-bold text-slate-900">{trip.tripName}</h4>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {trip.participantCount} Participants
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(trip.startDate).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })}{' '}
                        -{' '}
                        {new Date(trip.endDate).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </span>
                    </div>
                  </div>
                  <StatusPill status={trip.status} />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-100 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Total Expenses</p>
                    <p className="font-bold text-slate-900">{formatINR(trip.totalExpensesPaise)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Remaining Fund</p>
                    <p className="font-bold text-teal-700">
                      {formatINR(trip.remainingCommonFundPaise)}
                    </p>
                  </div>
                </div>

                <Link
                  to={`/trips/${trip.id}`}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm flex items-center justify-center gap-1.5 transition"
                >
                  {trip.status === 'ACTIVE' || trip.status === 'PLANNING' ? 'OPEN TRIP' : 'VIEW TRIP'}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    PLANNING: 'bg-sky-50 text-sky-700 border-sky-200',
    COMPLETED: 'bg-slate-100 text-slate-700 border-slate-300',
    CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
    ARCHIVED: 'bg-amber-50 text-amber-700 border-amber-200',
    DELETED: 'bg-rose-100 text-rose-800 border-rose-300',
  };
  return (
    <span
      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
        styles[status] ?? 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      {status}
    </span>
  );
}
