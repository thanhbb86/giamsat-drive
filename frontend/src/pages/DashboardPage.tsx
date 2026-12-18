import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  Folder,
  FolderLock,
  CheckCircle2,
} from 'lucide-react';
import { RealtimeDriveState } from '../hooks/useRealtimeData';
import { StatsCards } from '../components/StatsCards';
import { ActivityChart } from '../components/ActivityChart';
import { EventFeedTable } from '../components/EventFeedTable';
import { FolderTreeBrowser } from '../components/FolderTreeBrowser';
import { formatVietnamDateTime } from '../lib/format';

interface DashboardPageProps {
  data: RealtimeDriveState;
}

export function DashboardPage({ data }: DashboardPageProps) {
  const { syncStatus, settings, events, openAlerts, items, protectedFiles, loading, error } = data;
  const activeProtectedCount = protectedFiles.filter((p) => p.enabled).length;

  const rootUrl = `https://drive.google.com/drive/u/0/folders/${settings.rootFolderId}`;
  const criticalUrl = `https://drive.google.com/drive/u/0/folders/${settings.criticalFolderId}`;

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[#EF4444]/60 bg-[#EF4444]/15 p-3.5 text-xs text-red-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {syncStatus?.status === 'ERROR' && syncStatus.errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/60 bg-amber-500/10 p-3.5 text-xs text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <div>
            <p className="font-semibold text-amber-300">Chu kỳ đồng bộ Google Drive gần nhất gặp lỗi</p>
            <p className="mt-0.5 font-mono-tech">{syncStatus.errorMessage}</p>
          </div>
        </div>
      )}

      {/* Monitored Folders Strip */}
      <section
        aria-label="Thư mục Google Drive đang giám sát"
        className="grid grid-cols-1 gap-3 lg:grid-cols-2"
      >
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border)]/60 bg-[var(--color-card)] p-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#38BDF8]/15 text-[#38BDF8]">
              <Folder className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                  Thư mục giám sát chính
                </p>
                {syncStatus?.status === 'OK' && (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                )}
              </div>
              <p className="mt-0.5 truncate text-sm font-bold text-white">
                {syncStatus?.rootFolderName || 'Google Drive Root Folder'}
              </p>
              <p className="truncate font-mono-tech text-[11px] text-[var(--color-muted-foreground)]">
                ID: {settings.rootFolderId}
              </p>
            </div>
          </div>
          <a
            href={rootUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Mở thư mục giám sát chính trên Google Drive"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3 text-xs font-medium text-white transition-colors hover:bg-[var(--color-secondary)]"
          >
            <span className="hidden sm:inline">Mở Drive</span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#EF4444]/50 bg-[var(--color-card)] p-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EF4444]/20 text-[#EF4444]">
              <FolderLock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-red-300">
                  Thư mục cảnh báo khẩn khi xóa
                </p>
                {syncStatus?.isNestedCriticalFolder && (
                  <span className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 font-mono-tech text-[10px] text-[var(--color-muted-foreground)]">
                    Nằm trong thư mục chính
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-sm font-bold text-white">
                {syncStatus?.criticalFolderName || 'Protected Critical Folder'}
              </p>
              <p className="truncate font-mono-tech text-[11px] text-[var(--color-muted-foreground)]">
                ID: {settings.criticalFolderId}
              </p>
            </div>
          </div>
          <a
            href={criticalUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Mở thư mục cảnh báo khẩn trên Google Drive"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-[#EF4444]/60 bg-[#EF4444]/15 px-3 text-xs font-medium text-red-200 transition-colors hover:bg-[#EF4444]/25"
          >
            <span className="hidden sm:inline">Mở Drive</span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* KPI Cards */}
      <StatsCards
        syncStatus={syncStatus}
        events={events}
        openAlerts={openAlerts}
        activeProtectedCount={activeProtectedCount}
        loading={loading}
      />

      {/* Chart + Sync Metadata */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ActivityChart events={events} />
        </div>
        <section
          aria-label="Thông tin chu kỳ đồng bộ"
          className="flex flex-col justify-between rounded-xl border border-[var(--color-border)]/60 bg-[var(--color-card)] p-4"
        >
          <div>
            <h2 className="text-sm font-bold text-white">Trạng thái bộ quét 24/7</h2>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)]/30 pb-2">
                <dt className="text-[var(--color-muted-foreground)]">Trạng thái</dt>
                <dd
                  className={`font-mono-tech font-bold ${
                    syncStatus?.status === 'ERROR'
                      ? 'text-[#EF4444]'
                      : syncStatus?.status === 'OK'
                        ? 'text-[#22C55E]'
                        : 'text-amber-300'
                  }`}
                >
                  {syncStatus?.status || 'CHỜ ĐỒNG BỘ'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)]/30 pb-2">
                <dt className="text-[var(--color-muted-foreground)]">Lần quét gần nhất</dt>
                <dd className="font-mono-tech text-white">
                  {syncStatus ? formatVietnamDateTime(syncStatus.lastSyncAt) : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)]/30 pb-2">
                <dt className="text-[var(--color-muted-foreground)]">Thời gian xử lý</dt>
                <dd className="font-mono-tech text-white">
                  {syncStatus ? `${syncStatus.lastSyncDurationMs} ms` : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)]/30 pb-2">
                <dt className="text-[var(--color-muted-foreground)]">Cảnh báo Telegram</dt>
                <dd className="font-mono-tech text-white">
                  {settings.telegramEnabled
                    ? `Bật (${settings.telegramChatIds.length} Chat ID)`
                    : 'Đang tắt'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--color-muted-foreground)]">Tự động quét định kỳ</dt>
                <dd className="font-mono-tech text-white">
                  {settings.pollingEnabled ? 'Đang bật (mỗi 1 phút)' : 'Đang tạm dừng'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              to="/events"
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3 text-xs font-medium text-white transition-colors hover:bg-[var(--color-secondary)]"
            >
              <span>Xem tất cả lịch sử</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              to="/protected"
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3 text-xs font-medium text-white transition-colors hover:bg-[var(--color-secondary)]"
            >
              <span>File ID bảo vệ</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>

      {/* Recent Changes Table */}
      <EventFeedTable
        events={events}
        maxRows={15}
        showFilters={false}
        title="Biến động gần đây nhất"
      />

      {/* Live Folder Tree Browser */}
      <FolderTreeBrowser items={items} />
    </div>
  );
}
