import webpush from 'web-push';
import { SupabaseClient } from '@supabase/supabase-js';
import { HTTP_TIMEOUT_MS } from '../config/constants';
import { UrgentAlertRecord } from '../types';

interface PushSubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth_key: string;
}

export async function broadcastUrgentAlertWebPush(params: {
  supabase: SupabaseClient;
  alert: UrgentAlertRecord;
  dashboardUrl?: string;
}): Promise<{ sentCount: number; cleanedInvalidCount: number }> {
  const { supabase, alert, dashboardUrl } = params;
  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'mailto:admin@driveguard.local').trim();

  if (!publicKey || !privateKey) {
    return { sentCount: 0, cleanedInvalidCount: 0 };
  }

  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);

    const { data, error } = await supabase
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth_key');

    if (error || !data || data.length === 0) {
      return { sentCount: 0, cleanedInvalidCount: 0 };
    }

    const rows = data as PushSubscriptionRow[];
    const link = dashboardUrl
      ? `${dashboardUrl.replace(/\/+$/, '')}/#/alerts`
      : '/#/alerts';

    const payload = JSON.stringify({
      title: 'CẢNH BÁO KHẨN: Phát hiện xóa file Google Drive',
      body: `${alert.fileName} (${alert.folderPath}) - ${
        alert.eventType === 'TRASHED'
          ? 'Đã đưa vào Thùng rác'
          : alert.eventType === 'MOVED_OUT'
            ? 'Đã di chuyển khỏi thư mục bảo vệ'
            : 'Đã bị xóa vĩnh viễn'
      }`,
      alertId: alert.id,
      fileId: alert.fileId,
      url: link,
    });

    let sentCount = 0;
    const deadIds: string[] = [];

    for (const sub of rows) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth_key,
            },
          },
          payload,
          {
            TTL: 3600,
            urgency: 'high',
            timeout: HTTP_TIMEOUT_MS,
          }
        );
        sentCount += 1;
      } catch (err: unknown) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          deadIds.push(sub.id);
        } else {
          console.warn('[WebPush] Lỗi gửi tới 1 thiết bị:', err instanceof Error ? err.message : err);
        }
      }
    }

    if (deadIds.length > 0) {
      await supabase.from('push_subscriptions').delete().in('id', deadIds);
    }

    return { sentCount, cleanedInvalidCount: deadIds.length };
  } catch (err) {
    console.error('[WebPush] Lỗi gửi Web Push:', err);
    return { sentCount: 0, cleanedInvalidCount: 0 };
  }
}
