import { CheckCircle2, Info } from 'lucide-react';
import { isSupabaseConfigured } from '../../config/env';

export function StageBanner() {
  const configured = isSupabaseConfigured();

  if (configured) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              Hệ thống đã kết nối Supabase PostgreSQL, Storage & PWA
            </p>
            <p className="text-xs leading-relaxed text-emerald-800">
              Dữ liệu chấm công, GPS, ảnh và báo cáo được bảo vệ bằng Row Level Security.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <div className="flex items-start gap-3">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <div className="space-y-0.5">
          <p className="font-semibold">Chưa cấu hình kết nối Supabase (.env.local)</p>
          <p className="text-xs leading-relaxed text-amber-800">
            Vui lòng thêm VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY vào attendance-app/.env.local.
          </p>
        </div>
      </div>
    </div>
  );
}
