import { Platform } from 'react-native';

const configuredBase = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
const project = process.env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/$/, '');
// A LAN override inherited from the Expo terminal is only valid for web development.
const base = Platform.OS === 'web' ? configuredBase : project && project + '/functions/v1/fitness-api';

export async function request<T>(token: string, path: string, body?: unknown): Promise<T> {
  if (!base) throw new Error('Check the project API settings in .env.');
  const response = await fetch(`${base}/api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new Error('Could not reach Peak Fit Track. Check your internet connection and tap Retry.');
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || data.message || 'Unable to load this page.');
  return data;
}
