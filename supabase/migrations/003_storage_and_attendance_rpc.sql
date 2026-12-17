-- =============================================================================
-- GIAI ĐOẠN 3 & 4: PRIVATE STORAGE BUCKET, SERVER-TIME RPC & CHỈNH SỬA CÔNG
-- Chạy file này trong Supabase Dashboard -> SQL Editor -> Run
-- =============================================================================

-- 1. Tạo Supabase Storage PRIVATE bucket cho ảnh chấm công
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'attendance-photos',
  'attendance-photos',
  FALSE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = FALSE,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- Xóa policy cũ nếu chạy lại migration
DROP POLICY IF EXISTS "attendance_photos_insert_own" ON storage.objects;
DROP POLICY IF EXISTS "attendance_photos_select_policy" ON storage.objects;

-- Nhân viên chỉ được upload ảnh vào đúng thư mục auth.uid() của mình
CREATE POLICY "attendance_photos_insert_own"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'attendance-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Nhân viên chỉ xem ảnh của chính mình; ADMIN xem toàn bộ ảnh chấm công
CREATE POLICY "attendance_photos_select_policy"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'attendance-photos'
    AND (
      public.current_account_role() = 'ADMIN'
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- 2. Hàm tính khoảng cách Haversine (mét)
CREATE OR REPLACE FUNCTION public.calculate_distance_meters(
  lat1 DOUBLE PRECISION,
  lng1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION,
  lng2 DOUBLE PRECISION
)
RETURNS DOUBLE PRECISION AS $$
DECLARE
  r CONSTANT DOUBLE PRECISION := 6371000;
  dlat DOUBLE PRECISION;
  dlng DOUBLE PRECISION;
  a DOUBLE PRECISION;
BEGIN
  dlat := RADIANS(lat2 - lat1);
  dlng := RADIANS(lng2 - lng1);
  a := SIN(dlat / 2) * SIN(dlat / 2)
       + COS(RADIANS(lat1)) * COS(RADIANS(lat2)) * SIN(dlng / 2) * SIN(dlng / 2);
  RETURN 2 * r * ATAN2(SQRT(a), SQRT(1 - a));
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- 3. RPC Chấm công đầu ca (ghi nhận thời gian server NOW() & kiểm tra GPS trên server)
CREATE OR REPLACE FUNCTION public.perform_check_in(
  p_assignment_id UUID,
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_accuracy DOUBLE PRECISION,
  p_area_photo_path TEXT,
  p_common_photo_path TEXT DEFAULT NULL
)
RETURNS public.attendance_records AS $$
DECLARE
  v_emp public.employees%ROWTYPE;
  v_assign public.shift_assignments%ROWTYPE;
  v_shift public.shifts%ROWTYPE;
  v_settings public.restaurant_settings%ROWTYPE;
  v_now TIMESTAMPTZ := NOW();
  v_shift_start TIMESTAMPTZ;
  v_distance DOUBLE PRECISION;
  v_gps_status gps_verification_status := 'unknown';
  v_exception_status gps_exception_status := 'pending';
  v_late_minutes INTEGER := 0;
  v_record public.attendance_records%ROWTYPE;
BEGIN
  SELECT * INTO v_emp FROM public.employees WHERE auth_user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy hồ sơ nhân viên.';
  END IF;
  IF v_emp.is_locked OR v_emp.status = 'resigned' THEN
    RAISE EXCEPTION 'Tài khoản đã bị khóa hoặc ngừng hoạt động.';
  END IF;

  SELECT * INTO v_assign
  FROM public.shift_assignments
  WHERE id = p_assignment_id AND employee_id = v_emp.id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bạn không được phân công vào ca làm này.';
  END IF;

  IF p_area_photo_path IS NULL OR LENGTH(TRIM(p_area_photo_path)) = 0 THEN
    RAISE EXCEPTION 'Bắt buộc phải chụp ảnh khu vực phụ trách.';
  END IF;
  IF v_assign.requires_common_photo AND (p_common_photo_path IS NULL OR LENGTH(TRIM(p_common_photo_path)) = 0) THEN
    RAISE EXCEPTION 'Ca này bạn được phân công chụp ảnh chung toàn quán.';
  END IF;

  SELECT * INTO v_shift FROM public.shifts WHERE id = v_assign.shift_id;
  SELECT * INTO v_settings FROM public.restaurant_settings LIMIT 1;

  IF p_lat IS NOT NULL AND p_lng IS NOT NULL AND v_settings.latitude IS NOT NULL AND v_settings.longitude IS NOT NULL THEN
    v_distance := public.calculate_distance_meters(p_lat, p_lng, v_settings.latitude, v_settings.longitude);
    IF v_distance <= v_settings.allowed_radius_meters THEN
      v_gps_status := 'valid';
      v_exception_status := 'none';
    ELSE
      v_gps_status := 'out_of_range';
      v_exception_status := 'pending';
    END IF;
  ELSE
    v_gps_status := 'unknown';
    v_exception_status := 'pending';
  END IF;

  v_shift_start := (v_assign.work_date + v_shift.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh';
  IF v_now > v_shift_start + (COALESCE(v_settings.late_grace_minutes, 5) || ' minutes')::INTERVAL THEN
    v_late_minutes := FLOOR(EXTRACT(EPOCH FROM (v_now - v_shift_start)) / 60)::INTEGER;
  END IF;

  SELECT * INTO v_record FROM public.attendance_records WHERE shift_assignment_id = p_assignment_id;
  IF FOUND AND v_record.check_in_at IS NOT NULL THEN
    RAISE EXCEPTION 'Ca làm này đã được chấm công đầu ca rồi.';
  END IF;

  INSERT INTO public.attendance_records (
    shift_assignment_id,
    employee_id,
    work_date,
    status,
    check_in_at,
    late_minutes,
    check_in_lat,
    check_in_lng,
    check_in_accuracy_meters,
    gps_status_in,
    gps_exception_status,
    common_photo_in_path,
    area_photo_in_path
  )
  VALUES (
    p_assignment_id,
    v_emp.id,
    v_assign.work_date,
    'checked_in',
    v_now,
    v_late_minutes,
    p_lat,
    p_lng,
    p_accuracy,
    v_gps_status,
    v_exception_status,
    p_common_photo_path,
    p_area_photo_path
  )
  ON CONFLICT (shift_assignment_id) DO UPDATE SET
    status = 'checked_in',
    check_in_at = v_now,
    late_minutes = v_late_minutes,
    check_in_lat = p_lat,
    check_in_lng = p_lng,
    check_in_accuracy_meters = p_accuracy,
    gps_status_in = v_gps_status,
    gps_exception_status = v_exception_status,
    common_photo_in_path = p_common_photo_path,
    area_photo_in_path = p_area_photo_path
  RETURNING * INTO v_record;

  RETURN v_record;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. RPC Kết ca + Lưu checklist bàn giao
CREATE OR REPLACE FUNCTION public.perform_check_out(
  p_assignment_id UUID,
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_accuracy DOUBLE PRECISION,
  p_area_photo_path TEXT,
  p_common_photo_path TEXT DEFAULT NULL,
  p_checklist JSONB DEFAULT '[]'::jsonb
)
RETURNS public.attendance_records AS $$
DECLARE
  v_emp public.employees%ROWTYPE;
  v_assign public.shift_assignments%ROWTYPE;
  v_shift public.shifts%ROWTYPE;
  v_settings public.restaurant_settings%ROWTYPE;
  v_record public.attendance_records%ROWTYPE;
  v_now TIMESTAMPTZ := NOW();
  v_shift_end TIMESTAMPTZ;
  v_end_date DATE;
  v_distance DOUBLE PRECISION;
  v_gps_status gps_verification_status := 'unknown';
  v_total_minutes INTEGER := 0;
  v_early_minutes INTEGER := 0;
  v_item JSONB;
BEGIN
  SELECT * INTO v_emp FROM public.employees WHERE auth_user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy hồ sơ nhân viên.';
  END IF;

  SELECT * INTO v_assign
  FROM public.shift_assignments
  WHERE id = p_assignment_id AND employee_id = v_emp.id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bạn không được phân công vào ca làm này.';
  END IF;

  SELECT * INTO v_record
  FROM public.attendance_records
  WHERE shift_assignment_id = p_assignment_id AND employee_id = v_emp.id;
  IF NOT FOUND OR v_record.check_in_at IS NULL THEN
    RAISE EXCEPTION 'Bạn chưa chấm công đầu ca.';
  END IF;
  IF v_record.check_out_at IS NOT NULL THEN
    RAISE EXCEPTION 'Ca làm này đã được kết ca rồi.';
  END IF;

  IF p_area_photo_path IS NULL OR LENGTH(TRIM(p_area_photo_path)) = 0 THEN
    RAISE EXCEPTION 'Bắt buộc phải chụp ảnh khu vực sau khi hoàn thành công việc.';
  END IF;
  IF v_assign.requires_common_photo AND (p_common_photo_path IS NULL OR LENGTH(TRIM(p_common_photo_path)) = 0) THEN
    RAISE EXCEPTION 'Ca này bạn được phân công chụp ảnh chung toàn quán khi kết ca.';
  END IF;

  SELECT * INTO v_shift FROM public.shifts WHERE id = v_assign.shift_id;
  SELECT * INTO v_settings FROM public.restaurant_settings LIMIT 1;

  IF p_lat IS NOT NULL AND p_lng IS NOT NULL AND v_settings.latitude IS NOT NULL AND v_settings.longitude IS NOT NULL THEN
    v_distance := public.calculate_distance_meters(p_lat, p_lng, v_settings.latitude, v_settings.longitude);
    IF v_distance <= v_settings.allowed_radius_meters THEN
      v_gps_status := 'valid';
    ELSE
      v_gps_status := 'out_of_range';
    END IF;
  ELSE
    v_gps_status := 'unknown';
  END IF;

  v_end_date := CASE WHEN v_shift.is_overnight THEN (v_assign.work_date + INTERVAL '1 day')::DATE ELSE v_assign.work_date END;
  v_shift_end := (v_end_date + v_shift.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh';

  IF v_now < v_shift_end - (COALESCE(v_settings.early_leave_grace_minutes, 5) || ' minutes')::INTERVAL THEN
    v_early_minutes := FLOOR(EXTRACT(EPOCH FROM (v_shift_end - v_now)) / 60)::INTEGER;
  END IF;

  v_total_minutes := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_now - v_record.check_in_at)) / 60)::INTEGER);

  UPDATE public.attendance_records
  SET
    status = 'completed',
    check_out_at = v_now,
    total_work_minutes = v_total_minutes,
    early_leave_minutes = v_early_minutes,
    check_out_lat = p_lat,
    check_out_lng = p_lng,
    check_out_accuracy_meters = p_accuracy,
    gps_status_out = v_gps_status,
    gps_exception_status = CASE
      WHEN v_gps_status <> 'valid' AND gps_exception_status = 'none' THEN 'pending'
      ELSE gps_exception_status
    END,
    common_photo_out_path = p_common_photo_path,
    area_photo_out_path = p_area_photo_path
  WHERE id = v_record.id
  RETURNING * INTO v_record;

  DELETE FROM public.attendance_checklists WHERE attendance_id = v_record.id;
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_checklist, '[]'::jsonb))
  LOOP
    INSERT INTO public.attendance_checklists (
      attendance_id,
      template_id,
      item_title,
      is_checked,
      note,
      checked_at
    )
    VALUES (
      v_record.id,
      NULLIF(v_item->>'template_id', '')::UUID,
      COALESCE(v_item->>'item_title', ''),
      COALESCE((v_item->>'is_checked')::BOOLEAN, FALSE),
      NULLIF(v_item->>'note', ''),
      CASE WHEN COALESCE((v_item->>'is_checked')::BOOLEAN, FALSE) THEN v_now ELSE NULL END
    );
  END LOOP;

  RETURN v_record;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. RPC ADMIN sửa giờ công trực tiếp hoặc duyệt yêu cầu (luôn giữ lịch sử bất biến)
CREATE OR REPLACE FUNCTION public.admin_adjust_attendance(
  p_attendance_id UUID,
  p_new_check_in TIMESTAMPTZ,
  p_new_check_out TIMESTAMPTZ,
  p_reason TEXT,
  p_request_id UUID DEFAULT NULL
)
RETURNS public.attendance_records AS $$
DECLARE
  v_admin public.employees%ROWTYPE;
  v_record public.attendance_records%ROWTYPE;
  v_total_minutes INTEGER := 0;
  v_new_status attendance_status;
BEGIN
  IF public.current_account_role() <> 'ADMIN' THEN
    RAISE EXCEPTION 'Chỉ ADMIN mới có quyền chỉnh sửa giờ công.';
  END IF;
  IF p_reason IS NULL OR LENGTH(TRIM(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Bắt buộc phải ghi rõ lý do chỉnh sửa giờ công.';
  END IF;

  SELECT * INTO v_admin FROM public.employees WHERE auth_user_id = auth.uid();
  SELECT * INTO v_record FROM public.attendance_records WHERE id = p_attendance_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy bản ghi chấm công.';
  END IF;

  IF p_new_check_in IS NOT NULL AND p_new_check_out IS NOT NULL THEN
    IF p_new_check_out < p_new_check_in THEN
      RAISE EXCEPTION 'Giờ kết ca không thể sớm hơn giờ đầu ca.';
    END IF;
    v_total_minutes := FLOOR(EXTRACT(EPOCH FROM (p_new_check_out - p_new_check_in)) / 60)::INTEGER;
    v_new_status := 'completed';
  ELSIF p_new_check_in IS NOT NULL THEN
    v_new_status := 'checked_in';
  ELSE
    v_new_status := v_record.status;
  END IF;

  INSERT INTO public.attendance_audit_logs (
    attendance_id,
    adjustment_request_id,
    edited_by,
    original_check_in_at,
    original_check_out_at,
    new_check_in_at,
    new_check_out_at,
    edit_reason,
    edited_at
  )
  VALUES (
    v_record.id,
    p_request_id,
    v_admin.id,
    v_record.check_in_at,
    v_record.check_out_at,
    p_new_check_in,
    p_new_check_out,
    TRIM(p_reason),
    NOW()
  );

  UPDATE public.attendance_records
  SET
    check_in_at = p_new_check_in,
    check_out_at = p_new_check_out,
    total_work_minutes = v_total_minutes,
    status = v_new_status,
    is_confirmed = TRUE
  WHERE id = v_record.id
  RETURNING * INTO v_record;

  IF p_request_id IS NOT NULL THEN
    UPDATE public.attendance_adjustment_requests
    SET
      status = 'approved',
      reviewed_by = v_admin.id,
      reviewed_at = NOW(),
      review_note = TRIM(p_reason)
    WHERE id = p_request_id;
  END IF;

  INSERT INTO public.admin_audit_logs (
    actor_id,
    action,
    target_table,
    target_id,
    summary,
    metadata
  )
  VALUES (
    v_admin.id,
    'ADJUST_ATTENDANCE',
    'attendance_records',
    v_record.id,
    'Điều chỉnh giờ công: ' || TRIM(p_reason),
    jsonb_build_object(
      'new_check_in_at', p_new_check_in,
      'new_check_out_at', p_new_check_out,
      'request_id', p_request_id
    )
  );

  RETURN v_record;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. RPC ADMIN xác nhận ngoại lệ GPS
CREATE OR REPLACE FUNCTION public.admin_review_gps_exception(
  p_attendance_id UUID,
  p_decision gps_exception_status,
  p_note TEXT DEFAULT NULL
)
RETURNS public.attendance_records AS $$
DECLARE
  v_admin public.employees%ROWTYPE;
  v_record public.attendance_records%ROWTYPE;
BEGIN
  IF public.current_account_role() <> 'ADMIN' THEN
    RAISE EXCEPTION 'Chỉ ADMIN mới có quyền xác nhận ngoại lệ GPS.';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Trạng thái duyệt không hợp lệ.';
  END IF;

  SELECT * INTO v_admin FROM public.employees WHERE auth_user_id = auth.uid();

  UPDATE public.attendance_records
  SET
    gps_exception_status = p_decision,
    gps_exception_note = NULLIF(TRIM(COALESCE(p_note, '')), ''),
    gps_exception_by = v_admin.id,
    gps_exception_at = NOW()
  WHERE id = p_attendance_id
  RETURNING * INTO v_record;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy bản ghi chấm công.';
  END IF;

  INSERT INTO public.admin_audit_logs (
    actor_id,
    action,
    target_table,
    target_id,
    summary,
    metadata
  )
  VALUES (
    v_admin.id,
    'REVIEW_GPS_EXCEPTION',
    'attendance_records',
    v_record.id,
    CASE WHEN p_decision = 'approved' THEN 'Duyệt ngoại lệ GPS' ELSE 'Từ chối ngoại lệ GPS' END,
    jsonb_build_object('decision', p_decision, 'note', p_note)
  );

  RETURN v_record;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.calculate_distance_meters(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION) TO authenticated;
GRANT EXECUTE ON FUNCTION public.perform_check_in(UUID, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.perform_check_out(UUID, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_attendance(UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_review_gps_exception(UUID, gps_exception_status, TEXT) TO authenticated;
