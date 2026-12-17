import { ShieldCheck, UserCheck } from 'lucide-react';
import { formatDateVi, ROLE_META, STATUS_META } from '../components/employees/employeeDisplay';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/useAuth';

export function EmployeeProfilePage() {
  const { currentUser } = useAuth();

  if (!currentUser) return null;

  const statusMeta = STATUS_META[currentUser.status];
  const roleMeta = ROLE_META[currentUser.account_role];

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              <UserCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">{currentUser.full_name}</h1>
              <p className="text-xs text-slate-500">
                Mã nhân viên: <span className="font-mono font-semibold">{currentUser.employee_code}</span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone={statusMeta.tone}>{statusMeta.label}</StatusBadge>
            <StatusBadge tone={roleMeta.tone} dot={false}>
              {roleMeta.label}
            </StatusBadge>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">Thông tin hồ sơ cá nhân</h2>
        <p className="mt-1 text-xs text-slate-500">
          Nếu cần điều chỉnh thông tin cá nhân hoặc mật khẩu, vui lòng liên hệ Quản lý nhà hàng.
        </p>

        <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-50 p-3.5">
            <dt className="text-xs text-slate-500">Chức vụ</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {currentUser.position_name}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <dt className="text-xs text-slate-500">Khu vực phụ trách</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">{currentUser.area_name}</dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <dt className="text-xs text-slate-500">Số điện thoại</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {currentUser.phone || '--'}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <dt className="text-xs text-slate-500">Email đăng nhập</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {currentUser.email || '--'}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <dt className="text-xs text-slate-500">Ngày bắt đầu làm việc</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {formatDateVi(currentUser.start_date)}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <dt className="text-xs text-slate-500">Tên đăng nhập</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {currentUser.username || '--'}
            </dd>
          </div>
        </dl>

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            Bảo mật RLS được kích hoạt: bạn chỉ có quyền xem hồ sơ của chính mình.
          </span>
        </div>
      </section>
    </div>
  );
}
