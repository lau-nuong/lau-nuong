import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  History,
  Loader2,
  X,
} from 'lucide-react';
import { formatDateTimeVi, formatDateVi } from '../components/employees/employeeDisplay';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/useAuth';
import {
  adminAdjustAttendanceRpc,
  fetchAllAdjustmentRequests,
  fetchAttendanceAuditLogs,
  rejectAdjustmentRequest,
} from '../services/adjustmentService';
import { fetchAttendanceRecords } from '../services/attendanceService';
import { fetchEmployees } from '../services/employeeService';
import { exportAttendanceWorkbook } from '../services/excelExportService';
import type {
  AdjustmentRequestItem,
  AttendanceAuditLogItem,
  AttendanceRecord,
  EmployeeProfile,
} from '../types/database';
import { toDateTimeLocalInput, toLocalIsoDate } from '../utils/dateUtils';

type ReportTab = 'requests' | 'records' | 'audit';

export function AdminReportsPage() {
  const { currentUser } = useAuth();
  const today = toLocalIsoDate(new Date());
  const monthStart = `${today.slice(0, 7)}-01`;

  const [tab, setTab] = useState<ReportTab>('requests');
  const [startDate, setStartDate] = useState(monthStart);
  const [endDate, setEndDate] = useState(today);

  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [requests, setRequests] = useState<AdjustmentRequestItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AttendanceAuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Direct adjust / Approve modal
  const [adjustModal, setAdjustModal] = useState<{
    attendanceId: string;
    title: string;
    requestId?: string | null;
    initialIn: string;
    initialOut: string;
    defaultReason: string;
  } | null>(null);
  const [adjIn, setAdjIn] = useState('');
  const [adjOut, setAdjOut] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [submittingAdjust, setSubmittingAdjust] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [emps, recs, reqs, logs] = await Promise.all([
        fetchEmployees(),
        fetchAttendanceRecords(startDate, endDate),
        fetchAllAdjustmentRequests(),
        fetchAttendanceAuditLogs(),
      ]);
      setEmployees(emps);
      setRecords(recs);
      setRequests(reqs);
      setAuditLogs(logs);
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không tải được dữ liệu báo cáo.',
      });
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openAdjust = (opts: {
    attendanceId: string;
    title: string;
    requestId?: string | null;
    checkInIso: string | null;
    checkOutIso: string | null;
    defaultReason?: string;
  }) => {
    setAdjustModal({
      attendanceId: opts.attendanceId,
      title: opts.title,
      requestId: opts.requestId || null,
      initialIn: toDateTimeLocalInput(opts.checkInIso),
      initialOut: toDateTimeLocalInput(opts.checkOutIso),
      defaultReason: opts.defaultReason || '',
    });
    setAdjIn(toDateTimeLocalInput(opts.checkInIso));
    setAdjOut(toDateTimeLocalInput(opts.checkOutIso));
    setAdjReason(opts.defaultReason || '');
  };

  const handleAdjustSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!adjustModal) return;
    setSubmittingAdjust(true);
    try {
      await adminAdjustAttendanceRpc({
        attendanceId: adjustModal.attendanceId,
        newCheckInAt: adjIn ? new Date(adjIn).toISOString() : null,
        newCheckOutAt: adjOut ? new Date(adjOut).toISOString() : null,
        reason: adjReason,
        requestId: adjustModal.requestId,
      });
      setAdjustModal(null);
      setToast({
        type: 'success',
        message: 'Đã cập nhật giờ công và lưu lịch sử chỉnh sửa bất biến.',
      });
      await loadAll();
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể chỉnh sửa giờ công.',
      });
    } finally {
      setSubmittingAdjust(false);
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      await exportAttendanceWorkbook({
        startDate,
        endDate,
        employees,
        records,
        auditLogs,
      });
      setToast({ type: 'success', message: 'Đã xuất file Excel đầy đủ 6 bảng báo cáo.' });
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể xuất file Excel.',
      });
    } finally {
      setExporting(false);
    }
  };

  const pendingRequests = requests.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
            Sửa công, Lịch sử chỉnh sửa & Xuất Excel
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Duyệt yêu cầu sửa công, chỉnh sửa trực tiếp (luôn lưu bản gốc bất biến) và xuất Excel.
          </p>
        </div>

        <button
          type="button"
          disabled={exporting || loading}
          onClick={() => void handleExportExcel()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
        >
          {exporting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          Xuất Excel (.xlsx)
        </button>
      </section>

      {/* Date Range */}
      <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Từ ngày</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Đến ngày</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setStartDate(today);
            setEndDate(today);
          }}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Hôm nay
        </button>
        <button
          type="button"
          onClick={() => {
            setStartDate(monthStart);
            setEndDate(today);
          }}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Tháng này
        </button>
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

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {(
          [
            ['requests', `Yêu cầu sửa công (${pendingRequests} chờ duyệt)`],
            ['records', `Sửa trực tiếp & Thống kê (${records.length})`],
            ['audit', `Lịch sử chỉnh sửa (${auditLogs.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold ${
              tab === key
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          Đang tải dữ liệu...
        </div>
      ) : tab === 'requests' ? (
        <div className="space-y-3">
          {requests.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              Chưa có yêu cầu sửa công nào.
            </div>
          ) : (
            requests.map((req) => (
              <div
                key={req.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
              >
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-emerald-700">
                      {req.employee_code}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{req.employee_name}</span>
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
                    {formatDateVi(req.work_date)} • {req.shift_name}
                  </p>
                  <p className="text-slate-500">
                    Gốc: {formatDateTimeVi(req.original_check_in_at)} →{' '}
                    {formatDateTimeVi(req.original_check_out_at)}
                  </p>
                  <p className="font-semibold text-amber-800">
                    Đề xuất: {formatDateTimeVi(req.requested_check_in_at)} →{' '}
                    {formatDateTimeVi(req.requested_check_out_at)}
                  </p>
                  <p className="text-slate-700">Lý do nhân viên: {req.reason}</p>
                </div>

                {req.status === 'pending' && currentUser && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        openAdjust({
                          attendanceId: req.attendance_id,
                          title: `Duyệt sửa công: ${req.employee_name}`,
                          requestId: req.id,
                          checkInIso: req.requested_check_in_at || req.original_check_in_at,
                          checkOutIso: req.requested_check_out_at || req.original_check_out_at,
                          defaultReason: `Duyệt theo yêu cầu: ${req.reason}`,
                        })
                      }
                      className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Duyệt & Cập nhật
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const note = window.prompt('Nhập lý do từ chối yêu cầu này:');
                        if (!note) return;
                        void rejectAdjustmentRequest(req.id, currentUser.id, note)
                          .then(() => {
                            setToast({ type: 'success', message: 'Đã từ chối yêu cầu.' });
                            return loadAll();
                          })
                          .catch((err) =>
                            setToast({
                              type: 'error',
                              message: err instanceof Error ? err.message : 'Lỗi từ chối.',
                            }),
                          );
                      }}
                      className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      Từ chối
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : tab === 'records' ? (
        <div className="space-y-3">
          {records.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              Không có bản ghi chấm công trong khoảng thời gian này.
            </div>
          ) : (
            records.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
              >
                <div className="space-y-1 text-xs">
                  <p className="text-sm font-bold text-slate-900">
                    {rec.employee_name} ({rec.employee_code}) • {formatDateVi(rec.work_date)}
                  </p>
                  <p className="text-slate-600">
                    {rec.shift_name} • Vào: {formatDateTimeVi(rec.check_in_at)} | Ra:{' '}
                    {formatDateTimeVi(rec.check_out_at)} • Tổng:{' '}
                    <strong>{(rec.total_work_minutes / 60).toFixed(1)}h</strong>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    openAdjust({
                      attendanceId: rec.id,
                      title: `Sửa giờ trực tiếp: ${rec.employee_name}`,
                      checkInIso: rec.check_in_at,
                      checkOutIso: rec.check_out_at,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Sửa giờ công
                </button>
              </div>
            ))
          )}
        </div>
      ) : (
        /* Immutable Audit Log */
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Lịch sử chỉnh sửa giờ công (Không thể xóa)
            </h2>
          </div>

          {auditLogs.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Chưa có lịch sử chỉnh sửa giờ công nào.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-200">
              {auditLogs.map((log) => (
                <div key={log.id} className="space-y-1 py-3 text-xs">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {log.employee_name} ({log.employee_code}) • Ngày công{' '}
                      {formatDateVi(log.work_date)}
                    </span>
                    <span className="text-slate-500">{formatDateTimeVi(log.edited_at)}</span>
                  </div>
                  <p className="text-slate-500">
                    Giờ gốc: {formatDateTimeVi(log.original_check_in_at)} →{' '}
                    {formatDateTimeVi(log.original_check_out_at)}
                  </p>
                  <p className="font-semibold text-emerald-700">
                    Sau chỉnh sửa: {formatDateTimeVi(log.new_check_in_at)} →{' '}
                    {formatDateTimeVi(log.new_check_out_at)}
                  </p>
                  <p className="text-slate-700">
                    Người sửa: <strong>{log.edited_by_name}</strong> • Lý do: {log.edit_reason}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Adjust Modal */}
      {adjustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-bold text-slate-900">{adjustModal.title}</h2>
              <button
                type="button"
                onClick={() => setAdjustModal(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleAdjustSubmit(e)} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Giờ đầu ca mới
                </label>
                <input
                  type="datetime-local"
                  value={adjIn}
                  onChange={(e) => setAdjIn(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Giờ kết ca mới
                </label>
                <input
                  type="datetime-local"
                  value={adjOut}
                  onChange={(e) => setAdjOut(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Lý do chỉnh sửa (lưu vĩnh viễn) <span className="text-red-600">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="Ghi rõ lý do chỉnh sửa giờ công..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustModal(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingAdjust}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submittingAdjust ? 'Đang lưu...' : 'Lưu chỉnh sửa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
