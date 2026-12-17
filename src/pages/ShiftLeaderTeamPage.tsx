import { useEffect, useState } from 'react';
import { Loader2, Search, ShieldCheck, Users } from 'lucide-react';
import { formatDateVi, STATUS_META } from '../components/employees/employeeDisplay';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/useAuth';
import { fetchEmployees } from '../services/employeeService';
import type { EmployeeProfile } from '../types/database';

export function ShiftLeaderTeamPage() {
  const { currentUser } = useAuth();
  const [team, setTeam] = useState<EmployeeProfile[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser) return;
    let active = true;

    fetchEmployees()
      .then((list) => {
        if (!active) return;
        // PostgreSQL RLS đã lọc sẵn, lọc thêm phía UI để chỉ hiển thị nhân viên được phân công
        const assigned = list.filter((emp) => emp.supervisor_id === currentUser.id);
        setTeam(assigned);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Không thể tải danh sách.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentUser]);

  const filtered = team.filter((emp) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      emp.full_name.toLowerCase().includes(q) || emp.employee_code.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Nhân viên được phân công quản lý</h1>
            <p className="mt-1 text-xs text-slate-600">
              Quyền Ca trưởng chỉ xem danh sách nhân viên phụ trách (không thể chỉnh sửa hoặc tự cấp quyền ADMIN).
            </p>
          </div>
          <StatusBadge tone="warning">
            <ShieldCheck className="h-3.5 w-3.5" />
            CA TRƯỞNG
          </StatusBadge>
        </div>
      </section>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm theo tên hoặc mã nhân viên..."
          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm focus:border-emerald-600 focus:outline-none"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          Đang tải danh sách...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <Users className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm font-semibold text-slate-800">
            Chưa có nhân viên nào được phân công cho bạn
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Quản lý (ADMIN) có thể chọn bạn ở mục &ldquo;Ca trưởng phụ trách&rdquo; trong hồ sơ nhân viên.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((emp) => {
            const meta = STATUS_META[emp.status];
            return (
              <div
                key={emp.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs font-bold text-emerald-700">
                      {emp.employee_code}
                    </p>
                    <h2 className="text-base font-bold text-slate-900">{emp.full_name}</h2>
                    <p className="text-xs text-slate-500">
                      {emp.position_name} • {emp.area_name}
                    </p>
                  </div>
                  <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                  <div>
                    <span className="text-slate-400">SĐT: </span>
                    <span className="font-medium text-slate-900">{emp.phone || '--'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Bắt đầu: </span>
                    <span className="font-medium text-slate-900">
                      {formatDateVi(emp.start_date)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
