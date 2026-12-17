import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuthStore } from './stores/authStore';
import { useTripStore } from './stores/tripStore';
import { LoginPage } from './pages/LoginPage';
import { HomePage } from './pages/HomePage';
import { CreateTripPage } from './pages/CreateTripPage';
import { TripDashboardPage } from './pages/TripDashboardPage';
import { AddRecordPage } from './pages/AddRecordPage';
import { ParticipantsPage } from './pages/ParticipantsPage';
import { ParticipantDetailsPage } from './pages/ParticipantDetailsPage';
import { MoneyManagerPage } from './pages/MoneyManagerPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { PendingBillsPage } from './pages/PendingBillsPage';
import { LoansPage } from './pages/LoansPage';
import { SettlementPage } from './pages/SettlementPage';
import { ReportsPage } from './pages/ReportsPage';
import { TripSettingsPage } from './pages/TripSettingsPage';
import { ProfilePage } from './pages/ProfilePage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, initialized } = useAuthStore();
  if (!initialized) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Loading TripMate...
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

export function App() {
  const { initAuth, logout } = useAuthStore();
  const { setOnline, refreshPendingOps, syncNow } = useTripStore();

  useEffect(() => {
    initAuth();
    refreshPendingOps().then(() => {
      if (navigator.onLine) {
        syncNow();
      }
    });

    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    const onUnauthorized = () => logout();

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('tripmate:unauthorized', onUnauthorized);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('tripmate:unauthorized', onUnauthorized);
    };
  }, [initAuth, logout, refreshPendingOps, setOnline, syncNow]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <HomePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/trips/new"
          element={
            <ProtectedRoute>
              <CreateTripPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/trips/:id"
          element={
            <ProtectedRoute>
              <TripDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/trips/:id/add"
          element={
            <ProtectedRoute>
              <AddRecordPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/trips/:id/participants"
          element={
            <ProtectedRoute>
              <ParticipantsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/trips/:id/participants/:pid"
          element={
            <ProtectedRoute>
              <ParticipantDetailsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/trips/:id/money"
          element={
            <ProtectedRoute>
              <MoneyManagerPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/trips/:id/transactions"
          element={
            <ProtectedRoute>
              <TransactionsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/trips/:id/pending-bills"
          element={
            <ProtectedRoute>
              <PendingBillsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/trips/:id/loans"
          element={
            <ProtectedRoute>
              <LoansPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/trips/:id/settlement"
          element={
            <ProtectedRoute>
              <SettlementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/trips/:id/reports"
          element={
            <ProtectedRoute>
              <ReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/trips/:id/settings"
          element={
            <ProtectedRoute>
              <TripSettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
