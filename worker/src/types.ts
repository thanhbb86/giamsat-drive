export type DriveItemStatus = 'ACTIVE' | 'TRASHED' | 'DELETED';

export type DriveEventType =
  | 'CREATED'
  | 'MODIFIED'
  | 'RENAMED'
  | 'MOVED'
  | 'TRASHED'
  | 'DELETED'
  | 'RESTORED';

export type EventSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export type CriticalAlertReason =
  | 'CRITICAL_FOLDER_DELETED'
  | 'PROTECTED_FILE_DELETED';

export type AlertEventType = 'TRASHED' | 'DELETED' | 'MOVED_OUT';

export interface DriveItemRecord {
  fileId: string;
  name: string;
  mimeType: string;
  isFolder: boolean;
  parentId: string | null;
  parentIds: string[];
  folderPath: string;
  isInRootFolder: boolean;
  isInCriticalFolder: boolean;
  isProtectedFile: boolean;
  size: number | null;
  md5Checksum: string | null;
  version: string | null;
  createdTime: string | null;
  modifiedTime: string | null;
  trashed: boolean;
  trashedTime: string | null;
  lastModifyingUserName: string;
  lastModifyingUserEmail: string;
  webViewLink: string;
  status: DriveItemStatus;
  lastSeenAt: string;
}

export interface DriveEventRecord {
  id: string;
  idempotencyKey: string;
  fileId: string;
  fileName: string;
  previousName: string | null;
  mimeType: string;
  isFolder: boolean;
  folderPath: string;
  previousFolderPath: string | null;
  eventType: DriveEventType;
  severity: EventSeverity;
  isCriticalScope: boolean;
  criticalReason: CriticalAlertReason | null;
  actorName: string;
  actorEmail: string;
  size: number | null;
  previousSize: number | null;
  webViewLink: string;
  eventTime: string;
  detectedAt: string;
  details: string;
}

export interface UrgentAlertRecord {
  id: string;
  eventId: string;
  idempotencyKey: string;
  fileId: string;
  fileName: string;
  isFolder: boolean;
  folderPath: string;
  reason: CriticalAlertReason;
  eventType: AlertEventType;
  severity: 'CRITICAL';
  status: 'OPEN' | 'ACKNOWLEDGED';
  actorName: string;
  actorEmail: string;
  webViewLink: string;
  eventTime: string;
  createdAt: string;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  acknowledgedByEmail: string | null;
  note: string | null;
  telegramSent: boolean;
  fcmSent: boolean;
}

export interface AppSettingsRecord {
  rootFolderId: string;
  criticalFolderId: string;
  telegramEnabled: boolean;
  telegramChatIds: string[];
  pollingEnabled: boolean;
  updatedAt: string;
  updatedBy: string | null;
}

export interface SyncStatusRecord {
  lastSyncAt: string;
  lastSyncDurationMs: number;
  status: 'OK' | 'ERROR' | 'INITIALIZING';
  errorMessage: string | null;
  totalItems: number;
  totalFolders: number;
  totalFiles: number;
  criticalFolderItems: number;
  protectedFilesCount: number;
  openAlertsCount: number;
  eventsDetectedLastRun: number;
  alertsTriggeredLastRun: number;
  rootFolderName: string;
  criticalFolderName: string;
  isNestedCriticalFolder: boolean;
}

export interface ScannedDriveSnapshot {
  items: Map<string, DriveItemRecord>;
  rootFolderName: string;
  criticalFolderName: string;
  isNestedCriticalFolder: boolean;
  scannedAt: string;
}
