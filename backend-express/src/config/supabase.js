import { createClient } from '@supabase/supabase-js';
import { assertSupabaseConfigured, env } from './env.js';

// Each request gets a client carrying that user's access token. This keeps
// PostgreSQL RLS active: the API does not use a service-role/secret key.
export function createUserSupabaseClient(accessToken) {
  assertSupabaseConfigured();
  return createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false
    },
    global: {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
    }
  });
}

export function createPublicSupabaseClient() {
  return createUserSupabaseClient(undefined);
}
