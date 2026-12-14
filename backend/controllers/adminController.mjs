import { adminRepository } from '../repositories/adminRepository.mjs';
import { profileFor } from '../models/profile.mjs';

export function requireAdmin(req, res, next) {
  if (profileFor(res.locals.user).role !== 'admin' || !res.locals.user.email_confirmed_at)
    return res.status(403).json({ error: 'Admin access required.' });
  res.locals.admin = adminRepository(res.locals.client);
  next();
}

export async function readSection(req, res) {
  const action = new Map([['users','accounts'], ['logs','auditLog'], ['payments','paymentReport']]).get(req.params.section);
  if (!action) return res.status(404).json({ error: 'Unknown section.' });
  const { email, role, from, to, event, offset = '0' } = req.query;
  if (!/^\d{1,8}$/.test(offset) || [email, role, event].some(v => v != null && typeof v !== 'string'))
    return res.status(400).json({ error: 'Invalid filter.' });
  const validDate = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v)
    && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
  if ((from && !validDate(from)) || (to && !validDate(to)) || (from && to && from > to))
    return res.status(400).json({ error: 'Choose a valid date range.' });
  res.json(await res.locals.admin.read(action, { email, role, from: from || undefined,
    to: to || undefined, event, offset: Number(offset) }));
}

export async function manageAccount(req, res) {
  const { id, action } = req.params;
  const { email, role } = req.body || {};
  if (id && (id === res.locals.user.id || !['role', 'delete'].includes(action)))
    return res.status(400).json({ error: 'Choose another account and a valid action.' });
  res.json(await res.locals.admin.manage({ action: id ? action : 'invite', id, email, role }));
}
