import { createClient } from '@supabase/supabase-js';

// The publishable key is designed for browser use. RLS and Auth policies
// remain responsible for protecting student data. Never put a service-role
// or secret key in this file.
const url =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
  'https://jjauutcqysriuqgjtdjt.supabase.co';

const key =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  'sb_publishable_rpAiWZn_-ZUfC69LLekbqw_lGuZpb7u';

export const supabaseUrl = url;
export const supabaseAnonKey = key;
export const supabase = createClient(url, key);
