import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatDateTimeVi, formatDateVi } from '../components/employees/employeeDisplay';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/useAuth';
import {
  confirmAttendanceRecord,
  fetchAttendanceChecklists,
  fetchAttendanceRecords,
  getSignedPhotoUrl,
  reviewGpsExceptionRpc,
} from '../services/attendanceService';
import type { AttendanceChecklistEntry, AttendanceRecord } from '../types/database';
import { toLocalIsoDate } from '../utils/dateUtils';

type AttendanceFilter = 'all' | 'checked_in' | 'completed' | 'late' | 'early' | 'gps_pending';

export function AdminAttendancePage() {
  const { currentUser } = useAuth();
  const today = toLocalIsoDate(new Date());

  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [filter, setFilter] = useState<AttendanceFilter>('all');
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Detail modal (photos + checklist + GPS review)
  const [selected, setSelected] = useState<AttendanceRecord | null>(null);
  const [photos, setPhotos] = useState<{
    commonIn: string | null;
    areaIn: string | null;
    commonOut: string | null;
    areaOut: string | null;
  }>({ commonIn: null, areaIn: null, commonOut: null, areaOut: null });
  const [checklist, setChecklist] = useState<AttendanceChecklistEntry[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [gpsNote, setGpsNote] = useState('');

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAttendanceRecords(startDate, endDate);
      setRecords(list);
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể tải danh sách chấm công.',
      });
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (filter === 'checked_in') return r.status === 'checked_in' && !r.check_out_at;
      if (filter === 'completed') return r.status === 'completed';
      if (filter === 'late') return r.late_minutes > 0;
      if (filter === 'early') return r.early_leave_minutes > 0;
      if (filter === 'gps_pending') return r.gps_exception_status === 'pending';
      return true;
    });
  }, [records, filter]);

  const openDetail = async (rec: AttendanceRecord) => {
    setSelected(rec);
    setGpsNote(rec.gps_exception_note || '');
    setLoadingDetail(true);
    try {
      const [commonIn, areaIn, commonOut, areaOut, checks] = await Promise.all([
        getSignedPhotoUrl(rec.common_photo_in_path),
        getSignedPhotoUrl(rec.area_photo_in_path),
        getSignedPhotoUrl(rec.common_photo_out_path),
        getSignedPhotoUrl(rec.area_photo_out_path),
        fetchAttendanceChecklists(rec.id),
      ]);
      setPhotos({ commonIn, areaIn, commonOut, areaOut });
      setChecklist(checks);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleReviewGps = async (decision: 'approved' | 'rejected') => {
    if (!selected) return;
    try {
      await reviewGpsExceptionRpc(selected.id, decision, gpsNote);
      setToast({
        type: 'success',
        message:
          decision === 'approved' ? 'Đã duyệt ngoại lệ GPS.' : 'Đã từ chối ngoại lệ GPS.',
      });
      setSelected(null);
      await loadRecords();
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể xử lý ngoại lệ GPS.',
      });
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
          Giám sát chấm công, Ảnh & GPS
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Theo dõi giờ vào/ra, ảnh chụp đầu ca/kết ca từ bucket riêng tư, đi trễ/về sớm và xác nhận ngoại lệ GPS.
        </p>
      </section>

      {toast && (
        <div
          className={`flex items-start justify-between gap-2 rounded-2xl border p-4 text-xs ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <div className="flex items-start gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            )}
            <span>{toast.message}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="font-semibold">
            Đóng
          </button>
        </div>
      )}

      {/* Filters */}
      <section className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Từ ngày</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Đến ngày</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Lọc trạng thái</label>
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as AttendanceFilter)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="all">Tất cả ({records.length})</option>
            <option value="checked_in">Chưa kết ca</option>
            <option value="completed">Đã hoàn thành</option>
            <option value="late">Đi trễ</option>
            <option value="early">Về sớm</option>
            <option value="gps_pending">Ngoại lệ GPS chờ duyệt</option>
          </select>
        </div>
      </section>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          Đang tải dữ liệu chấm công...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          Chưa có dữ liệu chấm công trong khoảng thời gian đã chọn.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rec) => (
            <div
              key={rec.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-emerald-700">
                    {rec.employee_code}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900">{rec.employee_name}</h3>
                  <StatusBadge
                    tone={
                      rec.status === 'completed'
                        ? 'success'
                        : rec.status === 'checked_in'
                          ? 'warning'
                          : 'neutral'
                    }
                  >
                    {rec.status === 'completed'
                      ? 'Hoàn thành'
                      : rec.status === 'checked_in'
                        ? 'Chưa kết ca'
                        : rec.status}
                  </StatusBadge>
                  {rec.late_minutes > 0 && (
                    <StatusBadge tone="danger">Trễ {rec.late_minutes}p</StatusBadge>
                  )}
                  {rec.early_leave_minutes > 0 && (
                    <StatusBadge tone="danger">Về sớm {rec.early_leave_minutes}p</StatusBadge>
                  )}
                  {rec.gps_exception_status === 'pending' && (
                    <StatusBadge tone="warning">Chờ duyệt GPS</StatusBadge>
                  )}
                  {rec.is_confirmed && (
                    <StatusBadge tone="success" dot={false}>
                      Đã chốt công
                    </StatusBadge>
                  )}
                </div>

                <p className="text-xs text-slate-600">
                  {formatDateVi(rec.work_date)} • {rec.shift_name} • {rec.area_name}
                </p>
                <p className="text-xs text-slate-500">
                  Vào: {formatDateTimeVi(rec.check_in_at)} | Ra:{' '}
                  {formatDateTimeVi(rec.check_out_at)} • Tổng:{' '}
                  {(rec.total_work_minutes / 60).toFixed(1)} giờ
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void openDetail(rec)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Ảnh, GPS & Checklist
                </button>
                {!rec.is_confirmed && currentUser && (
                  <button
                    type="button"
                    onClick={() =>
                      void confirmAttendanceRecord(rec.id, currentUser.id)
                        .then(() => {
                          setToast({ type: 'success', message: 'Đã xác nhận công hợp lệ.' });
                          return loadRecords();
                        })
                        .catch((err) =>
                          setToast({
                            type: 'error',
                            message: err instanceof Error ? err.message : 'Lỗi xác nhận.',
                          }),
                        )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Xác nhận công
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white shadow-xl sm:rounded-2xl">
            <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {selected.employee_name} ({selected.employee_code})
                </h2>
                <p className="text-xs text-slate-500">
                  {formatDateVi(selected.work_date)} • {selected.shift_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 p-5">
              {/* GPS Info */}
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-slate-900">
                  <MapPin className="h-4 w-4 text-emerald-600" />
                  Tọa độ GPS đầu ca & kết ca
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <p className="text-slate-500">Đầu ca ({selected.gps_status_in}):</p>
                    {selected.check_in_lat && selected.check_in_lng ? (
                      <a
                        href={`https://www.google.com/maps?q=${selected.check_in_lat},${selected.check_in_lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                      >
                        {selected.check_in_lat.toFixed(5)}, {selected.check_in_lng.toFixed(5)} (±
                        {selected.check_in_accuracy_meters}m)
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span>Không có tọa độ</span>
                    )}
                  </div>
                  <div>
                    <p className="text-slate-500">Kết ca ({selected.gps_status_out || '--'}):</p>
                    {selected.check_out_lat && selected.check_out_lng ? (
                      <a
                        href={`https://www.google.com/maps?q=${selected.check_out_lat},${selected.check_out_lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                      >
                        {selected.check_out_lat.toFixed(5)}, {selected.check_out_lng.toFixed(5)} (±
                        {selected.check_out_accuracy_meters}m)
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span>Chưa có tọa độ kết ca</span>
                    )}
                  </div>
                </div>

                {selected.gps_exception_status !== 'none' && (
                  <div className="mt-2 space-y-2 border-t border-slate-200 pt-3">
                    <p className="font-semibold text-amber-800">
                      Xử lý ngoại lệ GPS (Trạng thái hiện tại: {selected.gps_exception_status})
                    </p>
                    <input
                      type="text"
                      value={gpsNote}
                      onChange={(e) => setGpsNote(e.target.value)}
                      placeholder="Ghi chú lý do duyệt / từ chối ngoại lệ GPS..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleReviewGps('approved')}
                        className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Duyệt ngoại lệ GPS
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReviewGps('rejected')}
                        className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        Từ chối ngoại lệ
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Photos */}
              {loadingDetail ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                  Đang giải mã ảnh từ Storage private bucket...
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    ['Ảnh khu vực đầu ca', photos.areaIn],
                    ['Ảnh chung đầu ca', photos.commonIn],
                    ['Ảnh khu vực kết ca', photos.areaOut],
                    ['Ảnh chung kết ca', photos.commonOut],
                  ].map(([title, url]) => (
                    <div key={title} className="rounded-xl border border-slate-200 p-3">
                      <p className="mb-2 text-xs font-bold text-slate-700">{title}</p>
                      {url ? (
                        <img
                          src={url}
                          alt={String(title)}
                          className="max-h-52 w-full rounded-lg object-cover"
                        />
                      ) : (
                        <p className="py-8 text-center text-xs text-slate-400">Không có ảnh</p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Checklist */}
              {checklist.length > 0 && (
                <div className="rounded-2xl border border-slate-200 p-4">
                  <h3 className="text-xs font-bold text-slate-900">Checklist bàn giao kết ca</h3>
                  <ul className="mt-2 space-y-1.5 text-xs">
                    {checklist.map((item) => (
                      <li key={item.id} className="flex items-center gap-2">
                        <StatusBadge tone={item.is_checked ? 'success' : 'danger'} dot={false}>
                          {item.is_checked ? 'Đã xong' : 'Chưa xong'}
                        </StatusBadge>
                        <span>{item.item_title}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
