import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DriveEventRecord } from '../types/drive';
import { formatVietnamShortDay } from '../lib/format';

interface ActivityChartProps {
  events: DriveEventRecord[];
}

interface DailyBucket {
  key: string;
  label: string;
  created: number;
  modified: number;
  deleted: number;
}

export function ActivityChart({ events }: ActivityChartProps) {
  const data = useMemo<DailyBucket[]>(() => {
    const buckets: DailyBucket[] = [];
    const map = new Map<string, DailyBucket>();

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(Date.now() - offset * 86_400_000);
      const label = formatVietnamShortDay(d.toISOString());
      const bucket: DailyBucket = {
        key: label,
        label,
        created: 0,
        modified: 0,
        deleted: 0,
      };
      buckets.push(bucket);
      map.set(label, bucket);
    }

    for (const ev of events) {
      const label = formatVietnamShortDay(ev.detectedAt);
      const bucket = map.get(label);
      if (!bucket) continue;
      if (ev.eventType === 'CREATED' || ev.eventType === 'RESTORED') {
        bucket.created += 1;
      } else if (ev.eventType === 'DELETED' || ev.eventType === 'TRASHED') {
        bucket.deleted += 1;
      } else {
        bucket.modified += 1;
      }
    }

    return buckets;
  }, [events]);

  const totals = useMemo(
    () =>
      data.reduce(
        (acc, row) => ({
          created: acc.created + row.created,
          modified: acc.modified + row.modified,
          deleted: acc.deleted + row.deleted,
        }),
        { created: 0, modified: 0, deleted: 0 }
      ),
    [data]
  );

  return (
    <section
      aria-label="Biểu đồ biến động 7 ngày gần nhất"
      className="rounded-xl border border-[var(--color-border)]/60 bg-[var(--color-card)] p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-white">Biến động Google Drive (7 ngày qua)</h2>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            Tổng 7 ngày: +{totals.created} thêm mới • {totals.modified} sửa/đổi tên • {totals.deleted} xóa/thùng rác
          </p>
        </div>
      </div>

      <div className="h-[220px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: '#94A3B8', fontSize: 12, fontFamily: 'Fira Code, monospace' }}
              axisLine={{ stroke: '#475569' }}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: '#94A3B8', fontSize: 12, fontFamily: 'Fira Code, monospace' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0F172A',
                borderColor: '#475569',
                borderRadius: '8px',
                color: '#F8FAFC',
                fontSize: '12px',
              }}
            />
            <Legend
              wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }}
              iconType="square"
            />
            <Bar dataKey="created" name="Thêm mới" fill="#22C55E" radius={[4, 4, 0, 0]} />
            <Bar dataKey="modified" name="Sửa / Đổi tên / Di chuyển" fill="#38BDF8" radius={[4, 4, 0, 0]} />
            <Bar dataKey="deleted" name="Xóa / Thùng rác" fill="#EF4444" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
