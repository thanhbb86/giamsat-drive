/**
 * Script tạo tài khoản Admin đầu tiên vào Supabase Auth + public.profiles.
 * Chạy: npm run bootstrap:admin -- admin@domain.com MatKhauManh123 "Quản trị viên"
 */
import 'dotenv/config';
import { createSupabaseServiceClient } from './services/supabaseSync';

async function main() {
  const [, , emailArg, passwordArg, displayNameArg] = process.argv;
  if (!emailArg || !passwordArg) {
    console.error('Cú pháp: npm run bootstrap:admin -- <email> <password> [displayName]');
    process.exit(1);
  }

  const supabase = createSupabaseServiceClient();
  const email = emailArg.trim().toLowerCase();
  const displayName = (displayNameArg || 'Quản trị viên').trim();

  const { data: listData } = await supabase.auth.admin.listUsers();
  const existing = listData?.users?.find((u) => u.email?.toLowerCase() === email);

  let uid: string;
  if (existing) {
    uid = existing.id;
    console.log(`Đã tìm thấy user sẵn có trên Supabase Auth: ${uid}`);
  } else {
    const { data: created, error } = await supabase.auth.admin.createUser({
      email,
      password: passwordArg,
      email_confirm: true,
      user_metadata: { display_name: displayName },
    });
    if (error || !created.user) {
      throw new Error(`Tạo user thất bại: ${error?.message || 'Lỗi không xác định'}`);
    }
    uid = created.user.id;
    console.log(`Đã tạo mới user trên Supabase Auth: ${uid}`);
  }

  const { error: profErr } = await supabase.from('profiles').upsert({
    id: uid,
    email,
    display_name: displayName,
    role: 'admin',
    active: true,
    updated_at: new Date().toISOString(),
  });

  if (profErr) {
    throw new Error(`Cấp quyền Admin trong bảng profiles thất bại: ${profErr.message}`);
  }

  console.log(`Đã cấp quyền ADMIN thành công cho ${email} (UID: ${uid}).`);
  process.exit(0);
}

main().catch((err) => {
  console.error('Lỗi khởi tạo Admin:', err instanceof Error ? err.message : err);
  process.exit(1);
});
