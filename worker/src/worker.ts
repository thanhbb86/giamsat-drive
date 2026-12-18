/**
 * DriveGuard Monitor Worker (Supabase + Google Drive API v3 + Telegram + VAPID Web Push)
 * Chạy 1 lần (GitHub Actions cron): npm run worker:once
 * Chạy liên tục trên Windows/VPS:   npm run worker:watch
 */
import 'dotenv/config';
import {
  createSupabaseServiceClient,
  runSupabaseDriveSyncCycle,
} from './services/supabaseSync';

async function runOnce(): Promise<void> {
  const supabase = createSupabaseServiceClient();
  const res = await runSupabaseDriveSyncCycle({ supabase, forceManual: false });

  if (res.skipped) {
    console.log(`[Worker] Bỏ qua chu kỳ: ${res.skipReason}`);
    return;
  }

  console.log(
    `[Worker] Đồng bộ OK (${res.status.lastSyncDurationMs}ms) | Mục hoạt động: ${res.status.totalItems} | Sự kiện mới: ${res.status.eventsDetectedLastRun} | Cảnh báo khẩn mới: ${res.status.alertsTriggeredLastRun}`
  );
}

async function main() {
  const onceMode = process.argv.includes('--once');
  const intervalMs = Math.max(15_000, Number(process.env.SYNC_INTERVAL_MS || 60_000));

  if (onceMode) {
    await runOnce();
    process.exit(0);
  }

  console.log(`[Worker] Bắt đầu giám sát Google Drive chu kỳ ${Math.round(intervalMs / 1000)}s...`);
  let timer: NodeJS.Timeout | null = null;
  let stopped = false;

  const tick = async () => {
    if (stopped) return;
    try {
      await runOnce();
    } catch (err) {
      console.error('[Worker] Chu kỳ lỗi:', err instanceof Error ? err.message : err);
    } finally {
      if (!stopped) {
        timer = setTimeout(tick, intervalMs);
      }
    }
  };

  const shutdown = () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    console.log('[Worker] Đã dừng an toàn.');
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await tick();
}

main().catch((err) => {
  console.error('[Worker] Lỗi khởi động:', err);
  process.exit(1);
});
