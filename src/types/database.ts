export type AccountRole = 'ADMIN' | 'SHIFT_LEADER' | 'EMPLOYEE';
export type EmployeeStatus = 'active' | 'on_leave' | 'resigned';
export type GpsVerificationStatus = 'valid' | 'out_of_range' | 'unknown';
export type GpsExceptionStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type AttendanceStatus =
  | 'scheduled'
  | 'checked_in'
  | 'completed'
  | 'missing_checkout'
  | 'absent';
export type AdjustmentRequestStatus = 'pending' | 'approved' | 'rejected';

export interface JobPosition {
  id: string;
  name: string;
  description: string | null;
  is_system_default: boolean;
  is_active: boolean;
  created_at: string;
}

export interface WorkArea {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_common_area: boolean;
  is_active: boolean;
  created_at: string;
}

export interface EmployeeProfile {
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
  position_name: string;
  area_name: string;
  start_date: string;
  status: EmployeeStatus;
  is_locked: boolean;
  locked_at: string | null;
  locked_reason: string | null;
  resigned_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminAuditLog {
  id: string;
  actor_id: string | null;
  action: string;
  target_table: string;
  target_id: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
  actor_name: string | null;
  actor_code: string | null;
}

export interface AttendanceHistoryItem {
  id: string;
  work_date: string;
  status: AttendanceStatus;
  check_in_at: string | null;
  check_out_at: string | null;
  total_work_minutes: number;
  late_minutes: number;
  early_leave_minutes: number;
  gps_status_in: GpsVerificationStatus | null;
  gps_status_out: GpsVerificationStatus | null;
  shift_name: string | null;
  area_name: string | null;
}

export interface RestaurantSettings {
  id: string;
  restaurant_name: string;
  latitude: number | null;
  longitude: number | null;
  allowed_radius_meters: number;
  late_grace_minutes: number;
  early_leave_grace_minutes: number;
}

export interface ShiftTemplate {
  id: string;
  name: string;
  start_time: string;
  end_time: string;
  is_overnight: boolean;
  is_active: boolean;
  created_at: string;
}

export interface ShiftAssignment {
  id: string;
  shift_id: string;
  employee_id: string;
  work_date: string;
  area_id: string | null;
  requires_common_photo: boolean;
  notes: string | null;
  shift_name: string;
  start_time: string;
  end_time: string;
  is_overnight: boolean;
  employee_name: string;
  employee_code: string;
  position_name: string;
  area_name: string;
}

export interface PhotoRequirement {
  id: string;
  title: string;
  photo_type: 'common_restaurant' | 'assigned_area';
  phase: 'check_in' | 'check_out' | 'both';
  area_id: string | null;
  position_id: string | null;
  is_required: boolean;
  is_active: boolean;
  area_name?: string;
  position_name?: string;
}

export interface ChecklistTemplate {
  id: string;
  title: string;
  description: string | null;
  area_id: string | null;
  position_id: string | null;
  sort_order: number;
  is_required: boolean;
  is_active: boolean;
  area_name?: string;
  position_name?: string;
}

export interface AttendanceRecord {
  id: string;
  shift_assignment_id: string;
  employee_id: string;
  work_date: string;
  status: AttendanceStatus;
  check_in_at: string | null;
  check_out_at: string | null;
  total_work_minutes: number;
  late_minutes: number;
  early_leave_minutes: number;
  check_in_lat: number | null;
  check_in_lng: number | null;
  check_in_accuracy_meters: number | null;
  gps_status_in: GpsVerificationStatus | null;
  check_out_lat: number | null;
  check_out_lng: number | null;
  check_out_accuracy_meters: number | null;
  gps_status_out: GpsVerificationStatus | null;
  gps_exception_status: GpsExceptionStatus;
  gps_exception_note: string | null;
  common_photo_in_path: string | null;
  area_photo_in_path: string | null;
  common_photo_out_path: string | null;
  area_photo_out_path: string | null;
  is_confirmed: boolean;
  employee_name: string;
  employee_code: string;
  position_name: string;
  shift_name: string;
  shift_start_time: string;
  shift_end_time: string;
  area_name: string;
  requires_common_photo: boolean;
}

export interface AttendanceChecklistEntry {
  id: string;
  attendance_id: string;
  template_id: string | null;
  item_title: string;
  is_checked: boolean;
  note: string | null;
  checked_at: string | null;
}

export interface AdjustmentRequestItem {
  id: string;
  attendance_id: string;
  employee_id: string;
  work_date: string;
  employee_name: string;
  employee_code: string;
  shift_name: string;
  original_check_in_at: string | null;
  original_check_out_at: string | null;
  requested_check_in_at: string | null;
  requested_check_out_at: string | null;
  reason: string;
  status: AdjustmentRequestStatus;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface AttendanceAuditLogItem {
  id: string;
  attendance_id: string;
  work_date: string;
  employee_name: string;
  employee_code: string;
  edited_by_name: string;
  original_check_in_at: string | null;
  original_check_out_at: string | null;
  new_check_in_at: string | null;
  new_check_out_at: string | null;
  edit_reason: string;
  edited_at: string;
}
