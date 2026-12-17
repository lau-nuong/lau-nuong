import type { BadgeTone } from '../ui/StatusBadge';
import type { AccountRole, EmployeeStatus } from '../../types/database';

export const ROLE_META: Record<AccountRole, { label: string; tone: BadgeTone }> = {
  ADMIN: { label: 'ADMIN', tone: 'success' },
  SHIFT_LEADER: { label: 'Ca trưởng', tone: 'warning' },
  EMPLOYEE: { label: 'Nhân viên', tone: 'neutral' },
};

export const STATUS_META: Record<EmployeeStatus, { label: string; tone: BadgeTone }> = {
  active: { label: 'Đang làm', tone: 'success' },
  on_leave: { label: 'Tạm nghỉ', tone: 'warning' },
  resigned: { label: 'Đã nghỉ', tone: 'danger' },
};

export function formatDateVi(dateStr: string | null | undefined): string {
  if (!dateStr) return '--';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(parsed);
}

export function formatDateTimeVi(dateStr: string | null | undefined): string {
  if (!dateStr) return '--';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

export function generateInitialPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#$';
  const randomValues = new Uint32Array(10);
  crypto.getRandomValues(randomValues);
  return Array.from(randomValues, (val) => chars[val % chars.length]).join('');
}
