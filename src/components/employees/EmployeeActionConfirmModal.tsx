import { useState, type FormEvent } from 'react';
import { AlertTriangle, Loader2, Lock, Unlock, UserX, X } from 'lucide-react';
import { updateEmployeeLockStatus } from '../../services/employeeService';
import type { EmployeeProfile } from '../../types/database';

interface EmployeeActionConfirmModalProps {
  employee: EmployeeProfile;
  action: 'lock' | 'unlock' | 'resign';
  onClose: () => void;
  onCompleted: (message: string) => Promise<void>;
}

const ACTION_COPY = {
  lock: {
    title: 'Xác nhận tạm khóa tài khoản',
    description:
      'Nhân viên sẽ không thể đăng nhập hoặc chấm công trong thời gian bị khóa. Mọi lịch sử chấm công cũ vẫn được giữ nguyên.',
    confirmLabel: 'Xác nhận tạm khóa',
    confirmClass: 'bg-red-600 hover:bg-red-700 text-white',
    icon: <Lock className="h-5 w-5 text-red-600" />,
    iconBg: 'bg-red-50',
    successMessage: 'Đã tạm khóa tài khoản',
  },
  resign: {
    title: 'Xác nhận đánh dấu nghỉ việc',
    description:
      'Tài khoản sẽ chuyển sang trạng thái Đã nghỉ và bị khóa đăng nhập. Hệ thống không xóa cứng để bảo toàn lịch sử làm việc cũ.',
    confirmLabel: 'Đánh dấu đã nghỉ việc',
    confirmClass: 'bg-red-600 hover:bg-red-700 text-white',
    icon: <UserX className="h-5 w-5 text-red-600" />,
    iconBg: 'bg-red-50',
    successMessage: 'Đã đánh dấu nghỉ việc cho',
  },
  unlock: {
    title: 'Mở khóa tài khoản nhân viên',
    description:
      'Nhân viên sẽ được khôi phục quyền đăng nhập và quay lại trạng thái hoạt động.',
    confirmLabel: 'Xác nhận mở khóa',
    confirmClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    icon: <Unlock className="h-5 w-5 text-emerald-600" />,
    iconBg: 'bg-emerald-50',
    successMessage: 'Đã mở khóa tài khoản',
  },
};

export function EmployeeActionConfirmModal({
  employee,
  action,
  onClose,
  onCompleted,
}: EmployeeActionConfirmModalProps) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const copy = ACTION_COPY[action];

  const handleConfirm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await updateEmployeeLockStatus(employee.id, action, reason.trim() || undefined);
      await onCompleted(`${copy.successMessage} ${employee.full_name} (${employee.employee_code}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thực hiện thao tác.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-5">
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${copy.iconBg}`}>
              {copy.icon}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">{copy.title}</h2>
              <p className="text-xs text-slate-500">
                {employee.full_name} ({employee.employee_code})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleConfirm(e)} className="space-y-4 p-5">
          <p className="text-sm leading-relaxed text-slate-600">{copy.description}</p>

          {action !== 'unlock' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Lý do (lưu vào nhật ký quản trị)
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="vd: Tạm nghỉ dài hạn / Nghỉ việc từ tháng này..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold shadow-xs disabled:opacity-60 ${copy.confirmClass}`}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {copy.confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
