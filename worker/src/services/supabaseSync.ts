import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_CRITICAL_FOLDER_ID,
  DEFAULT_ROOT_FOLDER_ID,
  SYNC_LOCK_TTL_MS,
} from '../config/constants';
import {
  AppSettingsRecord,
  DriveEventRecord,
  DriveItemRecord,
  SyncStatusRecord,
  UrgentAlertRecord,
} from '../types';
import { createDriveClient, scanMonitoredDriveTree } from './driveClient';
import { computeDriveDiff } from './diffEngine';
import { formatTelegramAlertMessage, sendTelegramMessage } from './telegramService';
import { broadcastUrgentAlertWebPush } from './webPushService';

export function createSupabaseServiceClient(): SupabaseClient {
  const url = (process.env.SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key) {
    throw new Error('Thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trong biến môi trường.');
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function rowToDriveItem(row: Record<string, unknown>): DriveItemRecord {
  return {
    fileId: String(row.file_id || ''),
    name: String(row.name || ''),
    mimeType: String(row.mime_type || ''),
    isFolder: Boolean(row.is_folder),
    parentId: row.parent_id ? String(row.parent_id) : null,
    parentIds: Array.isArray(row.parent_ids) ? (row.parent_ids as string[]) : [],
    folderPath: String(row.folder_path || ''),
    isInRootFolder: Boolean(row.is_in_root_folder),
    isInCriticalFolder: Boolean(row.is_in_critical_folder),
    isProtectedFile: Boolean(row.is_protected_file),
    size: row.size !== null && row.size !== undefined ? Number(row.size) : null,
    md5Checksum: row.md5_checksum ? String(row.md5_checksum) : null,
    version: row.version ? String(row.version) : null,
    createdTime: row.created_time ? String(row.created_time) : null,
    modifiedTime: row.modified_time ? String(row.modified_time) : null,
    trashed: Boolean(row.trashed),
    trashedTime: row.trashed_time ? String(row.trashed_time) : null,
    lastModifyingUserName: String(row.last_modifying_user_name || 'Không xác định'),
    lastModifyingUserEmail: String(row.last_modifying_user_email || ''),
    webViewLink: String(row.web_view_link || ''),
    status: (row.status as DriveItemRecord['status']) || 'ACTIVE',
    lastSeenAt: String(row.last_seen_at || new Date().toISOString()),
  };
}

function driveItemToRow(item: DriveItemRecord) {
  return {
    file_id: item.fileId,
    name: item.name,
    mime_type: item.mimeType,
    is_folder: item.isFolder,
    parent_id: item.parentId,
    parent_ids: item.parentIds,
    folder_path: item.folderPath,
    is_in_root_folder: item.isInRootFolder,
    is_in_critical_folder: item.isInCriticalFolder,
    is_protected_file: item.isProtectedFile,
    size: item.size,
    md5_checksum: item.md5Checksum,
    version: item.version,
    created_time: item.createdTime,
    modified_time: item.modifiedTime,
    trashed: item.trashed,
    trashed_time: item.trashedTime,
    last_modifying_user_name: item.lastModifyingUserName,
    last_modifying_user_email: item.lastModifyingUserEmail,
    web_view_link: item.webViewLink,
    status: item.status,
    last_seen_at: item.lastSeenAt,
  };
}

function eventToRow(ev: DriveEventRecord) {
  return {
    id: ev.id,
    idempotency_key: ev.idempotencyKey,
    file_id: ev.fileId,
    file_name: ev.fileName,
    previous_name: ev.previousName,
    mime_type: ev.mimeType,
    is_folder: ev.isFolder,
    folder_path: ev.folderPath,
    previous_folder_path: ev.previousFolderPath,
    event_type: ev.eventType,
    severity: ev.severity,
    is_critical_scope: ev.isCriticalScope,
    critical_reason: ev.criticalReason,
    actor_name: ev.actorName,
    actor_email: ev.actorEmail,
    size: ev.size,
    previous_size: ev.previousSize,
    web_view_link: ev.webViewLink,
    event_time: ev.eventTime,
    detected_at: ev.detectedAt,
    details: ev.details,
  };
}

function alertToRow(alert: UrgentAlertRecord) {
  return {
    id: alert.id,
    event_id: alert.eventId,
    idempotency_key: alert.idempotencyKey,
    file_id: alert.fileId,
    file_name: alert.fileName,
    is_folder: alert.isFolder,
    folder_path: alert.folderPath,
    reason: alert.reason,
    event_type: alert.eventType,
    severity: alert.severity,
    status: alert.status,
    actor_name: alert.actorName,
    actor_email: alert.actorEmail,
    web_view_link: alert.webViewLink,
    event_time: alert.eventTime,
    created_at: alert.createdAt,
    acknowledged_at: alert.acknowledgedAt,
    acknowledged_by: alert.acknowledgedBy,
    acknowledged_by_email: alert.acknowledgedByEmail,
    note: alert.note,
    telegram_sent: alert.telegramSent,
    push_sent: alert.fcmSent,
  };
}

async function acquireLock(supabase: SupabaseClient, ownerId: string): Promise<boolean> {
  const now = new Date();
  const lockedUntil = new Date(now.getTime() + SYNC_LOCK_TTL_MS).toISOString();

  const { data: existing } = await supabase
    .from('sync_lock')
    .select('owner_id, locked_until')
    .eq('id', 'drive_sync')
    .maybeSingle();

  if (existing && new Date(existing.locked_until).getTime() > now.getTime()) {
    return false;
  }

  const { error } = await supabase.from('sync_lock').upsert({
    id: 'drive_sync',
    owner_id: ownerId,
    locked_until: lockedUntil,
  });

  return !error;
}

async function releaseLock(supabase: SupabaseClient, ownerId: string): Promise<void> {
  try {
    await supabase.from('sync_lock').delete().eq('id', 'drive_sync').eq('owner_id', ownerId);
  } catch {
    // Non-fatal lock cleanup error
  }
}

async function loadSettings(supabase: SupabaseClient): Promise<AppSettingsRecord> {
  const { data } = await supabase
    .from('app_settings')
    .select('*')
    .eq('id', 'default')
    .maybeSingle();

  const defaultChatIds = process.env.TELEGRAM_DEFAULT_CHAT_ID
    ? [process.env.TELEGRAM_DEFAULT_CHAT_ID.trim()]
    : [];

  if (data) {
    return {
      rootFolderId: data.root_folder_id || DEFAULT_ROOT_FOLDER_ID,
      criticalFolderId: data.critical_folder_id || DEFAULT_CRITICAL_FOLDER_ID,
      telegramEnabled: data.telegram_enabled ?? true,
      telegramChatIds:
        Array.isArray(data.telegram_chat_ids) && data.telegram_chat_ids.length > 0
          ? data.telegram_chat_ids
          : defaultChatIds,
      pollingEnabled: data.polling_enabled ?? true,
      updatedAt: data.updated_at || new Date().toISOString(),
      updatedBy: data.updated_by || null,
    };
  }

  const defaults = {
    id: 'default',
    root_folder_id: DEFAULT_ROOT_FOLDER_ID,
    critical_folder_id: DEFAULT_CRITICAL_FOLDER_ID,
    telegram_enabled: true,
    telegram_chat_ids: defaultChatIds,
    polling_enabled: true,
    updated_at: new Date().toISOString(),
  };
  await supabase.from('app_settings').upsert(defaults);

  return {
    rootFolderId: DEFAULT_ROOT_FOLDER_ID,
    criticalFolderId: DEFAULT_CRITICAL_FOLDER_ID,
    telegramEnabled: true,
    telegramChatIds: defaultChatIds,
    pollingEnabled: true,
    updatedAt: defaults.updated_at,
    updatedBy: null,
  };
}

async function fetchAllDriveItems(supabase: SupabaseClient): Promise<Map<string, DriveItemRecord>> {
  const map = new Map<string, DriveItemRecord>();
  const PAGE = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('drive_items')
      .select('*')
      .range(from, from + PAGE - 1);

    if (error) throw new Error(`Lỗi đọc drive_items từ Supabase: ${error.message}`);
    if (!data || data.length === 0) break;

    for (const row of data) {
      const item = rowToDriveItem(row as Record<string, unknown>);
      if (item.fileId) map.set(item.fileId, item);
    }

    if (data.length < PAGE) break;
    from += PAGE;
  }

  return map;
}

export async function runSupabaseDriveSyncCycle(params: {
  supabase: SupabaseClient;
  forceManual?: boolean;
}): Promise<{ skipped: boolean; skipReason?: string; status: SyncStatusRecord }> {
  const { supabase, forceManual } = params;
  const startedAtMs = Date.now();
  const lockOwner = `sync_${startedAtMs}_${Math.random().toString(36).slice(2, 8)}`;

  const acquired = await acquireLock(supabase, lockOwner);
  if (!acquired) {
    return {
      skipped: true,
      skipReason: 'Đang có tiến trình đồng bộ khác đang chạy.',
      status: {
        lastSyncAt: new Date().toISOString(),
        lastSyncDurationMs: 0,
        status: 'INITIALIZING',
        errorMessage: null,
        totalItems: 0,
        totalFolders: 0,
        totalFiles: 0,
        criticalFolderItems: 0,
        protectedFilesCount: 0,
        openAlertsCount: 0,
        eventsDetectedLastRun: 0,
        alertsTriggeredLastRun: 0,
        rootFolderName: '',
        criticalFolderName: '',
        isNestedCriticalFolder: false,
      },
    };
  }

  try {
    const settings = await loadSettings(supabase);
    if (!settings.pollingEnabled && !forceManual) {
      return {
        skipped: true,
        skipReason: 'Tự động đồng bộ đang tạm dừng trong Cài đặt.',
        status: {
          lastSyncAt: new Date().toISOString(),
          lastSyncDurationMs: 0,
          status: 'OK',
          errorMessage: null,
          totalItems: 0,
          totalFolders: 0,
          totalFiles: 0,
          criticalFolderItems: 0,
          protectedFilesCount: 0,
          openAlertsCount: 0,
          eventsDetectedLastRun: 0,
          alertsTriggeredLastRun: 0,
          rootFolderName: '',
          criticalFolderName: '',
          isNestedCriticalFolder: false,
        },
      };
    }

    // 1. Tải danh sách File ID bảo vệ và snapshot trước đó
    const [{ data: protectedRows, error: pfErr }, previousItems] = await Promise.all([
      supabase.from('protected_files').select('file_id').eq('enabled', true),
      fetchAllDriveItems(supabase),
    ]);

    if (pfErr) throw new Error(`Lỗi đọc protected_files: ${pfErr.message}`);

    const protectedFileIds = new Set<string>(
      (protectedRows || []).map((r: { file_id: string }) => r.file_id).filter(Boolean)
    );
    const isInitialBaseline = previousItems.size === 0;

    // 2. Quét Google Drive qua Service Account
    const drive = createDriveClient();
    const snapshot = await scanMonitoredDriveTree({
      drive,
      rootFolderId: settings.rootFolderId,
      criticalFolderId: settings.criticalFolderId,
      protectedFileIds,
    });

    // 3. Chạy Diff Engine
    const diff = computeDriveDiff({
      previousItems,
      currentItems: snapshot.items,
      protectedFileIds,
      detectedAt: snapshot.scannedAt,
      isInitialBaseline,
    });

    // 4. Lưu drive_items (chunk 300) và drive_events (idempotent upsert)
    const CHUNK = 300;
    for (let i = 0; i < diff.itemsToUpsert.length; i += CHUNK) {
      const slice = diff.itemsToUpsert.slice(i, i + CHUNK).map(driveItemToRow);
      const { error } = await supabase
        .from('drive_items')
        .upsert(slice, { onConflict: 'file_id' });
      if (error) throw new Error(`Lỗi ghi drive_items: ${error.message}`);
    }

    for (let i = 0; i < diff.events.length; i += CHUNK) {
      const slice = diff.events.slice(i, i + CHUNK).map(eventToRow);
      const { error } = await supabase
        .from('drive_events')
        .upsert(slice, { onConflict: 'id', ignoreDuplicates: true });
      if (error) throw new Error(`Lỗi ghi drive_events: ${error.message}`);
    }

    // 5. Khử trùng lặp và phát Cảnh báo khẩn (Telegram + VAPID Web Push)
    let newlyTriggeredAlerts = 0;
    const telegramToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const dashboardUrl = (process.env.DASHBOARD_URL || '').trim();

    for (const alert of diff.urgentAlerts) {
      const { data: existing } = await supabase
        .from('urgent_alerts')
        .select('id')
        .eq('id', alert.id)
        .maybeSingle();

      if (existing) continue;

      const { error: insErr } = await supabase.from('urgent_alerts').insert(alertToRow(alert));
      if (insErr) {
        console.error('[UrgentAlert] Không thể ghi cảnh báo:', insErr.message);
        continue;
      }

      newlyTriggeredAlerts += 1;
      let telegramSent = false;
      let pushSent = false;

      if (settings.telegramEnabled && telegramToken && settings.telegramChatIds.length > 0) {
        const htmlMessage = formatTelegramAlertMessage(alert, dashboardUrl);
        const tgRes = await sendTelegramMessage({
          botToken: telegramToken,
          chatIds: settings.telegramChatIds,
          htmlMessage,
        });
        telegramSent = tgRes.sentCount > 0;
        if (tgRes.errors.length > 0) {
          console.error('[Telegram] Lỗi gửi:', tgRes.errors.join('; '));
        }
      }

      const pushRes = await broadcastUrgentAlertWebPush({
        supabase,
        alert,
        dashboardUrl,
      });
      pushSent = pushRes.sentCount > 0;

      if (telegramSent || pushSent) {
        await supabase
          .from('urgent_alerts')
          .update({ telegram_sent: telegramSent, push_sent: pushSent })
          .eq('id', alert.id);
      }
    }

    // 6. Thống kê tổng hợp & cập nhật sync_status
    let totalActiveItems = 0;
    let totalFolders = 0;
    let totalFiles = 0;
    let criticalFolderItems = 0;

    for (const item of snapshot.items.values()) {
      if (!item.trashed) {
        totalActiveItems += 1;
        if (item.isFolder) totalFolders += 1;
        else totalFiles += 1;
        if (item.isInCriticalFolder) criticalFolderItems += 1;
      }
    }

    const { count: openAlertsCount } = await supabase
      .from('urgent_alerts')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'OPEN');

    const status: SyncStatusRecord = {
      lastSyncAt: snapshot.scannedAt,
      lastSyncDurationMs: Date.now() - startedAtMs,
      status: 'OK',
      errorMessage: null,
      totalItems: totalActiveItems,
      totalFolders,
      totalFiles,
      criticalFolderItems,
      protectedFilesCount: protectedFileIds.size,
      openAlertsCount: openAlertsCount ?? 0,
      eventsDetectedLastRun: diff.events.length,
      alertsTriggeredLastRun: newlyTriggeredAlerts,
      rootFolderName: snapshot.rootFolderName,
      criticalFolderName: snapshot.criticalFolderName,
      isNestedCriticalFolder: snapshot.isNestedCriticalFolder,
    };

    await supabase.from('sync_status').upsert({
      id: 'latest',
      last_sync_at: status.lastSyncAt,
      last_sync_duration_ms: status.lastSyncDurationMs,
      status: status.status,
      error_message: null,
      total_items: status.totalItems,
      total_folders: status.totalFolders,
      total_files: status.totalFiles,
      critical_folder_items: status.criticalFolderItems,
      protected_files_count: status.protectedFilesCount,
      open_alerts_count: status.openAlertsCount,
      events_detected_last_run: status.eventsDetectedLastRun,
      alerts_triggered_last_run: status.alertsTriggeredLastRun,
      root_folder_name: status.rootFolderName,
      critical_folder_name: status.criticalFolderName,
      is_nested_critical_folder: status.isNestedCriticalFolder,
    });

    return { skipped: false, status };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[SyncCycle] Lỗi đồng bộ Google Drive:', message);

    await supabase
      .from('sync_status')
      .upsert({
        id: 'latest',
        last_sync_at: new Date().toISOString(),
        last_sync_duration_ms: Date.now() - startedAtMs,
        status: 'ERROR',
        error_message: message.slice(0, 500),
      });

    throw err;
  } finally {
    await releaseLock(supabase, lockOwner);
  }
}
