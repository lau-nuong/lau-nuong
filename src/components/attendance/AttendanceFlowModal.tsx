import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  Loader2,
  MapPin,
  Navigation,
  X,
} from 'lucide-react';
import {
  calculateHaversineMeters,
  performCheckInRpc,
  performCheckOutRpc,
  uploadAttendancePhoto,
} from '../../services/attendanceService';
import { fetchChecklistTemplates, fetchRestaurantSettings } from '../../services/shiftService';
import type {
  ChecklistTemplate,
  RestaurantSettings,
  ShiftAssignment,
} from '../../types/database';
import { formatShortTime } from '../../utils/dateUtils';
import { StatusBadge } from '../ui/StatusBadge';
import { LiveCameraCapture } from './LiveCameraCapture';

interface AttendanceFlowModalProps {
  mode: 'check_in' | 'check_out';
  assignment: ShiftAssignment;
  authUserId: string;
  onClose: () => void;
  onCompleted: (message: string) => Promise<void>;
}

interface GpsReading {
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  distanceMeters: number | null;
  previewStatus: 'valid' | 'out_of_range' | 'unknown';
  errorMessage?: string;
}

export function AttendanceFlowModal({
  mode,
  assignment,
  authUserId,
  onClose,
  onCompleted,
}: AttendanceFlowModalProps) {
  const isCheckIn = mode === 'check_in';

  const [settings, setSettings] = useState<RestaurantSettings | null>(null);
  const [gps, setGps] = useState<GpsReading>({
    lat: null,
    lng: null,
    accuracy: null,
    distanceMeters: null,
    previewStatus: 'unknown',
  });
  const [detectingGps, setDetectingGps] = useState(true);

  const [areaPhoto, setAreaPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [commonPhoto, setCommonPhoto] = useState<{ blob: Blob; url: string } | null>(null);

  const [checklistItems, setChecklistItems] = useState<
    { template_id: string; item_title: string; is_required: boolean; is_checked: boolean }[]
  >([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const detectGps = useCallback((cfg: RestaurantSettings | null) => {
    setDetectingGps(true);
    if (!navigator.geolocation) {
      setGps({
        lat: null,
        lng: null,
        accuracy: null,
        distanceMeters: null,
        previewStatus: 'unknown',
        errorMessage: 'Thiết bị không hỗ trợ Geolocation.',
      });
      setDetectingGps(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const accuracy = Math.round(position.coords.accuracy);

        let distanceMeters: number | null = null;
        let previewStatus: 'valid' | 'out_of_range' | 'unknown' = 'unknown';

        if (cfg && cfg.latitude !== null && cfg.longitude !== null) {
          distanceMeters = Math.round(
            calculateHaversineMeters(lat, lng, cfg.latitude, cfg.longitude),
          );
          previewStatus = distanceMeters <= cfg.allowed_radius_meters ? 'valid' : 'out_of_range';
        }

        setGps({
          lat,
          lng,
          accuracy,
          distanceMeters,
          previewStatus,
        });
        setDetectingGps(false);
      },
      (geoErr) => {
        setGps({
          lat: null,
          lng: null,
          accuracy: null,
          distanceMeters: null,
          previewStatus: 'unknown',
          errorMessage: `Không lấy được vị trí GPS (${geoErr.message}). Chấm công vẫn ghi nhận trạng thái "Không xác định" để quản lý kiểm tra.`,
        });
        setDetectingGps(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchRestaurantSettings(),
      isCheckIn ? Promise.resolve([] as ChecklistTemplate[]) : fetchChecklistTemplates(),
    ])
      .then(([cfg, templates]) => {
        if (!active) return;
        setSettings(cfg);
        detectGps(cfg);

        if (!isCheckIn) {
          const relevant = templates.filter(
            (t) => t.is_active && (!t.area_id || t.area_id === assignment.area_id),
          );
          setChecklistItems(
            relevant.map((t) => ({
              template_id: t.id,
              item_title: t.title,
              is_required: t.is_required,
              is_checked: false,
            })),
          );
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Không tải được cấu hình ca.');
      });

    return () => {
      active = false;
    };
  }, [assignment.area_id, detectGps, isCheckIn]);

  const handleSubmit = async () => {
    setError(null);

    if (!areaPhoto) {
      setError('Vui lòng chụp ảnh khu vực phụ trách trực tiếp bằng camera.');
      return;
    }

    if (assignment.requires_common_photo && !commonPhoto) {
      setError('Ca này bạn được phân công chụp ảnh chung toàn quán.');
      return;
    }

    if (!isCheckIn) {
      const missingRequired = checklistItems.find((item) => item.is_required && !item.is_checked);
      if (missingRequired) {
        setError(`Vui lòng hoàn thành mục checklist bắt buộc: "${missingRequired.item_title}".`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const phase = isCheckIn ? 'in' : 'out';
      const areaPath = await uploadAttendancePhoto(authUserId, phase, 'area', areaPhoto.blob);
      const commonPath = commonPhoto
        ? await uploadAttendancePhoto(authUserId, phase, 'common', commonPhoto.blob)
        : null;

      if (isCheckIn) {
        await performCheckInRpc({
          assignmentId: assignment.id,
          lat: gps.lat,
          lng: gps.lng,
          accuracy: gps.accuracy,
          areaPhotoPath: areaPath,
          commonPhotoPath: commonPath,
        });
        await onCompleted('Đã chấm công đầu ca thành công! Giờ làm đã được ghi nhận theo máy chủ.');
      } else {
        await performCheckOutRpc({
          assignmentId: assignment.id,
          lat: gps.lat,
          lng: gps.lng,
          accuracy: gps.accuracy,
          areaPhotoPath: areaPath,
          commonPhotoPath: commonPath,
          checklist: checklistItems.map((c) => ({
            template_id: c.template_id,
            item_title: c.item_title,
            is_checked: c.is_checked,
          })),
        });
        await onCompleted('Đã hoàn tất kết ca và lưu checklist bàn giao!');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chấm công thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4">
      <div className="max-h-[94vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-white shadow-xl sm:rounded-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isCheckIn ? 'Chấm công đầu ca' : 'Kết ca & Bàn giao'}
            </h2>
            <p className="text-xs text-slate-500">
              {assignment.shift_name} ({formatShortTime(assignment.start_time)}–
              {formatShortTime(assignment.end_time)}) • {assignment.area_name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. GPS Verification */}
          <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <MapPin className="h-4 w-4 text-emerald-600" />
                1. Kiểm tra vị trí GPS
              </div>
              <button
                type="button"
                onClick={() => detectGps(settings)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
              >
                <Navigation className="h-3 w-3" />
                Định vị lại
              </button>
            </div>

            {detectingGps ? (
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                Đang lấy tọa độ GPS từ thiết bị...
              </div>
            ) : (
              <div className="space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {gps.previewStatus === 'valid' ? (
                    <StatusBadge tone="success">Trong phạm vi hợp lệ</StatusBadge>
                  ) : gps.previewStatus === 'out_of_range' ? (
                    <StatusBadge tone="warning">Ngoài phạm vi — Chờ quản lý duyệt</StatusBadge>
                  ) : (
                    <StatusBadge tone="warning">Chưa xác định GPS — Chờ duyệt</StatusBadge>
                  )}
                  {gps.distanceMeters !== null && (
                    <span className="text-slate-600">
                      Cách quán ~{gps.distanceMeters}m (cho phép{' '}
                      {settings?.allowed_radius_meters ?? 100}m)
                    </span>
                  )}
                </div>

                {gps.lat !== null && gps.lng !== null && (
                  <p className="font-mono text-[11px] text-slate-500">
                    {gps.lat.toFixed(6)}, {gps.lng.toFixed(6)} (±{gps.accuracy}m)
                  </p>
                )}

                {gps.errorMessage && <p className="text-amber-800">{gps.errorMessage}</p>}
              </div>
            )}
          </div>

          {/* 2. Photos */}
          {assignment.requires_common_photo && (
            <LiveCameraCapture
              label="2a. Ảnh chung toàn quán (Ca trưởng / Quản lý phụ trách)"
              required
              capturedPreviewUrl={commonPhoto?.url || null}
              onCapture={(blob, url) => setCommonPhoto({ blob, url })}
              onReset={() => setCommonPhoto(null)}
            />
          )}

          <LiveCameraCapture
            label={
              isCheckIn
                ? 'Ảnh khu vực phụ trách đầu ca'
                : 'Ảnh khu vực phụ trách sau khi hoàn thành'
            }
            required
            capturedPreviewUrl={areaPhoto?.url || null}
            onCapture={(blob, url) => setAreaPhoto({ blob, url })}
            onReset={() => setAreaPhoto(null)}
          />

          {/* 3. Handover Checklist on Checkout */}
          {!isCheckIn && (
            <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <CheckSquare className="h-4 w-4 text-emerald-600" />
                Checklist bàn giao kết ca
              </div>

              {checklistItems.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Không có checklist bắt buộc riêng cho khu vực này.
                </p>
              ) : (
                <div className="space-y-2">
                  {checklistItems.map((item, idx) => (
                    <label
                      key={item.template_id}
                      className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={item.is_checked}
                        onChange={() =>
                          setChecklistItems((prev) =>
                            prev.map((entry, i) =>
                              i === idx ? { ...entry, is_checked: !entry.is_checked } : entry,
                            ),
                          )
                        }
                        className="mt-0.5 rounded text-emerald-600"
                      />
                      <span className="flex-1 text-slate-800">
                        {item.item_title}{' '}
                        {item.is_required && <span className="text-red-600">*</span>}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Submit */}
          <button
            type="button"
            disabled={submitting || detectingGps}
            onClick={() => void handleSubmit()}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {submitting
              ? 'Đang gửi dữ liệu lên máy chủ...'
              : isCheckIn
                ? 'Xác nhận chấm công đầu ca'
                : 'Hoàn tất kết ca'}
          </button>
        </div>
      </div>
    </div>
  );
}
