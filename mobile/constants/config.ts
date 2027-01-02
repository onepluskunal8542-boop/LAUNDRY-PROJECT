/** Public runtime configuration. The Supabase anon key is publishable; the service-role key never ships in the APK. */
const apiBaseUrl = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
const supabaseAnonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();

export const config = {
  apiBaseUrl,
  supabaseUrl,
  supabaseAnonKey,
  appName: 'LaundryDesk',
  tagline: 'Every Order. One Token. Zero Confusion.',
  requestTimeoutMs: 60000,
  isApiConfigured: /^https:\/\//.test(apiBaseUrl),
  isSupabaseConfigured: /^https:\/\//.test(supabaseUrl) && supabaseAnonKey.length > 0,
} as const;
