import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../content/database.types';

let authenticatedClient: SupabaseClient<Database> | null | undefined;

export function getAuthenticatedSupabaseClient() {
  if (authenticatedClient !== undefined) {
    return authenticatedClient;
  }

  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    authenticatedClient = null;
    return authenticatedClient;
  }

  authenticatedClient = createClient<Database>(url, anonKey);
  return authenticatedClient;
}
