import { createClient } from '@supabase/supabase-js';
import { config } from '@/constants/config';
import { secureStorage } from '@/services/secureStorage';

/** Publishable anon key only; service-role credentials never exist in the APK. */
export const supabase = config.isSupabaseConfigured
  ? createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        storage: secureStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;
