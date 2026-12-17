import { requireSupabaseClient } from './supabase';
import type {
  AdjustmentRequestItem,
  AttendanceAuditLogItem,
} from '../types/database';

function unwrapOne<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? val[0] ?? null : val;
}

interface RawRequestRow {
  id: string;
  attendance_id: string;
  employee_id: string;
  requested_check_in_at: string | null;
  requested_check_out_at: string | null;
  reason: string;
  status: AdjustmentRequestItem['status'];
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
  employees?: { full_name: string; employee_code: string } | { full_name: string; employee_code: string }[] | null;
  attendance_records?:
    | {
        work_date: string;
        check_in_at: string | null;
        check_out_at: string | null;
        shift_assignments?: { shifts?: { name: string } | { name: string }[] | null } | { shifts?: { name: string } | { name: string }[] | null }[] | null;
      }
    | {
        work_date: string;
        check_in_at: string | null;
        check_out_at: string | null;
        shift_assignments?: { shifts?: { name: string } | { name: string }[] | null } | { shifts?: { name: string } | { name: string }[] | null }[] | null;
      }[]
    | null;
}

const REQUEST_SELECT = `
  id,
  attendance_id,
  employee_id,
  requested_check_in_at,
  requested_check_out_at,
  reason,
  status,
  review_note,
  reviewed_at,
  created_at,
  employees!employee_id ( full_name, employee_code ),
  attendance_records (
    work_date,
    check_in_at,
    check_out_at,
    shift_assignments (
      shifts ( name )
    )
  )
`;

function mapRequestRow(row: RawRequestRow): AdjustmentRequestItem {
  const emp = unwrapOne(row.employees);
  const att = unwrapOne(row.attendance_records);
  const assign = unwrapOne(att?.shift_assignments);
  const shift = unwrapOne(assign?.shifts);

  return {
    id: row.id,
    attendance_id: row.attendance_id,
    employee_id: row.employee_id,
    work_date: att?.work_date || '',
    employee_name: emp?.full_name || 'Nhân viên',
    employee_code: emp?.employee_code || '--',
    shift_name: shift?.name || 'Ca làm',
    original_check_in_at: att?.check_in_at || null,
    original_check_out_at: att?.check_out_at || null,
    requested_check_in_at: row.requested_check_in_at,
    requested_check_out_at: row.requested_check_out_at,
    reason: row.reason,
    status: row.status,
    review_note: row.review_note,
    reviewed_at: row.reviewed_at,
    created_at: row.created_at,
  };
}

export async function fetchMyAdjustmentRequests(
  employeeId: string,
): Promise<AdjustmentRequestItem[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('attendance_adjustment_requests')
    .select(REQUEST_SELECT)
    .eq('employee_id', employeeId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return ((data || []) as unknown as RawRequestRow[]).map(mapRequestRow);
}

export async function fetchAllAdjustmentRequests(): Promise<AdjustmentRequestItem[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('attendance_adjustment_requests')
    .select(REQUEST_SELECT)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return ((data || []) as unknown as RawRequestRow[]).map(mapRequestRow);
}

export async function submitAdjustmentRequest(input: {
  attendance_id: string;
  employee_id: string;
  requested_check_in_at: string | null;
  requested_check_out_at: string | null;
  reason: string;
}): Promise<void> {
  const supabase = requireSupabaseClient();
  const cleanReason = input.reason.trim();
  if (!cleanReason) {
    throw new Error('Vui lòng ghi rõ lý do yêu cầu sửa giờ công.');
  }
  if (!input.requested_check_in_at && !input.requested_check_out_at) {
    throw new Error('Vui lòng nhập ít nhất giờ vào hoặc giờ ra muốn điều chỉnh.');
  }

  const { error } = await supabase.from('attendance_adjustment_requests').insert({
    attendance_id: input.attendance_id,
    employee_id: input.employee_id,
    requested_check_in_at: input.requested_check_in_at,
    requested_check_out_at: input.requested_check_out_at,
    reason: cleanReason,
    status: 'pending',
  });

  if (error) throw new Error(error.message);
}

export async function adminAdjustAttendanceRpc(input: {
  attendanceId: string;
  newCheckInAt: string | null;
  newCheckOutAt: string | null;
  reason: string;
  requestId?: string | null;
}): Promise<void> {
  const supabase = requireSupabaseClient();
  if (!input.reason.trim()) {
    throw new Error('Bắt buộc phải nhập lý do chỉnh sửa giờ công.');
  }

  const { error } = await supabase.rpc('admin_adjust_attendance', {
    p_attendance_id: input.attendanceId,
    p_new_check_in: input.newCheckInAt,
    p_new_check_out: input.newCheckOutAt,
    p_reason: input.reason.trim(),
    p_request_id: input.requestId || null,
  });

  if (error) throw new Error(error.message);
}

export async function rejectAdjustmentRequest(
  requestId: string,
  reviewerId: string,
  reviewNote: string,
): Promise<void> {
  const supabase = requireSupabaseClient();
  const cleanNote = reviewNote.trim();
  if (!cleanNote) {
    throw new Error('Vui lòng ghi rõ lý do từ chối.');
  }

  const { error } = await supabase
    .from('attendance_adjustment_requests')
    .update({
      status: 'rejected',
      reviewed_by: reviewerId,
      reviewed_at: new Date().toISOString(),
      review_note: cleanNote,
    })
    .eq('id', requestId);

  if (error) throw new Error(error.message);
}

export async function fetchAttendanceAuditLogs(): Promise<AttendanceAuditLogItem[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('attendance_audit_logs')
    .select(
      `
      id,
      attendance_id,
      original_check_in_at,
      original_check_out_at,
      new_check_in_at,
      new_check_out_at,
      edit_reason,
      edited_at,
      editor:employees!edited_by ( full_name ),
      attendance_records (
        work_date,
        employees!employee_id ( full_name, employee_code )
      )
    `,
    )
    .order('edited_at', { ascending: false })
    .limit(200);

  if (error) throw new Error(error.message);

  interface RawAuditRow {
    id: string;
    attendance_id: string;
    original_check_in_at: string | null;
    original_check_out_at: string | null;
    new_check_in_at: string | null;
    new_check_out_at: string | null;
    edit_reason: string;
    edited_at: string;
    editor?: { full_name: string } | { full_name: string }[] | null;
    attendance_records?:
      | {
          work_date: string;
          employees?: { full_name: string; employee_code: string } | { full_name: string; employee_code: string }[] | null;
        }
      | {
          work_date: string;
          employees?: { full_name: string; employee_code: string } | { full_name: string; employee_code: string }[] | null;
        }[]
      | null;
  }

  return ((data || []) as unknown as RawAuditRow[]).map((row) => {
    const editor = unwrapOne(row.editor);
    const att = unwrapOne(row.attendance_records);
    const emp = unwrapOne(att?.employees);

    return {
      id: row.id,
      attendance_id: row.attendance_id,
      work_date: att?.work_date || '',
      employee_name: emp?.full_name || 'Nhân viên',
      employee_code: emp?.employee_code || '--',
      edited_by_name: editor?.full_name || 'Quản lý',
      original_check_in_at: row.original_check_in_at,
      original_check_out_at: row.original_check_out_at,
      new_check_in_at: row.new_check_in_at,
      new_check_out_at: row.new_check_out_at,
      edit_reason: row.edit_reason,
      edited_at: row.edited_at,
    };
  });
}
