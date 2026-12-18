/* eslint-disable no-undef */
/**
 * Web Push Service Worker chuẩn VAPID cho DriveGuard PWA (Windows & Android)
 * Nhận cảnh báo khẩn từ GitHub Actions / Worker kể cả khi đóng trình duyệt.
 */
self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: 'Cảnh báo khẩn DriveGuard', body: event.data.text() };
  }

  const title = payload.title || 'CẢNH BÁO KHẨN: DriveGuard';
  const body =
    payload.body || 'Phát hiện sự cố xóa tệp bảo vệ trên Google Drive.';

  const options = {
    body,
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag: payload.fileId ? `driveguard-alert-${payload.fileId}` : 'driveguard-urgent-alert',
    renotify: true,
    requireInteraction: true,
    vibrate: [250, 100, 250, 100, 350],
    data: {
      url: payload.url || './#/alerts',
      alertId: payload.alertId || '',
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || './#/alerts';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) {
            return client.navigate(targetUrl);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
