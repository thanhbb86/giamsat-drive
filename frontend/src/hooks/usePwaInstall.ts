import { useCallback, useEffect, useState } from 'react';
import { supabase, vapidPublicKey } from '../lib/supabase';
import { useToast } from '../contexts/ToastContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function detectPlatform(): 'android' | 'windows' | 'web' {
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('android')) return 'android';
  if (ua.includes('windows')) return 'windows';
  return 'web';
}

function buildDeviceLabel(): string {
  const platform = detectPlatform();
  const ua = navigator.userAgent;
  const browser = ua.includes('Edg/')
    ? 'Edge'
    : ua.includes('Chrome/')
      ? 'Chrome'
      : ua.includes('Firefox/')
        ? 'Firefox'
        : 'Browser';
  const label =
    platform === 'android'
      ? `Android (${browser})`
      : platform === 'windows'
        ? `Windows (${browser})`
        : `Web (${browser})`;
  return label.slice(0, 120);
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function hashSubscriptionId(uid: string, endpoint: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${uid}:${endpoint}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

export function usePwaInstall(uid: string | null) {
  const { showToast } = useToast();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [pushStatus, setPushStatus] = useState<'unsupported' | 'default' | 'granted' | 'denied'>(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  );
  const [registeringPush, setRegisteringPush] = useState(false);

  useEffect(() => {
    const standaloneMatch =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standaloneMatch);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      showToast('success', 'Đã cài đặt ứng dụng', 'DriveGuard đã được thêm vào thiết bị của bạn.');
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [showToast]);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) {
      showToast(
        'info',
        'Hướng dẫn cài đặt ứng dụng',
        'Trên Chrome/Edge Windows: bấm biểu tượng Cài đặt trên thanh địa chỉ. Trên Android Chrome: mở Menu (3 chấm) -> Cài đặt ứng dụng.'
      );
      return;
    }
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } catch {
      showToast('warning', 'Không thể mở hộp thoại cài đặt', 'Hãy dùng menu trình duyệt để cài đặt ứng dụng.');
    }
  }, [deferredPrompt, showToast]);

  const enablePushNotifications = useCallback(async () => {
    if (!uid || !supabase) {
      showToast('warning', 'Cần kết nối Supabase', 'Đăng nhập vào hệ thống Supabase thật để bật Push Notification.');
      return false;
    }
    if (
      typeof Notification === 'undefined' ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    ) {
      setPushStatus('unsupported');
      showToast('warning', 'Trình duyệt không hỗ trợ Web Push Notification');
      return false;
    }
    if (!vapidPublicKey || vapidPublicKey.includes('your-vapid')) {
      showToast(
        'warning',
        'Thiếu VITE_VAPID_PUBLIC_KEY',
        'Chạy "npm run vapid:generate" trong worker/ và điền VAPID Public Key vào frontend/.env hoặc GitHub Secrets.'
      );
      return false;
    }

    setRegisteringPush(true);
    try {
      const permission = await Notification.requestPermission();
      setPushStatus(permission);
      if (permission !== 'granted') {
        showToast('warning', 'Quyền thông báo bị từ chối', 'Hãy cho phép Thông báo trong cài đặt trình duyệt.');
        return false;
      }

      const swUrl = new URL('push-sw.js', window.location.href).toString();
      const registration = await navigator.serviceWorker.register(swUrl);
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const jsonSub = subscription.toJSON();
      const endpoint = jsonSub.endpoint || subscription.endpoint;
      const p256dh = jsonSub.keys?.p256dh || '';
      const authKey = jsonSub.keys?.auth || '';

      if (!endpoint || !p256dh || !authKey) {
        throw new Error('Trình duyệt không trả về đầy đủ khóa Web Push.');
      }

      const subId = await hashSubscriptionId(uid, endpoint);
      const { error } = await supabase.from('push_subscriptions').upsert({
        id: subId,
        user_id: uid,
        endpoint,
        p256dh,
        auth_key: authKey,
        platform: detectPlatform(),
        device_label: buildDeviceLabel(),
        updated_at: new Date().toISOString(),
      });

      if (error) {
        throw new Error(error.message);
      }

      showToast(
        'success',
        'Đã bật Web Push (VAPID)',
        'Thiết bị Windows/Android này sẽ nhận cảnh báo khẩn ngay cả khi đóng trình duyệt.'
      );
      return true;
    } catch (err: unknown) {
      console.error('[WebPush]', err);
      showToast(
        'error',
        'Đăng ký Push thất bại',
        err instanceof Error ? err.message : 'Lỗi không xác định'
      );
      return false;
    } finally {
      setRegisteringPush(false);
    }
  }, [uid, showToast]);

  return {
    canPromptInstall: Boolean(deferredPrompt),
    isInstalled,
    pushStatus,
    registeringPush,
    promptInstall,
    enablePushNotifications,
  };
}
