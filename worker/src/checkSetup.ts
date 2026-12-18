/**
 * Công cụ tự kiểm tra toàn bộ cấu hình DriveGuard (Supabase, Google Drive 2 thư mục, Telegram Bot).
 * Tuyệt đối không in ra giá trị khóa bí mật.
 */
import 'dotenv/config';
import fs from 'fs';
import { createDriveClient, getDriveFileMetadata } from './services/driveClient';
import { createSupabaseServiceClient } from './services/supabaseSync';
import { DEFAULT_CRITICAL_FOLDER_ID, DEFAULT_ROOT_FOLDER_ID } from './config/constants';

async function fetchWithTimeout(url: string, timeoutMs = 10_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  console.log('--- 1. BIEN MOI TRUONG (worker/.env) ---');
  const keys = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'GOOGLE_SERVICE_ACCOUNT_PATH',
    'GOOGLE_SERVICE_ACCOUNT_JSON',
    'TELEGRAM_BOT_TOKEN',
    'TELEGRAM_DEFAULT_CHAT_ID',
    'VAPID_PUBLIC_KEY',
    'VAPID_PRIVATE_KEY',
  ];
  for (const k of keys) {
    const v = (process.env[k] || '').trim();
    console.log(`  ${k}: ${v ? `OK (len=${v.length})` : 'TRONG'}`);
  }

  console.log('\n--- 2. SERVICE ACCOUNT JSON ---');
  const saPath = (process.env.GOOGLE_SERVICE_ACCOUNT_PATH || '').trim();
  if (saPath) {
    const exists = fs.existsSync(saPath);
    console.log(`  File ${saPath}: ${exists ? 'TON TAI' : 'KHONG TIM THAY'}`);
    if (exists) {
      const sa = JSON.parse(fs.readFileSync(saPath, 'utf-8')) as { client_email?: string; project_id?: string };
      console.log(`  client_email: ${sa.client_email || 'THIEU'}`);
      console.log(`  project_id:   ${sa.project_id || 'THIEU'}`);
    }
  } else if ((process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '').trim()) {
    const sa = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON!) as { client_email?: string };
    console.log(`  Inline JSON client_email: ${sa.client_email || 'THIEU'}`);
  } else {
    console.log('  CHUA CAU HINH Service Account!');
  }

  console.log('\n--- 3. KET NOI SUPABASE (Service Role) ---');
  try {
    const sb = createSupabaseServiceClient();
    const { data: settings, error: sErr } = await sb
      .from('app_settings')
      .select('root_folder_id,critical_folder_id,telegram_enabled,telegram_chat_ids,polling_enabled')
      .eq('id', 'default')
      .single();
    if (sErr) console.log('  app_settings LOI:', sErr.message);
    else console.log('  app_settings OK:', JSON.stringify(settings));

    const { data: usersData, error: uErr } = await sb.auth.admin.listUsers();
    if (uErr) console.log('  auth.admin.listUsers LOI:', uErr.message);
    else console.log('  Auth users:', usersData.users.length, usersData.users.map((u) => u.email));

    const { data: profs } = await sb.from('profiles').select('email,role,active');
    console.log('  Profiles:', JSON.stringify(profs));
  } catch (err: unknown) {
    console.log('  SUPABASE LOI:', err instanceof Error ? err.message : String(err));
  }

  console.log('\n--- 4. KET NOI GOOGLE DRIVE API (2 THU MUC) ---');
  try {
    const drive = createDriveClient();
    const root = await getDriveFileMetadata(drive, DEFAULT_ROOT_FOLDER_ID);
    const crit = await getDriveFileMetadata(drive, DEFAULT_CRITICAL_FOLDER_ID);
    console.log(
      '  Thu muc chinh:',
      root ? `OK -> "${root.name}" (${root.id})` : 'LOI 404 / CHUA SHARE QUYEN VIEWER CHO BOT'
    );
    console.log(
      '  Thu muc khan: ',
      crit ? `OK -> "${crit.name}" (${crit.id})` : 'LOI 404 / CHUA SHARE QUYEN VIEWER CHO BOT'
    );
  } catch (err: unknown) {
    console.log('  DRIVE LOI:', err instanceof Error ? err.message : String(err));
  }

  console.log('\n--- 5. KET NOI TELEGRAM BOT ---');
  const tgToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const tgChat = (process.env.TELEGRAM_DEFAULT_CHAT_ID || '').trim();
  if (!tgToken) {
    console.log('  CHUA CO TELEGRAM_BOT_TOKEN');
  } else {
    try {
      const meRes = await fetchWithTimeout(`https://api.telegram.org/bot${tgToken}/getMe`, 10_000);
      const me = (await meRes.json()) as { ok: boolean; result?: { username?: string }; description?: string };
      console.log('  getMe:', me.ok ? `OK -> @${me.result?.username}` : `LOI -> ${me.description}`);

      if (tgChat) {
        const chatRes = await fetchWithTimeout(
          `https://api.telegram.org/bot${tgToken}/getChat?chat_id=${encodeURIComponent(tgChat)}`,
          10_000
        );
        const chat = (await chatRes.json()) as {
          ok: boolean;
          result?: { title?: string; first_name?: string; type?: string };
          description?: string;
        };
        console.log(
          '  getChat:',
          chat.ok
            ? `OK -> "${chat.result?.title || chat.result?.first_name || tgChat}" (type=${chat.result?.type})`
            : `LOI -> ${chat.description}`
        );
      } else {
        console.log('  CHUA CO TELEGRAM_DEFAULT_CHAT_ID');
      }
    } catch (err: unknown) {
      console.log('  TELEGRAM LOI (co the mang/ISP chan hoac timeout):', err instanceof Error ? err.message : String(err));
    }
  }
}

main().catch((err) => {
  console.error('Check fatal:', err);
  process.exit(1);
});
