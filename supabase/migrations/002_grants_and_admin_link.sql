-- =============================================================================
-- CẤP QUYỀN TRUY CẬP BẢNG CHO SUPABASE API (service_role & authenticated)
-- Chạy file này trong Supabase Dashboard -> SQL Editor -> Run
-- =============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- 1. Toàn quyền cho service_role (dùng ở backend bảo mật)
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- 2. Quyền tối thiểu cho authenticated (kết hợp với Row Level Security)
GRANT SELECT ON public.restaurant_settings TO authenticated;
GRANT UPDATE ON public.restaurant_settings TO authenticated;

GRANT SELECT, INSERT, UPDATE ON public.job_positions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.work_areas TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.employees TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shifts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shift_assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.photo_requirements TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.checklist_templates TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.attendance_records TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.attendance_checklists TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.attendance_adjustment_requests TO authenticated;
GRANT SELECT, INSERT ON public.attendance_audit_logs TO authenticated;
GRANT SELECT, INSERT ON public.admin_audit_logs TO authenticated;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_employee_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_account_role() TO authenticated;

-- 3. Đảm bảo tài khoản ADMIN đầu tiên (dliznh1209@gmail.com) được liên kết đúng UID
INSERT INTO public.employees (
  auth_user_id,
  employee_code,
  full_name,
  email,
  account_role,
  position_id,
  area_id,
  status,
  is_locked
)
VALUES (
  '0ea46552-847a-4e1a-bcc8-644338da0d15',
  'NV-001',
  'Quản lý Nhà hàng',
  'dliznh1209@gmail.com',
  'ADMIN',
  (SELECT id FROM public.job_positions WHERE name = 'Quản lý' LIMIT 1),
  (SELECT id FROM public.work_areas WHERE code = 'TOAN_QUAN' LIMIT 1),
  'active',
  FALSE
)
ON CONFLICT (email) DO UPDATE
SET
  auth_user_id = EXCLUDED.auth_user_id,
  account_role = 'ADMIN',
  status = 'active',
  is_locked = FALSE;
