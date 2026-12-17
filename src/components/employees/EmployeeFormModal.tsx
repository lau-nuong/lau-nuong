import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  createEmployeeAccount,
  createJobPosition,
  generateNextEmployeeCode,
  updateEmployeeCredentials,
  updateEmployeeProfile,
} from '../../services/employeeService';
import type {
  AccountRole,
  EmployeeProfile,
  EmployeeStatus,
  JobPosition,
  WorkArea,
} from '../../types/database';
import { generateInitialPassword } from './employeeDisplay';

interface EmployeeFormModalProps {
  mode: 'create' | 'edit';
  employee?: EmployeeProfile;
  existingEmployees: EmployeeProfile[];
  positions: JobPosition[];
  areas: WorkArea[];
  actorId: string;
  onClose: () => void;
  onPositionCreated: (position: JobPosition) => void;
  onSaved: (message: string) => Promise<void>;
}

export function EmployeeFormModal({
  mode,
  employee,
  existingEmployees,
  positions,
  areas,
  actorId,
  onClose,
  onPositionCreated,
  onSaved,
}: EmployeeFormModalProps) {
  const isCreate = mode === 'create';

  const [employeeCode, setEmployeeCode] = useState(
    isCreate ? generateNextEmployeeCode(existingEmployees) : employee?.employee_code || '',
  );
  const [fullName, setFullName] = useState(employee?.full_name || '');
  const [phone, setPhone] = useState(employee?.phone || '');
  const [email, setEmail] = useState(employee?.email || '');
  const [username, setUsername] = useState(employee?.username || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [positionId, setPositionId] = useState(
    employee?.position_id || positions[0]?.id || '',
  );
  const [areaId, setAreaId] = useState(employee?.area_id || areas[0]?.id || '');
  const [supervisorId, setSupervisorId] = useState(employee?.supervisor_id || '');
  const [accountRole, setAccountRole] = useState<AccountRole>(
    employee?.account_role || 'EMPLOYEE',
  );
  const [startDate, setStartDate] = useState(
    employee?.start_date || new Date().toISOString().slice(0, 10),
  );
  const [status, setStatus] = useState<EmployeeStatus>(employee?.status || 'active');

  // Thêm chức vụ mới trực tiếp
  const [addingPosition, setAddingPosition] = useState(false);
  const [newPositionName, setNewPositionName] = useState('');
  const [savingPosition, setSavingPosition] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const supervisorCandidates = existingEmployees.filter(
    (item) =>
      item.id !== employee?.id &&
      (item.account_role === 'ADMIN' || item.account_role === 'SHIFT_LEADER') &&
      item.status !== 'resigned',
  );

  const handleAddPosition = async () => {
    setError(null);
    const trimmed = newPositionName.trim();
    if (!trimmed) {
      setError('Vui lòng nhập tên chức vụ mới.');
      return;
    }

    setSavingPosition(true);
    try {
      const created = await createJobPosition(trimmed, actorId);
      onPositionCreated(created);
      setPositionId(created.id);
      setNewPositionName('');
      setAddingPosition(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm chức vụ mới.');
    } finally {
      setSavingPosition(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const cleanName = fullName.trim();
    const cleanCode = employeeCode.trim().toUpperCase();
    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim();

    if (!cleanName) {
      setError('Họ và tên nhân viên là bắt buộc.');
      return;
    }

    if (isCreate) {
      if (!cleanCode) {
        setError('Mã nhân viên không được để trống.');
        return;
      }

      const duplicateCode = existingEmployees.some(
        (item) => item.employee_code.toUpperCase() === cleanCode,
      );
      if (duplicateCode) {
        setError(`Mã nhân viên "${cleanCode}" đã tồn tại. Vui lòng chọn mã khác.`);
        return;
      }

      if (!cleanEmail || !cleanEmail.includes('@')) {
        setError('Vui lòng nhập Email đăng nhập hợp lệ cho tài khoản Supabase Auth.');
        return;
      }

      const duplicateEmail = existingEmployees.some(
        (item) => item.email?.toLowerCase() === cleanEmail,
      );
      if (duplicateEmail) {
        setError(`Email "${cleanEmail}" đã tồn tại trên hệ thống.`);
        return;
      }

      if (password.length < 6) {
        setError('Mật khẩu ban đầu phải có ít nhất 6 ký tự.');
        return;
      }

      setSubmitting(true);
      try {
        await createEmployeeAccount({
          employee_code: cleanCode,
          full_name: cleanName,
          phone: phone.trim(),
          email: cleanEmail,
          username: cleanUsername,
          password,
          position_id: positionId,
          area_id: areaId,
          supervisor_id: supervisorId,
          account_role: accountRole,
          start_date: startDate,
          status,
        });
        await onSaved(`Đã thêm nhân viên ${cleanName} (${cleanCode}) thành công.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không thể thêm nhân viên.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Chế độ chỉnh sửa (Edit)
    if (!employee) return;

    const emailChanged = Boolean(cleanEmail && cleanEmail !== (employee.email || '').toLowerCase());
    const usernameChanged = cleanUsername !== (employee.username || '');
    const passwordProvided = password.length > 0;

    if (emailChanged) {
      if (!cleanEmail.includes('@')) {
        setError('Email đăng nhập mới không hợp lệ.');
        return;
      }
      const dupEmail = existingEmployees.some(
        (item) => item.id !== employee.id && item.email?.toLowerCase() === cleanEmail,
      );
      if (dupEmail) {
        setError(`Email "${cleanEmail}" đã thuộc về nhân viên khác.`);
        return;
      }
    }

    if (passwordProvided && password.length < 6) {
      setError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }

    setSubmitting(true);
    try {
      await updateEmployeeProfile(
        {
          id: employee.id,
          full_name: cleanName,
          phone: phone.trim(),
          position_id: positionId,
          area_id: areaId,
          supervisor_id: supervisorId,
          account_role: accountRole,
          start_date: startDate,
          status,
        },
        actorId,
      );

      if (emailChanged || usernameChanged || passwordProvided) {
        await updateEmployeeCredentials(employee.id, {
          ...(emailChanged ? { email: cleanEmail } : {}),
          ...(usernameChanged ? { username: cleanUsername } : {}),
          ...(passwordProvided ? { password } : {}),
        });
      }

      await onSaved(`Đã cập nhật thông tin nhân viên ${cleanName} (${employee.employee_code}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật nhân viên.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white shadow-xl sm:rounded-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isCreate ? 'Thêm nhân viên mới' : `Chỉnh sửa: ${employee?.full_name}`}
            </h2>
            <p className="text-xs text-slate-500">
              {isCreate
                ? 'Tạo hồ sơ nhân sự và tài khoản đăng nhập bảo mật qua backend.'
                : 'Cập nhật thông tin mà không làm mất lịch sử chấm công cũ.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Đóng biểu mẫu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5 p-5">
          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-relaxed text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Thông tin cơ bản */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Họ và tên <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nguyễn Văn A"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mã nhân viên <span className="text-red-600">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  disabled={!isCreate}
                  value={employeeCode}
                  onChange={(e) => setEmployeeCode(e.target.value.toUpperCase())}
                  placeholder="NV-001"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm uppercase disabled:bg-slate-100 disabled:text-slate-500 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
                />
                {isCreate && (
                  <button
                    type="button"
                    onClick={() => setEmployeeCode(generateNextEmployeeCode(existingEmployees))}
                    className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-600 hover:bg-slate-100"
                    title="Tạo mã tự động không trùng"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Số điện thoại
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09xx xxx xxx"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
              />
            </div>
          </div>

          {/* Vị trí & Công việc */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">Chức vụ</label>
                <button
                  type="button"
                  onClick={() => setAddingPosition((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  <Plus className="h-3 w-3" />
                  Thêm chức vụ mới
                </button>
              </div>
              <select
                value={positionId}
                onChange={(e) => setPositionId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
              >
                {positions.map((pos) => (
                  <option key={pos.id} value={pos.id}>
                    {pos.name}
                  </option>
                ))}
              </select>

              {addingPosition && (
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    value={newPositionName}
                    onChange={(e) => setNewPositionName(e.target.value)}
                    placeholder="Tên chức vụ mới..."
                    className="flex-1 rounded-lg border border-emerald-300 px-3 py-1.5 text-xs focus:border-emerald-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={savingPosition}
                    onClick={() => void handleAddPosition()}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {savingPosition ? '...' : 'Lưu'}
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Khu vực phụ trách
              </label>
              <select
                value={areaId}
                onChange={(e) => setAreaId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
              >
                {areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Ngày bắt đầu làm việc
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Trạng thái làm việc
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as EmployeeStatus)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
              >
                <option value="active">Đang làm</option>
                <option value="on_leave">Tạm nghỉ</option>
                <option value="resigned">Đã nghỉ</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Quyền tài khoản
              </label>
              <select
                value={accountRole}
                onChange={(e) => setAccountRole(e.target.value as AccountRole)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
              >
                <option value="EMPLOYEE">Nhân viên (EMPLOYEE)</option>
                <option value="SHIFT_LEADER">Ca trưởng (SHIFT_LEADER)</option>
                <option value="ADMIN">Quản trị viên (ADMIN)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Ca trưởng / Quản lý phụ trách
              </label>
              <select
                value={supervisorId}
                onChange={(e) => setSupervisorId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
              >
                <option value="">-- Không chỉ định --</option>
                {supervisorCandidates.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.full_name} ({sup.employee_code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Thông tin đăng nhập bảo mật */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-emerald-600" />
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                {isCreate
                  ? 'Thông tin đăng nhập Supabase Auth'
                  : 'Đổi / Cấp lại thông tin đăng nhập (tùy chọn)'}
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Email đăng nhập {isCreate && <span className="text-red-600">*</span>}
                </label>
                <input
                  type="email"
                  required={isCreate}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nhanvien@launuongsanbanh.vn"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tên đăng nhập (tuỳ chọn)
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="vd: nva_phucvu"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    {isCreate ? (
                      <>
                        Mật khẩu ban đầu <span className="text-red-600">*</span>
                      </>
                    ) : (
                      'Mật khẩu mới (để trống nếu giữ nguyên mật khẩu hiện tại)'
                    )}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setPassword(generateInitialPassword());
                      setShowPassword(true);
                    }}
                    className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
                  >
                    Tạo mật khẩu ngẫu nhiên
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required={isCreate}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      isCreate ? 'Ít nhất 6 ký tự' : 'Nhập mật khẩu mới nếu cần cấp lại'
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-10 pl-3.5 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              Mật khẩu và tài khoản Auth được xử lý an toàn từ máy chủ backend, không lộ khóa bảo mật trên trình duyệt.
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isCreate ? 'Tạo nhân viên' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
