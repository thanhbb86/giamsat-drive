import { useMemo, useState } from 'react';
import {
  ExternalLink,
  FileText,
  Folder,
  FolderLock,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { DriveItemRecord } from '../types/drive';
import { formatBytes, formatVietnamDateTime } from '../lib/format';

interface FolderTreeBrowserProps {
  items: DriveItemRecord[];
}

export function FolderTreeBrowser({ items }: FolderTreeBrowserProps) {
  const [scope, setScope] = useState<'ALL' | 'CRITICAL' | 'PROTECTED' | 'REMOVED'>('ALL');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((item) => {
        if (scope === 'ALL' && item.status !== 'ACTIVE') return false;
        if (scope === 'CRITICAL' && (!item.isInCriticalFolder || item.status !== 'ACTIVE')) return false;
        if (scope === 'PROTECTED' && !item.isProtectedFile) return false;
        if (scope === 'REMOVED' && item.status === 'ACTIVE') return false;
        if (q) {
          const hay = `${item.name} ${item.folderPath} ${item.fileId} ${item.lastModifyingUserName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
        return a.folderPath.localeCompare(b.folderPath, 'vi');
      });
  }, [items, scope, query]);

  return (
    <section className="rounded-xl border border-[var(--color-border)]/60 bg-[var(--color-card)]">
      <div className="flex flex-col gap-3 border-b border-[var(--color-border)]/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">Danh sách Tệp & Thư mục đang theo dõi</h2>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {filtered.length} mục khớp điều kiện lọc
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Phạm vi hiển thị thư mục">
            {[
              { id: 'ALL', label: 'Đang hoạt động' },
              { id: 'CRITICAL', label: 'Thư mục khẩn' },
              { id: 'PROTECTED', label: 'File ID bảo vệ' },
              { id: 'REMOVED', label: 'Đã xóa / Thùng rác' },
            ].map((tab) => {
              const active = scope === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setScope(tab.id as typeof scope)}
                  className={`min-h-[38px] rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/20 text-white'
                      : 'border-[var(--color-border)]/60 bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted-foreground)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Lọc nhanh theo tên tệp, đường dẫn thư mục hoặc File ID..."
            aria-label="Tìm tệp hoặc thư mục trong cây giám sát"
            className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] pl-9 pr-3 text-sm text-white placeholder:text-[var(--color-muted-foreground)]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 text-center text-sm text-[var(--color-muted-foreground)]">
          Chưa có tệp hoặc thư mục nào trong danh sách này.
        </div>
      ) : (
        <div className="max-h-[420px] divide-y divide-[var(--color-border)]/35 overflow-y-auto">
          {filtered.slice(0, 200).map((item) => (
            <div
              key={item.fileId}
              className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[var(--color-muted)]/50"
            >
              <div className="flex min-w-0 items-start gap-3">
                {item.isFolder ? (
                  item.isInCriticalFolder ? (
                    <FolderLock className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" aria-hidden="true" />
                  ) : (
                    <Folder className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                  )
                ) : (
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-medium text-white">{item.name}</p>
                    {item.isInCriticalFolder && (
                      <span className="rounded bg-[#EF4444]/20 px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-red-300">
                        KHẨN
                      </span>
                    )}
                    {item.isProtectedFile && (
                      <span className="inline-flex items-center gap-1 rounded bg-[#22C55E]/20 px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-emerald-300">
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        ID BẢO VỆ
                      </span>
                    )}
                    {item.status !== 'ACTIVE' && (
                      <span className="inline-flex items-center gap-1 rounded bg-red-500/25 px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-red-200">
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        {item.status === 'TRASHED' ? 'THÙNG RÁC' : 'ĐÃ XÓA'}
                      </span>
                    )}
                  </div>
                  <p className="truncate font-mono-tech text-[11px] text-[var(--color-muted-foreground)]">
                    {item.folderPath}
                  </p>
                  <p className="mt-0.5 font-mono-tech text-[11px] text-[var(--color-muted-foreground)]">
                    Sửa cuối: {formatVietnamDateTime(item.modifiedTime)} • {formatBytes(item.size)} •{' '}
                    {item.lastModifyingUserName}
                  </p>
                </div>
              </div>

              {item.webViewLink && (
                <a
                  href={item.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Mở ${item.name} trên Google Drive`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border)]/60 text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--color-secondary)] hover:text-white"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
