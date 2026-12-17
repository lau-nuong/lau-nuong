import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { isSupabaseConfigured } from '../config/env';
import { fetchEmployeeByAuthUserId } from '../services/employeeService';
import { getSupabaseClient, requireSupabaseClient } from '../services/supabase';
import type { EmployeeProfile } from '../types/database';
import { AuthContext } from './useAuth';

async function resolveLoginEmail(identifier: string): Promise<string> {
  const clean = identifier.trim();
  if (clean.includes('@')) {
    return clean.toLowerCase();
  }

  let response: Response;
  try {
    response = await fetch('/api/auth/resolve-identifier', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: clean }),
    });
  } catch {
    throw new Error(
      'Để đăng nhập bằng mã nhân viên hoặc tên đăng nhập, cần chạy backend quản trị (npm run dev:server) hoặc nhập trực tiếp Email.',
    );
  }

  const payload = (await response.json().catch(() => ({}))) as {
    email?: string;
    error?: string;
  };

  if (!response.ok || !payload.email) {
    throw new Error(payload.error || 'Không tìm thấy tài khoản phù hợp.');
  }

  return payload.email;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<EmployeeProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(() => isSupabaseConfigured());
  const [authError, setAuthError] = useState<string | null>(null);

  const loadProfileForUser = useCallback(async (authUserId: string) => {
    const supabase = requireSupabaseClient();
    const profile = await fetchEmployeeByAuthUserId(authUserId);

    if (!profile) {
      await supabase.auth.signOut();
      setCurrentUser(null);
      const msg =
        'Tài khoản Auth này chưa được liên kết với hồ sơ trong bảng employees. Vui lòng kiểm tra cột auth_user_id trên Supabase.';
      setAuthError(msg);
      throw new Error(msg);
    }

    if (profile.is_locked || profile.status === 'resigned') {
      await supabase.auth.signOut();
      setCurrentUser(null);
      const msg =
        profile.status === 'resigned'
          ? 'Tài khoản này đã được đánh dấu nghỉ việc và ngừng hoạt động.'
          : `Tài khoản đang bị tạm khóa${profile.locked_reason ? `: ${profile.locked_reason}` : '.'}`;
      setAuthError(msg);
      throw new Error(msg);
    }

    setAuthError(null);
    setCurrentUser(profile);
    return profile;
  }, []);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data: { session } }) => {
        if (!mounted) return;
        if (session?.user) {
          try {
            await loadProfileForUser(session.user.id);
          } catch {
            // Thông báo lỗi đã được lưu trong authError
          }
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (!session?.user) {
        setCurrentUser(null);
        return;
      }
      loadProfileForUser(session.user.id).catch(() => {
        // Bỏ qua lỗi phụ khi chuyển trạng thái
      });
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfileForUser]);

  const login = async (identifier: string, password: string): Promise<EmployeeProfile> => {
    const supabase = requireSupabaseClient();
    setAuthError(null);

    const email = await resolveLoginEmail(identifier);
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      const msg =
        error?.message === 'Invalid login credentials'
          ? 'Sai tài khoản hoặc mật khẩu. Vui lòng kiểm tra lại.'
          : error?.message || 'Đăng nhập thất bại.';
      setAuthError(msg);
      throw new Error(msg);
    }

    return loadProfileForUser(data.user.id);
  };

  const logout = async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setCurrentUser(null);
    setAuthError(null);
  };

  const refreshProfile = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      await loadProfileForUser(user.id);
    }
  };

  return (
    <AuthContext.Provider
      value={{ currentUser, loading, authError, login, logout, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}
