import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertOctagon, Volume2, VolumeX, CheckCircle2, ArrowRight } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { demoStore } from '../lib/demoStore';
import { UrgentAlertRecord } from '../types/drive';
import { alertSound, getSoundPreference, setSoundPreference } from '../lib/alertSound';
import { formatVietnamDateTime } from '../lib/format';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

interface UrgentAlertBannerProps {
  openAlerts: UrgentAlertRecord[];
}

export function UrgentAlertBanner({ openAlerts }: UrgentAlertBannerProps) {
  const { user, profile, isAdmin, isDemoMode } = useAuth();
  const { showToast } = useToast();
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => getSoundPreference());
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);

  useEffect(() => {
    if (openAlerts.length > 0 && soundEnabled) {
      alertSound.startAlarm();
    } else {
      alertSound.stopAlarm();
    }
    return () => {
      alertSound.stopAlarm();
    };
  }, [openAlerts.length, soundEnabled]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setSoundPreference(next);
    if (next) {
      alertSound.unlock();
      if (openAlerts.length > 0) alertSound.startAlarm();
    } else {
      alertSound.stopAlarm();
    }
  };

  const acknowledgeLatest = async (alert: UrgentAlertRecord) => {
    if (!isAdmin) return;
    if (isDemoMode) {
      demoStore.acknowledgeAlert(
        alert.id,
        profile?.uid || 'demo-admin',
        profile?.email || 'admin@demo.driveguard.local',
        'Xác nhận nhanh từ thanh cảnh báo Dashboard (Demo)'
      );
      showToast('success', 'Đã xác nhận cảnh báo khẩn (Demo)', alert.fileName);
      return;
    }
    if (!supabase || !user) return;
    setAcknowledgingId(alert.id);
    try {
      const { error } = await supabase
        .from('urgent_alerts')
        .update({
          status: 'ACKNOWLEDGED',
          acknowledged_at: new Date().toISOString(),
          acknowledged_by: user.id,
          acknowledged_by_email: profile?.email || user.email || '',
          note: 'Xác nhận nhanh từ thanh cảnh báo Dashboard',
        })
        .eq('id', alert.id);
      if (error) throw new Error(error.message);
      showToast('success', 'Đã xác nhận cảnh báo khẩn', alert.fileName);
    } catch (err: unknown) {
      showToast(
        'error',
        'Không thể xác nhận cảnh báo',
        err instanceof Error ? err.message : 'Lỗi không xác định'
      );
    } finally {
      setAcknowledgingId(null);
    }
  };

  if (openAlerts.length === 0) return null;

  const latest = openAlerts[0];

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="animate-dg-urgent mb-4 rounded-xl border-2 border-[var(--color-destructive)] bg-[#EF4444]/15 px-4 py-3.5 shadow-lg"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--color-destructive)] text-white">
            <AlertOctagon className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[var(--color-destructive)] px-2 py-0.5 font-mono-tech text-xs font-bold uppercase tracking-wider text-white">
                CẢNH BÁO KHẨN ({openAlerts.length})
              </span>
              <span className="font-mono-tech text-xs text-red-200">
                {formatVietnamDateTime(latest.eventTime)} (UTC+7)
              </span>
            </div>
            <p className="mt-1 text-sm font-semibold text-white break-words">
              {latest.reason === 'CRITICAL_FOLDER_DELETED'
                ? 'Xóa / gỡ tệp khỏi thư mục bảo vệ khẩn: '
                : 'Xóa tệp trong danh sách File ID bảo vệ: '}
              <span className="font-mono-tech underline decoration-red-300/70">
                {latest.fileName}
              </span>
            </p>
            <p className="mt-0.5 truncate font-mono-tech text-xs text-red-200/90">
              {latest.folderPath} — Thao tác bởi: {latest.actorName}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundEnabled ? 'Tắt còi cảnh báo' : 'Bật còi cảnh báo'}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-red-400/50 bg-[var(--color-primary)] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[var(--color-secondary)]"
          >
            {soundEnabled ? (
              <>
                <VolumeX className="h-4 w-4 text-red-300" aria-hidden="true" />
                <span>Tắt còi</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <span>Bật còi</span>
              </>
            )}
          </button>

          {isAdmin && (
            <button
              type="button"
              disabled={acknowledgingId === latest.id}
              onClick={() => void acknowledgeLatest(latest)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-destructive)] px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{acknowledgingId === latest.id ? 'Đang xử lý...' : 'Đã xử lý'}</span>
            </button>
          )}

          <Link
            to="/alerts"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20"
          >
            <span>Chi tiết</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
