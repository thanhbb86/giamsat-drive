import fs from 'fs';
import { google, drive_v3 } from 'googleapis';
import { FOLDER_MIME_TYPE, HTTP_TIMEOUT_MS } from '../config/constants';
import { DriveItemRecord, ScannedDriveSnapshot } from '../types';

const DRIVE_FILE_FIELDS =
  'id,name,mimeType,parents,size,md5Checksum,version,createdTime,modifiedTime,trashed,trashedTime,lastModifyingUser(displayName,emailAddress),webViewLink';

const MAX_RETRIES = 3;

interface ServiceAccountCredentials {
  client_email: string;
  private_key: string;
  project_id?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withRetry<T>(operation: () => Promise<T>, label: string): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await operation();
    } catch (err: unknown) {
      lastError = err;
      const status =
        typeof err === 'object' && err !== null && 'code' in err
          ? Number((err as { code?: unknown }).code)
          : typeof err === 'object' &&
              err !== null &&
              'response' in err &&
              typeof (err as { response?: { status?: number } }).response?.status === 'number'
            ? (err as { response: { status: number } }).response.status
            : 0;

      const retryable = status === 429 || (status >= 500 && status < 600);
      if (!retryable || attempt === MAX_RETRIES) {
        throw new Error(`Drive API error (${label}): ${err instanceof Error ? err.message : String(err)}`);
      }
      await sleep(attempt * 800);
    }
  }
  throw lastError;
}

function loadServiceAccountCredentials(rawJson?: string): ServiceAccountCredentials {
  const jsonText = rawJson || process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (jsonText && jsonText.trim().length > 0) {
    const parsed = JSON.parse(jsonText) as ServiceAccountCredentials;
    if (!parsed.client_email || !parsed.private_key) {
      throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON thiếu client_email hoặc private_key.');
    }
    return parsed;
  }

  const keyPath = process.env.GOOGLE_SERVICE_ACCOUNT_PATH;
  if (keyPath && fs.existsSync(keyPath)) {
    const fileContent = fs.readFileSync(keyPath, 'utf-8');
    const parsed = JSON.parse(fileContent) as ServiceAccountCredentials;
    if (!parsed.client_email || !parsed.private_key) {
      throw new Error('File GOOGLE_SERVICE_ACCOUNT_PATH thiếu client_email hoặc private_key.');
    }
    return parsed;
  }

  throw new Error(
    'Chưa cấu hình GOOGLE_SERVICE_ACCOUNT_JSON hoặc GOOGLE_SERVICE_ACCOUNT_PATH cho Google Drive Service Account.'
  );
}

export function createDriveClient(rawServiceAccountJson?: string): drive_v3.Drive {
  const credentials = loadServiceAccountCredentials(rawServiceAccountJson);
  const auth = new google.auth.JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: ['https://www.googleapis.com/auth/drive.readonly'],
  });

  return google.drive({
    version: 'v3',
    auth,
    timeout: HTTP_TIMEOUT_MS,
  });
}

function mapRawFile(
  raw: drive_v3.Schema$File,
  folderPath: string,
  flags: {
    isInRootFolder: boolean;
    isInCriticalFolder: boolean;
    isProtectedFile: boolean;
  },
  scannedAt: string
): DriveItemRecord {
  const id = raw.id || '';
  const mimeType = raw.mimeType || 'application/octet-stream';
  const isFolder = mimeType === FOLDER_MIME_TYPE;
  const parents = raw.parents || [];
  const parsedSize = raw.size !== undefined && raw.size !== null ? Number(raw.size) : null;

  return {
    fileId: id,
    name: raw.name || '(Không tên)',
    mimeType,
    isFolder,
    parentId: parents.length > 0 ? parents[0] : null,
    parentIds: parents,
    folderPath,
    isInRootFolder: flags.isInRootFolder,
    isInCriticalFolder: flags.isInCriticalFolder,
    isProtectedFile: flags.isProtectedFile,
    size: Number.isFinite(parsedSize) ? parsedSize : null,
    md5Checksum: raw.md5Checksum || null,
    version: raw.version || null,
    createdTime: raw.createdTime || null,
    modifiedTime: raw.modifiedTime || null,
    trashed: Boolean(raw.trashed),
    trashedTime: raw.trashedTime || null,
    lastModifyingUserName: raw.lastModifyingUser?.displayName || 'Không xác định',
    lastModifyingUserEmail: raw.lastModifyingUser?.emailAddress || '',
    webViewLink:
      raw.webViewLink ||
      (isFolder
        ? `https://drive.google.com/drive/folders/${id}`
        : `https://drive.google.com/file/d/${id}/view`),
    status: raw.trashed ? 'TRASHED' : 'ACTIVE',
    lastSeenAt: scannedAt,
  };
}

export async function getDriveFileMetadata(
  drive: drive_v3.Drive,
  fileId: string
): Promise<drive_v3.Schema$File | null> {
  try {
    const res = await withRetry(
      () =>
        drive.files.get({
          fileId,
          fields: DRIVE_FILE_FIELDS,
          supportsAllDrives: true,
        }),
      `files.get(${fileId})`
    );
    return res.data;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('404') || msg.includes('File not found')) {
      return null;
    }
    throw err;
  }
}

async function listDirectChildren(
  drive: drive_v3.Drive,
  folderId: string
): Promise<drive_v3.Schema$File[]> {
  const results: drive_v3.Schema$File[] = [];
  let pageToken: string | undefined;

  do {
    const res = await withRetry(
      () =>
        drive.files.list({
          q: `'${folderId.replace(/'/g, "\\'")}' in parents`,
          fields: `nextPageToken,files(${DRIVE_FILE_FIELDS})`,
          pageSize: 1000,
          pageToken,
          includeItemsFromAllDrives: true,
          supportsAllDrives: true,
        }),
      `files.list(${folderId})`
    );

    if (res.data.files && res.data.files.length > 0) {
      results.push(...res.data.files);
    }
    pageToken = res.data.nextPageToken || undefined;
  } while (pageToken);

  return results;
}

interface QueueEntry {
  folderId: string;
  pathPrefix: string;
  inRoot: boolean;
  inCritical: boolean;
}

export async function scanMonitoredDriveTree(params: {
  drive: drive_v3.Drive;
  rootFolderId: string;
  criticalFolderId: string;
  protectedFileIds: Set<string>;
}): Promise<ScannedDriveSnapshot> {
  const { drive, rootFolderId, criticalFolderId, protectedFileIds } = params;
  const scannedAt = new Date().toISOString();
  const items = new Map<string, DriveItemRecord>();

  const rootMeta = await getDriveFileMetadata(drive, rootFolderId);
  if (!rootMeta || !rootMeta.id) {
    throw new Error(
      `Không truy cập được thư mục giám sát chính (${rootFolderId}). Hãy kiểm tra đã chia sẻ quyền Viewer cho email Service Account chưa.`
    );
  }
  const rootFolderName = rootMeta.name || rootFolderId;

  const criticalMeta = await getDriveFileMetadata(drive, criticalFolderId);
  const criticalFolderName = criticalMeta?.name || criticalFolderId;

  const visitedFolders = new Set<string>();
  let isNestedCriticalFolder = false;

  const bfsCrawl = async (seed: QueueEntry) => {
    const queue: QueueEntry[] = [seed];
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visitedFolders.has(current.folderId)) {
        // Merge critical flag if folder was reached via both root and critical scans
        const existing = items.get(current.folderId);
        if (existing) {
          existing.isInRootFolder = existing.isInRootFolder || current.inRoot;
          existing.isInCriticalFolder = existing.isInCriticalFolder || current.inCritical;
        }
        continue;
      }
      visitedFolders.add(current.folderId);

      const children = await listDirectChildren(drive, current.folderId);
      for (const child of children) {
        if (!child.id) continue;
        const childIsCriticalRoot = child.id === criticalFolderId;
        if (childIsCriticalRoot && current.inRoot) {
          isNestedCriticalFolder = true;
        }
        const childInRoot = current.inRoot;
        const childInCritical = current.inCritical || childIsCriticalRoot;
        const childPath = `${current.pathPrefix}/${child.name || child.id}`;
        const existing = items.get(child.id);

        if (existing) {
          existing.isInRootFolder = existing.isInRootFolder || childInRoot;
          existing.isInCriticalFolder = existing.isInCriticalFolder || childInCritical;
          if (childInRoot && !existing.folderPath.startsWith(`/${rootFolderName}`)) {
            existing.folderPath = childPath;
          }
        } else {
          items.set(
            child.id,
            mapRawFile(
              child,
              childPath,
              {
                isInRootFolder: childInRoot,
                isInCriticalFolder: childInCritical,
                isProtectedFile: protectedFileIds.has(child.id),
              },
              scannedAt
            )
          );
        }

        if (child.mimeType === FOLDER_MIME_TYPE && !child.trashed) {
          queue.push({
            folderId: child.id,
            pathPrefix: childPath,
            inRoot: childInRoot,
            inCritical: childInCritical,
          });
        }
      }
    }
  };

  // 1. Crawl main root folder recursively
  await bfsCrawl({
    folderId: rootFolderId,
    pathPrefix: `/${rootFolderName}`,
    inRoot: true,
    inCritical: rootFolderId === criticalFolderId,
  });

  // 2. If critical folder was NOT encountered inside root folder, crawl it independently
  if (!isNestedCriticalFolder && criticalFolderId !== rootFolderId && criticalMeta?.id) {
    await bfsCrawl({
      folderId: criticalFolderId,
      pathPrefix: `/${criticalFolderName}`,
      inRoot: false,
      inCritical: true,
    });
  } else if (isNestedCriticalFolder) {
    // Ensure every descendant of criticalFolderId has isInCriticalFolder = true
    const criticalItem = items.get(criticalFolderId);
    if (criticalItem) {
      criticalItem.isInCriticalFolder = true;
    }
  }

  // 3. Explicitly verify any enabled Protected File ID not found during tree crawl
  //    (handles standalone files outside the 2 folders, or trashed/moved files)
  for (const protectedId of protectedFileIds) {
    if (items.has(protectedId)) {
      const existing = items.get(protectedId)!;
      existing.isProtectedFile = true;
      continue;
    }
    try {
      const raw = await getDriveFileMetadata(drive, protectedId);
      if (raw && raw.id) {
        items.set(
          raw.id,
          mapRawFile(
            raw,
            `/[Protected]/${raw.name || raw.id}`,
            {
              isInRootFolder: false,
              isInCriticalFolder: false,
              isProtectedFile: true,
            },
            scannedAt
          )
        );
      }
    } catch {
      // File may be permanently deleted or unshared; omitting it lets diffEngine emit DELETED alert
    }
  }

  return {
    items,
    rootFolderName,
    criticalFolderName,
    isNestedCriticalFolder,
    scannedAt,
  };
}
