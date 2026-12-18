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

export interface DemoSnapshot {
  syncStatus: SyncStatusRecord;
  settings: AppSettingsRecord;
  events: DriveEventRecord[];
  alerts: UrgentAlertRecord[];
  items: DriveItemRecord[];
  protectedFiles: ProtectedFileRecord[];
}

type Listener = () => void;

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3_600_000).toISOString();
}

function minsAgo(m: number): string {
  return new Date(Date.now() - m * 60_000).toISOString();
}

function createInitialDemoState(): DemoSnapshot {
  const nowIso = new Date().toISOString();

  const items: DriveItemRecord[] = [
    {
      fileId: 'demo-folder-hd',
      name: 'HopDong_2026',
      mimeType: 'application/vnd.google-apps.folder',
      isFolder: true,
      parentId: DEFAULT_ROOT_FOLDER_ID,
      parentIds: [DEFAULT_ROOT_FOLDER_ID],
      folderPath: '/ThuMuc_GiamSat_Chinh/HopDong_2026',
      isInRootFolder: true,
      isInCriticalFolder: false,
      isProtectedFile: false,
      size: null,
      md5Checksum: null,
      version: '1',
      createdTime: hoursAgo(96),
      modifiedTime: hoursAgo(2),
      trashed: false,
      trashedTime: null,
      lastModifyingUserName: 'Trần Minh Tuấn',
      lastModifyingUserEmail: 'tuan.tm@congty.vn',
      webViewLink: `https://drive.google.com/drive/u/0/folders/${DEFAULT_ROOT_FOLDER_ID}`,
      status: 'ACTIVE',
      lastSeenAt: nowIso,
    },
    {
      fileId: 'demo-file-bctc',
      name: 'BaoCao_TaiChinh_Q4_2026.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      isFolder: false,
      parentId: DEFAULT_CRITICAL_FOLDER_ID,
      parentIds: [DEFAULT_CRITICAL_FOLDER_ID],
      folderPath: '/ThuMuc_BaoVe_Khan/BaoCao_TaiChinh_Q4_2026.xlsx',
      isInRootFolder: true,
      isInCriticalFolder: true,
      isProtectedFile: true,
      size: 2_480_128,
      md5Checksum: '9a8b7c6d5e4f',
      version: '14',
      createdTime: hoursAgo(120),
      modifiedTime: minsAgo(18),
      trashed: false,
      trashedTime: null,
      lastModifyingUserName: 'Nguyễn Thị Hương',
      lastModifyingUserEmail: 'huong.nt@congty.vn',
      webViewLink: `https://drive.google.com/drive/u/0/folders/${DEFAULT_CRITICAL_FOLDER_ID}`,
      status: 'ACTIVE',
      lastSeenAt: nowIso,
    },
    {
      fileId: 'demo-file-hdld',
      name: 'DanhSach_NhanSu_Mat.pdf',
      mimeType: 'application/pdf',
      isFolder: false,
      parentId: DEFAULT_CRITICAL_FOLDER_ID,
      parentIds: [DEFAULT_CRITICAL_FOLDER_ID],
      folderPath: '/ThuMuc_BaoVe_Khan/DanhSach_NhanSu_Mat.pdf',
      isInRootFolder: true,
      isInCriticalFolder: true,
      isProtectedFile: false,
      size: 1_125_400,
      md5Checksum: '11223344aabb',
      version: '4',
      createdTime: hoursAgo(72),
      modifiedTime: hoursAgo(5),
      trashed: false,
      trashedTime: null,
      lastModifyingUserName: 'Lê Hoàng Nam',
      lastModifyingUserEmail: 'nam.lh@congty.vn',
      webViewLink: `https://drive.google.com/drive/u/0/folders/${DEFAULT_CRITICAL_FOLDER_ID}`,
      status: 'ACTIVE',
      lastSeenAt: nowIso,
    },
    {
      fileId: 'demo-file-kehoach',
      name: 'KeHoach_VanHanh_2027.docx',
      mimeType: 'application/vnd.google-apps.document',
      isFolder: false,
      parentId: 'demo-folder-hd',
      parentIds: ['demo-folder-hd'],
      folderPath: '/ThuMuc_GiamSat_Chinh/HopDong_2026/KeHoach_VanHanh_2027.docx',
      isInRootFolder: true,
      isInCriticalFolder: false,
      isProtectedFile: true,
      size: 486_200,
      md5Checksum: null,
      version: '22',
      createdTime: hoursAgo(48),
      modifiedTime: minsAgo(45),
      trashed: false,
      trashedTime: null,
      lastModifyingUserName: 'Phạm Quốc Bảo',
      lastModifyingUserEmail: 'bao.pq@congty.vn',
      webViewLink: `https://drive.google.com/drive/u/0/folders/${DEFAULT_ROOT_FOLDER_ID}`,
      status: 'ACTIVE',
      lastSeenAt: nowIso,
    },
    {
      fileId: 'demo-file-old-trash',
      name: 'PhuLuc_HopDong_Cu.pdf',
      mimeType: 'application/pdf',
      isFolder: false,
      parentId: DEFAULT_CRITICAL_FOLDER_ID,
      parentIds: [DEFAULT_CRITICAL_FOLDER_ID],
      folderPath: '/ThuMuc_BaoVe_Khan/PhuLuc_HopDong_Cu.pdf',
      isInRootFolder: true,
      isInCriticalFolder: true,
      isProtectedFile: false,
      size: 842_000,
      md5Checksum: 'deadbeef01',
      version: '3',
      createdTime: hoursAgo(140),
      modifiedTime: minsAgo(9),
      trashed: true,
      trashedTime: minsAgo(9),
      lastModifyingUserName: 'Vũ Đức Anh',
      lastModifyingUserEmail: 'anh.vd@congty.vn',
      webViewLink: `https://drive.google.com/drive/u/0/folders/${DEFAULT_CRITICAL_FOLDER_ID}`,
      status: 'TRASHED',
      lastSeenAt: nowIso,
    },
  ];

  const events: DriveEventRecord[] = [
    {
      id: 'demo-ev-1',
      idempotencyKey: 'demo:1',
      fileId: 'demo-file-old-trash',
      fileName: 'PhuLuc_HopDong_Cu.pdf',
      previousName: null,
      mimeType: 'application/pdf',
      isFolder: false,
      folderPath: '/ThuMuc_BaoVe_Khan/PhuLuc_HopDong_Cu.pdf',
      previousFolderPath: null,
      eventType: 'TRASHED',
      severity: 'CRITICAL',
      isCriticalScope: true,
      criticalReason: 'CRITICAL_FOLDER_DELETED',
      actorName: 'Vũ Đức Anh',
      actorEmail: 'anh.vd@congty.vn',
      size: 842_000,
      previousSize: 842_000,
      webViewLink: `https://drive.google.com/drive/u/0/folders/${DEFAULT_CRITICAL_FOLDER_ID}`,
      eventTime: minsAgo(9),
      detectedAt: minsAgo(8),
      details: 'KHẨN: "PhuLuc_HopDong_Cu.pdf" đã bị chuyển vào Thùng rác (dữ liệu mô phỏng Demo)',
    },
    {
      id: 'demo-ev-2',
      idempotencyKey: 'demo:2',
      fileId: 'demo-file-bctc',
      fileName: 'BaoCao_TaiChinh_Q4_2026.xlsx',
      previousName: null,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      isFolder: false,
      folderPath: '/ThuMuc_BaoVe_Khan/BaoCao_TaiChinh_Q4_2026.xlsx',
      previousFolderPath: null,
      eventType: 'MODIFIED',
      severity: 'INFO',
      isCriticalScope: true,
      criticalReason: null,
      actorName: 'Nguyễn Thị Hương',
      actorEmail: 'huong.nt@congty.vn',
      size: 2_480_128,
      previousSize: 2_390_000,
      webViewLink: `https://drive.google.com/drive/u/0/folders/${DEFAULT_CRITICAL_FOLDER_ID}`,
      eventTime: minsAgo(18),
      detectedAt: minsAgo(17),
      details: 'Thay đổi nội dung tệp "BaoCao_TaiChinh_Q4_2026.xlsx"',
    },
    {
      id: 'demo-ev-3',
      idempotencyKey: 'demo:3',
      fileId: 'demo-file-kehoach',
      fileName: 'KeHoach_VanHanh_2027.docx',
      previousName: 'KeHoach_Nhap_2027.docx',
      mimeType: 'application/vnd.google-apps.document',
      isFolder: false,
      folderPath: '/ThuMuc_GiamSat_Chinh/HopDong_2026/KeHoach_VanHanh_2027.docx',
      previousFolderPath: '/ThuMuc_GiamSat_Chinh/HopDong_2026/KeHoach_Nhap_2027.docx',
      eventType: 'RENAMED',
      severity: 'INFO',
      isCriticalScope: true,
      criticalReason: null,
      actorName: 'Phạm Quốc Bảo',
      actorEmail: 'bao.pq@congty.vn',
      size: 486_200,
      previousSize: 486_200,
      webViewLink: `https://drive.google.com/drive/u/0/folders/${DEFAULT_ROOT_FOLDER_ID}`,
      eventTime: minsAgo(45),
      detectedAt: minsAgo(44),
      details: 'Đổi tên từ "KeHoach_Nhap_2027.docx" thành "KeHoach_VanHanh_2027.docx"',
    },
    {
      id: 'demo-ev-4',
      idempotencyKey: 'demo:4',
      fileId: 'demo-file-hdld',
      fileName: 'DanhSach_NhanSu_Mat.pdf',
      previousName: null,
      mimeType: 'application/pdf',
      isFolder: false,
      folderPath: '/ThuMuc_BaoVe_Khan/DanhSach_NhanSu_Mat.pdf',
      previousFolderPath: null,
      eventType: 'CREATED',
      severity: 'INFO',
      isCriticalScope: true,
      criticalReason: null,
      actorName: 'Lê Hoàng Nam',
      actorEmail: 'nam.lh@congty.vn',
      size: 1_125_400,
      previousSize: null,
      webViewLink: `https://drive.google.com/drive/u/0/folders/${DEFAULT_CRITICAL_FOLDER_ID}`,
      eventTime: hoursAgo(26),
      detectedAt: hoursAgo(26),
      details: 'Thêm tệp mới "DanhSach_NhanSu_Mat.pdf" tại /ThuMuc_BaoVe_Khan',
    },
    {
      id: 'demo-ev-5',
      idempotencyKey: 'demo:5',
      fileId: 'demo-folder-hd',
      fileName: 'HopDong_2026',
      previousName: null,
      mimeType: 'application/vnd.google-apps.folder',
      isFolder: true,
      folderPath: '/ThuMuc_GiamSat_Chinh/HopDong_2026',
      previousFolderPath: null,
      eventType: 'CREATED',
      severity: 'INFO',
      isCriticalScope: false,
      criticalReason: null,
      actorName: 'Trần Minh Tuấn',
      actorEmail: 'tuan.tm@congty.vn',
      size: null,
      previousSize: null,
      webViewLink: `https://drive.google.com/drive/u/0/folders/${DEFAULT_ROOT_FOLDER_ID}`,
      eventTime: hoursAgo(52),
      detectedAt: hoursAgo(52),
      details: 'Thêm thư mục mới "HopDong_2026" tại /ThuMuc_GiamSat_Chinh',
    },
  ];

  const alerts: UrgentAlertRecord[] = [
    {
      id: 'demo-alert-1',
      eventId: 'demo-ev-1',
      idempotencyKey: 'demo:alert:1',
      fileId: 'demo-file-old-trash',
      fileName: 'PhuLuc_HopDong_Cu.pdf',
      isFolder: false,
      folderPath: '/ThuMuc_BaoVe_Khan/PhuLuc_HopDong_Cu.pdf',
      reason: 'CRITICAL_FOLDER_DELETED',
      eventType: 'TRASHED',
      severity: 'CRITICAL',
      status: 'ACKNOWLEDGED',
      actorName: 'Vũ Đức Anh',
      actorEmail: 'anh.vd@congty.vn',
      webViewLink: `https://drive.google.com/drive/u/0/folders/${DEFAULT_CRITICAL_FOLDER_ID}`,
      eventTime: minsAgo(9),
      createdAt: minsAgo(8),
      acknowledgedAt: minsAgo(4),
      acknowledgedBy: 'demo-admin',
      acknowledgedByEmail: 'admin@demo.driveguard.local',
      note: 'Bản mẫu đã xác nhận (bấm "Giả lập xóa file khẩn" để thử còi & banner đỏ trực tiếp)',
      telegramSent: true,
      fcmSent: true,
    },
  ];

  const protectedFiles: ProtectedFileRecord[] = [
    {
      fileId: 'demo-file-bctc',
      label: 'Báo cáo Tài chính Q4/2026 (Mẫu Demo)',
      fileName: 'BaoCao_TaiChinh_Q4_2026.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      folderPath: '/ThuMuc_BaoVe_Khan/BaoCao_TaiChinh_Q4_2026.xlsx',
      webViewLink: `https://drive.google.com/drive/u/0/folders/${DEFAULT_CRITICAL_FOLDER_ID}`,
      enabled: true,
      note: 'Tệp trọng yếu Ban Giám đốc — cảnh báo khẩn ngay khi xóa',
      addedBy: 'demo-admin',
      addedByEmail: 'admin@demo.driveguard.local',
      createdAt: hoursAgo(72),
      updatedAt: hoursAgo(12),
    },
    {
      fileId: 'demo-file-kehoach',
      label: 'Kế hoạch Vận hành 2027 (Mẫu Demo)',
      fileName: 'KeHoach_VanHanh_2027.docx',
      mimeType: 'application/vnd.google-apps.document',
      folderPath: '/ThuMuc_GiamSat_Chinh/HopDong_2026/KeHoach_VanHanh_2027.docx',
      webViewLink: `https://drive.google.com/drive/u/0/folders/${DEFAULT_ROOT_FOLDER_ID}`,
      enabled: true,
      note: 'Bảo vệ riêng theo File ID',
      addedBy: 'demo-admin',
      addedByEmail: 'admin@demo.driveguard.local',
      createdAt: hoursAgo(40),
      updatedAt: hoursAgo(40),
    },
  ];

  const settings: AppSettingsRecord = {
    rootFolderId: DEFAULT_ROOT_FOLDER_ID,
    criticalFolderId: DEFAULT_CRITICAL_FOLDER_ID,
    telegramEnabled: true,
    telegramChatIds: ['-1001998877665'],
    pollingEnabled: true,
    updatedAt: nowIso,
    updatedBy: 'demo-admin',
  };

  const syncStatus: SyncStatusRecord = {
    lastSyncAt: minsAgo(1),
    lastSyncDurationMs: 420,
    status: 'OK',
    errorMessage: null,
    totalItems: 4,
    totalFolders: 1,
    totalFiles: 3,
    criticalFolderItems: 2,
    protectedFilesCount: 2,
    openAlertsCount: 0,
    eventsDetectedLastRun: 1,
    alertsTriggeredLastRun: 0,
    rootFolderName: 'ThuMuc_GiamSat_Chinh (Demo)',
    criticalFolderName: 'ThuMuc_BaoVe_Khan (Demo)',
    isNestedCriticalFolder: false,
  };

  return { syncStatus, settings, events, alerts, items, protectedFiles };
}

class DemoStore {
  private state: DemoSnapshot = createInitialDemoState();
  private listeners = new Set<Listener>();

  public getSnapshot(): DemoSnapshot {
    return this.state;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    this.state = {
      ...this.state,
      syncStatus: {
        ...this.state.syncStatus,
        protectedFilesCount: this.state.protectedFiles.filter((p) => p.enabled).length,
        openAlertsCount: this.state.alerts.filter((a) => a.status === 'OPEN').length,
      },
    };
    this.listeners.forEach((fn) => fn());
  }

  public simulateCriticalDeletion(): UrgentAlertRecord {
    const now = new Date().toISOString();
    const idSuffix = Date.now().toString(36);
    const alert: UrgentAlertRecord = {
      id: `demo-alert-${idSuffix}`,
      eventId: `demo-ev-${idSuffix}`,
      idempotencyKey: `demo:sim:${idSuffix}`,
      fileId: 'demo-file-bctc',
      fileName: 'BaoCao_TaiChinh_Q4_2026.xlsx',
      isFolder: false,
      folderPath: '/ThuMuc_BaoVe_Khan/BaoCao_TaiChinh_Q4_2026.xlsx',
      reason: 'CRITICAL_FOLDER_DELETED',
      eventType: 'DELETED',
      severity: 'CRITICAL',
      status: 'OPEN',
      actorName: 'Tài khoản Mô phỏng',
      actorEmail: 'test.user@congty.vn',
      webViewLink: `https://drive.google.com/drive/u/0/folders/${DEFAULT_CRITICAL_FOLDER_ID}`,
      eventTime: now,
      createdAt: now,
      acknowledgedAt: null,
      acknowledgedBy: null,
      acknowledgedByEmail: null,
      note: null,
      telegramSent: true,
      fcmSent: true,
    };

    const ev: DriveEventRecord = {
      id: alert.eventId,
      idempotencyKey: `demo:ev:${idSuffix}`,
      fileId: alert.fileId,
      fileName: alert.fileName,
      previousName: null,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      isFolder: false,
      folderPath: alert.folderPath,
      previousFolderPath: null,
      eventType: 'DELETED',
      severity: 'CRITICAL',
      isCriticalScope: true,
      criticalReason: 'CRITICAL_FOLDER_DELETED',
      actorName: alert.actorName,
      actorEmail: alert.actorEmail,
      size: 2_480_128,
      previousSize: 2_480_128,
      webViewLink: alert.webViewLink,
      eventTime: now,
      detectedAt: now,
      details: `KHẨN (Mô phỏng): "${alert.fileName}" đã bị xóa khỏi thư mục bảo vệ khẩn`,
    };

    this.state = {
      ...this.state,
      events: [ev, ...this.state.events],
      alerts: [alert, ...this.state.alerts],
      syncStatus: {
        ...this.state.syncStatus,
        lastSyncAt: now,
        eventsDetectedLastRun: 1,
        alertsTriggeredLastRun: 1,
      },
    };
    this.emit();
    return alert;
  }

  public acknowledgeAlert(alertId: string, uid: string, email: string, note: string) {
    const now = new Date().toISOString();
    this.state = {
      ...this.state,
      alerts: this.state.alerts.map((a) =>
        a.id === alertId
          ? {
              ...a,
              status: 'ACKNOWLEDGED',
              acknowledgedAt: now,
              acknowledgedBy: uid,
              acknowledgedByEmail: email,
              note,
            }
          : a
      ),
    };
    this.emit();
  }

  public upsertProtectedFile(record: ProtectedFileRecord) {
    const exists = this.state.protectedFiles.some((p) => p.fileId === record.fileId);
    this.state = {
      ...this.state,
      protectedFiles: exists
        ? this.state.protectedFiles.map((p) => (p.fileId === record.fileId ? record : p))
        : [record, ...this.state.protectedFiles],
    };
    this.emit();
  }

  public deleteProtectedFile(fileId: string) {
    this.state = {
      ...this.state,
      protectedFiles: this.state.protectedFiles.filter((p) => p.fileId !== fileId),
    };
    this.emit();
  }

  public saveSettings(settings: AppSettingsRecord) {
    this.state = {
      ...this.state,
      settings,
    };
    this.emit();
  }
}

export const demoStore = new DemoStore();
