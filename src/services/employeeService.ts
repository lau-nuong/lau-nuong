import { requireSupabaseClient } from './supabase';
import type {
  AccountRole,
  AdminAuditLog,
  AttendanceHistoryItem,
  EmployeeProfile,
  EmployeeStatus,
  JobPosition,
  WorkArea,
} from '../types/database';

interface RawEmployeeRow {
  id: string;
  auth_user_id: string | null;
  employee_code: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  username: string | null;
  account_role: AccountRole;
  position_id: string | null;
  area_id: string | null;
  supervisor_id: string | null;
  start_date: string;
  status: EmployeeStatus;
  is_locked: boolean;
  locked_at: string | null;
  locked_reason: string | null;
  resigned_at: string | null;
  created_at: string;
  updated_at: string;
  job_positions?: { id: string; name: string } | { id: string; name: string }[] | null;
  work_areas?: { id: string; name: string } | { id: string; name: string }[] | null;
}

function pickJoinedName(
  relation: { id: string; name: string } | { id: string; name: string }[] | null | undefined,
  fallback: string,
): string {
  if (!relation) return fallback;
  if (Array.isArray(relation)) return relation[0]?.name || fallback;
  return relation.name || fallback;
}

export function mapEmployeeRow(row: RawEmployeeRow): EmployeeProfile {
  return {
    id: row.id,
    auth_user_id: row.auth_user_id,
    employee_code: row.employee_code,
    full_name: row.full_name,
    phone: row.phone,
    email: row.email,
    username: row.username,
    account_role: row.account_role,
    position_id: row.position_id,
    area_id: row.area_id,
    supervisor_id: row.supervisor_id,
    position_name: pickJoinedName(row.job_positions, 'Chưa phân chức vụ'),
    area_name: pickJoinedName(row.work_areas, 'Chưa phân khu vực'),
    start_date: row.start_date,
    status: row.status,
    is_locked: row.is_locked,
    locked_at: row.locked_at,
    locked_reason: row.locked_reason,
    resigned_at: row.resigned_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

const EMPLOYEE_SELECT = `
  id,
  auth_user_id,
  employee_code,
  full_name,
  phone,
  email,
  username,
  account_role,
  position_id,
  area_id,
  supervisor_id,
  start_date,
  status,
  is_locked,
  locked_at,
  locked_reason,
  resigned_at,
  created_at,
  updated_at,
  job_positions ( id, name ),
  work_areas ( id, name )
`;

async function getAccessToken(): Promise<string> {
  const supabase = requireSupabaseClient();
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error || !session?.access_token) {
    throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  }

  return session.access_token;
}

async function callAdminApi<T>(url: string, method: 'POST' | 'PATCH', body: unknown): Promise<T> {
  const token = await getAccessToken();

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(
      'Không kết nối được tới máy chủ quản trị (/api/admin). Hãy đảm bảo đã chạy backend bằng lệnh "npm run dev:server" trong thư mục attendance-app.',
    );
  }

  const payload = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(payload.error || `Yêu cầu thất bại (mã ${response.status}).`);
  }

  return payload;
}

export async function checkAdminApiHealth(): Promise<{ reachable: boolean; configured: boolean }> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { reachable: false, configured: false };
    const data = (await res.json()) as { configured?: boolean };
    return { reachable: true, configured: Boolean(data.configured) };
  } catch {
    return { reachable: false, configured: false };
  }
}

export async function fetchEmployeeByAuthUserId(authUserId: string): Promise<EmployeeProfile | null> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('employees')
    .select(EMPLOYEE_SELECT)
    .eq('auth_user_id', authUserId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) return null;
  return mapEmployeeRow(data as unknown as RawEmployeeRow);
}

export async function fetchEmployees(): Promise<EmployeeProfile[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('employees')
    .select(EMPLOYEE_SELECT)
    .order('employee_code', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return ((data || []) as unknown as RawEmployeeRow[]).map(mapEmployeeRow);
}

export async function fetchJobPositions(): Promise<JobPosition[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('job_positions')
    .select('*')
    .eq('is_active', true)
    .order('is_system_default', { ascending: false })
    .order('name', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return (data || []) as JobPosition[];
}

export async function createJobPosition(
  name: string,
  actorId: string,
  description?: string,
): Promise<JobPosition> {
  const supabase = requireSupabaseClient();
  const cleanName = name.trim();
  if (!cleanName) {
    throw new Error('Tên chức vụ không được để trống.');
  }

  const { data, error } = await supabase
    .from('job_positions')
    .insert({
      name: cleanName,
      description: description?.trim() || null,
      is_system_default: false,
      is_active: true,
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error(`Chức vụ "${cleanName}" đã tồn tại.`);
    }
    throw new Error(error.message);
  }

  await supabase.from('admin_audit_logs').insert({
    actor_id: actorId,
    action: 'CREATE_POSITION',
    target_table: 'job_positions',
    target_id: data.id,
    summary: `Thêm chức vụ mới: ${cleanName}`,
    metadata: { name: cleanName },
  });

  return data as JobPosition;
}

export async function fetchWorkAreas(): Promise<WorkArea[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('work_areas')
    .select('*')
    .eq('is_active', true)
    .order('is_common_area', { ascending: false })
    .order('name', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return (data || []) as WorkArea[];
}

export function generateNextEmployeeCode(employees: EmployeeProfile[]): string {
  let maxNumber = 0;
  for (const emp of employees) {
    const match = /^NV-(\d+)$/i.exec(emp.employee_code.trim());
    if (match) {
      const num = Number.parseInt(match[1], 10);
      if (num > maxNumber) maxNumber = num;
    }
  }
  return `NV-${String(maxNumber + 1).padStart(3, '0')}`;
}

export interface CreateEmployeeInput {
  employee_code: string;
  full_name: string;
  phone: string;
  email: string;
  username: string;
  password: string;
  position_id: string;
  area_id: string;
  supervisor_id: string;
  account_role: AccountRole;
  start_date: string;
  status: EmployeeStatus;
}

export async function createEmployeeAccount(input: CreateEmployeeInput): Promise<void> {
  await callAdminApi('/api/admin/employees', 'POST', {
    ...input,
    position_id: input.position_id || null,
    area_id: input.area_id || null,
    supervisor_id: input.supervisor_id || null,
  });
}

export interface UpdateEmployeeProfileInput {
  id: string;
  full_name: string;
  phone: string;
  position_id: string;
  area_id: string;
  supervisor_id: string;
  account_role: AccountRole;
  start_date: string;
  status: EmployeeStatus;
}

export async function updateEmployeeProfile(
  input: UpdateEmployeeProfileInput,
  actorId: string,
): Promise<void> {
  const supabase = requireSupabaseClient();
  const cleanName = input.full_name.trim();
  if (!cleanName) {
    throw new Error('Họ và tên không được để trống.');
  }

  const updates: Record<string, unknown> = {
    full_name: cleanName,
    phone: input.phone.trim() || null,
    position_id: input.position_id || null,
    area_id: input.area_id || null,
    supervisor_id: input.supervisor_id || null,
    account_role: input.account_role,
    start_date: input.start_date,
    status: input.status,
  };

  if (input.status === 'resigned') {
    updates.resigned_at = new Date().toISOString().slice(0, 10);
  } else {
    updates.resigned_at = null;
  }

  const { error } = await supabase.from('employees').update(updates).eq('id', input.id);
  if (error) {
    throw new Error(error.message);
  }

  await supabase.from('admin_audit_logs').insert({
    actor_id: actorId,
    action: 'UPDATE_EMPLOYEE',
    target_table: 'employees',
    target_id: input.id,
    summary: `Cập nhật hồ sơ nhân viên ${cleanName}`,
    metadata: {
      status: input.status,
      account_role: input.account_role,
      start_date: input.start_date,
    },
  });
}

export async function updateEmployeeCredentials(
  employeeId: string,
  payload: { email?: string; username?: string; password?: string },
): Promise<void> {
  await callAdminApi(`/api/admin/employees/${employeeId}/credentials`, 'PATCH', payload);
}

export async function updateEmployeeLockStatus(
  employeeId: string,
  action: 'lock' | 'unlock' | 'resign',
  reason?: string,
): Promise<void> {
  await callAdminApi(`/api/admin/employees/${employeeId}/lock`, 'PATCH', {
    action,
    reason,
  });
}

export async function fetchEmployeeAttendanceHistory(
  employeeId: string,
): Promise<AttendanceHistoryItem[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('attendance_records')
    .select(
      `
      id,
      work_date,
      status,
      check_in_at,
      check_out_at,
      total_work_minutes,
      late_minutes,
      early_leave_minutes,
      gps_status_in,
      gps_status_out,
      shift_assignments (
        shifts ( name ),
        work_areas ( name )
      )
    `,
    )
    .eq('employee_id', employeeId)
    .order('work_date', { ascending: false })
    .limit(50);

  if (error) {
    throw new Error(error.message);
  }

  interface RawAttendanceRow {
    id: string;
    work_date: string;
    status: AttendanceHistoryItem['status'];
    check_in_at: string | null;
    check_out_at: string | null;
    total_work_minutes: number;
    late_minutes: number;
    early_leave_minutes: number;
    gps_status_in: AttendanceHistoryItem['gps_status_in'];
    gps_status_out: AttendanceHistoryItem['gps_status_out'];
    shift_assignments?:
      | {
          shifts?: { name: string } | { name: string }[] | null;
          work_areas?: { name: string } | { name: string }[] | null;
        }
      | {
          shifts?: { name: string } | { name: string }[] | null;
          work_areas?: { name: string } | { name: string }[] | null;
        }[]
      | null;
  }

  return ((data || []) as unknown as RawAttendanceRow[]).map((row) => {
    const assignment = Array.isArray(row.shift_assignments)
      ? row.shift_assignments[0]
      : row.shift_assignments;
    const shiftObj = Array.isArray(assignment?.shifts) ? assignment?.shifts[0] : assignment?.shifts;
    const areaObj = Array.isArray(assignment?.work_areas)
      ? assignment?.work_areas[0]
      : assignment?.work_areas;

    return {
      id: row.id,
      work_date: row.work_date,
      status: row.status,
      check_in_at: row.check_in_at,
      check_out_at: row.check_out_at,
      total_work_minutes: row.total_work_minutes,
      late_minutes: row.late_minutes,
      early_leave_minutes: row.early_leave_minutes,
      gps_status_in: row.gps_status_in,
      gps_status_out: row.gps_status_out,
      shift_name: shiftObj?.name || null,
      area_name: areaObj?.name || null,
    };
  });
}

export async function fetchAdminAuditLogs(): Promise<AdminAuditLog[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('admin_audit_logs')
    .select(
      `
      id,
      actor_id,
      action,
      target_table,
      target_id,
      summary,
      metadata,
      created_at,
      actor:employees!actor_id ( full_name, employee_code )
    `,
    )
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    throw new Error(error.message);
  }

  interface RawAuditRow {
    id: string;
    actor_id: string | null;
    action: string;
    target_table: string;
    target_id: string | null;
    summary: string;
    metadata: Record<string, unknown>;
    created_at: string;
    actor?:
      | { full_name: string; employee_code: string }
      | { full_name: string; employee_code: string }[]
      | null;
  }

  return ((data || []) as unknown as RawAuditRow[]).map((row) => {
    const actorObj = Array.isArray(row.actor) ? row.actor[0] : row.actor;
    return {
      id: row.id,
      actor_id: row.actor_id,
      action: row.action,
      target_table: row.target_table,
      target_id: row.target_id,
      summary: row.summary,
      metadata: row.metadata || {},
      created_at: row.created_at,
      actor_name: actorObj?.full_name || null,
      actor_code: actorObj?.employee_code || null,
    };
  });
}
