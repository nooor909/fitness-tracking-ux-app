import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const web = Platform.OS === 'web' && typeof window !== 'undefined';

export const supabase = url && key ? createClient(url, key, {
  auth: { persistSession: web, autoRefreshToken: true, detectSessionInUrl: web, flowType: 'pkce' },
}) : null;

// A recovery link must never open the dashboard as a side effect of verification.
export function recoveryClient() {
  if (!url || !key) throw new Error('Configure the Supabase project in .env to continue.');
  return createClient(url, key, { auth: { storageKey: 'client-recovery', persistSession: false,
    autoRefreshToken: false, detectSessionInUrl: false } });
}

export const emailRedirect = web ? window.location.origin + '/' : process.env.EXPO_PUBLIC_AUTH_REDIRECT_URL;
export const googleEnabled = web && process.env.EXPO_PUBLIC_GOOGLE_AUTH === 'true';

export function passwordIssue(password: string) {
  if (Array.from(password).length < 12 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password))
    return 'Use at least 12 characters with an uppercase letter, a lowercase letter and a number.';
  if (new TextEncoder().encode(password).length > 72) return 'Use at most 72 bytes for your password.';
  return '';
}

export type EmailLink = { type: 'email' | 'recovery'; token: string };

export function parseEmailLink(url: string | null): EmailLink | null {
  if (!url) return null;
  const parsed = new URL(url);
  const params = new URLSearchParams(parsed.hash.slice(1));
  const type = params.get('type');
  const token = params.get('token_hash');
  return token && (type === 'email' || type === 'recovery') ? { type, token } : null;
}
