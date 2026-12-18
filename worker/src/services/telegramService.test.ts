import { describe, it, expect } from 'vitest';
import { formatTelegramAlertMessage } from './telegramService';
import { UrgentAlertRecord } from '../types';

describe('formatTelegramAlertMessage', () => {
  it('escapes HTML characters in filename and folder path and formats UTC+7 time', () => {
    const alert: UrgentAlertRecord = {
      id: 'alert-1',
      eventId: 'ev-1',
      idempotencyKey: 'k-1',
      fileId: '1abcXYZ',
      fileName: 'BaoCao <Mat> & "TaiChinh".xlsx',
      isFolder: false,
      folderPath: '/Root/Critical/BaoCao <Mat> & "TaiChinh".xlsx',
      reason: 'CRITICAL_FOLDER_DELETED',
      eventType: 'TRASHED',
      severity: 'CRITICAL',
      status: 'OPEN',
      actorName: 'Nguyen <Admin>',
      actorEmail: 'admin@example.com',
      webViewLink: 'https://drive.google.com/file/d/1abcXYZ/view',
      eventTime: '2026-12-18T01:30:00.000Z',
      createdAt: '2026-12-18T01:31:00.000Z',
      acknowledgedAt: null,
      acknowledgedBy: null,
      acknowledgedByEmail: null,
      note: null,
      telegramSent: false,
      fcmSent: false,
    };

    const msg = formatTelegramAlertMessage(alert, 'https://driveguard.web.app/');

    expect(msg).toContain('<b>[CẢNH BÁO KHẨN - DRIVEGUARD]</b>');
    expect(msg).toContain('BaoCao &lt;Mat&gt; &amp; &quot;TaiChinh&quot;.xlsx');
    expect(msg).toContain('Nguyen &lt;Admin&gt;');
    expect(msg).toContain('08:30:00');
    expect(msg).toContain('https://driveguard.web.app/#/alerts');
  });
});
