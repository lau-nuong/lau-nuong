import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock3,
  FileSpreadsheet,
  MapPin,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { StageBanner } from '../components/ui/StageBanner';
import { StatCard } from '../components/ui/StatCard';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/useAuth';
import { fetchAllAdjustmentRequests } from '../services/adjustmentService';
import { fetchAttendanceRecords } from '../services/attendanceService';
import { fetchEmployees } from '../services/employeeService';
import type { AdjustmentRequestItem, AttendanceRecord, EmployeeProfile } from '../types/database';
import { toLocalIsoDate } from '../utils/dateUtils';

const ADMIN_MODULES = [
  {
    to: '/admin/employees',
    title: 'Quản lý nhân viên',
    description: 'Thêm, sửa, khóa/mở khóa, phân quyền ADMIN / Ca trưởng / Nhân viên và lưu lịch sử.',
    icon: <Users className="h-5 w-5 text-emerald-600" />,
  },
  {
    to: '/admin/shifts',
    title: 'Ca làm, Khu vực & GPS',
    description: 'Tạo ca làm, phân ca ngày/tuần, cấu hình bán kính GPS và checklist bàn giao.',
    icon: <CalendarClock className="h-5 w-5 text-emerald-600" />,
  },
  {
    to: '/admin/attendance',
    title: 'Giám sát chấm công, Ảnh & GPS',
    description: 'Kiểm tra giờ vào/ra, xác nhận ngoại lệ GPS, đối chiếu ảnh đầu ca và kết ca.',
    icon: <MapPin className="h-5 w-5 text-amber-600" />,
  },
  {
    to: '/admin/reports',
    title: 'Duyệt sửa công & Xuất Excel',
    description: 'Duyệt yêu cầu sửa công, lịch sử chỉnh sửa bất biến và xuất báo cáo Excel 6 sheet.',
    icon: <FileSpreadsheet className="h-5 w-5 text-slate-700" />,
  },
];

export function AdminDashboardPage() {
  const { currentUser } = useAuth();
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [todayRecords, setTodayRecords] = useState<AttendanceRecord[]>([]);
  const [requests, setRequests] = useState<AdjustmentRequestItem[]>([]);
  const [loadingStats, setLoadingStats] = useState(true);

  const todayStr = toLocalIsoDate(new Date());

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchEmployees(),
      fetchAttendanceRecords(todayStr, todayStr),
      fetchAllAdjustmentRequests(),
    ])
      .then(([empList, recs, reqs]) => {
        if (!active) return;
        setEmployees(empList);
        setTodayRecords(recs);
        setRequests(reqs);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingStats(false);
      });
    return () => {
      active = false;
    };
  }, [todayStr]);

  const activeEmployees = employees.filter((e) => e.status === 'active' && !e.is_locked).length;
  const currentlyCheckedIn = todayRecords.filter(
    (r) => r.status === 'checked_in' && !r.check_out_at,
  ).length;
  const pendingReviewCount =
    todayRecords.filter((r) => r.gps_exception_status === 'pending').length +
    requests.filter((r) => r.status === 'pending').length;
  const lateOrEarlyToday = todayRecords.filter(
    (r) => r.late_minutes > 0 || r.early_leave_minutes > 0,
  ).length;

  const todayLabel = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Dashboard Quản lý</h1>
            <StatusBadge tone="success">ADMIN</StatusBadge>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Xin chào <span className="font-semibold text-slate-900">{currentUser?.full_name}</span> •{' '}
            <span className="capitalize">{todayLabel}</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/admin/employees"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
          >
            <Users className="h-4 w-4" />
            Quản lý nhân viên
          </Link>
          <Link
            to="/admin/shifts"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <CalendarClock className="h-4 w-4" />
            Phân ca
          </Link>
        </div>
      </section>

      <StageBanner />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Đang trong ca hôm nay"
          value={loadingStats ? '...' : String(currentlyCheckedIn)}
          hint={`Tổng ${todayRecords.length} lượt chấm công hôm nay`}
          icon={<CheckCircle2 className="h-5 w-5" />}
          tone="success"
        />
        <StatCard
          label="Chờ duyệt GPS / Sửa công"
          value={loadingStats ? '...' : String(pendingReviewCount)}
          hint="Ngoại lệ GPS hôm nay + yêu cầu sửa giờ công"
          icon={<Clock3 className="h-5 w-5" />}
          tone="warning"
        />
        <StatCard
          label="Đi trễ / Về sớm hôm nay"
          value={loadingStats ? '...' : String(lateOrEarlyToday)}
          hint="Đối chiếu theo thời gian máy chủ PostgreSQL"
          icon={<AlertTriangle className="h-5 w-5" />}
          tone="danger"
        />
        <StatCard
          label="Nhân sự đang hoạt động"
          value={loadingStats ? '...' : String(activeEmployees)}
          hint={`Tổng ${employees.length} hồ sơ trong hệ thống`}
          icon={<Users className="h-5 w-5" />}
          tone="default"
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">Phân hệ quản trị</h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {ADMIN_MODULES.map((mod) => (
            <Link
              key={mod.to}
              to={mod.to}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:border-emerald-300 hover:shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50">
                    {mod.icon}
                  </div>
                  <StatusBadge tone="success" dot={false}>
                    Sẵn sàng
                  </StatusBadge>
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900 group-hover:text-emerald-700">
                  {mod.title}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{mod.description}</p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <span>Mở phân hệ</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-600" />
          <h2 className="text-base font-bold text-slate-900">Nguyên tắc bảo mật & dữ liệu</h2>
        </div>
        <ul className="mt-3 space-y-2 text-sm text-slate-600">
          <li className="flex items-start gap-2">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
            <span>Service Role Key chỉ nằm ở backend bảo mật, không bao giờ lộ ra trình duyệt.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
            <span>Ảnh chấm công lưu trong private bucket, thời gian và GPS kiểm tra trên PostgreSQL server.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
            <span>Lịch sử điều chỉnh giờ công và dữ liệu nhân viên cũ được bảo toàn bất biến.</span>
          </li>
        </ul>
      </section>
    </div>
  );
}
