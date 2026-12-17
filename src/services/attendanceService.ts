import { requireSupabaseClient } from './supabase';
import type {
  AttendanceChecklistEntry,
  AttendanceRecord,
  GpsExceptionStatus,
  ShiftAssignment,
} from '../types/database';

const BUCKET = 'attendance-photos';

function unwrapOne<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? val[0] ?? null : val;
}

export function calculateHaversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function uploadAttendancePhoto(
  authUserId: string,
  phase: 'in' | 'out',
  kind: 'common' | 'area',
  blob: Blob,
): Promise<string> {
  const supabase = requireSupabaseClient();
  const path = `${authUserId}/${Date.now()}_${phase}_${kind}.jpg`;

  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  });

  if (error) {
    throw new Error(`Không thể tải ảnh lên Storage: ${error.message}`);
  }

  return path;
}

export async function getSignedPhotoUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function performCheckInRpc(params: {
  assignmentId: string;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  areaPhotoPath: string;
  commonPhotoPath: string | null;
}): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.rpc('perform_check_in', {
    p_assignment_id: params.assignmentId,
    p_lat: params.lat,
    p_lng: params.lng,
    p_accuracy: params.accuracy,
    p_area_photo_path: params.areaPhotoPath,
    p_common_photo_path: params.commonPhotoPath,
  });

  if (error) throw new Error(error.message);
}

export async function performCheckOutRpc(params: {
  assignmentId: string;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  areaPhotoPath: string;
  commonPhotoPath: string | null;
  checklist: { template_id: string | null; item_title: string; is_checked: boolean; note?: string }[];
}): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.rpc('perform_check_out', {
    p_assignment_id: params.assignmentId,
    p_lat: params.lat,
    p_lng: params.lng,
    p_accuracy: params.accuracy,
    p_area_photo_path: params.areaPhotoPath,
    p_common_photo_path: params.commonPhotoPath,
    p_checklist: params.checklist,
  });

  if (error) throw new Error(error.message);
}

interface RawAttendanceRow {
  id: string;
  shift_assignment_id: string;
  employee_id: string;
  work_date: string;
  status: AttendanceRecord['status'];
  check_in_at: string | null;
  check_out_at: string | null;
  total_work_minutes: number;
  late_minutes: number;
  early_leave_minutes: number;
  check_in_lat: number | null;
  check_in_lng: number | null;
  check_in_accuracy_meters: number | null;
  gps_status_in: AttendanceRecord['gps_status_in'];
  check_out_lat: number | null;
  check_out_lng: number | null;
  check_out_accuracy_meters: number | null;
  gps_status_out: AttendanceRecord['gps_status_out'];
  gps_exception_status: AttendanceRecord['gps_exception_status'];
  gps_exception_note: string | null;
  common_photo_in_path: string | null;
  area_photo_in_path: string | null;
  common_photo_out_path: string | null;
  area_photo_out_path: string | null;
  is_confirmed: boolean;
  employees?:
    | {
        full_name: string;
        employee_code: string;
        job_positions?: { name: string } | { name: string }[] | null;
      }
    | {
        full_name: string;
        employee_code: string;
        job_positions?: { name: string } | { name: string }[] | null;
      }[]
    | null;
  shift_assignments?:
    | {
        requires_common_photo: boolean;
        shifts?: { name: string; start_time: string; end_time: string } | { name: string; start_time: string; end_time: string }[] | null;
        work_areas?: { name: string } | { name: string }[] | null;
      }
    | {
        requires_common_photo: boolean;
        shifts?: { name: string; start_time: string; end_time: string } | { name: string; start_time: string; end_time: string }[] | null;
        work_areas?: { name: string } | { name: string }[] | null;
      }[]
    | null;
}

const ATTENDANCE_SELECT = `
  *,
  employees!employee_id (
    full_name,
    employee_code,
    job_positions ( name )
  ),
  shift_assignments (
    requires_common_photo,
    shifts ( name, start_time, end_time ),
    work_areas ( name )
  )
`;

function mapAttendanceRow(row: RawAttendanceRow): AttendanceRecord {
  const emp = unwrapOne(row.employees);
  const pos = unwrapOne(emp?.job_positions);
  const assign = unwrapOne(row.shift_assignments);
  const shift = unwrapOne(assign?.shifts);
  const area = unwrapOne(assign?.work_areas);

  return {
    id: row.id,
    shift_assignment_id: row.shift_assignment_id,
    employee_id: row.employee_id,
    work_date: row.work_date,
    status: row.status,
    check_in_at: row.check_in_at,
    check_out_at: row.check_out_at,
    total_work_minutes: row.total_work_minutes,
    late_minutes: row.late_minutes,
    early_leave_minutes: row.early_leave_minutes,
    check_in_lat: row.check_in_lat,
    check_in_lng: row.check_in_lng,
    check_in_accuracy_meters: row.check_in_accuracy_meters,
    gps_status_in: row.gps_status_in,
    check_out_lat: row.check_out_lat,
    check_out_lng: row.check_out_lng,
    check_out_accuracy_meters: row.check_out_accuracy_meters,
    gps_status_out: row.gps_status_out,
    gps_exception_status: row.gps_exception_status,
    gps_exception_note: row.gps_exception_note,
    common_photo_in_path: row.common_photo_in_path,
    area_photo_in_path: row.area_photo_in_path,
    common_photo_out_path: row.common_photo_out_path,
    area_photo_out_path: row.area_photo_out_path,
    is_confirmed: row.is_confirmed,
    employee_name: emp?.full_name || 'Nhân viên',
    employee_code: emp?.employee_code || '--',
    position_name: pos?.name || '--',
    shift_name: shift?.name || 'Ca làm',
    shift_start_time: shift?.start_time || '00:00:00',
    shift_end_time: shift?.end_time || '00:00:00',
    area_name: area?.name || 'Chưa phân khu vực',
    requires_common_photo: Boolean(assign?.requires_common_photo),
  };
}

export async function fetchAttendanceRecords(
  startDate: string,
  endDate: string,
  employeeId?: string,
): Promise<AttendanceRecord[]> {
  const supabase = requireSupabaseClient();
  let query = supabase
    .from('attendance_records')
    .select(ATTENDANCE_SELECT)
    .gte('work_date', startDate)
    .lte('work_date', endDate)
    .order('work_date', { ascending: false })
    .order('check_in_at', { ascending: false });

  if (employeeId) {
    query = query.eq('employee_id', employeeId);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return ((data || []) as unknown as RawAttendanceRow[]).map(mapAttendanceRow);
}

export async function fetchAttendanceChecklists(
  attendanceId: string,
): Promise<AttendanceChecklistEntry[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('attendance_checklists')
    .select('*')
    .eq('attendance_id', attendanceId);

  if (error) throw new Error(error.message);
  return (data || []) as AttendanceChecklistEntry[];
}

export async function reviewGpsExceptionRpc(
  attendanceId: string,
  decision: Extract<GpsExceptionStatus, 'approved' | 'rejected'>,
  note: string,
): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.rpc('admin_review_gps_exception', {
    p_attendance_id: attendanceId,
    p_decision: decision,
    p_note: note,
  });
  if (error) throw new Error(error.message);
}

export async function confirmAttendanceRecord(
  attendanceId: string,
  actorId: string,
): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase
    .from('attendance_records')
    .update({ is_confirmed: true })
    .eq('id', attendanceId);

  if (error) throw new Error(error.message);

  await supabase.from('admin_audit_logs').insert({
    actor_id: actorId,
    action: 'CONFIRM_ATTENDANCE',
    target_table: 'attendance_records',
    target_id: attendanceId,
    summary: 'Xác nhận dữ liệu chấm công hợp lệ',
  });
}

export function findAttendanceForAssignment(
  records: AttendanceRecord[],
  assignment: ShiftAssignment,
): AttendanceRecord | undefined {
  return records.find((r) => r.shift_assignment_id === assignment.id);
}
