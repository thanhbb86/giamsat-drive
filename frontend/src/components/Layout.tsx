import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  Bell,
  Download,
  History,
  LogOut,
  RefreshCw,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { invokeAdminAction } from '../lib/supabase';
import { demoStore } from '../lib/demoStore';
import { formatRelativeTime } from '../lib/format';
import { SyncStatusRecord, UrgentAlertRecord } from '../types/drive';
import { UrgentAlertBanner } from './UrgentAlertBanner';
import { PwaInstallBanner } from './PwaInstallBanner';
import { usePwaInstall } from '../hooks/usePwaInstall';

interface LayoutProps {
  children: React.ReactNode;
  syncStatus: SyncStatusRecord | null;
  openAlerts: UrgentAlertRecord[];
  onRefreshData: () => Promise<void>;
}

const NAV_ITEMS = [
  { to: '/', label: 'Tổng quan', shortLabel: 'Tổng quan', icon: Activity, end: true },
  { to: '/events', label: 'Lịch sử thay đổi', shortLabel: 'Lịch sử', icon: History, end: false },
  { to: '/alerts', label: 'Cảnh báo khẩn', shortLabel: 'Cảnh báo', icon: ShieldAlert, end: false },
  { to: '/protected', label: 'File ID bảo vệ', shortLabel: 'File ID', icon: ShieldCheck, end: false },
  { to: '/settings', label: 'Cài đặt hệ thống', shortLabel: 'Cài đặt', icon: Settings, end: false },
] as const;

export function Layout({ children, syncStatus, openAlerts, onRefreshData }: LayoutProps) {
  const { user, profile, isAdmin, isDemoMode, signOut } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();
  const [syncing, setSyncing] = useState(false);

  const {
    isInstalled,
    pushStatus,
    registeringPush,
    promptInstall,
    enablePushNotifications,
  } = usePwaInstall(user?.id ?? null);

  const handleManualSync = async () => {
    if (isDemoMode) {
      showToast('success', 'Quét mô phỏng hoàn tất', 'Hệ thống đang chạy dữ liệu mẫu Demo.');
      return;
    }
    if (!isAdmin) return;
    setSyncing(true);
    try {
      await invokeAdminAction({ action: 'trigger_sync' });
      showToast(
        'success',
        'Đã kích hoạt GitHub Actions quét Google Drive',
        'Dữ liệu sẽ tự cập nhật Realtime trên Dashboard sau vài giây.'
      );
    } catch {
      // Nếu chưa deploy Edge Function trigger_sync, tải mới dữ liệu trực tiếp từ Supabase
      await onRefreshData();
      showToast(
        'info',
        'Đã tải lại dữ liệu mới nhất từ Supabase',
        'Để kích hoạt quét Drive từ xa, bật Edge Function admin-actions hoặc chạy GitHub Actions / Worker cục bộ.'
      );
    } finally {
      setSyncing(false);
    }
  };

  const currentNav =
    NAV_ITEMS.find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to))) ||
    NAV_ITEMS[0];

  const isHealthy = syncStatus?.status === 'OK';

  return (
    <div className="flex min-h-screen bg-[var(--color-background)] text-[var(--color-foreground)]">
      {/* Desktop Sidebar (App Shell Pattern - OLED Dark) */}
      <aside
        aria-label="Điều hướng chính"
        className="hidden w-64 shrink-0 flex-col border-r border-[var(--color-border)]/50 bg-[var(--color-card)] md:flex"
      >
        <div className="flex h-16 items-center gap-3 border-b border-[var(--color-border)]/50 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--color-accent)]/50 bg-[var(--color-background)]">
            <Shield className="h-5 w-5 text-[var(--color-accent)]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-mono-tech text-sm font-bold tracking-tight text-white">DriveGuard</p>
            <p className="text-[11px] text-[var(--color-muted-foreground)]">Drive Monitor 24/7</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isAlertNav = item.to === '/alerts';
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex min-h-[44px] items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
                    isActive
                      ? 'bg-[var(--color-secondary)] text-white shadow-sm'
                      : 'text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)] hover:text-white'
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 ${
                      isAlertNav && openAlerts.length > 0 ? 'text-[var(--color-destructive)]' : ''
                    }`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </span>
                {isAlertNav && openAlerts.length > 0 && (
                  <span
                    role="status"
                    aria-atomic="true"
                    className="rounded-full bg-[var(--color-destructive)] px-2 py-0.5 font-mono-tech text-[11px] font-bold text-white"
                  >
                    {openAlerts.length}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Sidebar Footer: Account + PWA Quick Actions */}
        <div className="border-t border-[var(--color-border)]/50 p-3 space-y-2.5">
          {!isInstalled && (
            <button
              type="button"
              onClick={promptInstall}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3 py-2 text-xs font-medium text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-secondary)]"
            >
              <Download className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
              <span>Cài ứng dụng Windows</span>
            </button>
          )}

          <div className="rounded-lg bg-[var(--color-background)]/80 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">
                  {profile?.displayName || user?.email}
                </p>
                <p className="truncate font-mono-tech text-[11px] text-[var(--color-muted-foreground)]">
                  {profile?.email || user?.email}
                </p>
              </div>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 font-mono-tech text-[10px] font-bold uppercase ${
                  isAdmin
                    ? 'bg-[#22C55E]/20 text-[#22C55E]'
                    : 'bg-[#38BDF8]/20 text-[#38BDF8]'
                }`}
              >
                {isAdmin ? 'Admin' : 'Viewer'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void signOut()}
              className="mt-2.5 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md border border-[var(--color-border)]/60 px-2.5 py-1.5 text-xs font-medium text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--color-muted)] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="safe-pt sticky top-0 z-30 flex min-h-[64px] items-center justify-between gap-3 border-b border-[var(--color-border)]/50 bg-[var(--color-background)]/95 px-4 backdrop-blur md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--color-accent)]/50 bg-[var(--color-card)] md:hidden">
              <Shield className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-white sm:text-lg">
                {currentNav.label}
              </h1>
              <div className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    syncStatus?.status === 'ERROR'
                      ? 'bg-[var(--color-destructive)]'
                      : isHealthy
                        ? 'bg-[var(--color-accent)]'
                        : 'bg-amber-400'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate font-mono-tech text-[11px]">
                  {syncStatus
                    ? `Quét gần nhất: ${formatRelativeTime(syncStatus.lastSyncAt)}`
                    : 'Chờ chu kỳ đồng bộ đầu tiên'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {pushStatus === 'default' && (
              <button
                type="button"
                disabled={registeringPush}
                onClick={() => void enablePushNotifications()}
                aria-label="Bật thông báo đẩy"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 text-xs font-medium text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-muted)]"
              >
                <Bell className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
                <span className="hidden sm:inline">Bật Push</span>
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                disabled={syncing}
                onClick={() => void handleManualSync()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--color-on-accent)] transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">{syncing ? 'Đang quét...' : 'Quét ngay'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Đăng xuất"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[var(--color-border)]/70 bg-[var(--color-card)] text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--color-muted)] hover:text-white md:hidden"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-4 pb-24 md:px-6 md:py-5 md:pb-8">
          {isDemoMode && (
            <div className="mb-4 flex flex-col gap-2.5 rounded-xl border border-amber-500/60 bg-amber-500/10 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-semibold text-amber-300">
                  Đang ở Chế độ Xem thử Giao diện (Demo Mode — Dữ liệu mẫu cục bộ)
                </p>
                <p className="mt-0.5 text-amber-100/80">
                  Khi kết nối Supabase thật (qua <code className="font-mono-tech">driveguard-config.json</code> hoặc <code className="font-mono-tech">frontend/.env</code>), chế độ Demo sẽ tự tắt.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const alert = demoStore.simulateCriticalDeletion();
                  showToast('error', 'Đã giả lập sự cố xóa tệp khẩn!', alert.fileName);
                }}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--color-destructive)] px-3.5 text-xs font-bold text-white transition-opacity hover:opacity-90"
              >
                <AlertOctagon className="h-4 w-4" aria-hidden="true" />
                <span>Giả lập xóa file khẩn</span>
              </button>
            </div>
          )}
          <UrgentAlertBanner openAlerts={openAlerts} />
          <PwaInstallBanner
            isInstalled={isInstalled}
            pushStatus={pushStatus}
            registeringPush={registeringPush}
            onInstall={() => void promptInstall()}
            onEnablePush={() => void enablePushNotifications()}
          />
          {children}
        </main>
      </div>

      {/* Android / Mobile Bottom Navigation Bar (Strictly 5 items, >=44x44px touch targets) */}
      <nav
        aria-label="Điều hướng di động"
        className="safe-pb fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[var(--color-border)]/60 bg-[var(--color-card)]/95 backdrop-blur md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isAlertNav = item.to === '/alerts';
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-medium transition-colors ${
                  isActive ? 'text-[var(--color-accent)]' : 'text-[var(--color-muted-foreground)]'
                }`
              }
            >
              <div className="relative">
                {isAlertNav && openAlerts.length > 0 ? (
                  <AlertOctagon className="h-5 w-5 text-[var(--color-destructive)]" aria-hidden="true" />
                ) : (
                  <Icon className="h-5 w-5" aria-hidden="true" />
                )}
                {isAlertNav && openAlerts.length > 0 && (
                  <span className="absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--color-destructive)] px-1 font-mono-tech text-[10px] font-bold text-white">
                    {openAlerts.length > 9 ? '9+' : openAlerts.length}
                  </span>
                )}
              </div>
              <span className="truncate">{item.shortLabel}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
