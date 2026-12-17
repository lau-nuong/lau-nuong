import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  ClipboardList,
  Edit3,
  History,
  Loader2,
  Lock,
  Plus,
  Search,
  ServerCrash,
  Unlock,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import { EmployeeActionConfirmModal } from '../components/employees/EmployeeActionConfirmModal';
import { EmployeeFormModal } from '../components/employees/EmployeeFormModal';
import { EmployeeHistoryModal } from '../components/employees/EmployeeHistoryModal';
import {
  formatDateTimeVi,
  formatDateVi,
  ROLE_META,
  STATUS_META,
} from '../components/employees/employeeDisplay';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/useAuth';
import {
  checkAdminApiHealth,
  createJobPosition,
  fetchAdminAuditLogs,
  fetchEmployees,
  fetchJobPositions,
  fetchWorkAreas,
} from '../services/employeeService';
import type {
  AdminAuditLog,
  EmployeeProfile,
  EmployeeStatus,
  JobPosition,
  WorkArea,
} from '../types/database';

type TabMode = 'list' | 'audit';
type StatusFilter = 'all' | EmployeeStatus | 'locked';

export function AdminEmployeesPage() {
  const { currentUser } = useAuth();

  const [tab, setTab] = useState<TabMode>('list');
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [areas, setAreas] = useState<WorkArea[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [backendStatus, setBackendStatus] = useState<{
    reachable: boolean;
    configured: boolean;
  } | null>(null);

  // Tìm kiếm, lọc, sắp xếp
  const [searchTerm, setSearchTerm] = useState('');
  const [positionFilter, setPositionFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

  // Thông báo
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Thêm chức vụ nhanh
  const [showPositionBar, setShowPositionBar] = useState(false);
  const [quickPositionName, setQuickPositionName] = useState('');
  const [savingPosition, setSavingPosition] = useState(false);

  // Modals
  const [formState, setFormState] = useState<{
    mode: 'create' | 'edit';
    employee?: EmployeeProfile;
  } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    employee: EmployeeProfile;
    action: 'lock' | 'unlock' | 'resign';
  } | null>(null);
  const [historyEmployee, setHistoryEmployee] = useState<EmployeeProfile | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [empList, posList, areaList, logs, health] = await Promise.all([
        fetchEmployees(),
        fetchJobPositions(),
        fetchWorkAreas(),
        fetchAdminAuditLogs(),
        checkAdminApiHealth(),
      ]);
      setEmployees(empList);
      setPositions(posList);
      setAreas(areaList);
      setAuditLogs(logs);
      setBackendStatus(health);
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể tải dữ liệu nhân viên.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredEmployees = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return employees
      .filter((emp) => {
        if (query) {
          const matchesName = emp.full_name.toLowerCase().includes(query);
          const matchesCode = emp.employee_code.toLowerCase().includes(query);
          if (!matchesName && !matchesCode) return false;
        }

        if (positionFilter !== 'all' && emp.position_id !== positionFilter) {
          return false;
        }

        if (statusFilter === 'locked') {
          if (!emp.is_locked) return false;
        } else if (statusFilter !== 'all' && emp.status !== statusFilter) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        const cmp = a.start_date.localeCompare(b.start_date);
        return sortOrder === 'asc' ? cmp : -cmp;
      });
  }, [employees, searchTerm, positionFilter, statusFilter, sortOrder]);

  const handleQuickAddPosition = async () => {
    if (!currentUser) return;
    const clean = quickPositionName.trim();
    if (!clean) {
      setToast({ type: 'error', message: 'Vui lòng nhập tên chức vụ muốn thêm.' });
      return;
    }

    setSavingPosition(true);
    try {
      const created = await createJobPosition(clean, currentUser.id);
      setPositions((prev) => [...prev, created]);
      setQuickPositionName('');
      setShowPositionBar(false);
      setToast({ type: 'success', message: `Đã thêm chức vụ "${created.name}".` });
      const logs = await fetchAdminAuditLogs();
      setAuditLogs(logs);
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể thêm chức vụ.',
      });
    } finally {
      setSavingPosition(false);
    }
  };

  if (!currentUser) return null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Quản lý nhân viên</h1>
          <p className="mt-1 text-sm text-slate-600">
            Quản lý hồ sơ nhân sự, tài khoản đăng nhập, phân quyền và lịch sử làm việc.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setShowPositionBar((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" />
            Thêm chức vụ
          </button>
          <button
            type="button"
            onClick={() => setFormState({ mode: 'create' })}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700"
          >
            <UserPlus className="h-4 w-4" />
            Thêm nhân viên
          </button>
        </div>
      </section>

      {/* Cảnh báo nếu backend Admin API chưa chạy hoặc chưa cấu hình */}
      {backendStatus && (!backendStatus.reachable || !backendStatus.configured) && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
          <ServerCrash className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <p className="font-bold">
              {!backendStatus.reachable
                ? 'Chưa bật Backend Quản trị bảo mật (cổng 5174)'
                : 'Backend Quản trị chưa cấu hình SUPABASE_SERVICE_ROLE_KEY'}
            </p>
            <p>
              Việc tạo tài khoản Supabase Auth, đặt lại mật khẩu và khóa tài khoản yêu cầu backend riêng để không lộ Service Role Key trên trình duyệt. Hãy cấu hình{' '}
              <code className="rounded bg-amber-100 px-1 py-0.5">attendance-app/server/.env</code> và chạy{' '}
              <code className="rounded bg-amber-100 px-1 py-0.5">npm run dev:server</code>.
            </p>
          </div>
        </div>
      )}

      {/* Quick Add Position Bar */}
      {showPositionBar && (
        <div className="flex flex-col gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center">
          <input
            type="text"
            value={quickPositionName}
            onChange={(e) => setQuickPositionName(e.target.value)}
            placeholder="Nhập tên chức vụ mới (vd: Phụ bếp, Bảo vệ sân banh)..."
            className="flex-1 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={savingPosition}
              onClick={() => void handleQuickAddPosition()}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {savingPosition ? 'Đang lưu...' : 'Lưu chức vụ'}
            </button>
            <button
              type="button"
              onClick={() => setShowPositionBar(false)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`flex items-start justify-between gap-3 rounded-2xl border p-4 text-sm ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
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
            className="text-xs font-semibold opacity-70 hover:opacity-100"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('list')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            tab === 'list'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="h-4 w-4" />
          Danh sách nhân viên ({employees.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            tab === 'audit'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ClipboardList className="h-4 w-4" />
          Nhật ký quản trị ({auditLogs.length})
        </button>
      </div>

      {tab === 'list' ? (
        <>
          {/* Search & Filters */}
          <section className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm theo tên hoặc mã NV..."
                className="w-full rounded-xl border border-slate-300 py-2.5 pr-3 pl-10 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <select
              value={positionFilter}
              onChange={(e) => setPositionFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
            >
              <option value="all">Tất cả chức vụ</option>
              {positions.map((pos) => (
                <option key={pos.id} value={pos.id}>
                  {pos.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang làm</option>
              <option value="on_leave">Tạm nghỉ</option>
              <option value="resigned">Đã nghỉ</option>
              <option value="locked">Đang bị khóa</option>
            </select>

            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowUpDown className="h-4 w-4 text-slate-500" />
              Ngày vào làm: {sortOrder === 'desc' ? 'Mới nhất' : 'Cũ nhất'}
            </button>
          </section>

          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-12 text-sm text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
              Đang tải danh sách nhân viên từ Supabase...
            </div>
          ) : filteredEmployees.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <Users className="mx-auto h-9 w-9 text-slate-400" />
              <p className="mt-3 text-sm font-semibold text-slate-800">
                Không tìm thấy nhân viên phù hợp
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Thử thay đổi từ khóa tìm kiếm hoặc bấm &ldquo;Thêm nhân viên&rdquo; để tạo hồ sơ mới.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:block">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3.5">Mã NV</th>
                        <th className="px-4 py-3.5">Họ và tên</th>
                        <th className="px-4 py-3.5">Liên hệ / Tài khoản</th>
                        <th className="px-4 py-3.5">Vị trí công việc</th>
                        <th className="px-4 py-3.5">Ngày bắt đầu</th>
                        <th className="px-4 py-3.5">Trạng thái</th>
                        <th className="px-4 py-3.5">Quyền</th>
                        <th className="px-4 py-3.5 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredEmployees.map((emp) => {
                        const statusMeta = STATUS_META[emp.status];
                        const roleMeta = ROLE_META[emp.account_role];
                        return (
                          <tr key={emp.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3.5 font-mono text-xs font-bold text-slate-900">
                              {emp.employee_code}
                            </td>
                            <td className="px-4 py-3.5">
                              <p className="font-semibold text-slate-900">{emp.full_name}</p>
                              {emp.username && (
                                <p className="text-xs text-slate-500">@{emp.username}</p>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-xs text-slate-600">
                              <p>{emp.phone || '--'}</p>
                              <p className="text-slate-500">{emp.email || '--'}</p>
                            </td>
                            <td className="px-4 py-3.5 text-xs">
                              <p className="font-semibold text-slate-900">{emp.position_name}</p>
                              <p className="text-slate-500">{emp.area_name}</p>
                            </td>
                            <td className="px-4 py-3.5 text-xs text-slate-600">
                              {formatDateVi(emp.start_date)}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex flex-wrap gap-1.5">
                                <StatusBadge tone={statusMeta.tone}>{statusMeta.label}</StatusBadge>
                                {emp.is_locked && <StatusBadge tone="danger">Đang khóa</StatusBadge>}
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <StatusBadge tone={roleMeta.tone} dot={false}>
                                {roleMeta.label}
                              </StatusBadge>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setFormState({ mode: 'edit', employee: emp })}
                                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                  title="Chỉnh sửa nhân viên"
                                >
                                  <Edit3 className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setHistoryEmployee(emp)}
                                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                  title="Xem lịch sử làm việc"
                                >
                                  <History className="h-4 w-4" />
                                </button>
                                {emp.is_locked ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmState({ employee: emp, action: 'unlock' })
                                    }
                                    className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                                    title="Mở khóa tài khoản"
                                  >
                                    <Unlock className="h-4 w-4" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmState({ employee: emp, action: 'lock' })
                                    }
                                    className="rounded-lg border border-amber-200 bg-amber-50 p-1.5 text-amber-700 hover:bg-amber-100"
                                    title="Tạm khóa tài khoản"
                                  >
                                    <Lock className="h-4 w-4" />
                                  </button>
                                )}
                                {emp.status !== 'resigned' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmState({ employee: emp, action: 'resign' })
                                    }
                                    className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
                                    title="Đánh dấu nghỉ việc"
                                  >
                                    <UserX className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Cards */}
              <div className="space-y-3 lg:hidden">
                {filteredEmployees.map((emp) => {
                  const statusMeta = STATUS_META[emp.status];
                  const roleMeta = ROLE_META[emp.account_role];
                  return (
                    <article
                      key={emp.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-bold text-emerald-700">
                            {emp.employee_code}
                          </span>
                          <h3 className="text-base font-bold text-slate-900">{emp.full_name}</h3>
                          <p className="text-xs text-slate-500">
                            {emp.position_name} • {emp.area_name}
                          </p>
                        </div>
                        <StatusBadge tone={roleMeta.tone} dot={false}>
                          {roleMeta.label}
                        </StatusBadge>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <StatusBadge tone={statusMeta.tone}>{statusMeta.label}</StatusBadge>
                        {emp.is_locked && <StatusBadge tone="danger">Đang khóa</StatusBadge>}
                      </div>

                      <dl className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                        <div>
                          <dt className="text-slate-500">Điện thoại</dt>
                          <dd className="font-medium text-slate-900">{emp.phone || '--'}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Ngày bắt đầu</dt>
                          <dd className="font-medium text-slate-900">
                            {formatDateVi(emp.start_date)}
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-slate-500">Email / Tài khoản</dt>
                          <dd className="truncate font-medium text-slate-900">
                            {emp.email || '--'}
                          </dd>
                        </div>
                      </dl>

                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <button
                          type="button"
                          onClick={() => setFormState({ mode: 'edit', employee: emp })}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryEmployee(emp)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <History className="h-3.5 w-3.5" />
                          Lịch sử
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              employee: emp,
                              action: emp.is_locked ? 'unlock' : 'lock',
                            })
                          }
                          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
                            emp.is_locked
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {emp.is_locked ? (
                            <>
                              <Unlock className="h-3.5 w-3.5" />
                              Mở khóa
                            </>
                          ) : (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              Tạm khóa
                            </>
                          )}
                        </button>
                        {emp.status !== 'resigned' && (
                          <button
                            type="button"
                            onClick={() => setConfirmState({ employee: emp, action: 'resign' })}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2 text-xs font-semibold text-red-700"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            Nghỉ việc
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </>
      ) : (
        /* Audit Log Tab */
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">Nhật ký thao tác quản trị</h2>
          <p className="mt-1 text-xs text-slate-500">
            Ghi nhận tự động mọi thao tác tạo, chỉnh sửa, cấp lại mật khẩu và khóa/mở khóa tài khoản.
          </p>

          {auditLogs.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">Chưa có nhật ký nào.</p>
          ) : (
            <div className="mt-4 divide-y divide-slate-200">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col justify-between gap-2 py-3 text-xs sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{log.summary}</p>
                    <p className="mt-0.5 text-slate-500">
                      Người thực hiện: {log.actor_name || 'Hệ thống'}{' '}
                      {log.actor_code ? `(${log.actor_code})` : ''} • Mã: {log.action}
                    </p>
                  </div>
                  <span className="shrink-0 text-slate-500">
                    {formatDateTimeVi(log.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Modals */}
      {formState && (
        <EmployeeFormModal
          mode={formState.mode}
          employee={formState.employee}
          existingEmployees={employees}
          positions={positions}
          areas={areas}
          actorId={currentUser.id}
          onClose={() => setFormState(null)}
          onPositionCreated={(created) => setPositions((prev) => [...prev, created])}
          onSaved={async (message) => {
            setFormState(null);
            setToast({ type: 'success', message });
            await loadAll();
          }}
        />
      )}

      {confirmState && (
        <EmployeeActionConfirmModal
          employee={confirmState.employee}
          action={confirmState.action}
          onClose={() => setConfirmState(null)}
          onCompleted={async (message) => {
            setConfirmState(null);
            setToast({ type: 'success', message });
            await loadAll();
          }}
        />
      )}

      {historyEmployee && (
        <EmployeeHistoryModal
          employee={historyEmployee}
          onClose={() => setHistoryEmployee(null)}
        />
      )}
    </div>
  );
}
