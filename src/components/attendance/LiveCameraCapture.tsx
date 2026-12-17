import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, RotateCcw, SwitchCamera } from 'lucide-react';

interface LiveCameraCaptureProps {
  label: string;
  required?: boolean;
  capturedPreviewUrl: string | null;
  onCapture: (blob: Blob, previewUrl: string) => void;
  onReset: () => void;
}

export function LiveCameraCapture({
  label,
  required = true,
  capturedPreviewUrl,
  onCapture,
  onReset,
}: LiveCameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      setCameraError(null);
      stopStream();

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Trình duyệt không hỗ trợ mở camera trực tiếp (hoặc trang chưa chạy qua HTTPS/localhost).',
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        setCameraActive(true);

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch (err) {
        setCameraError(
          err instanceof Error
            ? `Không mở được camera: ${err.message}. Vui lòng cấp quyền Camera cho trình duyệt.`
            : 'Không mở được camera. Vui lòng cấp quyền Camera.',
        );
      }
    },
    [stopStream],
  );

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream]);

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [cameraActive]);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const maxWidth = 1280;
    const scale = Math.min(1, maxWidth / video.videoWidth);
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const previewUrl = URL.createObjectURL(blob);
        stopStream();
        onCapture(blob, previewUrl);
      },
      'image/jpeg',
      0.82,
    );
  };

  const handleToggleFacing = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    void startCamera(next);
  };

  return (
    <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-slate-900">
          {label} {required && <span className="text-red-600">*</span>}
        </p>
        <span className="text-[11px] font-medium text-slate-500">Chụp trực tiếp từ camera</span>
      </div>

      {cameraError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
          {cameraError}
        </div>
      )}

      {capturedPreviewUrl ? (
        <div className="space-y-2">
          <img
            src={capturedPreviewUrl}
            alt={label}
            className="max-h-56 w-full rounded-xl border border-slate-200 object-cover"
          />
          <button
            type="button"
            onClick={() => {
              onReset();
              void startCamera(facingMode);
            }}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Chụp lại ảnh khác
          </button>
        </div>
      ) : cameraActive ? (
        <div className="space-y-2">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="max-h-64 w-full rounded-xl bg-slate-900 object-cover"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleCapture}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Camera className="h-4 w-4" />
              Chụp ảnh ngay
            </button>
            <button
              type="button"
              onClick={handleToggleFacing}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              title="Đổi camera trước/sau"
            >
              <SwitchCamera className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void startCamera(facingMode)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-400 bg-white py-6 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
        >
          <Camera className="h-5 w-5" />
          Mở camera chụp ảnh
          <RefreshCw className="hidden" />
        </button>
      )}
    </div>
  );
}
