-- ============================================================================
-- DriveGuard — Supabase PostgreSQL Schema, RLS Policies & Realtime Setup
-- Dán toàn bộ nội dung file này vào Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

-- 1. Bảng hồ sơ người dùng & phân quyền (Admin / Viewer)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null default '',
  role text not null default 'viewer' check (role in ('admin', 'viewer')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Snapshot các tệp & thư mục Google Drive đang giám sát
create table if not exists public.drive_items (
  file_id text primary key,
  name text not null,
  mime_type text not null,
  is_folder boolean not null default false,
  parent_id text,
  parent_ids text[] not null default '{}',
  folder_path text not null,
  is_in_root_folder boolean not null default false,
  is_in_critical_folder boolean not null default false,
  is_protected_file boolean not null default false,
  size bigint,
  md5_checksum text,
  version text,
  created_time timestamptz,
  modified_time timestamptz,
  trashed boolean not null default false,
  trashed_time timestamptz,
  last_modifying_user_name text not null default 'Không xác định',
  last_modifying_user_email text not null default '',
  web_view_link text not null default '',
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'TRASHED', 'DELETED')),
  last_seen_at timestamptz not null default now()
);

create index if not exists idx_drive_items_status on public.drive_items (status);
create index if not exists idx_drive_items_critical on public.drive_items (is_in_critical_folder, status);

-- 3. Nhật ký biến động bất biến (Audit Log)
create table if not exists public.drive_events (
  id text primary key,
  idempotency_key text not null unique,
  file_id text not null,
  file_name text not null,
  previous_name text,
  mime_type text not null,
  is_folder boolean not null default false,
  folder_path text not null,
  previous_folder_path text,
  event_type text not null check (
    event_type in ('CREATED', 'MODIFIED', 'RENAMED', 'MOVED', 'TRASHED', 'DELETED', 'RESTORED')
  ),
  severity text not null check (severity in ('INFO', 'WARNING', 'CRITICAL')),
  is_critical_scope boolean not null default false,
  critical_reason text,
  actor_name text not null default 'Không xác định',
  actor_email text not null default '',
  size bigint,
  previous_size bigint,
  web_view_link text not null default '',
  event_time timestamptz not null,
  detected_at timestamptz not null default now(),
  details text not null
);

create index if not exists idx_drive_events_detected_at on public.drive_events (detected_at desc);
create index if not exists idx_drive_events_type_detected on public.drive_events (event_type, detected_at desc);
create index if not exists idx_drive_events_severity on public.drive_events (severity, detected_at desc);

-- 4. Cảnh báo khẩn (Critical Alerts)
create table if not exists public.urgent_alerts (
  id text primary key,
  event_id text not null,
  idempotency_key text not null unique,
  file_id text not null,
  file_name text not null,
  is_folder boolean not null default false,
  folder_path text not null,
  reason text not null check (reason in ('CRITICAL_FOLDER_DELETED', 'PROTECTED_FILE_DELETED')),
  event_type text not null check (event_type in ('TRASHED', 'DELETED', 'MOVED_OUT')),
  severity text not null default 'CRITICAL' check (severity = 'CRITICAL'),
  status text not null default 'OPEN' check (status in ('OPEN', 'ACKNOWLEDGED')),
  actor_name text not null default 'Không xác định',
  actor_email text not null default '',
  web_view_link text not null default '',
  event_time timestamptz not null,
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  acknowledged_by uuid references auth.users(id) on delete set null,
  acknowledged_by_email text,
  note text,
  telegram_sent boolean not null default false,
  push_sent boolean not null default false
);

create index if not exists idx_urgent_alerts_status_created on public.urgent_alerts (status, created_at desc);

-- 5. Danh sách File ID chỉ định cần cảnh báo khẩn khi xóa (Admin CRUD)
create table if not exists public.protected_files (
  file_id text primary key check (char_length(file_id) between 5 and 128),
  label text not null check (char_length(label) between 1 and 200),
  file_name text not null default '' check (char_length(file_name) <= 300),
  mime_type text not null default '' check (char_length(mime_type) <= 150),
  folder_path text not null default '' check (char_length(folder_path) <= 1000),
  web_view_link text not null default '' check (char_length(web_view_link) <= 500),
  enabled boolean not null default true,
  note text not null default '' check (char_length(note) <= 500),
  added_by uuid references auth.users(id) on delete set null,
  added_by_email text not null default '' check (char_length(added_by_email) <= 254),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Cấu hình giám sát & Telegram Chat IDs
create table if not exists public.app_settings (
  id text primary key default 'default' check (id = 'default'),
  root_folder_id text not null default '13Qj0hHlo8Tfr2fuM7-O1WfEmgLSK8uId' check (char_length(root_folder_id) between 5 and 128),
  critical_folder_id text not null default '1rpL3TfsWP_RVW5ooUD1FQ7FvjYCjdWXy' check (char_length(critical_folder_id) between 5 and 128),
  telegram_enabled boolean not null default true,
  telegram_chat_ids text[] not null default '{}',
  polling_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

insert into public.app_settings (id, root_folder_id, critical_folder_id)
values (
  'default',
  '13Qj0hHlo8Tfr2fuM7-O1WfEmgLSK8uId',
  '1rpL3TfsWP_RVW5ooUD1FQ7FvjYCjdWXy'
)
on conflict (id) do nothing;

-- 7. Trạng thái chu kỳ đồng bộ mới nhất
create table if not exists public.sync_status (
  id text primary key default 'latest' check (id = 'latest'),
  last_sync_at timestamptz not null default now(),
  last_sync_duration_ms integer not null default 0,
  status text not null default 'INITIALIZING' check (status in ('OK', 'ERROR', 'INITIALIZING')),
  error_message text,
  total_items integer not null default 0,
  total_folders integer not null default 0,
  total_files integer not null default 0,
  critical_folder_items integer not null default 0,
  protected_files_count integer not null default 0,
  open_alerts_count integer not null default 0,
  events_detected_last_run integer not null default 0,
  alerts_triggered_last_run integer not null default 0,
  root_folder_name text not null default '',
  critical_folder_name text not null default '',
  is_nested_critical_folder boolean not null default false
);

-- 8. Khóa chống chạy đồng bộ chồng chéo (chỉ Backend Service Role dùng)
create table if not exists public.sync_lock (
  id text primary key default 'drive_sync' check (id = 'drive_sync'),
  owner_id text not null,
  locked_until timestamptz not null
);

-- 9. Đăng ký Web Push (VAPID) của các thiết bị Windows & Android
create table if not exists public.push_subscriptions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  platform text not null check (platform in ('android', 'windows', 'web')),
  device_label text not null default '' check (char_length(device_label) <= 120),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- Helper functions & Triggers bảo mật (RBAC + Chống giả mạo trường cảnh báo)
-- ============================================================================

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and active = true
      and role in ('admin', 'viewer')
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and active = true
      and role = 'admin'
  );
$$;

-- Trigger bảo vệ urgent_alerts: client Admin chỉ được phép xác nhận (OPEN -> ACKNOWLEDGED)
create or replace function public.enforce_urgent_alert_ack_only()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Cho phép Service Role (Backend Worker) cập nhật telegram_sent / push_sent
  if coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role' then
    return new;
  end if;

  if old.status <> 'OPEN' or new.status <> 'ACKNOWLEDGED' then
    raise exception 'Chỉ được chuyển cảnh báo từ OPEN sang ACKNOWLEDGED';
  end if;

  if new.file_id <> old.file_id
     or new.file_name <> old.file_name
     or new.folder_path <> old.folder_path
     or new.reason <> old.reason
     or new.event_type <> old.event_type
     or new.event_time <> old.event_time then
    raise exception 'Không được chỉnh sửa nội dung gốc của cảnh báo';
  end if;

  new.acknowledged_by := auth.uid();
  new.acknowledged_at := coalesce(new.acknowledged_at, now());
  return new;
end;
$$;

drop trigger if exists trg_urgent_alert_ack_only on public.urgent_alerts;
create trigger trg_urgent_alert_ack_only
before update on public.urgent_alerts
for each row execute function public.enforce_urgent_alert_ack_only();

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.drive_items enable row level security;
alter table public.drive_events enable row level security;
alter table public.urgent_alerts enable row level security;
alter table public.protected_files enable row level security;
alter table public.app_settings enable row level security;
alter table public.sync_status enable row level security;
alter table public.sync_lock enable row level security;
alter table public.push_subscriptions enable row level security;

-- profiles: tự xem hồ sơ mình hoặc Admin xem tất cả; cấm client tự sửa role/active
drop policy if exists "profiles_select_self_or_admin" on public.profiles;
create policy "profiles_select_self_or_admin"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

-- drive_items, drive_events, sync_status: chỉ người dùng active được đọc, không cho client ghi
drop policy if exists "drive_items_select_active" on public.drive_items;
create policy "drive_items_select_active"
  on public.drive_items for select
  using (public.is_active_user());

drop policy if exists "drive_events_select_active" on public.drive_events;
create policy "drive_events_select_active"
  on public.drive_events for select
  using (public.is_active_user());

drop policy if exists "sync_status_select_active" on public.sync_status;
create policy "sync_status_select_active"
  on public.sync_status for select
  using (public.is_active_user());

-- urgent_alerts: mọi active user được đọc; chỉ Admin được xác nhận (update)
drop policy if exists "urgent_alerts_select_active" on public.urgent_alerts;
create policy "urgent_alerts_select_active"
  on public.urgent_alerts for select
  using (public.is_active_user());

drop policy if exists "urgent_alerts_update_admin" on public.urgent_alerts;
create policy "urgent_alerts_update_admin"
  on public.urgent_alerts for update
  using (public.is_admin() and status = 'OPEN')
  with check (public.is_admin() and status = 'ACKNOWLEDGED');

-- protected_files: active user được đọc; chỉ Admin được thêm/sửa/xóa
drop policy if exists "protected_files_select_active" on public.protected_files;
create policy "protected_files_select_active"
  on public.protected_files for select
  using (public.is_active_user());

drop policy if exists "protected_files_insert_admin" on public.protected_files;
create policy "protected_files_insert_admin"
  on public.protected_files for insert
  with check (public.is_admin());

drop policy if exists "protected_files_update_admin" on public.protected_files;
create policy "protected_files_update_admin"
  on public.protected_files for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "protected_files_delete_admin" on public.protected_files;
create policy "protected_files_delete_admin"
  on public.protected_files for delete
  using (public.is_admin());

-- app_settings: active user được đọc; chỉ Admin được cập nhật
drop policy if exists "app_settings_select_active" on public.app_settings;
create policy "app_settings_select_active"
  on public.app_settings for select
  using (public.is_active_user());

drop policy if exists "app_settings_upsert_admin" on public.app_settings;
create policy "app_settings_upsert_admin"
  on public.app_settings for insert
  with check (public.is_admin() and id = 'default');

drop policy if exists "app_settings_update_admin" on public.app_settings;
create policy "app_settings_update_admin"
  on public.app_settings for update
  using (public.is_admin() and id = 'default')
  with check (public.is_admin() and id = 'default');

-- push_subscriptions: tự quản lý subscription của mình, Admin được xem/xóa tất cả
drop policy if exists "push_sub_select_owner_or_admin" on public.push_subscriptions;
create policy "push_sub_select_owner_or_admin"
  on public.push_subscriptions for select
  using (public.is_active_user() and (user_id = auth.uid() or public.is_admin()));

drop policy if exists "push_sub_insert_owner" on public.push_subscriptions;
create policy "push_sub_insert_owner"
  on public.push_subscriptions for insert
  with check (public.is_active_user() and user_id = auth.uid());

drop policy if exists "push_sub_update_owner" on public.push_subscriptions;
create policy "push_sub_update_owner"
  on public.push_subscriptions for update
  using (public.is_active_user() and user_id = auth.uid())
  with check (public.is_active_user() and user_id = auth.uid());

drop policy if exists "push_sub_delete_owner_or_admin" on public.push_subscriptions;
create policy "push_sub_delete_owner_or_admin"
  on public.push_subscriptions for delete
  using (public.is_active_user() and (user_id = auth.uid() or public.is_admin()));

-- ============================================================================
-- Bật Supabase Realtime cho Dashboard cập nhật tức thì
-- ============================================================================
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'drive_items',
    'drive_events',
    'urgent_alerts',
    'protected_files',
    'app_settings',
    'sync_status'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;
