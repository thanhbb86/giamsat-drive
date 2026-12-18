import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  BellRing,
  CheckCircle2,
  ExternalLink,
  Send,
  ShieldCheck,
  Volume2,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { demoStore } from '../lib/demoStore';
import { RealtimeDriveState } from '../hooks/useRealtimeData';
import { UrgentAlertRecord } from '../types/drive';
import { formatVietnamDateTime } from '../lib/format';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { alertSound } from '../lib/alertSound';

interface AlertsPageProps {
  data: RealtimeDriveState;
}

export function AlertsPage({ data }: AlertsPageProps) {
  const { user, profile, isAdmin, isDemoMode } = useAuth();
  const { showToast } = useToast();
  const [filter, setFilter] = useState<'OPEN' | 'ACKNOWLEDGED' | 'ALL'>('OPEN');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (filter === 'ALL') return data.alerts;
    return data.alerts.filter((a) => a.status === filter);
  }, [data.alerts, filter]);

  const handleAcknowledge = async (alert: UrgentAlertRecord) => {
    if (!isAdmin) return;
    const noteText = (notes[alert.id] || '').trim().slice(0, 500);
    if (isDemoMode) {
      demoStore.acknowledgeAlert(
        alert.id,
        profile?.uid || 'demo-admin',
        profile?.email || 'admin@demo.driveguard.local',
        noteText || 'Đã kiểm tra và xác nhận xử lý (Demo)'
      );
      showToast('success', 'Đã xác nhận cảnh báo khẩn (Demo)', alert.fileName);
      return;
    }
    if (!supabase || !user) return;
    setBusyId(alert.id);
    try {
      const { error } = await supabase
        .from('urgent_alerts')
        .update({
          status: 'ACKNOWLEDGED',
          acknowledged_at: new Date().toISOString(),
          acknowledged_by: user.id,
          acknowledged_by_email: profile?.email || user.email || '',
          note: noteText || 'Đã kiểm tra và xác nhận xử lý',
        })
        .eq('id', alert.id);
      if (error) throw new Error(error.message);
      showToast('success', 'Đã xác nhận cảnh báo khẩn', alert.fileName);
    } catch (err: unknown) {
      showToast(
        'error',
        'Xác nhận thất bại',
        err instanceof Error ? err.message : 'Lỗi không xác định'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <section className="flex flex-col gap-3 rounded-xl border border-[var(--color-border)]/60 bg-[var(--color-card)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-bold text-white">Trung tâm Cảnh báo khẩn (CRITICAL)</h2>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            Ghi nhận mọi hành vi xóa/chuyển vào thùng rác trong thư mục bảo vệ khẩn hoặc danh sách File ID chỉ định.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1.5" role="group" aria-label="Lọc trạng thái cảnh báo">
            {[
              { id: 'OPEN', label: `Chưa xử lý (${data.openAlerts.length})` },
              {
                id: 'ACKNOWLEDGED',
                label: `Đã xác nhận (${data.alerts.length - data.openAlerts.length})`,
              },
              { id: 'ALL', label: `Tất cả (${data.alerts.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={filter === tab.id}
                onClick={() => setFilter(tab.id as typeof filter)}
                className={`min-h-[40px] rounded-lg border px-3 text-xs font-medium transition-colors ${
                  filter === tab.id
                    ? 'border-[var(--color-destructive)] bg-[#EF4444]/20 text-white'
                    : 'border-[var(--color-border)]/70 bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              alertSound.unlock();
              alertSound.playSingleBeep();
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3 text-xs font-medium text-white hover:bg-[var(--color-secondary)]"
          >
            <Volume2 className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
            <span>Thử còi</span>
          </button>
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--color-border)]/60 bg-[var(--color-card)] p-10 text-center">
          <ShieldCheck className="h-10 w-10 text-[var(--color-accent)]" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-white">
            {filter === 'OPEN'
              ? 'Không có cảnh báo khẩn nào chưa xử lý'
              : 'Chưa có cảnh báo nào trong mục này'}
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
            Mọi tệp tin thuộc thư mục bảo vệ và danh sách File ID chỉ định đang an toàn.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((alert) => {
            const isOpen = alert.status === 'OPEN';
            return (
              <article
                key={alert.id}
                className={`rounded-xl border p-4 ${
                  isOpen
                    ? 'border-[var(--color-destructive)] bg-[#EF4444]/10'
                    : 'border-[var(--color-border)]/60 bg-[var(--color-card)]'
                }`}
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                        isOpen
                          ? 'bg-[var(--color-destructive)] text-white'
                          : 'bg-[#22C55E]/20 text-[#22C55E]'
                      }`}
                    >
                      {isOpen ? (
                        <AlertOctagon className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded px-2 py-0.5 font-mono-tech text-[11px] font-bold uppercase ${
                            isOpen
                              ? 'bg-[var(--color-destructive)] text-white'
                              : 'bg-[#22C55E]/20 text-[#22C55E]'
                          }`}
                        >
                          {isOpen ? 'CHƯA XỬ LÝ' : 'ĐÃ XÁC NHẬN'}
                        </span>
                        <span className="rounded bg-[var(--color-background)] px-2 py-0.5 font-mono-tech text-[11px] text-red-200">
                          {alert.reason === 'CRITICAL_FOLDER_DELETED'
                            ? 'THƯ MỤC BẢO VỆ KHẨN'
                            : 'FILE ID CHỈ ĐỊNH'}
                        </span>
                        <span className="font-mono-tech text-xs text-[var(--color-muted-foreground)]">
                          {formatVietnamDateTime(alert.eventTime)} (UTC+7)
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-white break-words">
                        {alert.fileName}
                      </h3>

                      <p className="font-mono-tech text-xs text-[var(--color-muted-foreground)] break-all">
                        Đường dẫn: {alert.folderPath}
                      </p>
                      <p className="font-mono-tech text-xs text-[var(--color-muted-foreground)] break-all">
                        File ID: {alert.fileId} • Hành động:{' '}
                        {alert.eventType === 'TRASHED'
                          ? 'Chuyển vào Thùng rác'
                          : alert.eventType === 'MOVED_OUT'
                            ? 'Di chuyển ra ngoài thư mục bảo vệ'
                            : 'Xóa vĩnh viễn / mất khỏi thư mục'}
                      </p>
                      <p className="text-xs text-[var(--color-foreground)]">
                        Người thao tác: <span className="font-semibold">{alert.actorName}</span>{' '}
                        {alert.actorEmail ? `(${alert.actorEmail})` : ''}
                      </p>

                      {/* Delivery channels badges */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                            alert.telegramSent
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'bg-[var(--color-muted)] text-[var(--color-muted-foreground)]'
                          }`}
                        >
                          <Send className="h-3 w-3" aria-hidden="true" />
                          Telegram: {alert.telegramSent ? 'Đã gửi' : 'Chưa gửi'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                            alert.fcmSent
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-[var(--color-muted)] text-[var(--color-muted-foreground)]'
                          }`}
                        >
                          <BellRing className="h-3 w-3" aria-hidden="true" />
                          Push App: {alert.fcmSent ? 'Đã gửi' : 'Chưa gửi'}
                        </span>
                      </div>

                      {!isOpen && alert.acknowledgedAt && (
                        <p className="pt-1 text-xs text-emerald-300">
                          Xác nhận bởi {alert.acknowledgedByEmail || alert.acknowledgedBy} lúc{' '}
                          <span className="font-mono-tech">
                            {formatVietnamDateTime(alert.acknowledgedAt)}
                          </span>
                          {alert.note ? ` — Ghi chú: ${alert.note}` : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:min-w-[240px]">
                    {alert.webViewLink && (
                      <a
                        href={alert.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3 text-xs font-medium text-white hover:bg-[var(--color-secondary)]"
                      >
                        <span>Kiểm tra trên Google Drive</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}

                    {isOpen && isAdmin && (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={notes[alert.id] || ''}
                          onChange={(e) =>
                            setNotes((prev) => ({ ...prev, [alert.id]: e.target.value }))
                          }
                          placeholder="Ghi chú xử lý (tùy chọn)..."
                          aria-label={`Ghi chú xử lý cho ${alert.fileName}`}
                          className="min-h-[40px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 text-xs text-white placeholder:text-[var(--color-muted-foreground)]"
                        />
                        <button
                          type="button"
                          disabled={busyId === alert.id}
                          onClick={() => void handleAcknowledge(alert)}
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-destructive)] px-3 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {busyId === alert.id ? 'Đang lưu...' : 'Xác nhận đã xử lý sự cố'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
