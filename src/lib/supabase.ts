import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

export const supabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const supabaseNotConfigured = !supabaseConfigured;

function createConfiguredClient(): SupabaseClient | null {
  if (!supabaseConfigured) return null;
  try {
    return createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  } catch {
    return null;
  }
}

/** Null in local/mock mode so missing env vars never crash the Studio shell. */
export const supabase = createConfiguredClient();
