import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  CloudOff,
  FileBarChart2,
  Home,
  Receipt,
  RefreshCw,
  User,
  Wallet,
  AlertTriangle,
} from 'lucide-react';
import { useTripStore } from '../stores/tripStore';

interface AppShellProps {
  title: string;
  backTo?: string;
  tripId?: string;
  rightAction?: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({ title, backTo, tripId, rightAction, children }: AppShellProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { pendingOps, isOnline, isSyncing, syncNow } = useTripStore();

  const conflictCount = pendingOps.filter((o) => o.syncStatus === 'CONFLICT').length;
  const failedCount = pendingOps.filter((o) => o.syncStatus === 'FAILED').length;
  const pendingCount = pendingOps.length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 shadow-xs">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {backTo && (
              <button
                type="button"
                onClick={() => navigate(backTo)}
                className="p-2 -ml-2 rounded-xl text-slate-600 hover:bg-slate-100 active:bg-slate-200 transition"
                aria-label="Go back"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <h1 className="text-lg font-bold tracking-tight text-slate-900 truncate">{title}</h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {rightAction}
            {!tripId && (
              <Link
                to="/profile"
                className="px-3 py-1.5 rounded-xl text-sm font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 transition"
              >
                Profile
              </Link>
            )}
          </div>
        </div>

        {/* Sync Status Bar */}
        <div className="border-t border-slate-100 bg-slate-50/90">
          <div className="max-w-3xl mx-auto px-4 py-1.5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5">
              {!isOnline ? (
                <>
                  <CloudOff className="w-3.5 h-3.5 text-amber-600" />
                  <span className="text-amber-700 font-medium">
                    Offline mode {pendingCount > 0 ? `• ${pendingCount} records pending synchronization` : ''}
                  </span>
                </>
              ) : conflictCount > 0 ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                  <span className="text-rose-700 font-medium">
                    {conflictCount} sync conflict(s) detected — review in Profile
                  </span>
                </>
              ) : failedCount > 0 ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                  <span className="text-rose-700 font-medium">Synchronization failed - Retry</span>
                </>
              ) : pendingCount > 0 ? (
                <>
                  <RefreshCw className={`w-3.5 h-3.5 text-amber-600 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span className="text-amber-700 font-medium">
                    {pendingCount} {pendingCount === 1 ? 'record' : 'records'} pending synchronization
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700 font-medium">All records synchronized</span>
                </>
              )}
            </div>

            {isOnline && pendingCount > 0 && (
              <button
                type="button"
                onClick={() => syncNow()}
                disabled={isSyncing}
                className="text-teal-700 font-semibold hover:underline disabled:opacity-50"
              >
                {isSyncing ? 'Syncing...' : 'Sync Now'}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-4 pb-24">{children}</main>

      {tripId && (
        <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200">
          <div className="max-w-3xl mx-auto grid grid-cols-5 h-16">
            <NavTab
              to={`/trips/${tripId}`}
              active={location.pathname === `/trips/${tripId}`}
              icon={<Home className="w-5 h-5" />}
              label="Home"
            />
            <NavTab
              to={`/trips/${tripId}/transactions`}
              active={location.pathname.includes('/transactions')}
              icon={<Receipt className="w-5 h-5" />}
              label="Expenses"
            />
            <NavTab
              to={`/trips/${tripId}/money`}
              active={
                location.pathname.includes('/money') ||
                location.pathname.includes('/loans') ||
                location.pathname.includes('/pending-bills')
              }
              icon={<Wallet className="w-5 h-5" />}
              label="Money"
            />
            <NavTab
              to={`/trips/${tripId}/reports`}
              active={location.pathname.includes('/reports')}
              icon={<FileBarChart2 className="w-5 h-5" />}
              label="Reports"
            />
            <NavTab
              to="/profile"
              active={location.pathname === '/profile'}
              icon={<User className="w-5 h-5" />}
              label="Profile"
            />
          </div>
        </nav>
      )}
    </div>
  );
}

function NavTab({
  to,
  active,
  icon,
  label,
}: {
  to: string;
  active: boolean;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <Link
      to={to}
      className={`flex flex-col items-center justify-center gap-0.5 text-xs font-medium transition ${
        active ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
      }`}
    >
      {icon}
      <span>{label}</span>
    </Link>
  );
}
