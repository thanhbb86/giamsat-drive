import crypto from 'crypto';
import {
  AlertEventType,
  CriticalAlertReason,
  DriveEventRecord,
  DriveEventType,
  DriveItemRecord,
  EventSeverity,
  UrgentAlertRecord,
} from '../types';

export interface DiffInput {
  previousItems: Map<string, DriveItemRecord>;
  currentItems: Map<string, DriveItemRecord>;
  protectedFileIds: Set<string>;
  detectedAt: string;
  isInitialBaseline: boolean;
}

export interface DiffResult {
  itemsToUpsert: DriveItemRecord[];
  events: DriveEventRecord[];
  urgentAlerts: UrgentAlertRecord[];
}

function hashId(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 28);
}

function buildIdempotencyKey(
  fileId: string,
  eventType: string,
  marker: string
): string {
  return `${fileId}:${eventType}:${marker}`;
}

function resolveCriticalReason(
  isInCriticalFolder: boolean,
  isProtected: boolean
): CriticalAlertReason | null {
  if (isInCriticalFolder) {
    return 'CRITICAL_FOLDER_DELETED';
  }
  if (isProtected) {
    return 'PROTECTED_FILE_DELETED';
  }
  return null;
}

function createEvent(params: {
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
  marker: string;
}): DriveEventRecord {
  const idempotencyKey = buildIdempotencyKey(
    params.fileId,
    params.eventType,
    params.marker
  );
  return {
    id: hashId(idempotencyKey),
    idempotencyKey,
    fileId: params.fileId,
    fileName: params.fileName,
    previousName: params.previousName,
    mimeType: params.mimeType,
    isFolder: params.isFolder,
    folderPath: params.folderPath,
    previousFolderPath: params.previousFolderPath,
    eventType: params.eventType,
    severity: params.severity,
    isCriticalScope: params.isCriticalScope,
    criticalReason: params.criticalReason,
    actorName: params.actorName || 'Không xác định',
    actorEmail: params.actorEmail || '',
    size: params.size,
    previousSize: params.previousSize,
    webViewLink: params.webViewLink,
    eventTime: params.eventTime,
    detectedAt: params.detectedAt,
    details: params.details,
  };
}

function createUrgentAlert(params: {
  event: DriveEventRecord;
  reason: CriticalAlertReason;
  alertEventType: AlertEventType;
  detectedAt: string;
}): UrgentAlertRecord {
  const idempotencyKey = buildIdempotencyKey(
    params.event.fileId,
    `ALERT_${params.alertEventType}`,
    params.event.eventTime || params.detectedAt
  );
  return {
    id: hashId(idempotencyKey),
    eventId: params.event.id,
    idempotencyKey,
    fileId: params.event.fileId,
    fileName: params.event.fileName,
    isFolder: params.event.isFolder,
    folderPath: params.event.folderPath,
    reason: params.reason,
    eventType: params.alertEventType,
    severity: 'CRITICAL',
    status: 'OPEN',
    actorName: params.event.actorName,
    actorEmail: params.event.actorEmail,
    webViewLink: params.event.webViewLink,
    eventTime: params.event.eventTime,
    createdAt: params.detectedAt,
    acknowledgedAt: null,
    acknowledgedBy: null,
    acknowledgedByEmail: null,
    note: null,
    telegramSent: false,
    fcmSent: false,
  };
}

function hasContentChanged(prev: DriveItemRecord, curr: DriveItemRecord): boolean {
  if (curr.isFolder) {
    return false;
  }
  if (prev.md5Checksum && curr.md5Checksum) {
    return prev.md5Checksum !== curr.md5Checksum;
  }
  if (prev.size !== null && curr.size !== null && prev.size !== curr.size) {
    return true;
  }
  // Google Docs/Sheets/Slides do not expose md5Checksum; rely on version or modifiedTime
  // when neither name nor direct parent changed.
  const metadataUnchanged = prev.name === curr.name && prev.parentId === curr.parentId;
  if (metadataUnchanged) {
    if (prev.version && curr.version && prev.version !== curr.version) {
      return true;
    }
    if (prev.modifiedTime && curr.modifiedTime && prev.modifiedTime !== curr.modifiedTime) {
      return true;
    }
  }
  return false;
}

export function computeDriveDiff(input: DiffInput): DiffResult {
  const { previousItems, currentItems, protectedFileIds, detectedAt, isInitialBaseline } = input;

  const itemsToUpsert: DriveItemRecord[] = [];
  const events: DriveEventRecord[] = [];
  const urgentAlerts: UrgentAlertRecord[] = [];
  const seenAlertKeys = new Set<string>();

  const pushAlert = (alert: UrgentAlertRecord) => {
    if (!seenAlertKeys.has(alert.idempotencyKey)) {
      seenAlertKeys.add(alert.idempotencyKey);
      urgentAlerts.push(alert);
    }
  };

  // Baseline mode: persist initial snapshot without firing historical events.
  if (isInitialBaseline) {
    for (const item of currentItems.values()) {
      itemsToUpsert.push({
        ...item,
        isProtectedFile: protectedFileIds.has(item.fileId),
        status: item.trashed ? 'TRASHED' : 'ACTIVE',
        lastSeenAt: detectedAt,
      });
    }
    return { itemsToUpsert, events, urgentAlerts };
  }

  // 1. Inspect every item present in the current crawl
  for (const [fileId, rawCurr] of currentItems.entries()) {
    const isProtected = protectedFileIds.has(fileId);
    const curr: DriveItemRecord = {
      ...rawCurr,
      isProtectedFile: isProtected,
      status: rawCurr.trashed ? 'TRASHED' : 'ACTIVE',
      lastSeenAt: detectedAt,
    };

    const prev = previousItems.get(fileId);
    const isCriticalScope = curr.isInCriticalFolder || isProtected || Boolean(prev?.isInCriticalFolder);

    if (!prev) {
      itemsToUpsert.push(curr);
      if (!curr.trashed) {
        const eventTime = curr.createdTime || curr.modifiedTime || detectedAt;
        events.push(
          createEvent({
            fileId,
            fileName: curr.name,
            previousName: null,
            mimeType: curr.mimeType,
            isFolder: curr.isFolder,
            folderPath: curr.folderPath,
            previousFolderPath: null,
            eventType: 'CREATED',
            severity: 'INFO',
            isCriticalScope,
            criticalReason: null,
            actorName: curr.lastModifyingUserName,
            actorEmail: curr.lastModifyingUserEmail,
            size: curr.size,
            previousSize: null,
            webViewLink: curr.webViewLink,
            eventTime,
            detectedAt,
            details: curr.isFolder
              ? `Thêm thư mục mới "${curr.name}" tại ${curr.folderPath}`
              : `Thêm tệp mới "${curr.name}" tại ${curr.folderPath}`,
            marker: eventTime,
          })
        );
      } else if (isProtected || curr.isInCriticalFolder) {
        // Newly tracked protected file discovered already in Trash
        const reason = resolveCriticalReason(curr.isInCriticalFolder, isProtected);
        const eventTime = curr.trashedTime || curr.modifiedTime || detectedAt;
        const ev = createEvent({
          fileId,
          fileName: curr.name,
          previousName: null,
          mimeType: curr.mimeType,
          isFolder: curr.isFolder,
          folderPath: curr.folderPath,
          previousFolderPath: null,
          eventType: 'TRASHED',
          severity: 'CRITICAL',
          isCriticalScope: true,
          criticalReason: reason,
          actorName: curr.lastModifyingUserName,
          actorEmail: curr.lastModifyingUserEmail,
          size: curr.size,
          previousSize: null,
          webViewLink: curr.webViewLink,
          eventTime,
          detectedAt,
          details: `Phát hiện mục bảo vệ "${curr.name}" đang nằm trong Thùng rác`,
          marker: eventTime,
        });
        events.push(ev);
        if (reason) {
          pushAlert(
            createUrgentAlert({
              event: ev,
              reason,
              alertEventType: 'TRASHED',
              detectedAt,
            })
          );
        }
      }
      continue;
    }

    // Item existed before — determine state transitions
    let snapshotDirty =
      prev.status !== curr.status ||
      prev.name !== curr.name ||
      prev.folderPath !== curr.folderPath ||
      prev.parentId !== curr.parentId ||
      prev.modifiedTime !== curr.modifiedTime ||
      prev.md5Checksum !== curr.md5Checksum ||
      prev.version !== curr.version ||
      prev.size !== curr.size ||
      prev.isInCriticalFolder !== curr.isInCriticalFolder ||
      prev.isInRootFolder !== curr.isInRootFolder ||
      prev.isProtectedFile !== curr.isProtectedFile;

    // Case A: ACTIVE -> TRASHED
    if (prev.status === 'ACTIVE' && curr.trashed) {
      const reason = resolveCriticalReason(
        prev.isInCriticalFolder || curr.isInCriticalFolder,
        isProtected
      );
      const eventTime = curr.trashedTime || curr.modifiedTime || detectedAt;
      const ev = createEvent({
        fileId,
        fileName: curr.name,
        previousName: prev.name !== curr.name ? prev.name : null,
        mimeType: curr.mimeType,
        isFolder: curr.isFolder,
        folderPath: prev.folderPath || curr.folderPath,
        previousFolderPath: null,
        eventType: 'TRASHED',
        severity: reason ? 'CRITICAL' : 'WARNING',
        isCriticalScope,
        criticalReason: reason,
        actorName: curr.lastModifyingUserName,
        actorEmail: curr.lastModifyingUserEmail,
        size: curr.size,
        previousSize: prev.size,
        webViewLink: curr.webViewLink,
        eventTime,
        detectedAt,
        details: reason
          ? `KHẨN: "${curr.name}" đã bị chuyển vào Thùng rác`
          : `"${curr.name}" đã bị chuyển vào Thùng rác`,
        marker: eventTime,
      });
      events.push(ev);
      if (reason) {
        pushAlert(
          createUrgentAlert({
            event: ev,
            reason,
            alertEventType: 'TRASHED',
            detectedAt,
          })
        );
      }
      snapshotDirty = true;
    }
    // Case B: TRASHED/DELETED -> ACTIVE (Restored)
    else if (prev.status !== 'ACTIVE' && !curr.trashed) {
      const eventTime = curr.modifiedTime || detectedAt;
      events.push(
        createEvent({
          fileId,
          fileName: curr.name,
          previousName: null,
          mimeType: curr.mimeType,
          isFolder: curr.isFolder,
          folderPath: curr.folderPath,
          previousFolderPath: null,
          eventType: 'RESTORED',
          severity: 'INFO',
          isCriticalScope,
          criticalReason: null,
          actorName: curr.lastModifyingUserName,
          actorEmail: curr.lastModifyingUserEmail,
          size: curr.size,
          previousSize: prev.size,
          webViewLink: curr.webViewLink,
          eventTime,
          detectedAt,
          details: `Đã khôi phục "${curr.name}" về ${curr.folderPath}`,
          marker: eventTime,
        })
      );
      snapshotDirty = true;
    }
    // Case C: ACTIVE -> ACTIVE (Check rename, move, content edit)
    else if (prev.status === 'ACTIVE' && !curr.trashed) {
      const eventTime = curr.modifiedTime || detectedAt;

      if (prev.name !== curr.name) {
        events.push(
          createEvent({
            fileId,
            fileName: curr.name,
            previousName: prev.name,
            mimeType: curr.mimeType,
            isFolder: curr.isFolder,
            folderPath: curr.folderPath,
            previousFolderPath: prev.folderPath,
            eventType: 'RENAMED',
            severity: 'INFO',
            isCriticalScope,
            criticalReason: null,
            actorName: curr.lastModifyingUserName,
            actorEmail: curr.lastModifyingUserEmail,
            size: curr.size,
            previousSize: prev.size,
            webViewLink: curr.webViewLink,
            eventTime,
            detectedAt,
            details: `Đổi tên từ "${prev.name}" thành "${curr.name}"`,
            marker: `${eventTime}:${curr.name}`,
          })
        );
      }

      if (prev.parentId !== curr.parentId) {
        const movedOutOfCritical = prev.isInCriticalFolder && !curr.isInCriticalFolder;
        const reason: CriticalAlertReason | null = movedOutOfCritical
          ? 'CRITICAL_FOLDER_DELETED'
          : null;
        const ev = createEvent({
          fileId,
          fileName: curr.name,
          previousName: null,
          mimeType: curr.mimeType,
          isFolder: curr.isFolder,
          folderPath: curr.folderPath,
          previousFolderPath: prev.folderPath,
          eventType: 'MOVED',
          severity: movedOutOfCritical ? 'CRITICAL' : 'INFO',
          isCriticalScope,
          criticalReason: reason,
          actorName: curr.lastModifyingUserName,
          actorEmail: curr.lastModifyingUserEmail,
          size: curr.size,
          previousSize: prev.size,
          webViewLink: curr.webViewLink,
          eventTime,
          detectedAt,
          details: movedOutOfCritical
            ? `KHẨN: "${curr.name}" đã bị di chuyển ra khỏi thư mục bảo vệ (${prev.folderPath} -> ${curr.folderPath})`
            : `Di chuyển "${curr.name}" từ ${prev.folderPath} đến ${curr.folderPath}`,
          marker: `${eventTime}:${curr.parentId || 'root'}`,
        });
        events.push(ev);
        if (movedOutOfCritical && reason) {
          pushAlert(
            createUrgentAlert({
              event: ev,
              reason,
              alertEventType: 'MOVED_OUT',
              detectedAt,
            })
          );
        }
      }

      if (hasContentChanged(prev, curr)) {
        events.push(
          createEvent({
            fileId,
            fileName: curr.name,
            previousName: null,
            mimeType: curr.mimeType,
            isFolder: curr.isFolder,
            folderPath: curr.folderPath,
            previousFolderPath: null,
            eventType: 'MODIFIED',
            severity: 'INFO',
            isCriticalScope,
            criticalReason: null,
            actorName: curr.lastModifyingUserName,
            actorEmail: curr.lastModifyingUserEmail,
            size: curr.size,
            previousSize: prev.size,
            webViewLink: curr.webViewLink,
            eventTime,
            detectedAt,
            details: `Thay đổi nội dung tệp "${curr.name}"`,
            marker: `${curr.version || ''}:${curr.md5Checksum || ''}:${eventTime}`,
          })
        );
      }
    }

    if (snapshotDirty) {
      itemsToUpsert.push(curr);
    }
  }

  // 2. Inspect items present previously that disappeared from current crawl (permanently deleted or moved out of shared scope)
  for (const [fileId, prev] of previousItems.entries()) {
    if (currentItems.has(fileId)) {
      continue;
    }
    if (prev.status === 'DELETED') {
      continue;
    }

    const isProtected = protectedFileIds.has(fileId);
    const reason = resolveCriticalReason(prev.isInCriticalFolder, isProtected);
    const isCriticalScope = Boolean(reason);

    const deletedRecord: DriveItemRecord = {
      ...prev,
      isProtectedFile: isProtected,
      trashed: true,
      status: 'DELETED',
      lastSeenAt: detectedAt,
    };
    itemsToUpsert.push(deletedRecord);

    const wasTrashed = prev.status === 'TRASHED';
    const ev = createEvent({
      fileId,
      fileName: prev.name,
      previousName: null,
      mimeType: prev.mimeType,
      isFolder: prev.isFolder,
      folderPath: prev.folderPath,
      previousFolderPath: null,
      eventType: 'DELETED',
      severity: reason ? 'CRITICAL' : 'WARNING',
      isCriticalScope,
      criticalReason: reason,
      actorName: prev.lastModifyingUserName || 'Không xác định',
      actorEmail: prev.lastModifyingUserEmail || '',
      size: prev.size,
      previousSize: prev.size,
      webViewLink: prev.webViewLink,
      eventTime: detectedAt,
      detectedAt,
      details: reason
        ? wasTrashed
          ? `KHẨN: "${prev.name}" đã bị xóa vĩnh viễn khỏi Thùng rác`
          : `KHẨN: "${prev.name}" đã bị xóa vĩnh viễn hoặc gỡ khỏi phạm vi chia sẻ`
        : wasTrashed
          ? `"${prev.name}" đã bị xóa vĩnh viễn khỏi Thùng rác`
          : `"${prev.name}" đã bị xóa khỏi thư mục giám sát`,
      marker: wasTrashed ? 'PURGED_FROM_TRASH' : 'DELETED_FROM_ACTIVE',
    });
    events.push(ev);

    if (reason) {
      pushAlert(
        createUrgentAlert({
          event: ev,
          reason,
          alertEventType: 'DELETED',
          detectedAt,
        })
      );
    }
  }

  return {
    itemsToUpsert,
    events,
    urgentAlerts,
  };
}
