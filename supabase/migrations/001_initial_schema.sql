-- =============================================================================
-- RESTAURANT ATTENDANCE SYSTEM — LẨU NƯỚNG SÂN BANH
-- Giai đoạn 1: Thiết kế cơ sở dữ liệu Supabase PostgreSQL + Row Level Security
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. ENUMS
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'account_role') THEN
    CREATE TYPE account_role AS ENUM ('ADMIN', 'SHIFT_LEADER', 'EMPLOYEE');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'employee_status') THEN
    CREATE TYPE employee_status AS ENUM ('active', 'on_leave', 'resigned');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'gps_verification_status') THEN
    CREATE TYPE gps_verification_status AS ENUM ('valid', 'out_of_range', 'unknown');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'gps_exception_status') THEN
    CREATE TYPE gps_exception_status AS ENUM ('none', 'pending', 'approved', 'rejected');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'attendance_status') THEN
    CREATE TYPE attendance_status AS ENUM (
      'scheduled',
      'checked_in',
      'completed',
      'missing_checkout',
      'absent'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'adjustment_request_status') THEN
    CREATE TYPE adjustment_request_status AS ENUM ('pending', 'approved', 'rejected');
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. CẤU HÌNH NHÀ HÀNG & GPS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.restaurant_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_name TEXT NOT NULL DEFAULT 'Nhà hàng Lẩu Nướng Sân Banh',
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  allowed_radius_meters INTEGER NOT NULL DEFAULT 100 CHECK (allowed_radius_meters > 0),
  late_grace_minutes INTEGER NOT NULL DEFAULT 5 CHECK (late_grace_minutes >= 0),
  early_leave_grace_minutes INTEGER NOT NULL DEFAULT 5 CHECK (early_leave_grace_minutes >= 0),
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 3. CHỨC VỤ & KHU VỰC LÀM VIỆC
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.job_positions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_system_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.work_areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_common_area BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 4. NHÂN VIÊN (Liên kết an toàn với auth.users của Supabase)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  employee_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT,
  email TEXT UNIQUE,
  username TEXT UNIQUE,
  account_role account_role NOT NULL DEFAULT 'EMPLOYEE',
  position_id UUID REFERENCES public.job_positions(id) ON DELETE RESTRICT,
  area_id UUID REFERENCES public.work_areas(id) ON DELETE SET NULL,
  supervisor_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status employee_status NOT NULL DEFAULT 'active',
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  locked_at TIMESTAMPTZ,
  locked_reason TEXT,
  resigned_at DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_employees_status ON public.employees(status);
CREATE INDEX IF NOT EXISTS idx_employees_position ON public.employees(position_id);
CREATE INDEX IF NOT EXISTS idx_employees_area ON public.employees(area_id);
CREATE INDEX IF NOT EXISTS idx_employees_supervisor ON public.employees(supervisor_id);

-- -----------------------------------------------------------------------------
-- 5. MẪU CA LÀM & PHÂN CA
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  is_overnight BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shift_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id UUID NOT NULL REFERENCES public.shifts(id) ON DELETE RESTRICT,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  work_date DATE NOT NULL,
  area_id UUID REFERENCES public.work_areas(id) ON DELETE SET NULL,
  requires_common_photo BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  created_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shift_id, employee_id, work_date)
);

CREATE INDEX IF NOT EXISTS idx_shift_assignments_date ON public.shift_assignments(work_date);
CREATE INDEX IF NOT EXISTS idx_shift_assignments_employee ON public.shift_assignments(employee_id, work_date);

-- -----------------------------------------------------------------------------
-- 6. THIẾT LẬP ẢNH BẮT BUỘC & CHECKLIST BÀN GIAO
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.photo_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  photo_type TEXT NOT NULL CHECK (photo_type IN ('common_restaurant', 'assigned_area')),
  phase TEXT NOT NULL CHECK (phase IN ('check_in', 'check_out', 'both')),
  area_id UUID REFERENCES public.work_areas(id) ON DELETE CASCADE,
  position_id UUID REFERENCES public.job_positions(id) ON DELETE CASCADE,
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.checklist_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  area_id UUID REFERENCES public.work_areas(id) ON DELETE CASCADE,
  position_id UUID REFERENCES public.job_positions(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 7. CHẤM CÔNG (Lưu lịch sử vĩnh viễn, không xóa cứng)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_assignment_id UUID NOT NULL UNIQUE REFERENCES public.shift_assignments(id) ON DELETE RESTRICT,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  work_date DATE NOT NULL,
  status attendance_status NOT NULL DEFAULT 'scheduled',

  -- Thời gian thực tế (server timestamp)
  check_in_at TIMESTAMPTZ,
  check_out_at TIMESTAMPTZ,
  total_work_minutes INTEGER NOT NULL DEFAULT 0,
  late_minutes INTEGER NOT NULL DEFAULT 0,
  early_leave_minutes INTEGER NOT NULL DEFAULT 0,

  -- GPS đầu ca
  check_in_lat DOUBLE PRECISION,
  check_in_lng DOUBLE PRECISION,
  check_in_accuracy_meters DOUBLE PRECISION,
  gps_status_in gps_verification_status DEFAULT 'unknown',

  -- GPS kết ca
  check_out_lat DOUBLE PRECISION,
  check_out_lng DOUBLE PRECISION,
  check_out_accuracy_meters DOUBLE PRECISION,
  gps_status_out gps_verification_status DEFAULT 'unknown',

  -- Xác nhận ngoại lệ GPS (chỉ ADMIN/quản lý xác nhận)
  gps_exception_status gps_exception_status NOT NULL DEFAULT 'none',
  gps_exception_note TEXT,
  gps_exception_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  gps_exception_at TIMESTAMPTZ,

  -- Đường dẫn ảnh trong Supabase Storage PRIVATE bucket (không lưu URL public)
  common_photo_in_path TEXT,
  area_photo_in_path TEXT,
  common_photo_out_path TEXT,
  area_photo_out_path TEXT,

  is_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attendance_employee_date ON public.attendance_records(employee_id, work_date);
CREATE INDEX IF NOT EXISTS idx_attendance_status ON public.attendance_records(status);

CREATE TABLE IF NOT EXISTS public.attendance_checklists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_id UUID NOT NULL REFERENCES public.attendance_records(id) ON DELETE CASCADE,
  template_id UUID REFERENCES public.checklist_templates(id) ON DELETE SET NULL,
  item_title TEXT NOT NULL,
  is_checked BOOLEAN NOT NULL DEFAULT FALSE,
  note TEXT,
  checked_at TIMESTAMPTZ
);

-- -----------------------------------------------------------------------------
-- 8. YÊU CẦU SỬA CÔNG & NHẬT KÝ CHỈNH SỬA (Bất biến - không được phép xóa)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.attendance_adjustment_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_id UUID NOT NULL REFERENCES public.attendance_records(id) ON DELETE RESTRICT,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  requested_check_in_at TIMESTAMPTZ,
  requested_check_out_at TIMESTAMPTZ,
  reason TEXT NOT NULL,
  status adjustment_request_status NOT NULL DEFAULT 'pending',
  reviewed_by UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.attendance_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_id UUID NOT NULL REFERENCES public.attendance_records(id) ON DELETE RESTRICT,
  adjustment_request_id UUID REFERENCES public.attendance_adjustment_requests(id) ON DELETE SET NULL,
  edited_by UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  original_check_in_at TIMESTAMPTZ,
  original_check_out_at TIMESTAMPTZ,
  new_check_in_at TIMESTAMPTZ,
  new_check_out_at TIMESTAMPTZ,
  edit_reason TEXT NOT NULL,
  edited_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 9. NHẬT KÝ THAO TÁC QUẢN TRỊ
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_id UUID,
  summary TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created ON public.admin_audit_logs(created_at DESC);

-- -----------------------------------------------------------------------------
-- 10. TRIGGER CẬP NHẬT updated_at TỰ ĐỘNG
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_restaurant_settings_updated ON public.restaurant_settings;
CREATE TRIGGER trg_restaurant_settings_updated
BEFORE UPDATE ON public.restaurant_settings
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_employees_updated ON public.employees;
CREATE TRIGGER trg_employees_updated
BEFORE UPDATE ON public.employees
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_shifts_updated ON public.shifts;
CREATE TRIGGER trg_shifts_updated
BEFORE UPDATE ON public.shifts
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_shift_assignments_updated ON public.shift_assignments;
CREATE TRIGGER trg_shift_assignments_updated
BEFORE UPDATE ON public.shift_assignments
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_attendance_records_updated ON public.attendance_records;
CREATE TRIGGER trg_attendance_records_updated
BEFORE UPDATE ON public.attendance_records
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 11. DỮ LIỆU DANH MỤC KHỞI TẠO (Chức vụ, khu vực, cấu hình mặc định)
-- -----------------------------------------------------------------------------
INSERT INTO public.job_positions (name, is_system_default)
VALUES
  ('Quản lý', TRUE),
  ('Ca trưởng', TRUE),
  ('Thu ngân', TRUE),
  ('Nhân viên phục vụ', TRUE),
  ('Nhân viên bếp', TRUE),
  ('Nhân viên nướng', TRUE)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.work_areas (code, name, is_common_area)
VALUES
  ('TOAN_QUAN', 'Toàn quán', TRUE),
  ('SAN_VUON', 'Khu vực Sân banh / Phục vụ', FALSE),
  ('QUAY_NUONG', 'Khu vực Quầy nướng', FALSE),
  ('BEP', 'Khu vực Bếp', FALSE),
  ('THU_NGAN', 'Quầy Thu ngân', FALSE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.restaurant_settings (restaurant_name, allowed_radius_meters)
SELECT 'Nhà hàng Lẩu Nướng Sân Banh', 100
WHERE NOT EXISTS (SELECT 1 FROM public.restaurant_settings);

-- -----------------------------------------------------------------------------
-- 12. HÀM HỖ TRỢ RLS & CHÍNH SÁCH ROW LEVEL SECURITY
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_employee_id()
RETURNS UUID AS $$
  SELECT id FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.current_account_role()
RETURNS account_role AS $$
  SELECT account_role FROM public.employees WHERE auth_user_id = auth.uid() LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

ALTER TABLE public.restaurant_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photo_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checklist_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_adjustment_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- Danh mục chung: người dùng đã đăng nhập được đọc
CREATE POLICY "read_job_positions_authenticated"
  ON public.job_positions FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "admin_manage_job_positions"
  ON public.job_positions FOR ALL TO authenticated
  USING (public.current_account_role() = 'ADMIN')
  WITH CHECK (public.current_account_role() = 'ADMIN');

CREATE POLICY "read_work_areas_authenticated"
  ON public.work_areas FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "admin_manage_work_areas"
  ON public.work_areas FOR ALL TO authenticated
  USING (public.current_account_role() = 'ADMIN')
  WITH CHECK (public.current_account_role() = 'ADMIN');

CREATE POLICY "read_restaurant_settings_authenticated"
  ON public.restaurant_settings FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "admin_manage_restaurant_settings"
  ON public.restaurant_settings FOR ALL TO authenticated
  USING (public.current_account_role() = 'ADMIN')
  WITH CHECK (public.current_account_role() = 'ADMIN');

-- Nhân viên: ADMIN toàn quyền; Ca trưởng xem nhân viên được phân công; Nhân viên chỉ xem chính mình
CREATE POLICY "employees_select_policy"
  ON public.employees FOR SELECT TO authenticated
  USING (
    public.current_account_role() = 'ADMIN'
    OR auth_user_id = auth.uid()
    OR (
      public.current_account_role() = 'SHIFT_LEADER'
      AND supervisor_id = public.current_employee_id()
    )
  );

CREATE POLICY "employees_admin_write_policy"
  ON public.employees FOR ALL TO authenticated
  USING (public.current_account_role() = 'ADMIN')
  WITH CHECK (public.current_account_role() = 'ADMIN');

-- Phân ca & Chấm công: nhân viên chỉ xem của mình, không được xem dữ liệu/ảnh người khác
CREATE POLICY "shifts_select_authenticated"
  ON public.shifts FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "shifts_admin_write_policy"
  ON public.shifts FOR ALL TO authenticated
  USING (public.current_account_role() = 'ADMIN')
  WITH CHECK (public.current_account_role() = 'ADMIN');

CREATE POLICY "photo_requirements_select_authenticated"
  ON public.photo_requirements FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "photo_requirements_admin_write_policy"
  ON public.photo_requirements FOR ALL TO authenticated
  USING (public.current_account_role() = 'ADMIN')
  WITH CHECK (public.current_account_role() = 'ADMIN');

CREATE POLICY "checklist_templates_select_authenticated"
  ON public.checklist_templates FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "checklist_templates_admin_write_policy"
  ON public.checklist_templates FOR ALL TO authenticated
  USING (public.current_account_role() = 'ADMIN')
  WITH CHECK (public.current_account_role() = 'ADMIN');

CREATE POLICY "shift_assignments_select_policy"
  ON public.shift_assignments FOR SELECT TO authenticated
  USING (
    public.current_account_role() = 'ADMIN'
    OR employee_id = public.current_employee_id()
  );
CREATE POLICY "shift_assignments_admin_write_policy"
  ON public.shift_assignments FOR ALL TO authenticated
  USING (public.current_account_role() = 'ADMIN')
  WITH CHECK (public.current_account_role() = 'ADMIN');

CREATE POLICY "attendance_checklists_select_policy"
  ON public.attendance_checklists FOR SELECT TO authenticated
  USING (
    public.current_account_role() = 'ADMIN'
    OR EXISTS (
      SELECT 1 FROM public.attendance_records ar
      WHERE ar.id = attendance_id AND ar.employee_id = public.current_employee_id()
    )
  );
CREATE POLICY "attendance_checklists_insert_policy"
  ON public.attendance_checklists FOR INSERT TO authenticated
  WITH CHECK (
    public.current_account_role() = 'ADMIN'
    OR EXISTS (
      SELECT 1 FROM public.attendance_records ar
      WHERE ar.id = attendance_id AND ar.employee_id = public.current_employee_id()
    )
  );

CREATE POLICY "attendance_select_policy"
  ON public.attendance_records FOR SELECT TO authenticated
  USING (
    public.current_account_role() = 'ADMIN'
    OR employee_id = public.current_employee_id()
  );

CREATE POLICY "attendance_employee_insert_policy"
  ON public.attendance_records FOR INSERT TO authenticated
  WITH CHECK (
    public.current_account_role() = 'ADMIN'
    OR employee_id = public.current_employee_id()
  );

-- Nhân viên chỉ được cập nhật chấm công của mình khi chưa xác nhận
CREATE POLICY "attendance_update_policy"
  ON public.attendance_records FOR UPDATE TO authenticated
  USING (
    public.current_account_role() = 'ADMIN'
    OR (employee_id = public.current_employee_id() AND is_confirmed = FALSE)
  )
  WITH CHECK (
    public.current_account_role() = 'ADMIN'
    OR (employee_id = public.current_employee_id() AND is_confirmed = FALSE)
  );

-- Yêu cầu sửa công
CREATE POLICY "adjustment_requests_select_policy"
  ON public.attendance_adjustment_requests FOR SELECT TO authenticated
  USING (
    public.current_account_role() = 'ADMIN'
    OR employee_id = public.current_employee_id()
  );

CREATE POLICY "adjustment_requests_insert_policy"
  ON public.attendance_adjustment_requests FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id());

CREATE POLICY "adjustment_requests_admin_update_policy"
  ON public.attendance_adjustment_requests FOR UPDATE TO authenticated
  USING (public.current_account_role() = 'ADMIN')
  WITH CHECK (public.current_account_role() = 'ADMIN');

-- Lịch sử chỉnh sửa giờ công: chỉ ADMIN và chủ sở hữu xem, KHÔNG có policy DELETE cho bất kỳ ai
CREATE POLICY "audit_logs_select_policy"
  ON public.attendance_audit_logs FOR SELECT TO authenticated
  USING (
    public.current_account_role() = 'ADMIN'
    OR EXISTS (
      SELECT 1 FROM public.attendance_records ar
      WHERE ar.id = attendance_id AND ar.employee_id = public.current_employee_id()
    )
  );

CREATE POLICY "audit_logs_admin_insert_policy"
  ON public.attendance_audit_logs FOR INSERT TO authenticated
  WITH CHECK (public.current_account_role() = 'ADMIN');

CREATE POLICY "admin_audit_logs_select_policy"
  ON public.admin_audit_logs FOR SELECT TO authenticated
  USING (public.current_account_role() = 'ADMIN');

CREATE POLICY "admin_audit_logs_insert_policy"
  ON public.admin_audit_logs FOR INSERT TO authenticated
  WITH CHECK (public.current_account_role() = 'ADMIN');
