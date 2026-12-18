import { createClient, SupabaseClient } from '@supabase/supabase-js';

interface RuntimeDriveGuardConfig {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  vapidPublicKey?: string;
  remoteUrl?: string;
}

declare global {
  interface Window {
    __DRIVEGUARD_CONFIG__?: RuntimeDriveGuardConfig;
  }
}

const runtimeCfg = typeof window !== 'undefined' ? window.__DRIVEGUARD_CONFIG__ : undefined;

export const supabaseUrl = (
  runtimeCfg?.supabaseUrl ||
  import.meta.env.VITE_SUPABASE_URL ||
  ''
).trim();

export const supabaseAnonKey = (
  runtimeCfg?.supabaseAnonKey ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

export const vapidPublicKey = (
  runtimeCfg?.vapidPublicKey ||
  import.meta.env.VITE_VAPID_PUBLIC_KEY ||
  ''
).trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-ref') &&
    !supabaseAnonKey.includes('your-supabase-anon')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

/**
 * Gọi Supabase Edge Function `admin-actions` (timeout 15s) cho các thao tác cần Secret phía máy chủ.
 */
export async function invokeAdminAction<T = Record<string, unknown>>(
  payload: Record<string, unknown>
): Promise<T> {
  if (!supabase) {
    throw new Error('Supabase chưa được cấu hình.');
  }
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) {
    throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/functions/v1/admin-actions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const json = (await res.json().catch(() => ({}))) as { error?: string } & T;
    if (!res.ok) {
      throw new Error(
        json.error || `Edge Function trả về HTTP ${res.status}. Kiểm tra đã deploy admin-actions chưa.`
      );
    }
    return json;
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Yêu cầu quá thời gian chờ (15 giây).');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}
