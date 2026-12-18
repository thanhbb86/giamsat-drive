import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { useRealtimeData } from './hooks/useRealtimeData';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { EventsPage } from './pages/EventsPage';
import { AlertsPage } from './pages/AlertsPage';
import { ProtectedFilesPage } from './pages/ProtectedFilesPage';
import { SettingsPage } from './pages/SettingsPage';

function AuthenticatedShell() {
  const { loading, isActiveUser, isDemoMode } = useAuth();
  const data = useRealtimeData(isActiveUser, isDemoMode);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-background)] text-[var(--color-foreground)]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-accent)]" />
          <p className="font-mono-tech text-xs text-[var(--color-muted-foreground)]">
            Đang xác thực phiên làm việc DriveGuard...
          </p>
        </div>
      </div>
    );
  }

  if (!isActiveUser) {
    return <LoginPage />;
  }

  return (
    <Layout syncStatus={data.syncStatus} openAlerts={data.openAlerts} onRefreshData={data.refreshNow}>
      <Routes>
        <Route path="/" element={<DashboardPage data={data} />} />
        <Route path="/events" element={<EventsPage data={data} />} />
        <Route path="/alerts" element={<AlertsPage data={data} />} />
        <Route path="/protected" element={<ProtectedFilesPage data={data} />} />
        <Route path="/settings" element={<SettingsPage data={data} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  return (
    <HashRouter>
      <ToastProvider>
        <AuthProvider>
          <AuthenticatedShell />
        </AuthProvider>
      </ToastProvider>
    </HashRouter>
  );
}
