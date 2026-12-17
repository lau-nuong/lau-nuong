import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { appEnv, isSupabaseConfigured } from '../config/env';

let client: SupabaseClient | null = null;

/**
 * Supabase client phía trình duyệt (chỉ dùng Anon Key).
 * Mọi thao tác tạo/khóa/đặt lại mật khẩu Supabase Auth được chuyển qua backend bảo mật (/api/admin/*).
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }

  if (!client && appEnv.supabaseUrl && appEnv.supabaseAnonKey) {
    client = createClient(appEnv.supabaseUrl, appEnv.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }

  return client;
}

export function requireSupabaseClient(): SupabaseClient {
  const instance = getSupabaseClient();
  if (!instance) {
    throw new Error(
      'Chưa cấu hình kết nối Supabase. Vui lòng tạo file attendance-app/.env.local với VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY.',
    );
  }
  return instance;
}
