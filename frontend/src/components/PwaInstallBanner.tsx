import { Bell, Download, Check } from 'lucide-react';

interface PwaInstallBannerProps {
  isInstalled: boolean;
  pushStatus: 'unsupported' | 'default' | 'granted' | 'denied';
  registeringPush: boolean;
  onInstall: () => void;
  onEnablePush: () => void;
}

export function PwaInstallBanner({
  isInstalled,
  pushStatus,
  registeringPush,
  onInstall,
  onEnablePush,
}: PwaInstallBannerProps) {
  const needsInstall = !isInstalled;
  const needsPush = pushStatus === 'default';

  if (!needsInstall && !needsPush) return null;

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-xl border border-[var(--color-border)]/70 bg-[var(--color-card)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[var(--color-foreground)]">
          Cài đặt ứng dụng & Nhận cảnh báo khẩn 24/7
        </p>
        <p className="text-xs text-[var(--color-muted-foreground)]">
          Cài DriveGuard lên Windows/Android và bật Push Notification để nhận còi báo ngay khi đóng trình duyệt.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {needsPush && (
          <button
            type="button"
            disabled={registeringPush}
            onClick={onEnablePush}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--color-on-accent)] transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            <span>{registeringPush ? 'Đang kích hoạt...' : 'Bật thông báo đẩy'}</span>
          </button>
        )}
        {needsInstall && (
          <button
            type="button"
            onClick={onInstall}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3.5 py-2 text-xs font-medium text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-secondary)]"
          >
            <Download className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
            <span>Cài lên thiết bị</span>
          </button>
        )}
        {!needsPush && pushStatus === 'granted' && (
          <span className="inline-flex items-center gap-1 rounded-md bg-[#22C55E]/15 px-2.5 py-1 text-xs font-medium text-[#22C55E]">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Đã bật Push
          </span>
        )}
      </div>
    </div>
  );
}
