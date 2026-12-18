import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { demoStore } from '../lib/demoStore';
import {
  AppSettingsRecord,
  DEFAULT_CRITICAL_FOLDER_ID,
  DEFAULT_ROOT_FOLDER_ID,
  DriveEventRecord,
  DriveItemRecord,
  ProtectedFileRecord,
  SyncStatusRecord,
  UrgentAlertRecord,
} from '../types/drive';

export interface RealtimeDriveState {
  syncStatus: SyncStatusRecord | null;
  settings: AppSettingsRecord;
  events: DriveEventRecord[];
  alerts: UrgentAlertRecord[];
  openAlerts: UrgentAlertRecord[];
  items: DriveItemRecord[];
  protectedFiles: ProtectedFileRecord[];
  loading: boolean;
  error: string | null;
  refreshNow: () => Promise<void>;
}

const DEFAULT_SETTINGS: AppSettingsRecord = {
  rootFolderId: DEFAULT_ROOT_FOLDER_ID,
  criticalFolderId: DEFAULT_CRITICAL_FOLDER_ID,
  telegramEnabled: true,
  telegramChatIds: [],
  pollingEnabled: true,
  updatedAt: '',
  updatedBy: '',
};

function mapSyncStatus(row: Record<string, unknown>): SyncStatusRecord {
  return {
    lastSyncAt: String(row.last_sync_at || ''),
    lastSyncDurationMs: Number(row.last_sync_duration_ms || 0),
    status: (row.status as SyncStatusRecord['status']) || 'INITIALIZING',
    errorMessage: row.error_message ? String(row.error_message) : null,
    totalItems: Number(row.total_items || 0),
    totalFolders: Number(row.total_folders || 0),
    totalFiles: Number(row.total_files || 0),
    criticalFolderItems: Number(row.critical_folder_items || 0),
    protectedFilesCount: Number(row.protected_files_count || 0),
    openAlertsCount: Number(row.open_alerts_count || 0),
    eventsDetectedLastRun: Number(row.events_detected_last_run || 0),
    alertsTriggeredLastRun: Number(row.alerts_triggered_last_run || 0),
    rootFolderName: String(row.root_folder_name || ''),
    criticalFolderName: String(row.critical_folder_name || ''),
    isNestedCriticalFolder: Boolean(row.is_nested_critical_folder),
  };
}

function mapSettings(row: Record<string, unknown>): AppSettingsRecord {
  return {
    rootFolderId: String(row.root_folder_id || DEFAULT_ROOT_FOLDER_ID),
    criticalFolderId: String(row.critical_folder_id || DEFAULT_CRITICAL_FOLDER_ID),
    telegramEnabled: row.telegram_enabled !== false,
    telegramChatIds: Array.isArray(row.telegram_chat_ids)
      ? (row.telegram_chat_ids as string[])
      : [],
    pollingEnabled: row.polling_enabled !== false,
    updatedAt: String(row.updated_at || ''),
    updatedBy: String(row.updated_by || ''),
  };
}

function mapEvent(row: Record<string, unknown>): DriveEventRecord {
  return {
    id: String(row.id || ''),
    idempotencyKey: String(row.idempotency_key || ''),
    fileId: String(row.file_id || ''),
    fileName: String(row.file_name || ''),
    previousName: row.previous_name ? String(row.previous_name) : null,
    mimeType: String(row.mime_type || ''),
    isFolder: Boolean(row.is_folder),
    folderPath: String(row.folder_path || ''),
    previousFolderPath: row.previous_folder_path ? String(row.previous_folder_path) : null,
    eventType: row.event_type as DriveEventRecord['eventType'],
    severity: (row.severity as DriveEventRecord['severity']) || 'INFO',
    isCriticalScope: Boolean(row.is_critical_scope),
    criticalReason: (row.critical_reason as DriveEventRecord['criticalReason']) || null,
    actorName: String(row.actor_name || 'Không xác định'),
    actorEmail: String(row.actor_email || ''),
    size: row.size !== null && row.size !== undefined ? Number(row.size) : null,
    previousSize:
      row.previous_size !== null && row.previous_size !== undefined
        ? Number(row.previous_size)
        : null,
    webViewLink: String(row.web_view_link || ''),
    eventTime: String(row.event_time || ''),
    detectedAt: String(row.detected_at || ''),
    details: String(row.details || ''),
  };
}

function mapAlert(row: Record<string, unknown>): UrgentAlertRecord {
  return {
    id: String(row.id || ''),
    eventId: String(row.event_id || ''),
    idempotencyKey: String(row.idempotency_key || ''),
    fileId: String(row.file_id || ''),
    fileName: String(row.file_name || ''),
    isFolder: Boolean(row.is_folder),
    folderPath: String(row.folder_path || ''),
    reason: row.reason as UrgentAlertRecord['reason'],
    eventType: row.event_type as UrgentAlertRecord['eventType'],
    severity: 'CRITICAL',
    status: (row.status as UrgentAlertRecord['status']) || 'OPEN',
    actorName: String(row.actor_name || 'Không xác định'),
    actorEmail: String(row.actor_email || ''),
    webViewLink: String(row.web_view_link || ''),
    eventTime: String(row.event_time || ''),
    createdAt: String(row.created_at || ''),
    acknowledgedAt: row.acknowledged_at ? String(row.acknowledged_at) : null,
    acknowledgedBy: row.acknowledged_by ? String(row.acknowledged_by) : null,
    acknowledgedByEmail: row.acknowledged_by_email ? String(row.acknowledged_by_email) : null,
    note: row.note ? String(row.note) : null,
    telegramSent: Boolean(row.telegram_sent),
    fcmSent: Boolean(row.push_sent),
  };
}

function mapItem(row: Record<string, unknown>): DriveItemRecord {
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
    lastSeenAt: String(row.last_seen_at || ''),
  };
}

function mapProtectedFile(row: Record<string, unknown>): ProtectedFileRecord {
  return {
    fileId: String(row.file_id || ''),
    label: String(row.label || ''),
    fileName: String(row.file_name || ''),
    mimeType: String(row.mime_type || ''),
    folderPath: String(row.folder_path || ''),
    webViewLink: String(row.web_view_link || ''),
    enabled: row.enabled !== false,
    note: String(row.note || ''),
    addedBy: String(row.added_by || ''),
    addedByEmail: String(row.added_by_email || ''),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export function useRealtimeData(enabled: boolean, isDemoMode = false): RealtimeDriveState {
  const [syncStatus, setSyncStatus] = useState<SyncStatusRecord | null>(null);
  const [settings, setSettings] = useState<AppSettingsRecord>(DEFAULT_SETTINGS);
  const [events, setEvents] = useState<DriveEventRecord[]>([]);
  const [alerts, setAlerts] = useState<UrgentAlertRecord[]>([]);
  const [items, setItems] = useState<DriveItemRecord[]>([]);
  const [protectedFiles, setProtectedFiles] = useState<ProtectedFileRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    if (!supabase) return;
    try {
      const [statusRes, settingsRes, eventsRes, alertsRes, itemsRes, pfRes] = await Promise.all([
        supabase.from('sync_status').select('*').eq('id', 'latest').maybeSingle(),
        supabase.from('app_settings').select('*').eq('id', 'default').maybeSingle(),
        supabase
          .from('drive_events')
          .select('*')
          .order('detected_at', { ascending: false })
          .limit(250),
        supabase
          .from('urgent_alerts')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(120),
        supabase.from('drive_items').select('*').limit(1500),
        supabase
          .from('protected_files')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(300),
      ]);

      const firstErr =
        statusRes.error ||
        settingsRes.error ||
        eventsRes.error ||
        alertsRes.error ||
        itemsRes.error ||
        pfRes.error;

      if (firstErr) {
        setError(`Lỗi đồng bộ dữ liệu Supabase: ${firstErr.message}`);
      } else {
        setError(null);
      }

      if (statusRes.data) setSyncStatus(mapSyncStatus(statusRes.data as Record<string, unknown>));
      if (settingsRes.data) setSettings(mapSettings(settingsRes.data as Record<string, unknown>));
      if (eventsRes.data) {
        setEvents(eventsRes.data.map((r) => mapEvent(r as Record<string, unknown>)));
      }
      if (alertsRes.data) {
        setAlerts(alertsRes.data.map((r) => mapAlert(r as Record<string, unknown>)));
      }
      if (itemsRes.data) {
        setItems(itemsRes.data.map((r) => mapItem(r as Record<string, unknown>)));
      }
      if (pfRes.data) {
        setProtectedFiles(pfRes.data.map((r) => mapProtectedFile(r as Record<string, unknown>)));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Lỗi tải dữ liệu từ Supabase.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isDemoMode) {
      const apply = () => {
        const snap = demoStore.getSnapshot();
        setSyncStatus(snap.syncStatus);
        setSettings(snap.settings);
        setEvents(snap.events);
        setAlerts(snap.alerts);
        setItems(snap.items);
        setProtectedFiles(snap.protectedFiles);
        setLoading(false);
        setError(null);
      };
      apply();
      return demoStore.subscribe(apply);
    }

    if (!enabled || !supabase) {
      setLoading(false);
      return;
    }

    const client = supabase;
    setLoading(true);
    void fetchAll();

    // Debounced refresh on any Supabase Realtime postgres_changes event
    let debounceTimer: number | null = null;
    const scheduleRefresh = () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        void fetchAll();
      }, 350);
    };

    const channel = client
      .channel('driveguard-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'urgent_alerts' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'drive_events' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'drive_items' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'protected_files' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sync_status' }, scheduleRefresh)
      .subscribe();

    return () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      void client.removeChannel(channel);
    };
  }, [enabled, isDemoMode, fetchAll]);

  const openAlerts = alerts.filter((a) => a.status === 'OPEN');

  return {
    syncStatus,
    settings,
    events,
    alerts,
    openAlerts,
    items,
    protectedFiles,
    loading,
    error,
    refreshNow: fetchAll,
  };
}
