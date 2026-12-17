import ExcelJS from 'exceljs';
import {
  formatDateTimeVi,
  formatDateVi,
  ROLE_META,
  STATUS_META,
} from '../components/employees/employeeDisplay';
import type {
  AttendanceAuditLogItem,
  AttendanceRecord,
  EmployeeProfile,
} from '../types/database';

function styleHeaderRow(sheet: ExcelJS.Worksheet) {
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF16A34A' },
  };
  header.alignment = { vertical: 'middle', horizontal: 'left' };
  header.height = 24;
}

export async function exportAttendanceWorkbook(params: {
  startDate: string;
  endDate: string;
  employees: EmployeeProfile[];
  records: AttendanceRecord[];
  auditLogs: AttendanceAuditLogItem[];
}): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Nhà hàng Lẩu Nướng Sân Banh';
  workbook.created = new Date();

  // 1. Danh sách nhân viên
  const empSheet = workbook.addWorksheet('Danh sach nhan vien');
  empSheet.columns = [
    { header: 'Mã NV', key: 'code', width: 14 },
    { header: 'Họ và tên', key: 'name', width: 26 },
    { header: 'Số điện thoại', key: 'phone', width: 16 },
    { header: 'Email', key: 'email', width: 28 },
    { header: 'Chức vụ', key: 'position', width: 20 },
    { header: 'Khu vực', key: 'area', width: 24 },
    { header: 'Ngày bắt đầu', key: 'startDate', width: 15 },
    { header: 'Trạng thái', key: 'status', width: 15 },
    { header: 'Quyền', key: 'role', width: 14 },
  ];
  params.employees.forEach((emp) => {
    empSheet.addRow({
      code: emp.employee_code,
      name: emp.full_name,
      phone: emp.phone || '',
      email: emp.email || '',
      position: emp.position_name,
      area: emp.area_name,
      startDate: formatDateVi(emp.start_date),
      status: emp.is_locked ? 'Đang khóa' : STATUS_META[emp.status].label,
      role: ROLE_META[emp.account_role].label,
    });
  });
  styleHeaderRow(empSheet);

  // 2. Bảng chấm công chi tiết
  const detailSheet = workbook.addWorksheet('Bang cham cong chi tiet');
  detailSheet.columns = [
    { header: 'Ngày', key: 'date', width: 14 },
    { header: 'Mã NV', key: 'code', width: 12 },
    { header: 'Họ và tên', key: 'name', width: 24 },
    { header: 'Ca làm', key: 'shift', width: 18 },
    { header: 'Khu vực', key: 'area', width: 22 },
    { header: 'Giờ vào', key: 'checkIn', width: 20 },
    { header: 'Giờ ra', key: 'checkOut', width: 20 },
    { header: 'Tổng giờ', key: 'hours', width: 12 },
    { header: 'Đi trễ (phút)', key: 'late', width: 14 },
    { header: 'Về sớm (phút)', key: 'early', width: 14 },
    { header: 'GPS vào', key: 'gpsIn', width: 14 },
    { header: 'GPS ra', key: 'gpsOut', width: 14 },
    { header: 'Trạng thái', key: 'status', width: 16 },
  ];
  params.records.forEach((r) => {
    detailSheet.addRow({
      date: formatDateVi(r.work_date),
      code: r.employee_code,
      name: r.employee_name,
      shift: r.shift_name,
      area: r.area_name,
      checkIn: formatDateTimeVi(r.check_in_at),
      checkOut: formatDateTimeVi(r.check_out_at),
      hours: Number((r.total_work_minutes / 60).toFixed(2)),
      late: r.late_minutes,
      early: r.early_leave_minutes,
      gpsIn: r.gps_status_in || '',
      gpsOut: r.gps_status_out || '',
      status: r.status,
    });
  });
  styleHeaderRow(detailSheet);

  // 3. Tổng hợp giờ làm & 6. Tổng hợp theo tháng
  const byEmployee = new Map<
    string,
    {
      code: string;
      name: string;
      position: string;
      shifts: number;
      minutes: number;
      lateCount: number;
      lateMinutes: number;
      earlyCount: number;
      earlyMinutes: number;
      missingCheckout: number;
    }
  >();

  params.records.forEach((r) => {
    const cur = byEmployee.get(r.employee_id) || {
      code: r.employee_code,
      name: r.employee_name,
      position: r.position_name,
      shifts: 0,
      minutes: 0,
      lateCount: 0,
      lateMinutes: 0,
      earlyCount: 0,
      earlyMinutes: 0,
      missingCheckout: 0,
    };
    cur.shifts += 1;
    cur.minutes += r.total_work_minutes || 0;
    if (r.late_minutes > 0) {
      cur.lateCount += 1;
      cur.lateMinutes += r.late_minutes;
    }
    if (r.early_leave_minutes > 0) {
      cur.earlyCount += 1;
      cur.earlyMinutes += r.early_leave_minutes;
    }
    if (r.status === 'checked_in' && !r.check_out_at) {
      cur.missingCheckout += 1;
    }
    byEmployee.set(r.employee_id, cur);
  });

  const summarySheet = workbook.addWorksheet('Tong hop gio lam');
  summarySheet.columns = [
    { header: 'Mã NV', key: 'code', width: 12 },
    { header: 'Họ và tên', key: 'name', width: 24 },
    { header: 'Chức vụ', key: 'position', width: 20 },
    { header: 'Số ca', key: 'shifts', width: 10 },
    { header: 'Tổng giờ làm', key: 'hours', width: 15 },
    { header: 'Số lần chưa kết ca', key: 'missingCheckout', width: 18 },
  ];
  byEmployee.forEach((v) => {
    summarySheet.addRow({
      code: v.code,
      name: v.name,
      position: v.position,
      shifts: v.shifts,
      hours: Number((v.minutes / 60).toFixed(2)),
      missingCheckout: v.missingCheckout,
    });
  });
  styleHeaderRow(summarySheet);

  // 4. Đi trễ và về sớm
  const lateEarlySheet = workbook.addWorksheet('Di tre va ve som');
  lateEarlySheet.columns = [
    { header: 'Ngày', key: 'date', width: 14 },
    { header: 'Mã NV', key: 'code', width: 12 },
    { header: 'Họ và tên', key: 'name', width: 24 },
    { header: 'Ca làm', key: 'shift', width: 18 },
    { header: 'Đi trễ (phút)', key: 'late', width: 15 },
    { header: 'Về sớm (phút)', key: 'early', width: 15 },
  ];
  params.records
    .filter((r) => r.late_minutes > 0 || r.early_leave_minutes > 0)
    .forEach((r) => {
      lateEarlySheet.addRow({
        date: formatDateVi(r.work_date),
        code: r.employee_code,
        name: r.employee_name,
        shift: r.shift_name,
        late: r.late_minutes,
        early: r.early_leave_minutes,
      });
    });
  styleHeaderRow(lateEarlySheet);

  // 5. Lịch sử chỉnh sửa
  const auditSheet = workbook.addWorksheet('Lich su chinh sua');
  auditSheet.columns = [
    { header: 'Thời điểm sửa', key: 'editedAt', width: 20 },
    { header: 'Ngày công', key: 'workDate', width: 14 },
    { header: 'Mã NV', key: 'code', width: 12 },
    { header: 'Nhân viên', key: 'name', width: 24 },
    { header: 'Người sửa', key: 'editor', width: 22 },
    { header: 'Giờ vào gốc', key: 'origIn', width: 20 },
    { header: 'Giờ ra gốc', key: 'origOut', width: 20 },
    { header: 'Giờ vào mới', key: 'newIn', width: 20 },
    { header: 'Giờ ra mới', key: 'newOut', width: 20 },
    { header: 'Lý do chỉnh sửa', key: 'reason', width: 32 },
  ];
  params.auditLogs.forEach((log) => {
    auditSheet.addRow({
      editedAt: formatDateTimeVi(log.edited_at),
      workDate: formatDateVi(log.work_date),
      code: log.employee_code,
      name: log.employee_name,
      editor: log.edited_by_name,
      origIn: formatDateTimeVi(log.original_check_in_at),
      origOut: formatDateTimeVi(log.original_check_out_at),
      newIn: formatDateTimeVi(log.new_check_in_at),
      newOut: formatDateTimeVi(log.new_check_out_at),
      reason: log.edit_reason,
    });
  });
  styleHeaderRow(auditSheet);

  // 6. Tổng hợp theo tháng
  const monthlyMap = new Map<
    string,
    { month: string; code: string; name: string; shifts: number; minutes: number; late: number; early: number }
  >();
  params.records.forEach((r) => {
    const month = r.work_date.slice(0, 7);
    const key = `${month}_${r.employee_id}`;
    const cur = monthlyMap.get(key) || {
      month,
      code: r.employee_code,
      name: r.employee_name,
      shifts: 0,
      minutes: 0,
      late: 0,
      early: 0,
    };
    cur.shifts += 1;
    cur.minutes += r.total_work_minutes || 0;
    cur.late += r.late_minutes || 0;
    cur.early += r.early_leave_minutes || 0;
    monthlyMap.set(key, cur);
  });

  const monthSheet = workbook.addWorksheet('Tong hop theo thang');
  monthSheet.columns = [
    { header: 'Tháng', key: 'month', width: 12 },
    { header: 'Mã NV', key: 'code', width: 12 },
    { header: 'Họ và tên', key: 'name', width: 24 },
    { header: 'Tổng số ca', key: 'shifts', width: 12 },
    { header: 'Tổng giờ làm', key: 'hours', width: 15 },
    { header: 'Tổng phút trễ', key: 'late', width: 15 },
    { header: 'Tổng phút về sớm', key: 'early', width: 18 },
  ];
  monthlyMap.forEach((v) => {
    monthSheet.addRow({
      month: v.month,
      code: v.code,
      name: v.name,
      shifts: v.shifts,
      hours: Number((v.minutes / 60).toFixed(2)),
      late: v.late,
      early: v.early,
    });
  });
  styleHeaderRow(monthSheet);

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `ChamCong_LauNuongSanBanh_${params.startDate}_den_${params.endDate}.xlsx`;
  anchor.click();
  URL.revokeObjectURL(url);
}
