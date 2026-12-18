import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Download,
  FileText,
  Folder,
  Search,
  ShieldAlert,
  X,
  FilePlus2,
  FileEdit,
  Trash2,
  FolderInput,
  RotateCcw,
  Tag,
} from 'lucide-react';
import { DriveEventRecord, DriveEventType } from '../types/drive';
import {
  downloadCsvUtf8Sig,
  downloadJson,
  formatBytes,
  formatVietnamDateTime,
  getEventTypeLabel,
} from '../lib/format';

interface EventFeedTableProps {
  events: DriveEventRecord[];
  maxRows?: number;
  showFilters?: boolean;
  title?: string;
}

const FILTER_OPTIONS: Array<{ value: 'ALL' | DriveEventType; label: string }> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'CREATED', label: 'Thêm mới' },
  { value: 'MODIFIED', label: 'Sửa nội dung' },
  { value: 'RENAMED', label: 'Đổi tên' },
  { value: 'MOVED', label: 'Di chuyển' },
  { value: 'TRASHED', label: 'Thùng rác' },
  { value: 'DELETED', label: 'Xóa vĩnh viễn' },
];

function EventBadge({ type, severity }: { type: DriveEventType; severity: string }) {
  const Icon =
    type === 'CREATED'
      ? FilePlus2
      : type === 'MODIFIED'
        ? FileEdit
        : type === 'RENAMED'
          ? Tag
          : type === 'MOVED'
            ? FolderInput
            : type === 'RESTORED'
              ? RotateCcw
              : Trash2;

  const toneClass =
    severity === 'CRITICAL' || type === 'DELETED' || type === 'TRASHED'
      ? 'border-[#EF4444]/60 bg-[#EF4444]/15 text-red-300'
      : type === 'CREATED' || type === 'RESTORED'
        ? 'border-[#22C55E]/50 bg-[#22C55E]/15 text-emerald-300'
        : 'border-[#38BDF8]/50 bg-[#38BDF8]/15 text-sky-300';

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium ${toneClass}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{getEventTypeLabel(type)}</span>
    </span>
  );
}

export function EventFeedTable({
  events,
  maxRows,
  showFilters = true,
  title = 'Nhật ký thay đổi Google Drive',
}: EventFeedTableProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | DriveEventType>('ALL');
  const [onlyCritical, setOnlyCritical] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<DriveEventRecord | null>(null);

  useEffect(() => {
    if (!selectedEvent) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedEvent(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedEvent]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const fromMs = dateFrom ? new Date(`${dateFrom}T00:00:00+07:00`).getTime() : null;

    const list = events.filter((ev) => {
      if (typeFilter !== 'ALL' && ev.eventType !== typeFilter) return false;
      if (onlyCritical && ev.severity !== 'CRITICAL' && !ev.isCriticalScope) return false;
      if (fromMs && new Date(ev.eventTime).getTime() < fromMs) return false;
      if (q) {
        const hay = `${ev.fileName} ${ev.fileId} ${ev.folderPath} ${ev.actorName} ${ev.actorEmail} ${ev.details}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return maxRows ? list.slice(0, maxRows) : list;
  }, [events, searchTerm, typeFilter, onlyCritical, dateFrom, maxRows]);

  const handleExportCsv = () => {
    downloadCsvUtf8Sig(
      `driveguard-events-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Thời điểm Drive (UTC+7)',
        'Thời điểm phát hiện (UTC+7)',
        'Loại sự kiện',
        'Mức độ',
        'Tên mục',
        'File ID',
        'Đường dẫn',
        'Người thao tác',
        'Email',
        'Chi tiết',
      ],
      filtered.map((ev) => [
        formatVietnamDateTime(ev.eventTime),
        formatVietnamDateTime(ev.detectedAt),
        getEventTypeLabel(ev.eventType),
        ev.severity,
        ev.fileName,
        ev.fileId,
        ev.folderPath,
        ev.actorName,
        ev.actorEmail,
        ev.details,
      ])
    );
  };

  const handleExportJson = () => {
    downloadJson(`driveguard-events-${new Date().toISOString().slice(0, 10)}.json`, filtered);
  };

  return (
    <section className="rounded-xl border border-[var(--color-border)]/60 bg-[var(--color-card)]">
      <div className="flex flex-col gap-3 border-b border-[var(--color-border)]/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">{title}</h2>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Hiển thị {filtered.length} sự kiện (bấm vào từng dòng để xem chi tiết & mở Google Drive)
            </p>
          </div>
          {showFilters && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filtered.length === 0}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3 text-xs font-medium text-white transition-colors hover:bg-[var(--color-secondary)] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                disabled={filtered.length === 0}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3 text-xs font-medium text-white transition-colors hover:bg-[var(--color-secondary)] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>JSON</span>
              </button>
            </div>
          )}
        </div>

        {showFilters && (
          <div className="space-y-2.5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted-foreground)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Tìm theo tên tệp, File ID, đường dẫn, người chỉnh sửa..."
                  aria-label="Tìm kiếm sự kiện"
                  className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] pl-9 pr-3 text-sm text-white placeholder:text-[var(--color-muted-foreground)]"
                />
              </div>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="Lọc từ ngày"
                className="min-h-[44px] rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 font-mono-tech text-xs text-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Bộ lọc loại sự kiện">
              {FILTER_OPTIONS.map((opt) => {
                const active = typeFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTypeFilter(opt.value)}
                    className={`min-h-[44px] whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors active:opacity-80 ${
                      active
                        ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/20 text-white'
                        : 'border-[var(--color-border)]/70 bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}

              <button
                type="button"
                aria-pressed={onlyCritical}
                onClick={() => setOnlyCritical((v) => !v)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors active:opacity-80 ${
                  onlyCritical
                    ? 'border-[var(--color-destructive)] bg-[var(--color-destructive)]/20 text-red-200'
                    : 'border-[var(--color-border)]/70 bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:text-white'
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5 text-[var(--color-destructive)]" aria-hidden="true" />
                <span>Chỉ mục bảo vệ khẩn</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 text-center text-sm text-[var(--color-muted-foreground)]">
          Chưa có sự kiện thay đổi nào phù hợp bộ lọc hiện tại.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--color-border)]/50 bg-[var(--color-background)]/60 text-xs uppercase tracking-wide text-[var(--color-muted-foreground)]">
                <th className="px-4 py-3 font-semibold">Thời điểm (UTC+7)</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
                <th className="px-4 py-3 font-semibold">Tệp / Thư mục</th>
                <th className="px-4 py-3 font-semibold">Người thực hiện</th>
                <th className="px-4 py-3 font-semibold">Kích thước</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]/35">
              {filtered.map((ev) => (
                <tr
                  key={ev.id}
                  onClick={() => setSelectedEvent(ev)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedEvent(ev);
                    }
                  }}
                  tabIndex={0}
                  className={`cursor-pointer transition-colors hover:bg-[var(--color-muted)]/60 ${
                    ev.severity === 'CRITICAL' ? 'bg-[#EF4444]/8' : ''
                  }`}
                >
                  <td className="whitespace-nowrap px-4 py-3 font-mono-tech text-xs text-[var(--color-foreground)]">
                    {formatVietnamDateTime(ev.eventTime)}
                  </td>
                  <td className="px-4 py-3">
                    <EventBadge type={ev.eventType} severity={ev.severity} />
                  </td>
                  <td className="max-w-[320px] px-4 py-3">
                    <div className="flex items-center gap-2">
                      {ev.isFolder ? (
                        <Folder className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                      ) : (
                        <FileText className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                      )}
                      <span className="truncate font-medium text-white">{ev.fileName}</span>
                      {ev.isCriticalScope && (
                        <span className="shrink-0 rounded bg-[#EF4444]/20 px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-red-300">
                          BẢO VỆ
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate font-mono-tech text-[11px] text-[var(--color-muted-foreground)]">
                      {ev.folderPath}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="truncate text-xs font-medium text-white">{ev.actorName}</p>
                    {ev.actorEmail && (
                      <p className="truncate font-mono-tech text-[11px] text-[var(--color-muted-foreground)]">
                        {ev.actorEmail}
                      </p>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono-tech text-xs text-[var(--color-muted-foreground)]">
                    {formatBytes(ev.size)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Slide-over Detail Panel (App Shell Pattern) */}
      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
          onClick={() => setSelectedEvent(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="event-detail-title"
            className="flex h-full w-full max-w-md flex-col border-l border-[var(--color-border)] bg-[var(--color-card)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--color-border)]/60 p-4">
              <div className="min-w-0">
                <h3 id="event-detail-title" className="truncate text-base font-bold text-white">
                  Chi tiết sự kiện thay đổi
                </h3>
                <p className="font-mono-tech text-xs text-[var(--color-muted-foreground)]">
                  ID: {selectedEvent.fileId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                aria-label="Đóng bảng chi tiết"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)] hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
              <div className="flex items-center gap-2">
                <EventBadge type={selectedEvent.eventType} severity={selectedEvent.severity} />
                {selectedEvent.isCriticalScope && (
                  <span className="rounded bg-[#EF4444]/20 px-2 py-0.5 font-mono-tech text-xs font-bold text-red-300">
                    PHẠM VI KHẨN
                  </span>
                )}
              </div>

              <div className="rounded-lg border border-[var(--color-border)]/50 bg-[var(--color-background)] p-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">Mô tả biến động</p>
                <p className="mt-1 font-medium text-white">{selectedEvent.details}</p>
              </div>

              <dl className="space-y-3 text-xs">
                <div>
                  <dt className="text-[var(--color-muted-foreground)]">Tên hiện tại</dt>
                  <dd className="mt-0.5 font-medium text-white break-all">{selectedEvent.fileName}</dd>
                </div>
                {selectedEvent.previousName && (
                  <div>
                    <dt className="text-[var(--color-muted-foreground)]">Tên trước đó</dt>
                    <dd className="mt-0.5 font-mono-tech text-amber-300 break-all">
                      {selectedEvent.previousName}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-[var(--color-muted-foreground)]">Đường dẫn thư mục</dt>
                  <dd className="mt-0.5 font-mono-tech text-white break-all">
                    {selectedEvent.folderPath}
                  </dd>
                </div>
                {selectedEvent.previousFolderPath &&
                  selectedEvent.previousFolderPath !== selectedEvent.folderPath && (
                    <div>
                      <dt className="text-[var(--color-muted-foreground)]">Đường dẫn trước đó</dt>
                      <dd className="mt-0.5 font-mono-tech text-amber-300 break-all">
                        {selectedEvent.previousFolderPath}
                      </dd>
                    </div>
                  )}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-[var(--color-muted-foreground)]">Thời điểm Drive (UTC+7)</dt>
                    <dd className="mt-0.5 font-mono-tech text-white">
                      {formatVietnamDateTime(selectedEvent.eventTime)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-muted-foreground)]">Thời điểm phát hiện</dt>
                    <dd className="mt-0.5 font-mono-tech text-white">
                      {formatVietnamDateTime(selectedEvent.detectedAt)}
                    </dd>
                  </div>
                </div>
                <div>
                  <dt className="text-[var(--color-muted-foreground)]">Người thao tác</dt>
                  <dd className="mt-0.5 text-white">
                    {selectedEvent.actorName}{' '}
                    {selectedEvent.actorEmail ? `(${selectedEvent.actorEmail})` : ''}
                  </dd>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-[var(--color-muted-foreground)]">Kích thước</dt>
                    <dd className="mt-0.5 font-mono-tech text-white">
                      {formatBytes(selectedEvent.size)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-muted-foreground)]">MIME Type</dt>
                    <dd className="mt-0.5 font-mono-tech text-[var(--color-muted-foreground)] break-all">
                      {selectedEvent.mimeType}
                    </dd>
                  </div>
                </div>
              </dl>
            </div>

            {selectedEvent.webViewLink && (
              <div className="border-t border-[var(--color-border)]/60 p-4">
                <a
                  href={selectedEvent.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 text-sm font-semibold text-[var(--color-on-accent)] transition-opacity hover:opacity-90"
                >
                  <span>Mở trên Google Drive</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
