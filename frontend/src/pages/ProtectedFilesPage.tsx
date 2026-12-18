import React, { useRef, useState } from 'react';
import {
  Copy,
  Download,
  ExternalLink,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Lock,
  Sparkles,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { demoStore } from '../lib/demoStore';
import { RealtimeDriveState } from '../hooks/useRealtimeData';
import { ProtectedFileRecord } from '../types/drive';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { downloadJson, extractDriveId, formatVietnamDateTime } from '../lib/format';

interface ProtectedFilesPageProps {
  data: RealtimeDriveState;
}

interface InspectResult {
  fileId: string;
  fileName: string;
  mimeType: string;
  isFolder: boolean;
  trashed: boolean;
  folderPath: string;
  webViewLink: string;
}

function toDbRow(record: ProtectedFileRecord) {
  return {
    file_id: record.fileId,
    label: record.label,
    file_name: record.fileName,
    mime_type: record.mimeType,
    folder_path: record.folderPath,
    web_view_link: record.webViewLink,
    enabled: record.enabled,
    note: record.note,
    added_by: record.addedBy || null,
    added_by_email: record.addedByEmail,
    created_at: record.createdAt,
    updated_at: record.updatedAt,
  };
}

export function ProtectedFilesPage({ data }: ProtectedFilesPageProps) {
  const { user, profile, isAdmin, isDemoMode } = useAuth();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [rawInput, setRawInput] = useState('');
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');
  const [inspected, setInspected] = useState<InspectResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const parsedId = extractDriveId(rawInput);

  const handleInspectLocal = () => {
    if (!parsedId) {
      showToast('warning', 'ID / URL không hợp lệ', 'Hãy dán File ID hoặc đường link Google Drive.');
      return;
    }

    const localMatch = data.items.find((i) => i.fileId === parsedId);
    if (localMatch) {
      setInspected({
        fileId: localMatch.fileId,
        fileName: localMatch.name,
        mimeType: localMatch.mimeType,
        isFolder: localMatch.isFolder,
        trashed: localMatch.trashed,
        folderPath: localMatch.folderPath,
        webViewLink: localMatch.webViewLink,
      });
      if (!label.trim()) setLabel(localMatch.name);
      showToast('success', 'Đã tìm thấy tệp trong thư mục giám sát', localMatch.name);
      return;
    }

    showToast(
      'info',
      'Không thấy trong thư mục hiện tại',
      'Bạn vẫn có thể đặt tên gợi nhớ và bấm Thêm — Worker sẽ tự kiểm tra trực tiếp File ID này trên Google Drive ở chu kỳ quét kế tiếp.'
    );
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!isDemoMode && (!supabase || !user)) return;
    if (!parsedId) {
      showToast('error', 'Thiếu File ID hợp lệ', 'Vui lòng nhập File ID hoặc dán URL Google Drive.');
      return;
    }

    const effectiveLabel = (label.trim() || inspected?.fileName || parsedId).slice(0, 200);
    const now = new Date().toISOString();
    const existing = data.protectedFiles.find((p) => p.fileId === parsedId);

    const record: ProtectedFileRecord = {
      fileId: parsedId,
      label: effectiveLabel,
      fileName: (inspected?.fileName || existing?.fileName || effectiveLabel).slice(0, 300),
      mimeType: (inspected?.mimeType || existing?.mimeType || '').slice(0, 150),
      folderPath: (inspected?.folderPath || existing?.folderPath || '').slice(0, 1000),
      webViewLink: (
        inspected?.webViewLink ||
        existing?.webViewLink ||
        `https://drive.google.com/file/d/${parsedId}/view`
      ).slice(0, 500),
      enabled: true,
      note: note.trim().slice(0, 500),
      addedBy: existing ? existing.addedBy : user?.id || profile?.uid || 'demo-admin',
      addedByEmail: (existing ? existing.addedByEmail : profile?.email || user?.email || '').slice(0, 254),
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    };

    if (isDemoMode) {
      demoStore.upsertProtectedFile(record);
      setRawInput('');
      setLabel('');
      setNote('');
      setInspected(null);
      showToast('success', 'Đã thêm vào danh sách bảo vệ (Demo)', `${effectiveLabel} (${parsedId})`);
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase!
        .from('protected_files')
        .upsert(toDbRow(record), { onConflict: 'file_id' });
      if (error) throw new Error(error.message);

      setRawInput('');
      setLabel('');
      setNote('');
      setInspected(null);
      showToast('success', 'Đã thêm vào danh sách cảnh báo khẩn', `${effectiveLabel} (${parsedId})`);
    } catch (err: unknown) {
      showToast(
        'error',
        'Lưu File ID thất bại',
        err instanceof Error ? err.message : 'Kiểm tra quyền Admin.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (item: ProtectedFileRecord) => {
    if (!isAdmin) return;
    const updated: ProtectedFileRecord = {
      ...item,
      enabled: !item.enabled,
      updatedAt: new Date().toISOString(),
    };
    if (isDemoMode) {
      demoStore.upsertProtectedFile(updated);
      showToast(
        'info',
        updated.enabled ? 'Đã bật cảnh báo khẩn cho tệp (Demo)' : 'Đã tạm tắt cảnh báo cho tệp (Demo)',
        item.label
      );
      return;
    }
    if (!supabase) return;
    setBusyId(item.fileId);
    try {
      const { error } = await supabase
        .from('protected_files')
        .update({ enabled: updated.enabled, updated_at: updated.updatedAt })
        .eq('file_id', item.fileId);
      if (error) throw new Error(error.message);
      showToast(
        'info',
        updated.enabled ? 'Đã bật cảnh báo khẩn cho tệp' : 'Đã tạm tắt cảnh báo cho tệp',
        item.label
      );
    } catch (err: unknown) {
      showToast('error', 'Cập nhật thất bại', err instanceof Error ? err.message : '');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: ProtectedFileRecord) => {
    if (!isAdmin) return;
    if (!window.confirm(`Gỡ "${item.label}" (${item.fileId}) khỏi danh sách cảnh báo khẩn?`)) {
      return;
    }
    if (isDemoMode) {
      demoStore.deleteProtectedFile(item.fileId);
      showToast('success', 'Đã gỡ khỏi danh sách bảo vệ (Demo)', item.label);
      return;
    }
    if (!supabase) return;
    setBusyId(item.fileId);
    try {
      const { error } = await supabase
        .from('protected_files')
        .delete()
        .eq('file_id', item.fileId);
      if (error) throw new Error(error.message);
      showToast('success', 'Đã gỡ khỏi danh sách bảo vệ', item.label);
    } catch (err: unknown) {
      showToast('error', 'Xóa thất bại', err instanceof Error ? err.message : '');
    } finally {
      setBusyId(null);
    }
  };

  const handleExport = () => {
    downloadJson(
      `driveguard-protected-files-${new Date().toISOString().slice(0, 10)}.json`,
      data.protectedFiles
    );
    showToast('success', 'Đã xuất danh sách File ID bảo vệ (.json)');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isAdmin) return;
    if (!isDemoMode && (!supabase || !user)) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (!Array.isArray(parsed)) {
        throw new Error('File JSON phải chứa mảng danh sách protected files.');
      }

      const now = new Date().toISOString();
      const records: ProtectedFileRecord[] = [];
      for (const entry of parsed) {
        if (typeof entry !== 'object' || entry === null) continue;
        const obj = entry as Partial<ProtectedFileRecord>;
        const id = extractDriveId(String(obj.fileId || ''));
        if (!id) continue;

        const existing = data.protectedFiles.find((p) => p.fileId === id);
        records.push({
          fileId: id,
          label: String(obj.label || obj.fileName || id).slice(0, 200),
          fileName: String(obj.fileName || obj.label || id).slice(0, 300),
          mimeType: String(obj.mimeType || '').slice(0, 150),
          folderPath: String(obj.folderPath || '').slice(0, 1000),
          webViewLink:
            typeof obj.webViewLink === 'string' &&
            (obj.webViewLink === '' || /^https?:\/\//.test(obj.webViewLink))
              ? obj.webViewLink.slice(0, 500)
              : `https://drive.google.com/file/d/${id}/view`,
          enabled: obj.enabled !== false,
          note: String(obj.note || '').slice(0, 500),
          addedBy: existing ? existing.addedBy : user?.id || profile?.uid || 'demo-admin',
          addedByEmail: (existing ? existing.addedByEmail : profile?.email || user?.email || '').slice(0, 254),
          createdAt: existing ? existing.createdAt : now,
          updatedAt: now,
        });
      }

      if (isDemoMode) {
        records.forEach((r) => demoStore.upsertProtectedFile(r));
      } else if (records.length > 0) {
        const { error } = await supabase!
          .from('protected_files')
          .upsert(records.map(toDbRow), { onConflict: 'file_id' });
        if (error) throw new Error(error.message);
      }

      showToast('success', 'Nhập danh sách thành công', `Đã đồng bộ ${records.length} File ID bảo vệ.`);
    } catch (err: unknown) {
      showToast('error', 'Nhập JSON thất bại', err instanceof Error ? err.message : 'File không hợp lệ');
    }
  };

  const copyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      showToast('info', 'Đã sao chép File ID', id);
    } catch {
      showToast('warning', 'Không thể sao chép tự động');
    }
  };

  const filtered = data.protectedFiles.filter((item) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return `${item.label} ${item.fileName} ${item.fileId} ${item.note} ${item.folderPath}`
      .toLowerCase()
      .includes(q);
  });

  return (
    <div className="space-y-4">
      {isAdmin ? (
        <section className="rounded-xl border border-[var(--color-border)]/60 bg-[var(--color-card)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">Thêm File ID cần cảnh báo khẩn khi bị xóa</h2>
              <p className="text-xs text-[var(--color-muted-foreground)]">
                Dán trực tiếp File ID hoặc nguyên đường link Google Drive — hệ thống sẽ tự tách ID chuẩn.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExport}
                disabled={data.protectedFiles.length === 0}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3 text-xs font-medium text-white hover:bg-[var(--color-secondary)] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xuất JSON</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3 text-xs font-medium text-white hover:bg-[var(--color-secondary)]"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Nhập JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={(e) => void handleImport(e)}
                className="hidden"
              />
            </div>
          </div>

          <form onSubmit={(e) => void handleAdd(e)} className="mt-4 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex-1">
                <label htmlFor="pf-id-input" className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                  File ID hoặc Link Google Drive *
                </label>
                <input
                  id="pf-id-input"
                  type="text"
                  required
                  value={rawInput}
                  onChange={(e) => {
                    setRawInput(e.target.value);
                    setInspected(null);
                  }}
                  placeholder="Ví dụ: https://drive.google.com/file/d/1AbC.../view hoặc 1AbC..."
                  className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 font-mono-tech text-xs text-white placeholder:text-[var(--color-muted-foreground)]"
                />
                {rawInput.trim() && (
                  <p className="mt-1 font-mono-tech text-[11px] text-[var(--color-muted-foreground)]">
                    {parsedId ? (
                      <span className="text-[#22C55E]">ID nhận diện: {parsedId}</span>
                    ) : (
                      <span className="text-red-300">Chưa nhận diện được File ID hợp lệ</span>
                    )}
                  </p>
                )}
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  disabled={!parsedId}
                  onClick={handleInspectLocal}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--color-secondary)] disabled:opacity-50 sm:w-auto"
                >
                  <Sparkles className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
                  <span>Tra cứu tên tệp</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="pf-label" className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                  Tên gợi nhớ / Tên tệp
                </label>
                <input
                  id="pf-label"
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Ví dụ: Sổ cái kế toán 2026.xlsx"
                  className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 text-sm text-white placeholder:text-[var(--color-muted-foreground)]"
                />
              </div>
              <div>
                <label htmlFor="pf-note" className="mb-1 block text-xs font-semibold text-[var(--color-foreground)]">
                  Ghi chú lý do bảo vệ
                </label>
                <input
                  id="pf-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ví dụ: Hồ sơ mật Ban Giám đốc"
                  className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 text-sm text-white placeholder:text-[var(--color-muted-foreground)]"
                />
              </div>
            </div>

            {inspected && (
              <div className="rounded-lg border border-[#22C55E]/40 bg-[#22C55E]/10 p-3 text-xs text-emerald-200">
                <p className="font-semibold">Đã tìm thấy: {inspected.fileName}</p>
                <p className="mt-0.5 font-mono-tech text-[11px]">{inspected.folderPath}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={!parsedId || saving}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 text-xs font-bold text-[var(--color-on-accent)] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? 'Đang lưu...' : 'Thêm vào danh sách bảo vệ khẩn'}</span>
            </button>
          </form>
        </section>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-[var(--color-border)]/60 bg-[var(--color-card)] p-4 text-xs text-[var(--color-muted-foreground)]">
          <Lock className="h-5 w-5 shrink-0 text-[#38BDF8]" aria-hidden="true" />
          <span>
            Tài khoản của bạn có quyền <strong className="text-white">Viewer (Chỉ xem)</strong>. Chỉ Quản trị viên (Admin) mới được thêm, tắt hoặc gỡ File ID khỏi danh sách cảnh báo khẩn.
          </span>
        </div>
      )}

      <section className="rounded-xl border border-[var(--color-border)]/60 bg-[var(--color-card)]">
        <div className="flex flex-col gap-3 border-b border-[var(--color-border)]/50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-white">
              Danh sách File ID đang được bảo vệ ({data.protectedFiles.length})
            </h2>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Bất kỳ tệp nào đang Bật bị xóa hoặc đưa vào thùng rác sẽ lập tức gửi cảnh báo khẩn.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted-foreground)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm tên tệp hoặc File ID..."
              aria-label="Tìm trong danh sách File ID bảo vệ"
              className="min-h-[42px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] pl-9 pr-3 text-xs text-white placeholder:text-[var(--color-muted-foreground)]"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--color-muted-foreground)]">
            Chưa có File ID chỉ định nào trong danh sách.
          </div>
        ) : (
          <div className="divide-y divide-[var(--color-border)]/40">
            {filtered.map((item) => (
              <div
                key={item.fileId}
                className="flex flex-col gap-3 p-4 transition-colors hover:bg-[var(--color-muted)]/40 md:flex-row md:items-center md:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <ShieldCheck
                      className={`h-4 w-4 shrink-0 ${
                        item.enabled ? 'text-[var(--color-accent)]' : 'text-[var(--color-muted-foreground)]'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="font-semibold text-white break-words">{item.label}</span>
                    <span
                      className={`rounded px-2 py-0.5 font-mono-tech text-[10px] font-bold ${
                        item.enabled
                          ? 'bg-[#22C55E]/20 text-[#22C55E]'
                          : 'bg-[var(--color-muted)] text-[var(--color-muted-foreground)]'
                      }`}
                    >
                      {item.enabled ? 'ĐANG BẢO VỆ' : 'TẠM TẮT'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 font-mono-tech text-xs text-[var(--color-muted-foreground)]">
                    <span className="break-all">ID: {item.fileId}</span>
                    <button
                      type="button"
                      onClick={() => void copyId(item.fileId)}
                      aria-label={`Sao chép File ID ${item.fileId}`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg hover:bg-[var(--color-secondary)] hover:text-white active:opacity-80"
                    >
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  {item.folderPath && (
                    <p className="truncate font-mono-tech text-[11px] text-[var(--color-muted-foreground)]">
                      {item.folderPath}
                    </p>
                  )}
                  {item.note && <p className="text-xs text-slate-300">Ghi chú: {item.note}</p>}
                  <p className="font-mono-tech text-[11px] text-[var(--color-muted-foreground)]">
                    Thêm bởi {item.addedByEmail || item.addedBy} lúc {formatVietnamDateTime(item.createdAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {item.webViewLink && (
                    <a
                      href={item.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Mở ${item.label} trên Google Drive`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3 text-xs font-medium text-white hover:bg-[var(--color-secondary)]"
                    >
                      <span>Mở Drive</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}

                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === item.fileId}
                        onClick={() => void handleToggle(item)}
                        className="min-h-[44px] rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 text-xs font-medium text-white hover:bg-[var(--color-secondary)] active:opacity-80 disabled:opacity-50"
                      >
                        {item.enabled ? 'Tạm tắt' : 'Bật lại'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.fileId}
                        onClick={() => void handleDelete(item)}
                        aria-label={`Gỡ ${item.label} khỏi danh sách bảo vệ`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#EF4444]/60 bg-[#EF4444]/15 px-2.5 text-red-300 hover:bg-[#EF4444]/25 active:opacity-80 disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
