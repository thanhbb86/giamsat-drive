import { Files, FolderLock, Activity, ShieldAlert } from 'lucide-react';
import { DriveEventRecord, SyncStatusRecord, UrgentAlertRecord } from '../types/drive';

interface StatsCardsProps {
  syncStatus: SyncStatusRecord | null;
  events: DriveEventRecord[];
  openAlerts: UrgentAlertRecord[];
  activeProtectedCount: number;
  loading: boolean;
}

export function StatsCards({
  syncStatus,
  events,
  openAlerts,
  activeProtectedCount,
  loading,
}: StatsCardsProps) {
  const startOfTodayMs = new Date().setHours(0, 0, 0, 0);
  const eventsToday = events.filter((e) => new Date(e.detectedAt).getTime() >= startOfTodayMs);
  const deletionsToday = eventsToday.filter(
    (e) => e.eventType === 'DELETED' || e.eventType === 'TRASHED'
  ).length;

  const cards = [
    {
      label: 'Tổng mục đang giám sát',
      value: syncStatus ? syncStatus.totalItems.toLocaleString('vi-VN') : '0',
      sub: syncStatus
        ? `${syncStatus.totalFiles} tệp • ${syncStatus.totalFolders} thư mục`
        : 'Đang chờ đồng bộ đầu tiên',
      icon: Files,
      accentClass: 'text-[#38BDF8] bg-[#38BDF8]/15',
      borderClass: 'border-[var(--color-border)]/60',
    },
    {
      label: 'Phạm vi bảo vệ khẩn',
      value: syncStatus ? syncStatus.criticalFolderItems.toLocaleString('vi-VN') : '0',
      sub: `+ ${activeProtectedCount} File ID chỉ định đang bật`,
      icon: FolderLock,
      accentClass: 'text-[#22C55E] bg-[#22C55E]/15',
      borderClass: 'border-[var(--color-border)]/60',
    },
    {
      label: 'Biến động hôm nay',
      value: eventsToday.length.toLocaleString('vi-VN'),
      sub: `${deletionsToday} sự kiện xóa / đưa vào thùng rác`,
      icon: Activity,
      accentClass: 'text-[#F59E0B] bg-[#F59E0B]/15',
      borderClass: 'border-[var(--color-border)]/60',
    },
    {
      label: 'Cảnh báo khẩn chưa xử lý',
      value: openAlerts.length.toLocaleString('vi-VN'),
      sub: openAlerts.length > 0 ? 'Cần kiểm tra & xác nhận ngay' : 'Hệ thống an toàn',
      icon: ShieldAlert,
      accentClass:
        openAlerts.length > 0
          ? 'text-[#EF4444] bg-[#EF4444]/20'
          : 'text-[#22C55E] bg-[#22C55E]/15',
      borderClass:
        openAlerts.length > 0
          ? 'border-[#EF4444]/80 bg-[#EF4444]/5'
          : 'border-[var(--color-border)]/60',
    },
  ];

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-[116px] animate-pulse rounded-xl border border-[var(--color-border)]/40 bg-[var(--color-card)] p-4"
          />
        ))}
      </div>
    );
  }

  return (
    <section aria-label="Chỉ số giám sát tổng quan" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card, index) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            style={{ animationDelay: `${index * 60}ms` }}
            className={`animate-dg-enter rounded-xl border ${card.borderClass} bg-[var(--color-card)] p-4 transition-colors duration-150 hover:border-[var(--color-border)]`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                  {card.label}
                </p>
                <p className="mt-1.5 font-mono-tech text-2xl font-bold text-white">
                  {card.value}
                </p>
              </div>
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${card.accentClass}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
            </div>
            <p className="mt-2 truncate text-xs text-[var(--color-muted-foreground)]">{card.sub}</p>
          </div>
        );
      })}
    </section>
  );
}
