import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Camera, ChevronLeft, ChevronRight, Loader2, MapPin } from 'lucide-react';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/useAuth';
import { fetchShiftAssignments } from '../services/shiftService';
import type { ShiftAssignment } from '../types/database';
import {
  formatShortTime,
  formatWeekdayDate,
  getWeekBounds,
  shiftAnchorWeek,
  toLocalIsoDate,
} from '../utils/dateUtils';

export function EmployeeShiftsPage() {
  const { currentUser } = useAuth();
  const [anchorDate, setAnchorDate] = useState(() => toLocalIsoDate(new Date()));
  const week = useMemo(() => getWeekBounds(anchorDate), [anchorDate]);
  const [items, setItems] = useState<ShiftAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    setLoading(true);
    fetchShiftAssignments(week.start, week.end, currentUser.id)
      .then((data) => {
        if (active) setItems(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Không thể tải lịch ca.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser, week.start, week.end]);

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Ca làm được phân công</h1>
          <p className="mt-1 text-xs text-slate-500">
            Lịch làm việc theo tuần của bạn tại Nhà hàng Lẩu Nướng Sân Banh
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAnchorDate((d) => shiftAnchorWeek(d, -1))}
            className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-xs font-semibold text-slate-700">
            {week.start} → {week.end}
          </span>
          <button
            type="button"
            onClick={() => setAnchorDate((d) => shiftAnchorWeek(d, 1))}
            className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          Đang tải lịch ca làm...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <CalendarClock className="mx-auto h-9 w-9 text-slate-400" />
          <p className="mt-2 text-sm font-semibold text-slate-800">
            Tuần này bạn chưa có ca làm được phân công
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold uppercase text-emerald-700">
                    {formatWeekdayDate(item.work_date)} ({item.work_date})
                  </p>
                  <h2 className="mt-1 text-base font-bold text-slate-900">
                    {item.shift_name} ({formatShortTime(item.start_time)} –{' '}
                    {formatShortTime(item.end_time)})
                  </h2>
                </div>
                {item.requires_common_photo ? (
                  <StatusBadge tone="warning">
                    <Camera className="h-3 w-3" />
                    Chụp ảnh chung toàn quán
                  </StatusBadge>
                ) : (
                  <StatusBadge tone="success">Ảnh khu vực</StatusBadge>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                  Khu vực: <strong>{item.area_name}</strong>
                </span>
                {item.notes && <span>Ghi chú: {item.notes}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
