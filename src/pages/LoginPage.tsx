import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Flame, Loader2, Lock, Mail, Wrench } from 'lucide-react';
import { isSupabaseConfigured } from '../config/env';
import { useAuth } from '../context/useAuth';

export function LoginPage() {
  const { currentUser, loading, authError, login } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const supabaseReady = isSupabaseConfigured();

  if (!loading && currentUser) {
    return (
      <Navigate
        to={currentUser.account_role === 'ADMIN' ? '/admin' : '/employee'}
        replace
      />
    );
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (!identifier.trim() || !password.trim()) {
      setFormError('Vui lòng nhập đầy đủ Email (hoặc Mã NV / Tên đăng nhập) và Mật khẩu.');
      return;
    }

    if (!supabaseReady) {
      setFormError(
        'Ứng dụng chưa có VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY trong attendance-app/.env.local.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const profile = await login(identifier, password);
      navigate(profile.account_role === 'ADMIN' ? '/admin' : '/employee', { replace: true });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = formError || authError;

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
            <Flame className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
            Lẩu Nướng Sân Banh
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Hệ thống quản lý chấm công nhân viên nhà hàng
          </p>
        </div>

        {!supabaseReady && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
            <div className="flex items-start gap-2.5">
              <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="space-y-1">
                <p className="font-bold">Cần cấu hình kết nối Supabase</p>
                <p>
                  Tạo file <code className="rounded bg-amber-100 px-1 py-0.5">attendance-app/.env.local</code>{' '}
                  với <code className="rounded bg-amber-100 px-1 py-0.5">VITE_SUPABASE_URL</code> và{' '}
                  <code className="rounded bg-amber-100 px-1 py-0.5">VITE_SUPABASE_ANON_KEY</code> rồi khởi động lại Vite.
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-slate-900">Đăng nhập tài khoản</h2>
            <p className="mt-1 text-xs text-slate-500">
              Đăng nhập bằng Email, Tên đăng nhập hoặc Mã nhân viên do Quản lý cấp.
            </p>
          </div>

          {displayError && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-relaxed text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{displayError}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label
                htmlFor="login-identifier"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Email / Mã nhân viên / Tên đăng nhập
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="vd: admin@launuongsanbanh.vn hoặc NV-001"
                  className="w-full rounded-xl border border-slate-300 bg-white py-3 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu"
                  className="w-full rounded-xl border border-slate-300 bg-white py-3 pr-11 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 active:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-slate-500">
          Bảo mật Supabase Auth & PostgreSQL RLS • Không chia sẻ tài khoản cá nhân
        </p>
      </div>
    </div>
  );
}
