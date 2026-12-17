export const appEnv = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string | undefined,
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
};

export function isSupabaseConfigured(): boolean {
  return Boolean(
    appEnv.supabaseUrl &&
      appEnv.supabaseAnonKey &&
      !appEnv.supabaseUrl.includes('your-project-id') &&
      !appEnv.supabaseAnonKey.includes('your-supabase-anon-key'),
  );
}
