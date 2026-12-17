import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  ClipboardCheck,
  FileSpreadsheet,
  Flame,
  LayoutDashboard,
  LogOut,
  MapPin,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import type { AccountRole } from '../../types/database';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: ReactNode;
}

const ADMIN_NAV: NavItem[] = [
  {
    to: '/admin',
    label: 'Tổng quan',
    shortLabel: 'Tổng quan',
    icon: <LayoutDashboard className="h-5 w-5" />,
  },
  {
    to: '/admin/employees',
    label: 'Quản lý nhân viên',
    shortLabel: 'Nhân viên',
    icon: <Users className="h-5 w-5" />,
  },
  {
    to: '/admin/shifts',
    label: 'Phân ca làm việc',
    shortLabel: 'Ca làm',
    icon: <CalendarClock className="h-5 w-5" />,
  },
  {
    to: '/admin/attendance',
    label: 'Theo dõi chấm công',
    shortLabel: 'Chấm công',
    icon: <ClipboardCheck className="h-5 w-5" />,
  },
  {
    to: '/admin/reports',
    label: 'Sửa công & Excel',
    shortLabel: 'Báo cáo',
    icon: <FileSpreadsheet className="h-5 w-5" />,
  },
];

const SHIFT_LEADER_NAV: NavItem[] = [
  {
    to: '/employee',
    label: 'Trang chủ chấm công',
    shortLabel: 'Chấm công',
    icon: <LayoutDashboard className="h-5 w-5" />,
  },
  {
    to: '/team',
    label: 'Nhân viên quản lý',
    shortLabel: 'Tổ ca',
    icon: <Users className="h-5 w-5" />,
  },
  {
    to: '/employee/shifts',
    label: 'Ca làm của tôi',
    shortLabel: 'Ca làm',
    icon: <CalendarClock className="h-5 w-5" />,
  },
  {
    to: '/employee/profile',
    label: 'Hồ sơ cá nhân',
    shortLabel: 'Hồ sơ',
    icon: <UserCheck className="h-5 w-5" />,
  },
];

const EMPLOYEE_NAV: NavItem[] = [
  {
    to: '/employee',
    label: 'Trang chủ chấm công',
    shortLabel: 'Chấm công',
    icon: <LayoutDashboard className="h-5 w-5" />,
  },
  {
    to: '/employee/shifts',
    label: 'Ca làm của tôi',
    shortLabel: 'Ca làm',
    icon: <CalendarClock className="h-5 w-5" />,
  },
  {
    to: '/employee/history',
    label: 'Lịch sử & Giờ công',
    shortLabel: 'Lịch sử',
    icon: <ClipboardCheck className="h-5 w-5" />,
  },
  {
    to: '/employee/profile',
    label: 'Hồ sơ cá nhân',
    shortLabel: 'Hồ sơ',
    icon: <UserCheck className="h-5 w-5" />,
  },
];

const ROLE_LABELS: Record<AccountRole, string> = {
  ADMIN: 'ADMIN',
  SHIFT_LEADER: 'CA TRƯỞNG',
  EMPLOYEE: 'NHÂN VIÊN',
};

export function AppShell({ children }: { children: ReactNode }) {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();

  if (!currentUser) {
    return <>{children}</>;
  }

  const navItems =
    currentUser.account_role === 'ADMIN'
      ? ADMIN_NAV
      : currentUser.account_role === 'SHIFT_LEADER'
        ? SHIFT_LEADER_NAV
        : EMPLOYEE_NAV;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-68 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
            <Flame className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">Lẩu Nướng Sân Banh</p>
            <p className="text-xs text-slate-500">Quản lý chấm công</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/admin' || item.to === '/employee'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="space-y-3 border-t border-slate-200 p-4">
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-semibold text-slate-900">
                {currentUser.full_name}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                <ShieldCheck className="h-3 w-3" />
                {ROLE_LABELS[currentUser.account_role]}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {currentUser.employee_code} • {currentUser.position_name}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
          >
            <LogOut className="h-4 w-4" />
            Đăng xuất
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-screen flex-col lg:pl-68">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-sm lg:px-8">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Lẩu Nướng Sân Banh</p>
              <p className="text-[11px] text-slate-500">
                {currentUser.full_name} • {ROLE_LABELS[currentUser.account_role]}
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-2 text-xs text-slate-500 lg:flex">
            <MapPin className="h-4 w-4 text-emerald-600" />
            <span>Nhà hàng Lẩu Nướng Sân Banh • Kết nối Supabase PostgreSQL</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
              title="Đăng xuất"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24 lg:px-8 lg:py-7 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Điều hướng chính"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-sm lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-flow-col auto-cols-fr">
          {navItems.slice(0, 4).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/admin' || item.to === '/employee'}
              className={({ isActive }) =>
                `flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-colors ${
                  isActive ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
                }`
              }
            >
              {item.icon}
              <span className="truncate">{item.shortLabel}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
