import { HTTP_TIMEOUT_MS } from '../config/constants';
import { UrgentAlertRecord } from '../types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatVietnamTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour12: false,
    }).format(date);
  } catch {
    return isoString;
  }
}

function formatReasonLabel(alert: UrgentAlertRecord): string {
  if (alert.reason === 'CRITICAL_FOLDER_DELETED') {
    if (alert.eventType === 'MOVED_OUT') {
      return 'Di chuyển tệp ra khỏi thư mục bảo vệ khẩn';
    }
    return alert.eventType === 'TRASHED'
      ? 'Xóa vào Thùng rác trong thư mục bảo vệ khẩn'
      : 'Xóa vĩnh viễn / gỡ khỏi thư mục bảo vệ khẩn';
  }
  return alert.eventType === 'TRASHED'
    ? 'Tệp thuộc danh sách ID bảo vệ bị đưa vào Thùng rác'
    : 'Tệp thuộc danh sách ID bảo vệ bị xóa vĩnh viễn / mất quyền truy cập';
}

export function formatTelegramAlertMessage(
  alert: UrgentAlertRecord,
  dashboardUrl?: string
): string {
  const lines = [
    '<b>[CẢNH BÁO KHẨN - DRIVEGUARD]</b>',
    '',
    `<b>Tình trạng:</b> ${escapeHtml(formatReasonLabel(alert))}`,
    `<b>Tên mục:</b> ${escapeHtml(alert.fileName)}`,
    `<b>Loại:</b> ${alert.isFolder ? 'Thư mục (Folder)' : 'Tệp tin (File)'}`,
    `<b>File ID:</b> <code>${escapeHtml(alert.fileId)}</code>`,
    `<b>Đường dẫn:</b> <code>${escapeHtml(alert.folderPath)}</code>`,
    `<b>Thời điểm (UTC+7):</b> ${escapeHtml(formatVietnamTime(alert.eventTime))}`,
    `<b>Người thao tác:</b> ${escapeHtml(alert.actorName)}${alert.actorEmail ? ` (${escapeHtml(alert.actorEmail)})` : ''}`,
  ];

  if (alert.webViewLink) {
    lines.push(`<b>Google Drive:</b> <a href="${escapeHtml(alert.webViewLink)}">Mở liên kết</a>`);
  }
  if (dashboardUrl) {
    const cleanUrl = dashboardUrl.replace(/\/+$/, '');
    lines.push(`<b>Dashboard:</b> <a href="${escapeHtml(cleanUrl)}/#/alerts">Xem trung tâm cảnh báo</a>`);
  }

  return lines.join('\n');
}

export async function sendTelegramMessage(params: {
  botToken: string;
  chatIds: string[];
  htmlMessage: string;
}): Promise<{ sentCount: number; errors: string[] }> {
  const { botToken, chatIds, htmlMessage } = params;
  const uniqueChatIds = Array.from(
    new Set(chatIds.map((id) => id.trim()).filter((id) => id.length > 0))
  );

  if (!botToken || uniqueChatIds.length === 0) {
    return { sentCount: 0, errors: [] };
  }

  let sentCount = 0;
  const errors: string[] = [];

  for (const chatId of uniqueChatIds) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), HTTP_TIMEOUT_MS);
    try {
      const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: htmlMessage,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const bodyText = await res.text().catch(() => '');
        errors.push(`Chat ${chatId}: HTTP ${res.status} ${bodyText.slice(0, 120)}`);
      } else {
        sentCount += 1;
      }
    } catch (err: unknown) {
      errors.push(
        `Chat ${chatId}: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      clearTimeout(timer);
    }
  }

  return { sentCount, errors };
}
