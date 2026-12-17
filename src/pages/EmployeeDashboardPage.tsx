import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CalendarClock,
  Camera,
  CheckCircle2,
  CheckSquare,
  Clock,
  FileEdit,
  Loader2,
  UserCheck,
} from 'lucide-react';
import { AttendanceFlowModal } from '../components/attendance/AttendanceFlowModal';
import { formatDateTimeVi } from '../components/employees/employeeDisplay';
import { StageBanner } from '../components/ui/StageBanner';
import { StatCard } from '../components/ui/StatCard';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/useAuth';
import { fetchMyAdjustmentRequests } from '../services/adjustmentService';
import {
  fetchAttendanceRecords,
  findAttendanceForAssignment,
} from '../services/attendanceService';
import { fetchShiftAssignments } from '../services/shiftService';
import type { AttendanceRecord, ShiftAssignment } from '../types/database';
import { formatShortTime, toLocalIsoDate } from '../utils/dateUtils';

export function EmployeeDashboardPage() {
  const { currentUser } = useAuth();
  const [todayAssignments, setTodayAssignments] = useState<ShiftAssignment[]>([]);
  const [monthRecords, setMonthRecords] = useState<AttendanceRecord[]>([]);
  const [pendingRequests, setPendingRequests] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [modalState, setModalState] = useState<{
    mode: 'check_in' | 'check_out';
    assignment: ShiftAssignment;
  } | null>(null);

  const todayStr = toLocalIsoDate(new Date());
  const monthStart = `${todayStr.slice(0, 7)}-01`;

  const loadDashboard = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const [todayShifts, records, requests] = await Promise.all([
        fetchShiftAssignments(todayStr, todayStr, currentUser.id),
        fetchAttendanceRecords(monthStart, todayStr, currentUser.id),
        fetchMyAdjustmentRequests(currentUser.id),
      ]);
      setTodayAssignments(todayShifts);
      setMonthRecords(records);
      setPendingRequests(requests.filter((r) => r.status === 'pending').length);
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể tải dữ liệu chấm công.',
      });
    } finally {
      setLoading(false);
    }
  }, [currentUser, todayStr, monthStart]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  if (!currentUser) return null;

  const totalMonthHours = (
    monthRecords.reduce((sum, r) => sum + (r.total_work_minutes || 0), 0) / 60
  ).toFixed(1);
  const completedCount = monthRecords.filter((r) => r.status === 'completed').length;

  const todayLabel = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium capitalize text-slate-500">{todayLabel}</p>
            <h1 className="mt-1 text-xl font-bold text-slate-900">
              Xin chào, {currentUser.full_name}
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              {currentUser.employee_code} • {currentUser.position_name} • {currentUser.area_name}
            </p>
          </div>
          <StatusBadge tone="success">Đang hoạt động</StatusBadge>
        </div>
      </section>

      <StageBanner />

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
          <button
            type="button"
            onClick={() => setToast(null)}
            className="font-semibold opacity-70 hover:opacity-100"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Ca làm hôm nay */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Ca làm hôm nay ({todayStr})</h2>
          <Link to="/employee/shifts" className="text-xs font-semibold text-emerald-700 hover:underline">
            Xem lịch tuần
          </Link>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            Đang tải ca làm...
          </div>
        ) : todayAssignments.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
            Hôm nay bạn chưa có ca làm được phân công.
          </div>
        ) : (
          <div className="space-y-3">
            {todayAssignments.map((assign) => {
              const rec = findAttendanceForAssignment(monthRecords, assign);
              const checkedIn = Boolean(rec?.check_in_at);
              const checkedOut = Boolean(rec?.check_out_at);

              return (
                <div
                  key={assign.id}
                  className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {assign.shift_name} ({formatShortTime(assign.start_time)} –{' '}
                        {formatShortTime(assign.end_time)})
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Khu vực: <strong>{assign.area_name}</strong>
                        {assign.requires_common_photo && ' • Có chụp ảnh chung toàn quán'}
                      </p>
                    </div>
                    {checkedOut ? (
                      <StatusBadge tone="success">Đã hoàn tất ca</StatusBadge>
                    ) : checkedIn ? (
                      <StatusBadge tone="warning">Đang trong ca</StatusBadge>
                    ) : (
                      <StatusBadge tone="neutral">Chưa chấm công</StatusBadge>
                    )}
                  </div>

                  {rec && (
                    <div className="grid grid-cols-1 gap-2 rounded-xl bg-white p-3 text-xs sm:grid-cols-2">
                      <div>
                        <span className="text-slate-500">Giờ đầu ca: </span>
                        <span className="font-semibold text-slate-900">
                          {formatDateTimeVi(rec.check_in_at)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">Giờ kết ca: </span>
                        <span className="font-semibold text-slate-900">
                          {formatDateTimeVi(rec.check_out_at)}
                        </span>
                      </div>
                    </div>
                  )}

                  {!checkedOut && (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {!checkedIn ? (
                        <button
                          type="button"
                          onClick={() => setModalState({ mode: 'check_in', assignment: assign })}
                          className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 sm:col-span-2"
                        >
                          <Camera className="h-4 w-4" />
                          Chấm công đầu ca
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setModalState({ mode: 'check_out', assignment: assign })}
                          className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 sm:col-span-2"
                        >
                          <CheckSquare className="h-4 w-4" />
                          Kết ca & Checklist bàn giao
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          label="Tổng giờ làm tháng này"
          value={`${totalMonthHours} giờ`}
          hint="Tổng hợp từ các ca đã hoàn thành"
          icon={<Clock className="h-5 w-5" />}
          tone="success"
        />
        <StatCard
          label="Ca đã hoàn thành"
          value={String(completedCount)}
          hint="Trong tháng hiện tại"
          icon={<CalendarClock className="h-5 w-5" />}
          tone="default"
        />
        <StatCard
          label="Yêu cầu sửa giờ chờ duyệt"
          value={String(pendingRequests)}
          hint="Xem trạng thái tại mục Lịch sử"
          icon={<FileEdit className="h-5 w-5" />}
          tone="warning"
        />
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Link
          to="/employee/shifts"
          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-emerald-300"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <CalendarClock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">Ca làm được phân công</p>
            <p className="text-xs text-slate-500">Lịch ngày và tuần</p>
          </div>
        </Link>

        <Link
          to="/employee/history"
          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-emerald-300"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <FileEdit className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">Lịch sử & Sửa giờ công</p>
            <p className="text-xs text-slate-500">Gửi yêu cầu kèm lý do</p>
          </div>
        </Link>

        <Link
          to="/employee/profile"
          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-emerald-300"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <UserCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">Thông tin cá nhân</p>
            <p className="text-xs text-slate-500">Mã NV, chức vụ, khu vực</p>
          </div>
        </Link>
      </section>

      {modalState && currentUser.auth_user_id && (
        <AttendanceFlowModal
          mode={modalState.mode}
          assignment={modalState.assignment}
          authUserId={currentUser.auth_user_id}
          onClose={() => setModalState(null)}
          onCompleted={async (message) => {
            setModalState(null);
            setToast({ type: 'success', message });
            await loadDashboard();
          }}
        />
      )}
    </div>
  );
}
