import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Download,
  FolderCog,
  Plus,
  Save,
  Send,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { invokeAdminAction, supabase } from '../lib/supabase';
import { demoStore } from '../lib/demoStore';
import { RealtimeDriveState } from '../hooks/useRealtimeData';
import { AppSettingsRecord, UserProfileRecord } from '../types/drive';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { alertSound, getSoundPreference, setSoundPreference } from '../lib/alertSound';
import { extractDriveId } from '../lib/format';

interface SettingsPageProps {
  data: RealtimeDriveState;
}

export function SettingsPage({ data }: SettingsPageProps) {
  const { user, profile, isAdmin, isDemoMode } = useAuth();
  const { showToast } = useToast();
  const { isInstalled, pushStatus, registeringPush, promptInstall, enablePushNotifications } =
    usePwaInstall(user?.id ?? null);

  const [rootFolderInput, setRootFolderInput] = useState(data.settings.rootFolderId);
  const [criticalFolderInput, setCriticalFolderInput] = useState(data.settings.criticalFolderId);
  const [pollingEnabled, setPollingEnabled] = useState(data.settings.pollingEnabled);
  const [telegramEnabled, setTelegramEnabled] = useState(data.settings.telegramEnabled);
  const [chatIds, setChatIds] = useState<string[]>(data.settings.telegramChatIds);
  const [newChatId, setNewChatId] = useState('');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => getSoundPreference());

  const [savingSettings, setSavingSettings] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);

  const [usersList, setUsersList] = useState<UserProfileRecord[]>([]);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPass, setNewUserPass] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState<'viewer' | 'admin'>('viewer');
  const [managingUser, setManagingUser] = useState(false);

  useEffect(() => {
    setRootFolderInput(data.settings.rootFolderId);
    setCriticalFolderInput(data.settings.criticalFolderId);
    setPollingEnabled(data.settings.pollingEnabled);
    setTelegramEnabled(data.settings.telegramEnabled);
    setChatIds(data.settings.telegramChatIds);
  }, [data.settings]);

  const fetchUsers = useCallback(async () => {
    if (!isAdmin || !supabase || isDemoMode) return;
    const { data: rows, error } = await supabase
      .from('profiles')
      .select('*')
      .order('email', { ascending: true });
    if (!error && rows) {
      setUsersList(
        rows.map((r: Record<string, unknown>) => ({
          uid: String(r.id || ''),
          email: String(r.email || ''),
          displayName: String(r.display_name || ''),
          role: r.role === 'admin' ? 'admin' : 'viewer',
          active: Boolean(r.active),
          createdAt: String(r.created_at || ''),
          updatedAt: String(r.updated_at || ''),
        }))
      );
    }
  }, [isAdmin, isDemoMode]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const handleAddChatId = () => {
    const clean = newChatId.trim();
    if (!clean) return;
    if (chatIds.includes(clean)) {
      setNewChatId('');
      return;
    }
    if (chatIds.length >= 20) {
      showToast('warning', 'Tối đa 20 Telegram Chat ID');
      return;
    }
    setChatIds((prev) => [...prev, clean]);
    setNewChatId('');
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!isDemoMode && (!supabase || !user)) return;

    const rootId = extractDriveId(rootFolderInput);
    const critId = extractDriveId(criticalFolderInput);
    if (!rootId || !critId) {
      showToast('error', 'Folder ID không hợp lệ', 'Vui lòng kiểm tra lại ID hoặc URL 2 thư mục Google Drive.');
      return;
    }

    const cleanChatIds = chatIds.map((c) => c.trim()).filter(Boolean).slice(0, 20);
    const now = new Date().toISOString();
    const payload: AppSettingsRecord = {
      rootFolderId: rootId,
      criticalFolderId: critId,
      telegramEnabled,
      telegramChatIds: cleanChatIds,
      pollingEnabled,
      updatedAt: now,
      updatedBy: user?.id || profile?.uid || 'demo-admin',
    };

    if (isDemoMode) {
      demoStore.saveSettings(payload);
      showToast('success', 'Đã lưu cấu hình giám sát (Demo)');
      return;
    }

    setSavingSettings(true);
    try {
      const { error } = await supabase!.from('app_settings').upsert(
        {
          id: 'default',
          root_folder_id: rootId,
          critical_folder_id: critId,
          telegram_enabled: telegramEnabled,
          telegram_chat_ids: cleanChatIds,
          polling_enabled: pollingEnabled,
          updated_at: now,
          updated_by: user!.id,
        },
        { onConflict: 'id' }
      );
      if (error) throw new Error(error.message);
      showToast('success', 'Đã lưu cấu hình giám sát & Telegram');
    } catch (err: unknown) {
      showToast('error', 'Lưu cấu hình thất bại', err instanceof Error ? err.message : '');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestTelegram = async () => {
    if (!isAdmin) return;
    if (isDemoMode) {
      showToast('info', 'Chế độ Demo', 'Khi kết nối Supabase + Edge Function, nút này sẽ bắn tin nhắn thật về Telegram Bot.');
      return;
    }
    setTestingTelegram(true);
    try {
      const res = await invokeAdminAction<{ sentCount: number }>({
        action: 'test_telegram',
        chatIds,
      });
      showToast('success', 'Gửi thử Telegram thành công', `Đã gửi đến ${res.sentCount} Chat ID.`);
    } catch (err: unknown) {
      showToast(
        'error',
        'Gửi thử Telegram thất bại',
        err instanceof Error ? err.message : 'Kiểm tra Edge Function admin-actions & TELEGRAM_BOT_TOKEN.'
      );
    } finally {
      setTestingTelegram(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (isDemoMode) {
      showToast('info', 'Chế độ Demo', 'Tạo tài khoản thật yêu cầu kết nối Supabase.');
      return;
    }
    setManagingUser(true);
    try {
      await invokeAdminAction({
        action: 'create_user',
        email: newUserEmail.trim(),
        password: newUserPass,
        displayName: newUserName.trim(),
        role: newUserRole,
      });
      setNewUserEmail('');
      setNewUserPass('');
      setNewUserName('');
      await fetchUsers();
      showToast('success', 'Đã tạo tài khoản người dùng mới');
    } catch (err: unknown) {
      showToast('error', 'Tạo tài khoản thất bại', err instanceof Error ? err.message : '');
    } finally {
      setManagingUser(false);
    }
  };

  const handleToggleUser = async (target: UserProfileRecord) => {
    if (!isAdmin || isDemoMode) return;
    setManagingUser(true);
    try {
      await invokeAdminAction({
        action: 'update_user',
        uid: target.uid,
        active: !target.active,
      });
      await fetchUsers();
      showToast('info', target.active ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản', target.email);
    } catch (err: unknown) {
      showToast('error', 'Cập nhật thất bại', err instanceof Error ? err.message : '');
    } finally {
      setManagingUser(false);
    }
  };

  const handleDeleteUser = async (target: UserProfileRecord) => {
    if (!isAdmin || isDemoMode) return;
    if (!window.confirm(`Xóa vĩnh viễn tài khoản ${target.email}?`)) return;
    setManagingUser(true);
    try {
      await invokeAdminAction({ action: 'delete_user', uid: target.uid });
      await fetchUsers();
      showToast('success', 'Đã xóa tài khoản', target.email);
    } catch (err: unknown) {
      showToast('error', 'Xóa tài khoản thất bại', err instanceof Error ? err.message : '');
    } finally {
      setManagingUser(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-[var(--color-border)]/60 bg-[var(--color-card)] p-4 sm:p-5">
        <h2 className="text-sm font-bold text-white">Cài đặt thiết bị này (Windows / Android PWA)</h2>
        <p className="mt-0.5 text-xs text-[var(--color-muted-foreground)]">
          Quản lý cài đặt ứng dụng, thông báo đẩy Web Push (VAPID) và âm thanh còi cảnh báo.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-lg border border-[var(--color-border)]/50 bg-[var(--color-background)] p-3.5">
            <p className="text-xs font-semibold text-white">Ứng dụng PWA</p>
            <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
              Trạng thái: {isInstalled ? 'Đã cài đặt độc lập' : 'Đang mở trên trình duyệt / Desktop'}
            </p>
            {!isInstalled && (
              <button
                type="button"
                onClick={() => void promptInstall()}
                className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3 text-xs font-semibold text-white hover:bg-[var(--color-secondary)]"
              >
                <Download className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
                <span>Cài đặt ứng dụng</span>
              </button>
            )}
          </div>

          <div className="rounded-lg border border-[var(--color-border)]/50 bg-[var(--color-background)] p-3.5">
            <p className="text-xs font-semibold text-white">Thông báo đẩy (Web Push VAPID)</p>
            <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
              Quyền trình duyệt:{' '}
              <span className="font-mono-tech text-white">
                {pushStatus === 'granted'
                  ? 'ĐÃ CẤP QUYỀN'
                  : pushStatus === 'denied'
                    ? 'BỊ CHẶN'
                    : pushStatus === 'unsupported'
                      ? 'KHÔNG HỖ TRỢ'
                      : 'CHƯA KÍCH HOẠT'}
              </span>
            </p>
            <button
              type="button"
              disabled={registeringPush || pushStatus === 'unsupported'}
              onClick={() => void enablePushNotifications()}
              className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] px-3 text-xs font-bold text-[var(--color-on-accent)] hover:opacity-90 disabled:opacity-50"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              <span>{registeringPush ? 'Đang đăng ký...' : 'Đăng ký nhận Push'}</span>
            </button>
          </div>

          <div className="rounded-lg border border-[var(--color-border)]/50 bg-[var(--color-background)] p-3.5">
            <p className="text-xs font-semibold text-white">Âm thanh còi trên Dashboard</p>
            <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
              Trạng thái: {soundEnabled ? 'Đang bật còi khi có sự cố' : 'Đang tắt âm thanh'}
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  setSoundPreference(next);
                  if (next) alertSound.unlock();
                  else alertSound.stopAlarm();
                }}
                className="min-h-[44px] flex-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3 text-xs font-semibold text-white hover:bg-[var(--color-secondary)]"
              >
                {soundEnabled ? 'Tắt còi' : 'Bật còi'}
              </button>
              <button
                type="button"
                onClick={() => {
                  alertSound.unlock();
                  alertSound.playSingleBeep();
                }}
                aria-label="Phát thử tiếng còi cảnh báo"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] text-[var(--color-accent)] hover:bg-[var(--color-secondary)]"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {isAdmin && (
        <form
          onSubmit={(e) => void handleSaveSettings(e)}
          className="rounded-xl border border-[var(--color-border)]/60 bg-[var(--color-card)] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <FolderCog className="h-5 w-5 text-[var(--color-accent)]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-white">Cấu hình Thư mục Google Drive & Telegram Bot</h2>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label htmlFor="cfg-root" className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                Thư mục giám sát chính (ID hoặc URL)
              </label>
              <input
                id="cfg-root"
                type="text"
                value={rootFolderInput}
                onChange={(e) => setRootFolderInput(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 font-mono-tech text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="cfg-crit" className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                Thư mục cảnh báo khẩn khi xóa (ID hoặc URL)
              </label>
              <input
                id="cfg-crit"
                type="text"
                value={criticalFolderInput}
                onChange={(e) => setCriticalFolderInput(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 font-mono-tech text-xs text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-1">
            <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2.5 text-xs font-medium text-white">
              <input
                type="checkbox"
                checked={pollingEnabled}
                onChange={(e) => setPollingEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#22C55E]"
              />
              <span>Bật tự động đồng bộ định kỳ (GitHub Actions 5 phút / Worker cục bộ 1 phút)</span>
            </label>

            <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2.5 text-xs font-medium text-white">
              <input
                type="checkbox"
                checked={telegramEnabled}
                onChange={(e) => setTelegramEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#22C55E]"
              />
              <span>Bật gửi cảnh báo khẩn qua Telegram Bot</span>
            </label>
          </div>

          <div className="space-y-2 border-t border-[var(--color-border)]/40 pt-4">
            <label htmlFor="cfg-tg-chat" className="block text-xs font-semibold text-[var(--color-foreground)]">
              Danh sách Telegram Chat ID nhận cảnh báo (Cá nhân hoặc Nhóm)
            </label>
            <div className="flex gap-2">
              <input
                id="cfg-tg-chat"
                type="text"
                value={newChatId}
                onChange={(e) => setNewChatId(e.target.value)}
                placeholder="Ví dụ: -1001234567890 hoặc 512345678"
                className="min-h-[44px] flex-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 font-mono-tech text-xs text-white placeholder:text-[var(--color-muted-foreground)]"
              />
              <button
                type="button"
                onClick={handleAddChatId}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--color-secondary)]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Thêm ID</span>
              </button>
            </div>

            {chatIds.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {chatIds.map((id) => (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1 font-mono-tech text-xs text-white"
                  >
                    <span>{id}</span>
                    <button
                      type="button"
                      onClick={() => setChatIds((prev) => prev.filter((x) => x !== id))}
                      aria-label={`Xóa Chat ID ${id}`}
                      className="rounded p-1 text-[var(--color-muted-foreground)] hover:text-red-300"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 text-xs font-bold text-[var(--color-on-accent)] hover:opacity-90 disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{savingSettings ? 'Đang lưu...' : 'Lưu cấu hình'}</span>
            </button>

            <button
              type="button"
              disabled={testingTelegram || chatIds.length === 0}
              onClick={() => void handleTestTelegram()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-4 text-xs font-semibold text-white hover:bg-[var(--color-secondary)] disabled:opacity-50"
            >
              <Send className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>{testingTelegram ? 'Đang gửi thử...' : 'Gửi tin nhắn thử Telegram'}</span>
            </button>
          </div>
        </form>
      )}

      {isAdmin && (
        <section className="rounded-xl border border-[var(--color-border)]/60 bg-[var(--color-card)] p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#38BDF8]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-white">Quản lý tài khoản đăng nhập (Admin / Viewer)</h2>
          </div>

          <form onSubmit={(e) => void handleCreateUser(e)} className="grid grid-cols-1 gap-2.5 md:grid-cols-5">
            <input
              type="email"
              required
              value={newUserEmail}
              onChange={(e) => setNewUserEmail(e.target.value)}
              placeholder="Email tài khoản *"
              aria-label="Email tài khoản mới"
              className="min-h-[44px] rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 text-xs text-white placeholder:text-[var(--color-muted-foreground)]"
            />
            <input
              type="password"
              required
              minLength={6}
              value={newUserPass}
              onChange={(e) => setNewUserPass(e.target.value)}
              placeholder="Mật khẩu (>= 6 ký tự) *"
              aria-label="Mật khẩu tài khoản mới"
              className="min-h-[44px] rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 text-xs text-white placeholder:text-[var(--color-muted-foreground)]"
            />
            <input
              type="text"
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="Họ tên hiển thị"
              aria-label="Tên hiển thị tài khoản mới"
              className="min-h-[44px] rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 text-xs text-white placeholder:text-[var(--color-muted-foreground)]"
            />
            <select
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value as 'admin' | 'viewer')}
              aria-label="Vai trò tài khoản mới"
              className="min-h-[44px] rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 text-xs text-white"
            >
              <option value="viewer">Viewer (Chỉ xem)</option>
              <option value="admin">Admin (Toàn quyền)</option>
            </select>
            <button
              type="submit"
              disabled={managingUser}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-3 text-xs font-bold text-[var(--color-on-accent)] hover:opacity-90 disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Tạo tài khoản</span>
            </button>
          </form>

          <div className="divide-y divide-[var(--color-border)]/40 rounded-lg border border-[var(--color-border)]/50">
            {usersList.length === 0 ? (
              <p className="p-4 text-xs text-[var(--color-muted-foreground)]">
                {isDemoMode
                  ? 'Danh sách tài khoản thật sẽ hiển thị khi kết nối Supabase.'
                  : 'Chưa có tài khoản khác hoặc chưa tải được bảng profiles.'}
              </p>
            ) : (
              usersList.map((u) => (
                <div
                  key={u.uid}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-white">
                      {u.displayName}{' '}
                      <span
                        className={`ml-1.5 rounded px-1.5 py-0.5 font-mono-tech text-[10px] uppercase ${
                          u.role === 'admin'
                            ? 'bg-[#22C55E]/20 text-[#22C55E]'
                            : 'bg-[#38BDF8]/20 text-[#38BDF8]'
                        }`}
                      >
                        {u.role}
                      </span>
                      {!u.active && (
                        <span className="ml-1.5 rounded bg-red-500/20 px-1.5 py-0.5 font-mono-tech text-[10px] text-red-300">
                          ĐÃ KHÓA
                        </span>
                      )}
                    </p>
                    <p className="font-mono-tech text-[11px] text-[var(--color-muted-foreground)]">
                      {u.email}
                    </p>
                  </div>

                  {u.uid !== user?.id && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={managingUser}
                        onClick={() => void handleToggleUser(u)}
                        className="min-h-[44px] rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 text-xs text-white hover:bg-[var(--color-secondary)] active:opacity-80"
                      >
                        {u.active ? 'Khóa' : 'Mở khóa'}
                      </button>
                      <button
                        type="button"
                        disabled={managingUser}
                        onClick={() => void handleDeleteUser(u)}
                        aria-label={`Xóa tài khoản ${u.email}`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-[#EF4444]/60 bg-[#EF4444]/15 text-red-300 hover:bg-[#EF4444]/25 active:opacity-80"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}
