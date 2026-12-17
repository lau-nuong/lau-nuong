import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileEdit,
  Loader2,
  X,
} from 'lucide-react';
import { formatDateTimeVi, formatDateVi } from '../components/employees/employeeDisplay';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/useAuth';
import {
  fetchMyAdjustmentRequests,
  submitAdjustmentRequest,
} from '../services/adjustmentService';
import { fetchAttendanceRecords } from '../services/attendanceService';
import type { AdjustmentRequestItem, AttendanceRecord } from '../types/database';
import { toDateTimeLocalInput, toLocalIsoDate } from '../utils/dateUtils';

export function EmployeeHistoryPage() {
  const { currentUser } = useAuth();
  const today = toLocalIsoDate(new Date());
  const defaultStart = `${today.slice(0, 7)}-01`;

  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(today);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [requests, setRequests] = useState<AdjustmentRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Request modal
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [reqIn, setReqIn] = useState('');
  const [reqOut, setReqOut] = useState('');
  const [reqReason, setReqReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const [recs, reqs] = await Promise.all([
        fetchAttendanceRecords(startDate, endDate, currentUser.id),
        fetchMyAdjustmentRequests(currentUser.id),
      ]);
      setRecords(recs);
      setRequests(reqs);
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không tải được lịch sử chấm công.',
      });
    } finally {
      setLoading(false);
    }
  }, [currentUser, startDate, endDate]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const totalHours = (
    records.reduce((sum, r) => sum + (r.total_work_minutes || 0), 0) / 60
  ).toFixed(1);

  const openRequestModal = (rec: AttendanceRecord) => {
    setEditingRecord(rec);
    setReqIn(toDateTimeLocalInput(rec.check_in_at));
    setReqOut(toDateTimeLocalInput(rec.check_out_at));
    setReqReason('');
  };

  const handleSubmitRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser || !editingRecord) return;
    setSubmitting(true);
    try {
      await submitAdjustmentRequest({
        attendance_id: editingRecord.id,
        employee_id: currentUser.id,
        requested_check_in_at: reqIn ? new Date(reqIn).toISOString() : null,
        requested_check_out_at: reqOut ? new Date(reqOut).toISOString() : null,
        reason: reqReason,
      });
      setEditingRecord(null);
      setToast({
        type: 'success',
        message: 'Đã gửi yêu cầu sửa giờ công. Vui lòng chờ Quản lý xét duyệt.',
      });
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không gửi được yêu cầu.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Lịch sử chấm công & Sửa giờ</h1>
          <p className="mt-1 text-xs text-slate-500">
            Tổng giờ làm trong kỳ: <strong className="text-emerald-700">{totalHours} giờ</strong>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
          />
        </div>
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

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          Đang tải lịch sử...
        </div>
      ) : (
        <>
          {/* Attendance Records */}
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Bảng chấm công của bạn</h2>
            {records.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                Chưa có bản ghi chấm công nào trong khoảng ngày này.
              </div>
            ) : (
              records.map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {formatDateVi(rec.work_date)} • {rec.shift_name}
                      </span>
                      <StatusBadge tone={rec.status === 'completed' ? 'success' : 'warning'}>
                        {rec.status === 'completed' ? 'Hoàn thành' : 'Chưa kết ca'}
                      </StatusBadge>
                      {rec.late_minutes > 0 && (
                        <StatusBadge tone="danger">Trễ {rec.late_minutes}p</StatusBadge>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">
                      Vào: {formatDateTimeVi(rec.check_in_at)} | Ra:{' '}
                      {formatDateTimeVi(rec.check_out_at)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">
                      <Clock className="h-3.5 w-3.5" />
                      {(rec.total_work_minutes / 60).toFixed(1)}h
                    </span>
                    <button
                      type="button"
                      onClick={() => openRequestModal(rec)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      <FileEdit className="h-3.5 w-3.5" />
                      Xin sửa giờ
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>

          {/* My Adjustment Requests */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Trạng thái yêu cầu sửa giờ công ({requests.length})
            </h2>
            {requests.length === 0 ? (
              <p className="text-xs text-slate-500">Bạn chưa gửi yêu cầu sửa giờ nào.</p>
            ) : (
              <div className="divide-y divide-slate-200">
                {requests.map((req) => (
                  <div key={req.id} className="space-y-1 py-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {formatDateVi(req.work_date)} • {req.shift_name}
                      </span>
                      <StatusBadge
                        tone={
                          req.status === 'approved'
                            ? 'success'
                            : req.status === 'rejected'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {req.status === 'approved'
                          ? 'Đã duyệt'
                          : req.status === 'rejected'
                            ? 'Từ chối'
                            : 'Chờ duyệt'}
                      </StatusBadge>
                    </div>
                    <p className="text-slate-600">
                      Đề xuất: Vào {formatDateTimeVi(req.requested_check_in_at)} | Ra{' '}
                      {formatDateTimeVi(req.requested_check_out_at)}
                    </p>
                    <p className="text-slate-500">Lý do: {req.reason}</p>
                    {req.review_note && (
                      <p className="text-emerald-700">Phản hồi quản lý: {req.review_note}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Request Modal */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Yêu cầu sửa giờ công</h2>
                <p className="text-xs text-slate-500">
                  {formatDateVi(editingRecord.work_date)} • {editingRecord.shift_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitRequest(e)} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Giờ đầu ca đề xuất
                </label>
                <input
                  type="datetime-local"
                  value={reqIn}
                  onChange={(e) => setReqIn(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Giờ kết ca đề xuất
                </label>
                <input
                  type="datetime-local"
                  value={reqOut}
                  onChange={(e) => setReqOut(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Lý do điều chỉnh <span className="text-red-600">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={reqReason}
                  onChange={(e) => setReqReason(e.target.value)}
                  placeholder="vd: Quên bấm kết ca lúc đóng quán, có báo Ca trưởng..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submitting ? 'Đang gửi...' : 'Gửi yêu cầu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
