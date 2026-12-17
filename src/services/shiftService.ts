import { requireSupabaseClient } from './supabase';
import type {
  ChecklistTemplate,
  PhotoRequirement,
  RestaurantSettings,
  ShiftAssignment,
  ShiftTemplate,
  WorkArea,
} from '../types/database';

function unwrapOne<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? val[0] ?? null : val;
}

export async function fetchShifts(): Promise<ShiftTemplate[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('shifts')
    .select('*')
    .order('start_time', { ascending: true });

  if (error) throw new Error(error.message);
  return (data || []) as ShiftTemplate[];
}

export async function upsertShift(input: {
  id?: string;
  name: string;
  start_time: string;
  end_time: string;
  is_overnight: boolean;
  is_active?: boolean;
}): Promise<void> {
  const supabase = requireSupabaseClient();
  const cleanName = input.name.trim();
  if (!cleanName) throw new Error('Tên ca làm không được để trống.');

  const payload = {
    name: cleanName,
    start_time: input.start_time,
    end_time: input.end_time,
    is_overnight: input.is_overnight,
    is_active: input.is_active ?? true,
  };

  const { error } = input.id
    ? await supabase.from('shifts').update(payload).eq('id', input.id)
    : await supabase.from('shifts').insert(payload);

  if (error) throw new Error(error.message);
}

export async function deleteShift(shiftId: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.from('shifts').delete().eq('id', shiftId);
  if (error) {
    if (error.code === '23503') {
      throw new Error('Ca làm đã được phân cho nhân viên nên không thể xóa. Hãy tắt kích hoạt thay thế.');
    }
    throw new Error(error.message);
  }
}

interface RawAssignmentRow {
  id: string;
  shift_id: string;
  employee_id: string;
  work_date: string;
  area_id: string | null;
  requires_common_photo: boolean;
  notes: string | null;
  shifts?: { name: string; start_time: string; end_time: string; is_overnight: boolean } | { name: string; start_time: string; end_time: string; is_overnight: boolean }[] | null;
  employees?: { full_name: string; employee_code: string; job_positions?: { name: string } | { name: string }[] | null } | { full_name: string; employee_code: string; job_positions?: { name: string } | { name: string }[] | null }[] | null;
  work_areas?: { name: string } | { name: string }[] | null;
}

function mapAssignmentRow(row: RawAssignmentRow): ShiftAssignment {
  const shift = unwrapOne(row.shifts);
  const emp = unwrapOne(row.employees);
  const pos = unwrapOne(emp?.job_positions);
  const area = unwrapOne(row.work_areas);

  return {
    id: row.id,
    shift_id: row.shift_id,
    employee_id: row.employee_id,
    work_date: row.work_date,
    area_id: row.area_id,
    requires_common_photo: row.requires_common_photo,
    notes: row.notes,
    shift_name: shift?.name || 'Ca làm',
    start_time: shift?.start_time || '00:00:00',
    end_time: shift?.end_time || '00:00:00',
    is_overnight: Boolean(shift?.is_overnight),
    employee_name: emp?.full_name || 'Nhân viên',
    employee_code: emp?.employee_code || '--',
    position_name: pos?.name || '--',
    area_name: area?.name || 'Chưa phân khu vực',
  };
}

const ASSIGNMENT_SELECT = `
  id,
  shift_id,
  employee_id,
  work_date,
  area_id,
  requires_common_photo,
  notes,
  shifts ( name, start_time, end_time, is_overnight ),
  employees!employee_id ( full_name, employee_code, job_positions ( name ) ),
  work_areas ( name )
`;

export async function fetchShiftAssignments(
  startDate: string,
  endDate: string,
  employeeId?: string,
): Promise<ShiftAssignment[]> {
  const supabase = requireSupabaseClient();
  let query = supabase
    .from('shift_assignments')
    .select(ASSIGNMENT_SELECT)
    .gte('work_date', startDate)
    .lte('work_date', endDate)
    .order('work_date', { ascending: true });

  if (employeeId) {
    query = query.eq('employee_id', employeeId);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  return ((data || []) as unknown as RawAssignmentRow[]).map(mapAssignmentRow);
}

export async function createShiftAssignmentsBulk(input: {
  shift_id: string;
  employee_ids: string[];
  work_dates: string[];
  area_id: string | null;
  requires_common_photo: boolean;
  notes: string;
  created_by: string;
}): Promise<number> {
  const supabase = requireSupabaseClient();

  if (input.employee_ids.length === 0 || input.work_dates.length === 0) {
    throw new Error('Vui lòng chọn ít nhất 1 nhân viên và 1 ngày làm việc.');
  }

  const rows = input.work_dates.flatMap((work_date) =>
    input.employee_ids.map((employee_id) => ({
      shift_id: input.shift_id,
      employee_id,
      work_date,
      area_id: input.area_id || null,
      requires_common_photo: input.requires_common_photo,
      notes: input.notes.trim() || null,
      created_by: input.created_by,
    })),
  );

  const { error } = await supabase
    .from('shift_assignments')
    .upsert(rows, { onConflict: 'shift_id,employee_id,work_date' });

  if (error) throw new Error(error.message);
  return rows.length;
}

export async function deleteShiftAssignment(assignmentId: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.from('shift_assignments').delete().eq('id', assignmentId);
  if (error) {
    if (error.code === '23503') {
      throw new Error('Ca phân công này đã có dữ liệu chấm công nên không thể xóa.');
    }
    throw new Error(error.message);
  }
}

export async function fetchAllWorkAreas(): Promise<WorkArea[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('work_areas')
    .select('*')
    .order('is_common_area', { ascending: false })
    .order('name', { ascending: true });

  if (error) throw new Error(error.message);
  return (data || []) as WorkArea[];
}

export async function upsertWorkArea(input: {
  id?: string;
  code: string;
  name: string;
  description?: string;
  is_common_area: boolean;
  is_active: boolean;
}): Promise<void> {
  const supabase = requireSupabaseClient();
  const cleanCode = input.code.trim().toUpperCase().replace(/\s+/g, '_');
  const cleanName = input.name.trim();
  if (!cleanCode || !cleanName) throw new Error('Mã và tên khu vực không được để trống.');

  const payload = {
    code: cleanCode,
    name: cleanName,
    description: input.description?.trim() || null,
    is_common_area: input.is_common_area,
    is_active: input.is_active,
  };

  const { error } = input.id
    ? await supabase.from('work_areas').update(payload).eq('id', input.id)
    : await supabase.from('work_areas').insert(payload);

  if (error) throw new Error(error.message);
}

export async function fetchRestaurantSettings(): Promise<RestaurantSettings | null> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase.from('restaurant_settings').select('*').limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return data as RestaurantSettings | null;
}

export async function updateRestaurantSettings(
  settings: Partial<RestaurantSettings> & { id: string },
  actorId: string,
): Promise<RestaurantSettings> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('restaurant_settings')
    .update({
      restaurant_name: settings.restaurant_name,
      latitude: settings.latitude,
      longitude: settings.longitude,
      allowed_radius_meters: settings.allowed_radius_meters,
      late_grace_minutes: settings.late_grace_minutes,
      early_leave_grace_minutes: settings.early_leave_grace_minutes,
      updated_by: actorId,
    })
    .eq('id', settings.id)
    .select('*')
    .single();

  if (error) throw new Error(error.message);

  await supabase.from('admin_audit_logs').insert({
    actor_id: actorId,
    action: 'UPDATE_RESTAURANT_SETTINGS',
    target_table: 'restaurant_settings',
    target_id: settings.id,
    summary: `Cập nhật cấu hình GPS & quy định chấm công (bán kính ${settings.allowed_radius_meters}m)`,
    metadata: settings,
  });

  return data as RestaurantSettings;
}

export async function fetchPhotoRequirements(): Promise<PhotoRequirement[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('photo_requirements')
    .select('*, work_areas ( name ), job_positions ( name )')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);

  interface RawPhotoReq extends PhotoRequirement {
    work_areas?: { name: string } | { name: string }[] | null;
    job_positions?: { name: string } | { name: string }[] | null;
  }

  return ((data || []) as unknown as RawPhotoReq[]).map((row) => ({
    ...row,
    area_name: unwrapOne(row.work_areas)?.name || 'Tất cả khu vực',
    position_name: unwrapOne(row.job_positions)?.name || 'Tất cả chức vụ',
  }));
}

export async function createPhotoRequirement(input: {
  title: string;
  photo_type: 'common_restaurant' | 'assigned_area';
  phase: 'check_in' | 'check_out' | 'both';
  area_id: string | null;
  position_id: string | null;
}): Promise<void> {
  const supabase = requireSupabaseClient();
  if (!input.title.trim()) throw new Error('Tiêu đề ảnh bắt buộc không được để trống.');
  const { error } = await supabase.from('photo_requirements').insert({
    title: input.title.trim(),
    photo_type: input.photo_type,
    phase: input.phase,
    area_id: input.area_id || null,
    position_id: input.position_id || null,
    is_required: true,
    is_active: true,
  });
  if (error) throw new Error(error.message);
}

export async function deletePhotoRequirement(id: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.from('photo_requirements').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function fetchChecklistTemplates(): Promise<ChecklistTemplate[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('checklist_templates')
    .select('*, work_areas ( name ), job_positions ( name )')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) throw new Error(error.message);

  interface RawChecklist extends ChecklistTemplate {
    work_areas?: { name: string } | { name: string }[] | null;
    job_positions?: { name: string } | { name: string }[] | null;
  }

  return ((data || []) as unknown as RawChecklist[]).map((row) => ({
    ...row,
    area_name: unwrapOne(row.work_areas)?.name || 'Tất cả khu vực',
    position_name: unwrapOne(row.job_positions)?.name || 'Tất cả chức vụ',
  }));
}

export async function createChecklistTemplate(input: {
  title: string;
  description?: string;
  area_id: string | null;
  position_id: string | null;
  sort_order: number;
  is_required: boolean;
}): Promise<void> {
  const supabase = requireSupabaseClient();
  if (!input.title.trim()) throw new Error('Nội dung checklist không được để trống.');
  const { error } = await supabase.from('checklist_templates').insert({
    title: input.title.trim(),
    description: input.description?.trim() || null,
    area_id: input.area_id || null,
    position_id: input.position_id || null,
    sort_order: input.sort_order,
    is_required: input.is_required,
    is_active: true,
  });
  if (error) throw new Error(error.message);
}

export async function deleteChecklistTemplate(id: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.from('checklist_templates').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
