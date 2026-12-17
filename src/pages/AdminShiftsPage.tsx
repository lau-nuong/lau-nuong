import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Camera,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  Trash2,
} from 'lucide-react';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/useAuth';
import { fetchEmployees, fetchJobPositions } from '../services/employeeService';
import {
  createChecklistTemplate,
  createPhotoRequirement,
  createShiftAssignmentsBulk,
  deleteChecklistTemplate,
  deletePhotoRequirement,
  deleteShift,
  deleteShiftAssignment,
  fetchAllWorkAreas,
  fetchChecklistTemplates,
  fetchPhotoRequirements,
  fetchRestaurantSettings,
  fetchShifts,
  fetchShiftAssignments,
  updateRestaurantSettings,
  upsertShift,
  upsertWorkArea,
} from '../services/shiftService';
import type {
  ChecklistTemplate,
  EmployeeProfile,
  JobPosition,
  PhotoRequirement,
  RestaurantSettings,
  ShiftAssignment,
  ShiftTemplate,
  WorkArea,
} from '../types/database';
import {
  formatShortTime,
  formatWeekdayDate,
  getWeekBounds,
  shiftAnchorWeek,
  toLocalIsoDate,
} from '../utils/dateUtils';

type ShiftsTab = 'schedule' | 'templates' | 'areas_gps' | 'checklist_photos';

export function AdminShiftsPage() {
  const { currentUser } = useAuth();
  const [tab, setTab] = useState<ShiftsTab>('schedule');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [areas, setAreas] = useState<WorkArea[]>([]);
  const [shifts, setShifts] = useState<ShiftTemplate[]>([]);
  const [assignments, setAssignments] = useState<ShiftAssignment[]>([]);
  const [settings, setSettings] = useState<RestaurantSettings | null>(null);
  const [photoReqs, setPhotoReqs] = useState<PhotoRequirement[]>([]);
  const [checklists, setChecklists] = useState<ChecklistTemplate[]>([]);

  // Week navigation
  const [anchorDate, setAnchorDate] = useState(() => toLocalIsoDate(new Date()));
  const week = useMemo(() => getWeekBounds(anchorDate), [anchorDate]);

  // Bulk assignment form
  const [selectedShiftId, setSelectedShiftId] = useState('');
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
  const [selectedDates, setSelectedDates] = useState<string[]>([toLocalIsoDate(new Date())]);
  const [assignAreaId, setAssignAreaId] = useState('');
  const [requiresCommonPhoto, setRequiresCommonPhoto] = useState(false);
  const [assignNotes, setAssignNotes] = useState('');
  const [submittingAssign, setSubmittingAssign] = useState(false);

  // Shift template form
  const [shiftName, setShiftName] = useState('');
  const [shiftStart, setShiftStart] = useState('09:00');
  const [shiftEnd, setShiftEnd] = useState('17:00');
  const [shiftOvernight, setShiftOvernight] = useState(false);

  // Work area form
  const [areaCode, setAreaCode] = useState('');
  const [areaName, setAreaName] = useState('');
  const [areaCommon, setAreaCommon] = useState(false);

  // GPS Settings form
  const [gpsLat, setGpsLat] = useState('');
  const [gpsLng, setGpsLng] = useState('');
  const [gpsRadius, setGpsRadius] = useState('100');
  const [lateGrace, setLateGrace] = useState('5');
  const [earlyGrace, setEarlyGrace] = useState('5');

  // Photo requirement & Checklist form
  const [photoTitle, setPhotoTitle] = useState('');
  const [photoType, setPhotoType] = useState<'common_restaurant' | 'assigned_area'>('assigned_area');
  const [photoPhase, setPhotoPhase] = useState<'check_in' | 'check_out' | 'both'>('both');
  const [photoAreaId, setPhotoAreaId] = useState('');

  const [checkTitle, setCheckTitle] = useState('');
  const [checkAreaId, setCheckAreaId] = useState('');
  const [checkRequired, setCheckRequired] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [empList, posList, areaList, shiftList, assignList, cfg, photos, checks] =
        await Promise.all([
          fetchEmployees(),
          fetchJobPositions(),
          fetchAllWorkAreas(),
          fetchShifts(),
          fetchShiftAssignments(week.start, week.end),
          fetchRestaurantSettings(),
          fetchPhotoRequirements(),
          fetchChecklistTemplates(),
        ]);

      setEmployees(empList.filter((e) => e.status !== 'resigned' && !e.is_locked));
      setPositions(posList);
      setAreas(areaList);
      setShifts(shiftList);
      setAssignments(assignList);
      setSettings(cfg);
      setPhotoReqs(photos);
      setChecklists(checks);

      if (shiftList.length > 0 && !selectedShiftId) {
        setSelectedShiftId(shiftList[0].id);
      }
      if (areaList.length > 0 && !assignAreaId) {
        setAssignAreaId(areaList[0].id);
      }
      if (cfg) {
        setGpsLat(cfg.latitude !== null ? String(cfg.latitude) : '');
        setGpsLng(cfg.longitude !== null ? String(cfg.longitude) : '');
        setGpsRadius(String(cfg.allowed_radius_meters));
        setLateGrace(String(cfg.late_grace_minutes));
        setEarlyGrace(String(cfg.early_leave_grace_minutes));
      }
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể tải dữ liệu phân ca.',
      });
    } finally {
      setLoading(false);
    }
  }, [week.start, week.end, selectedShiftId, assignAreaId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const toggleInList = (list: string[], value: string) =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  const handleAssignSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser || !selectedShiftId) {
      setToast({ type: 'error', message: 'Hãy tạo mẫu ca làm trước khi phân ca.' });
      return;
    }
    setSubmittingAssign(true);
    try {
      const count = await createShiftAssignmentsBulk({
        shift_id: selectedShiftId,
        employee_ids: selectedEmployeeIds,
        work_dates: selectedDates,
        area_id: assignAreaId || null,
        requires_common_photo: requiresCommonPhoto,
        notes: assignNotes,
        created_by: currentUser.id,
      });
      setToast({ type: 'success', message: `Đã phân ${count} lượt ca làm thành công.` });
      setSelectedEmployeeIds([]);
      setAssignNotes('');
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể phân ca.',
      });
    } finally {
      setSubmittingAssign(false);
    }
  };

  const handleCreateShift = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await upsertShift({
        name: shiftName,
        start_time: shiftStart,
        end_time: shiftEnd,
        is_overnight: shiftOvernight,
      });
      setShiftName('');
      setToast({ type: 'success', message: 'Đã thêm mẫu ca làm mới.' });
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể tạo ca làm.',
      });
    }
  };

  const handleCreateArea = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await upsertWorkArea({
        code: areaCode,
        name: areaName,
        is_common_area: areaCommon,
        is_active: true,
      });
      setAreaCode('');
      setAreaName('');
      setAreaCommon(false);
      setToast({ type: 'success', message: 'Đã thêm khu vực làm việc.' });
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể thêm khu vực.',
      });
    }
  };

  const handleDetectCurrentGps = () => {
    if (!navigator.geolocation) {
      setToast({ type: 'error', message: 'Trình duyệt không hỗ trợ định vị GPS.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLat(pos.coords.latitude.toFixed(6));
        setGpsLng(pos.coords.longitude.toFixed(6));
        setToast({
          type: 'success',
          message: `Đã lấy tọa độ hiện tại (độ chính xác ~${Math.round(pos.coords.accuracy)}m). Bấm Lưu để áp dụng.`,
        });
      },
      (err) => {
        setToast({ type: 'error', message: `Không lấy được GPS: ${err.message}` });
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings || !currentUser) return;
    try {
      const updated = await updateRestaurantSettings(
        {
          id: settings.id,
          restaurant_name: settings.restaurant_name,
          latitude: gpsLat ? Number(gpsLat) : null,
          longitude: gpsLng ? Number(gpsLng) : null,
          allowed_radius_meters: Math.max(10, Number(gpsRadius) || 100),
          late_grace_minutes: Math.max(0, Number(lateGrace) || 0),
          early_leave_grace_minutes: Math.max(0, Number(earlyGrace) || 0),
        },
        currentUser.id,
      );
      setSettings(updated);
      setToast({ type: 'success', message: 'Đã lưu cấu hình GPS & thời gian đi trễ/về sớm.' });
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể lưu cấu hình.',
      });
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
          Ca làm, Khu vực, GPS & Checklist
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Thiết lập mẫu ca, phân ca theo ngày/tuần, cấu hình tọa độ nhà hàng và danh sách kiểm tra bàn giao.
        </p>
      </section>

      {toast && (
        <div
          className={`flex items-start justify-between gap-3 rounded-2xl border p-4 text-sm ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <div className="flex items-start gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs font-semibold opacity-70 hover:opacity-100"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {(
          [
            ['schedule', 'Phân ca tuần/ngày'],
            ['templates', 'Mẫu ca làm'],
            ['areas_gps', 'Khu vực & GPS'],
            ['checklist_photos', 'Ảnh & Checklist'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
              tab === key
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          Đang tải dữ liệu...
        </div>
      ) : tab === 'schedule' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Bulk Assign Form */}
          <form
            onSubmit={(e) => void handleAssignSubmit(e)}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-1"
          >
            <h2 className="text-base font-bold text-slate-900">Phân ca nhanh</h2>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Chọn ca làm</label>
              <select
                value={selectedShiftId}
                onChange={(e) => setSelectedShiftId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                {shifts.length === 0 && <option value="">Chưa có mẫu ca làm</option>}
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({formatShortTime(s.start_time)}–{formatShortTime(s.end_time)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Khu vực phụ trách trong ca
              </label>
              <select
                value={assignAreaId}
                onChange={(e) => setAssignAreaId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                {areas
                  .filter((a) => a.is_active)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Chọn ngày trong tuần ({week.start} → {week.end})
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {week.days.map((d) => {
                  const checked = selectedDates.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSelectedDates((prev) => toggleInList(prev, d))}
                      className={`rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                        checked
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {formatWeekdayDate(d)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Chọn nhân viên ({selectedEmployeeIds.length})
              </label>
              <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2.5">
                {employees.map((emp) => (
                  <label
                    key={emp.id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={selectedEmployeeIds.includes(emp.id)}
                      onChange={() =>
                        setSelectedEmployeeIds((prev) => toggleInList(prev, emp.id))
                      }
                      className="rounded text-emerald-600"
                    />
                    <span className="font-semibold text-slate-900">{emp.full_name}</span>
                    <span className="text-slate-400">({emp.position_name})</span>
                  </label>
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <input
                type="checkbox"
                checked={requiresCommonPhoto}
                onChange={(e) => setRequiresCommonPhoto(e.target.checked)}
                className="mt-0.5 rounded text-emerald-600"
              />
              <span>
                <strong>Phụ trách chụp ảnh chung toàn quán</strong> (dành cho Ca trưởng hoặc Quản lý trong ca này)
              </span>
            </label>

            <input
              type="text"
              value={assignNotes}
              onChange={(e) => setAssignNotes(e.target.value)}
              placeholder="Ghi chú ca làm (tuỳ chọn)..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
            />

            <button
              type="submit"
              disabled={submittingAssign}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {submittingAssign ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Lưu phân ca
            </button>
          </form>

          {/* Weekly Schedule List */}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">Lịch phân ca theo tuần</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAnchorDate((d) => shiftAnchorWeek(d, -1))}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="text-xs font-semibold text-slate-700">
                  {week.start} → {week.end}
                </span>
                <button
                  type="button"
                  onClick={() => setAnchorDate((d) => shiftAnchorWeek(d, 1))}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {week.days.map((day) => {
                const dayItems = assignments.filter((a) => a.work_date === day);
                return (
                  <div key={day} className="rounded-xl border border-slate-200 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase text-slate-700">
                        {formatWeekdayDate(day)} ({day})
                      </span>
                      <span className="text-xs text-slate-500">{dayItems.length} nhân sự</span>
                    </div>

                    {dayItems.length === 0 ? (
                      <p className="mt-2 text-xs text-slate-400">Chưa có phân ca trong ngày này.</p>
                    ) : (
                      <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {dayItems.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-start justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-xs"
                          >
                            <div>
                              <p className="font-bold text-slate-900">
                                {item.employee_name}{' '}
                                <span className="font-mono text-[11px] text-slate-500">
                                  ({item.employee_code})
                                </span>
                              </p>
                              <p className="mt-0.5 text-slate-600">
                                {item.shift_name} ({formatShortTime(item.start_time)}–
                                {formatShortTime(item.end_time)}) • {item.area_name}
                              </p>
                              {item.requires_common_photo && (
                                <span className="mt-1 inline-block rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                  Chụp ảnh chung toàn quán
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void deleteShiftAssignment(item.id)
                                  .then(() => loadData())
                                  .catch((err) =>
                                    setToast({
                                      type: 'error',
                                      message:
                                        err instanceof Error ? err.message : 'Không thể xóa phân ca.',
                                    }),
                                  )
                              }
                              className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              title="Xóa phân ca"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : tab === 'templates' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <form
            onSubmit={(e) => void handleCreateShift(e)}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h2 className="text-base font-bold text-slate-900">Tạo mẫu ca làm</h2>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Tên ca</label>
              <input
                type="text"
                required
                value={shiftName}
                onChange={(e) => setShiftName(e.target.value)}
                placeholder="vd: Ca Chiều - Tối"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Giờ bắt đầu</label>
                <input
                  type="time"
                  required
                  value={shiftStart}
                  onChange={(e) => setShiftStart(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Giờ kết thúc</label>
                <input
                  type="time"
                  required
                  value={shiftEnd}
                  onChange={(e) => setShiftEnd(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={shiftOvernight}
                onChange={(e) => setShiftOvernight(e.target.checked)}
                className="rounded text-emerald-600"
              />
              Ca qua đêm (kết thúc sang ngày hôm sau)
            </label>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              Thêm ca làm
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
            <h2 className="text-base font-bold text-slate-900">Danh sách mẫu ca làm</h2>
            {shifts.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Chưa có mẫu ca làm nào. Hãy tạo ca đầu tiên bên trái.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {shifts.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <CalendarClock className="h-4 w-4 text-emerald-600" />
                        <p className="text-sm font-bold text-slate-900">{s.name}</p>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {formatShortTime(s.start_time)} – {formatShortTime(s.end_time)}{' '}
                        {s.is_overnight && '(Qua đêm)'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteShift(s.id)
                          .then(() => loadData())
                          .catch((err) =>
                            setToast({
                              type: 'error',
                              message: err instanceof Error ? err.message : 'Không thể xóa.',
                            }),
                          )
                      }
                      className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : tab === 'areas_gps' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* GPS Settings */}
          <form
            onSubmit={(e) => void handleSaveSettings(e)}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MapPin className="h-5 w-5 text-emerald-600" />
                <h2 className="text-base font-bold text-slate-900">Tọa độ GPS & Quy định chấm công</h2>
              </div>
              <button
                type="button"
                onClick={handleDetectCurrentGps}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <Navigation className="h-3.5 w-3.5" />
                Lấy vị trí hiện tại
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Vĩ độ (Latitude)</label>
                <input
                  type="number"
                  step="any"
                  value={gpsLat}
                  onChange={(e) => setGpsLat(e.target.value)}
                  placeholder="10.776889"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Kinh độ (Longitude)</label>
                <input
                  type="number"
                  step="any"
                  value={gpsLng}
                  onChange={(e) => setGpsLng(e.target.value)}
                  placeholder="106.700806"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Bán kính hợp lệ (mét)
                </label>
                <input
                  type="number"
                  min={10}
                  value={gpsRadius}
                  onChange={(e) => setGpsRadius(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Cho phép trễ (phút)
                </label>
                <input
                  type="number"
                  min={0}
                  value={lateGrace}
                  onChange={(e) => setLateGrace(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Cho phép về sớm không tính lỗi (phút)
                </label>
                <input
                  type="number"
                  min={0}
                  value={earlyGrace}
                  onChange={(e) => setEarlyGrace(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Lưu cấu hình GPS
            </button>
          </form>

          {/* Work Areas */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">Quản lý khu vực làm việc</h2>
            <form onSubmit={(e) => void handleCreateArea(e)} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                required
                value={areaCode}
                onChange={(e) => setAreaCode(e.target.value)}
                placeholder="Mã (vd: SAN_THUONG)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase focus:border-emerald-600 focus:outline-none"
              />
              <input
                type="text"
                required
                value={areaName}
                onChange={(e) => setAreaName(e.target.value)}
                placeholder="Tên khu vực..."
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none sm:col-span-2"
              />
              <label className="flex items-center gap-2 text-xs text-slate-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={areaCommon}
                  onChange={(e) => setAreaCommon(e.target.checked)}
                />
                Là khu vực chung toàn quán
              </label>
              <button
                type="submit"
                className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                + Thêm khu vực
              </button>
            </form>

            <div className="divide-y divide-slate-200">
              {areas.map((a) => (
                <div key={a.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <p className="font-bold text-slate-900">{a.name}</p>
                    <p className="font-mono text-[11px] text-slate-500">{a.code}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {a.is_common_area && <StatusBadge tone="warning">Toàn quán</StatusBadge>}
                    <StatusBadge tone={a.is_active ? 'success' : 'neutral'}>
                      {a.is_active ? 'Hoạt động' : 'Tạm ẩn'}
                    </StatusBadge>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Photo Requirements & Checklist Templates */
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <Camera className="h-5 w-5 text-emerald-600" />
              <h2 className="text-base font-bold text-slate-900">Thiết lập ảnh bắt buộc</h2>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void createPhotoRequirement({
                  title: photoTitle,
                  photo_type: photoType,
                  phase: photoPhase,
                  area_id: photoAreaId || null,
                  position_id: null,
                })
                  .then(() => {
                    setPhotoTitle('');
                    setToast({ type: 'success', message: 'Đã thêm yêu cầu ảnh.' });
                    return loadData();
                  })
                  .catch((err) =>
                    setToast({
                      type: 'error',
                      message: err instanceof Error ? err.message : 'Lỗi thêm ảnh bắt buộc.',
                    }),
                  );
              }}
              className="space-y-2.5"
            >
              <input
                type="text"
                required
                value={photoTitle}
                onChange={(e) => setPhotoTitle(e.target.value)}
                placeholder="vd: Ảnh quầy nướng sạch sẽ trước khi đóng ca..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={photoType}
                  onChange={(e) =>
                    setPhotoType(e.target.value as 'common_restaurant' | 'assigned_area')
                  }
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="assigned_area">Ảnh khu vực</option>
                  <option value="common_restaurant">Ảnh chung toàn quán</option>
                </select>
                <select
                  value={photoPhase}
                  onChange={(e) => setPhotoPhase(e.target.value as 'check_in' | 'check_out' | 'both')}
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="both">Đầu ca & Kết ca</option>
                  <option value="check_in">Đầu ca</option>
                  <option value="check_out">Kết ca</option>
                </select>
                <select
                  value={photoAreaId}
                  onChange={(e) => setPhotoAreaId(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="">Tất cả khu vực</option>
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                + Thêm quy định ảnh
              </button>
            </form>

            <div className="divide-y divide-slate-200">
              {photoReqs.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{p.title}</p>
                    <p className="text-slate-500">
                      {p.photo_type === 'common_restaurant' ? 'Ảnh chung toàn quán' : 'Ảnh khu vực'} •{' '}
                      {p.area_name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deletePhotoRequirement(p.id).then(() => loadData())}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <CheckSquare className="h-5 w-5 text-emerald-600" />
              <h2 className="text-base font-bold text-slate-900">Thiết lập Checklist bàn giao kết ca</h2>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void createChecklistTemplate({
                  title: checkTitle,
                  area_id: checkAreaId || null,
                  position_id: null,
                  sort_order: checklists.length + 1,
                  is_required: checkRequired,
                })
                  .then(() => {
                    setCheckTitle('');
                    setToast({ type: 'success', message: 'Đã thêm mục checklist.' });
                    return loadData();
                  })
                  .catch((err) =>
                    setToast({
                      type: 'error',
                      message: err instanceof Error ? err.message : 'Lỗi thêm checklist.',
                    }),
                  );
              }}
              className="space-y-2.5"
            >
              <input
                type="text"
                required
                value={checkTitle}
                onChange={(e) => setCheckTitle(e.target.value)}
                placeholder="vd: Tắt bếp than, khóa van gas, dọn vệ sinh bàn..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={checkAreaId}
                  onChange={(e) => setCheckAreaId(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="">Áp dụng tất cả khu vực</option>
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-1.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={checkRequired}
                    onChange={(e) => setCheckRequired(e.target.checked)}
                  />
                  Bắt buộc
                </label>
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                + Thêm mục checklist
              </button>
            </form>

            <div className="divide-y divide-slate-200">
              {checklists.map((c) => (
                <div key={c.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{c.title}</p>
                    <p className="text-slate-500">
                      {c.area_name} • {c.is_required ? 'Bắt buộc' : 'Tuỳ chọn'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteChecklistTemplate(c.id).then(() => loadData())}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Keep reference to positions to avoid unused warning if needed later */}
      <span className="hidden">{positions.length}</span>
    </div>
  );
}
