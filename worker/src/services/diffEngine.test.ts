import { describe, it, expect } from 'vitest';
import { computeDriveDiff } from './diffEngine';
import { DriveItemRecord } from '../types';

function makeItem(overrides: Partial<DriveItemRecord> = {}): DriveItemRecord {
  return {
    fileId: 'file-1',
    name: 'BaoCao.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    isFolder: false,
    parentId: 'root-folder',
    parentIds: ['root-folder'],
    folderPath: '/Root/BaoCao.xlsx',
    isInRootFolder: true,
    isInCriticalFolder: false,
    isProtectedFile: false,
    size: 1024,
    md5Checksum: 'abc123',
    version: '1',
    createdTime: '2026-12-18T00:00:00.000Z',
    modifiedTime: '2026-12-18T00:00:00.000Z',
    trashed: false,
    trashedTime: null,
    lastModifyingUserName: 'Nguyen Van A',
    lastModifyingUserEmail: 'a@example.com',
    webViewLink: 'https://drive.google.com/file/d/file-1/view',
    status: 'ACTIVE',
    lastSeenAt: '2026-12-18T00:00:00.000Z',
    ...overrides,
  };
}

describe('computeDriveDiff', () => {
  it('stores baseline items without emitting events on initial sync', () => {
    const curr = new Map<string, DriveItemRecord>([
      ['file-1', makeItem()],
      ['file-2', makeItem({ fileId: 'file-2', name: 'HopDong.pdf', isInCriticalFolder: true })],
    ]);

    const res = computeDriveDiff({
      previousItems: new Map(),
      currentItems: curr,
      protectedFileIds: new Set(['file-1']),
      detectedAt: '2026-12-18T01:00:00.000Z',
      isInitialBaseline: true,
    });

    expect(res.itemsToUpsert).toHaveLength(2);
    expect(res.events).toHaveLength(0);
    expect(res.urgentAlerts).toHaveLength(0);
    expect(res.itemsToUpsert.find((x) => x.fileId === 'file-1')?.isProtectedFile).toBe(true);
  });

  it('detects CREATED for new files and folders', () => {
    const prev = new Map<string, DriveItemRecord>([['file-1', makeItem()]]);
    const curr = new Map<string, DriveItemRecord>([
      ['file-1', makeItem()],
      ['file-new', makeItem({ fileId: 'file-new', name: 'Moi.docx' })],
    ]);

    const res = computeDriveDiff({
      previousItems: prev,
      currentItems: curr,
      protectedFileIds: new Set(),
      detectedAt: '2026-12-18T01:05:00.000Z',
      isInitialBaseline: false,
    });

    expect(res.events).toHaveLength(1);
    expect(res.events[0].eventType).toBe('CREATED');
    expect(res.events[0].fileId).toBe('file-new');
    expect(res.urgentAlerts).toHaveLength(0);
  });

  it('detects MODIFIED for binary files via md5Checksum and Google Docs via modifiedTime/version', () => {
    const prevBinary = makeItem({ fileId: 'bin-1', md5Checksum: 'aaa', version: '2' });
    const currBinary = makeItem({
      fileId: 'bin-1',
      md5Checksum: 'bbb',
      size: 2048,
      version: '3',
      modifiedTime: '2026-12-18T01:10:00.000Z',
    });

    const prevGdoc = makeItem({
      fileId: 'gdoc-1',
      name: 'KeHoach',
      mimeType: 'application/vnd.google-apps.document',
      md5Checksum: null,
      size: null,
      version: '10',
      modifiedTime: '2026-12-18T00:00:00.000Z',
    });
    const currGdoc = makeItem({
      fileId: 'gdoc-1',
      name: 'KeHoach',
      mimeType: 'application/vnd.google-apps.document',
      md5Checksum: null,
      size: null,
      version: '11',
      modifiedTime: '2026-12-18T01:12:00.000Z',
    });

    const res = computeDriveDiff({
      previousItems: new Map([
        ['bin-1', prevBinary],
        ['gdoc-1', prevGdoc],
      ]),
      currentItems: new Map([
        ['bin-1', currBinary],
        ['gdoc-1', currGdoc],
      ]),
      protectedFileIds: new Set(),
      detectedAt: '2026-12-18T01:15:00.000Z',
      isInitialBaseline: false,
    });

    expect(res.events).toHaveLength(2);
    expect(res.events.every((e) => e.eventType === 'MODIFIED')).toBe(true);
  });

  it('triggers CRITICAL urgent alert when file inside critical folder is trashed', () => {
    const prev = new Map<string, DriveItemRecord>([
      [
        'crit-1',
        makeItem({
          fileId: 'crit-1',
          name: 'TaiLieuMat.pdf',
          isInCriticalFolder: true,
          folderPath: '/Critical/TaiLieuMat.pdf',
        }),
      ],
    ]);
    const curr = new Map<string, DriveItemRecord>([
      [
        'crit-1',
        makeItem({
          fileId: 'crit-1',
          name: 'TaiLieuMat.pdf',
          isInCriticalFolder: true,
          folderPath: '/Critical/TaiLieuMat.pdf',
          trashed: true,
          trashedTime: '2026-12-18T02:00:00.000Z',
        }),
      ],
    ]);

    const res = computeDriveDiff({
      previousItems: prev,
      currentItems: curr,
      protectedFileIds: new Set(),
      detectedAt: '2026-12-18T02:01:00.000Z',
      isInitialBaseline: false,
    });

    expect(res.events).toHaveLength(1);
    expect(res.events[0].eventType).toBe('TRASHED');
    expect(res.events[0].severity).toBe('CRITICAL');
    expect(res.urgentAlerts).toHaveLength(1);
    expect(res.urgentAlerts[0].reason).toBe('CRITICAL_FOLDER_DELETED');
    expect(res.urgentAlerts[0].eventType).toBe('TRASHED');
  });

  it('triggers CRITICAL urgent alert when a protected File ID is permanently deleted', () => {
    const prev = new Map<string, DriveItemRecord>([
      [
        'prot-1',
        makeItem({
          fileId: 'prot-1',
          name: 'SoCai2026.xlsx',
          isInCriticalFolder: false,
          isProtectedFile: true,
        }),
      ],
    ]);

    const res = computeDriveDiff({
      previousItems: prev,
      currentItems: new Map(),
      protectedFileIds: new Set(['prot-1']),
      detectedAt: '2026-12-18T02:05:00.000Z',
      isInitialBaseline: false,
    });

    expect(res.events).toHaveLength(1);
    expect(res.events[0].eventType).toBe('DELETED');
    expect(res.events[0].severity).toBe('CRITICAL');
    expect(res.urgentAlerts).toHaveLength(1);
    expect(res.urgentAlerts[0].reason).toBe('PROTECTED_FILE_DELETED');
    expect(res.urgentAlerts[0].eventType).toBe('DELETED');
    expect(res.itemsToUpsert[0].status).toBe('DELETED');
  });

  it('triggers CRITICAL urgent alert when a file is moved OUT of the critical folder', () => {
    const prev = new Map<string, DriveItemRecord>([
      [
        'crit-move',
        makeItem({
          fileId: 'crit-move',
          parentId: 'critical-folder',
          folderPath: '/Root/Critical/Secret.docx',
          isInCriticalFolder: true,
        }),
      ],
    ]);
    const curr = new Map<string, DriveItemRecord>([
      [
        'crit-move',
        makeItem({
          fileId: 'crit-move',
          parentId: 'root-folder',
          folderPath: '/Root/Secret.docx',
          isInCriticalFolder: false,
          modifiedTime: '2026-12-18T02:10:00.000Z',
        }),
      ],
    ]);

    const res = computeDriveDiff({
      previousItems: prev,
      currentItems: curr,
      protectedFileIds: new Set(),
      detectedAt: '2026-12-18T02:11:00.000Z',
      isInitialBaseline: false,
    });

    expect(res.events.some((e) => e.eventType === 'MOVED' && e.severity === 'CRITICAL')).toBe(true);
    expect(res.urgentAlerts).toHaveLength(1);
    expect(res.urgentAlerts[0].eventType).toBe('MOVED_OUT');
    expect(res.urgentAlerts[0].reason).toBe('CRITICAL_FOLDER_DELETED');
  });

  it('deduplicates critical alert when file is BOTH inside critical folder AND in protected list', () => {
    const prev = new Map<string, DriveItemRecord>([
      [
        'dual-1',
        makeItem({
          fileId: 'dual-1',
          isInCriticalFolder: true,
          isProtectedFile: true,
        }),
      ],
    ]);

    const res = computeDriveDiff({
      previousItems: prev,
      currentItems: new Map(),
      protectedFileIds: new Set(['dual-1']),
      detectedAt: '2026-12-18T03:00:00.000Z',
      isInitialBaseline: false,
    });

    expect(res.urgentAlerts).toHaveLength(1);
    expect(res.urgentAlerts[0].reason).toBe('CRITICAL_FOLDER_DELETED');
  });

  it('classifies pure rename as RENAMED without spurious MODIFIED', () => {
    const prev = new Map<string, DriveItemRecord>([
      ['ren-1', makeItem({ fileId: 'ren-1', name: 'Old.pdf', md5Checksum: 'same-hash' })],
    ]);
    const curr = new Map<string, DriveItemRecord>([
      [
        'ren-1',
        makeItem({
          fileId: 'ren-1',
          name: 'New.pdf',
          folderPath: '/Root/New.pdf',
          md5Checksum: 'same-hash',
          modifiedTime: '2026-12-18T04:00:00.000Z',
          version: '2',
        }),
      ],
    ]);

    const res = computeDriveDiff({
      previousItems: prev,
      currentItems: curr,
      protectedFileIds: new Set(),
      detectedAt: '2026-12-18T04:01:00.000Z',
      isInitialBaseline: false,
    });

    expect(res.events).toHaveLength(1);
    expect(res.events[0].eventType).toBe('RENAMED');
    expect(res.events[0].previousName).toBe('Old.pdf');
    expect(res.events[0].fileName).toBe('New.pdf');
  });
});
