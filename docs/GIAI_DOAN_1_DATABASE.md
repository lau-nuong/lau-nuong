# Thiết kế Cơ sở dữ liệu — Nhà hàng Lẩu Nướng Sân Banh

File migration chính: [001_initial_schema.sql](../supabase/migrations/001_initial_schema.sql)

## Sơ đồ các bảng chính

1. `restaurant_settings`: Tọa độ GPS nhà hàng, bán kính chấm công hợp lệ (`allowed_radius_meters`), số phút cho phép đi trễ / về sớm.
2. `job_positions`: Danh mục chức vụ (`Quản lý`, `Ca trưởng`, `Thu ngân`, `Nhân viên phục vụ`, `Nhân viên bếp`, `Nhân viên nướng`), hỗ trợ ADMIN thêm mới.
3. `work_areas`: Khu vực làm việc (`Toàn quán`, `Khu vực Sân banh / Phục vụ`, `Khu vực Quầy nướng`, `Khu vực Bếp`, `Quầy Thu ngân`).
4. `employees`: Hồ sơ nhân viên liên kết `auth.users(id)`, mã nhân viên duy nhất, quyền tài khoản (`ADMIN`, `SHIFT_LEADER`, `EMPLOYEE`), trạng thái (`active`, `on_leave`, `resigned`), khóa tài khoản (`is_locked`).
5. `shifts` & `shift_assignments`: Ca làm và lịch phân ca theo ngày/tuần, đánh dấu người phụ trách chụp ảnh chung toàn quán (`requires_common_photo`).
6. `photo_requirements` & `checklist_templates`: Cấu hình ảnh bắt buộc (ảnh chung vs ảnh khu vực) và checklist bàn giao khi kết ca.
7. `attendance_records` & `attendance_checklists`: Dữ liệu chấm công thực tế (server timestamp, tọa độ & độ chính xác GPS, trạng thái GPS, ngoại lệ GPS, đường dẫn ảnh trong Supabase Storage private bucket). Không xóa cứng để bảo toàn lịch sử.
8. `attendance_adjustment_requests` & `attendance_audit_logs`: Yêu cầu sửa giờ công của nhân viên và nhật ký chỉnh sửa giữ nguyên dữ liệu gốc (không cho xóa).
9. `admin_audit_logs`: Nhật ký thao tác quản trị (tạo/sửa/khóa nhân viên, duyệt công, đổi cấu hình).
