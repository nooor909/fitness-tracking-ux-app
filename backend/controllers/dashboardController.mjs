import { profileFor } from '../models/profile.mjs';
import { dashboardRepository } from '../repositories/dashboardRepository.mjs';

import { getClientProfile } from '../repositories/clientProfileRepository.mjs';

export async function profile(req, res) {
  const { user, client } = res.locals;
  const account = profileFor(user);
  if (account.role !== 'client') return res.json(account);
  if (!user.email_confirmed_at) return res.status(403).json({ error: 'Confirm your email before signing in.' });
  res.json({ ...account, clientProfile: await getClientProfile(client, user.id) });
}
export async function sessions(req, res) {
  res.json(await dashboardRepository(res.locals.client).sessions());
}
export async function plans(req, res) {
  res.json(await dashboardRepository(res.locals.client).plans());
}

export async function notifications(req, res) {
  const { client, user } = res.locals;
  const now = new Date();
  const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const { data, error } = await client.from('sessions').select('id, title, starts_at')
    .eq('client_id', user.id).eq('status', 'booked').gte('starts_at', now.toISOString())
    .lte('starts_at', nextWeek.toISOString()).order('starts_at').limit(20);
  if (error) throw error;
  res.json(data);
}
