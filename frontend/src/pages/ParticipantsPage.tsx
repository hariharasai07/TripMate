import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useTripStore } from '../stores/tripStore';
import { formatINR } from '../utils/financialEngine';

export function ParticipantsPage() {
  const { id } = useParams<{ id: string }>();
  const { currentBundle, fetchTripBundle } = useTripStore();

  useEffect(() => {
    if (id && (!currentBundle || currentBundle.trip.id !== id)) {
      fetchTripBundle(id);
    }
  }, [id, currentBundle, fetchTripBundle]);

  if (!id) return null;
  const participants = currentBundle?.summary.participants ?? [];

  return (
    <AppShell title="PARTICIPANTS" backTo={`/trips/${id}`} tripId={id}>
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-slate-900">{currentBundle?.trip.tripName}</h2>
            <p className="text-xs text-slate-500">Total Participants: {participants.length}</p>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
            <Lock className="w-3.5 h-3.5" /> Team Locked
          </span>
        </div>

        <div className="space-y-3">
          {participants.map((p) => (
            <div
              key={p.participantId}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  {p.name}
                  {p.isAdminParticipant && (
                    <span className="ml-2 text-xs font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full">
                      Admin
                    </span>
                  )}
                </h3>
                <Link
                  to={`/trips/${id}/participants/${p.participantId}`}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                >
                  VIEW DETAILS
                </Link>
              </div>

              <div className="text-sm space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    {p.netGroupBalancePaise >= 0 ? 'Group Receive:' : 'Group Pay:'}
                  </span>
                  <span
                    className={`font-bold ${
                      p.netGroupBalancePaise > 0
                        ? 'text-emerald-700'
                        : p.netGroupBalancePaise < 0
                          ? 'text-rose-700'
                          : 'text-slate-700'
                    }`}
                  >
                    {formatINR(Math.abs(p.netGroupBalancePaise))}
                  </span>
                </div>

                {p.personalLoanPayablePaise > 0 && (
                  <div className="flex justify-between text-rose-700">
                    <span>Personal Loan Pay:</span>
                    <span className="font-bold">{formatINR(p.personalLoanPayablePaise)}</span>
                  </div>
                )}
                {p.personalLoanReceivablePaise > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Personal Loan Receive:</span>
                    <span className="font-bold">{formatINR(p.personalLoanReceivablePaise)}</span>
                  </div>
                )}
                {p.commonFundAdvanceOwedPaise > 0 && (
                  <div className="flex justify-between text-amber-700">
                    <span>Common Fund Advance Owed:</span>
                    <span className="font-bold">{formatINR(p.commonFundAdvanceOwedPaise)}</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
