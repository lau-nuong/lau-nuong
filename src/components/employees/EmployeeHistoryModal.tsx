import { useEffect, useState } from 'react';
import { CalendarClock, Clock, Loader2, X } from 'lucide-react';
import { fetchEmployeeAttendanceHistory } from '../../services/employeeService';
import type { AttendanceHistoryItem, EmployeeProfile } from '../../types/database';
import { StatusBadge } from '../ui/StatusBadge';
import { formatDateTimeVi, formatDateVi, STATUS_META } from './employeeDisplay';

interface EmployeeHistoryModalProps {
  employee: EmployeeProfile;
  onClose: () => void;
}

export function EmployeeHistoryModal({ employee, onClose }: EmployeeHistoryModalProps) {
  const [records, setRecords] = useState<AttendanceHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchEmployeeAttendanceHistory(employee.id)
      .then((list) => {
        if (active) setRecords(list);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Không thể tải lịch sử làm việc.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [employee.id]);

  const statusMeta = STATUS_META[employee.status];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white shadow-xl sm:rounded-2xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">{employee.full_name}</h2>
              <StatusBadge tone={statusMeta.tone}>{statusMeta.label}</StatusBadge>
              {employee.is_locked && <StatusBadge tone="danger">Đã khóa</StatusBadge>}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {employee.employee_code} • {employee.position_name} • Ngày vào làm:{' '}
              {formatDateVi(employee.start_date)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2">
            <div>
              <span className="text-slate-500">Email: </span>
              <span className="font-semibold text-slate-900">{employee.email || '--'}</span>
            </div>
            <div>
              <span className="text-slate-500">SĐT: </span>
              <span className="font-semibold text-slate-900">{employee.phone || '--'}</span>
            </div>
            <div>
              <span className="text-slate-500">Khu vực: </span>
              <span className="font-semibold text-slate-900">{employee.area_name}</span>
            </div>
            {employee.resigned_at && (
              <div>
                <span className="text-slate-500">Ngày nghỉ việc: </span>
                <span className="font-semibold text-red-700">
                  {formatDateVi(employee.resigned_at)}
                </span>
              </div>
            )}
            {employee.locked_reason && (
              <div className="sm:col-span-2">
                <span className="text-slate-500">Ghi chú khóa: </span>
                <span className="font-medium text-red-700">{employee.locked_reason}</span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Lịch sử chấm công gần đây (tối đa 50 ca)
              </h3>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                Đang tải lịch sử...
              </div>
            ) : error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {error}
              </div>
            ) : records.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                Nhân viên này chưa có dữ liệu chấm công trong hệ thống.
              </div>
            ) : (
              <div className="space-y-2.5">
                {records.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 p-3.5 text-xs sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        {formatDateVi(rec.work_date)} • {rec.shift_name || 'Ca làm'}
                      </p>
                      <p className="mt-0.5 text-slate-500">
                        Vào: {formatDateTimeVi(rec.check_in_at)} | Ra:{' '}
                        {formatDateTimeVi(rec.check_out_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                        <Clock className="h-3.5 w-3.5" />
                        {(rec.total_work_minutes / 60).toFixed(1)} giờ
                      </span>
                      {rec.late_minutes > 0 && (
                        <StatusBadge tone="danger">Trễ {rec.late_minutes}p</StatusBadge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
