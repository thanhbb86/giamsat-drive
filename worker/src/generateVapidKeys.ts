/**
 * Tạo cặp khóa VAPID chuẩn Web Push (dùng cho cả Windows & Android PWA, không cần Firebase).
 * Chạy: npm run vapid:generate
 */
import webpush from 'web-push';

const keys = webpush.generateVAPIDKeys();
console.log('============================================================');
console.log('  VAPID KEYS CHO DRIVEGUARD WEB PUSH (WINDOWS & ANDROID)');
console.log('============================================================');
console.log('');
console.log(`VAPID_PUBLIC_KEY=${keys.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${keys.privateKey}`);
console.log('');
console.log('- Đặt VAPID_PUBLIC_KEY vào: frontend/.env (VITE_VAPID_PUBLIC_KEY), driveguard-config.json và GitHub Secrets.');
console.log('- Đặt VAPID_PRIVATE_KEY CHỈ ở Backend: worker/.env và GitHub Secrets (KHÔNG đưa lên Frontend!).');
