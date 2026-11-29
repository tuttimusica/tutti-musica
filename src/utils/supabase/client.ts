import { createBrowserClient } from '@supabase/ssr';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../lib/supabase';

const rawUrl =
  (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_URL) ||
  (typeof import.meta !== 'undefined' && (import.meta.env?.NEXT_PUBLIC_SUPABASE_URL || import.meta.env?.VITE_SUPABASE_URL)) ||
  SUPABASE_URL;

const rawKey =
  (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
  (typeof import.meta !== 'undefined' && (import.meta.env?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || import.meta.env?.VITE_SUPABASE_ANON_KEY)) ||
  SUPABASE_ANON_KEY;

function cleanSupabaseUrl(raw?: string): string {
  if (!raw || typeof raw !== 'string') return SUPABASE_URL;
  try {
    const parsed = new URL(raw.trim());
    return parsed.origin;
  } catch {
    return SUPABASE_URL;
  }
}

const supabaseUrl = cleanSupabaseUrl(rawUrl);
const supabaseKey = typeof rawKey === 'string' && rawKey.length > 15 && rawKey !== '123' ? rawKey.trim() : SUPABASE_ANON_KEY;

export const createClient = () =>
  createBrowserClient(
    supabaseUrl,
    supabaseKey
  );

