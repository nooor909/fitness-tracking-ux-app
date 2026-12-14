import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const auth = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
}).auth;
const fail = (error, status = 400) => Response.json({ error }, { status });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return fail('POST required.', 405);
  const token = /^Bearer (\S+)$/i.exec(req.headers.get('authorization') || '')?.[1];
  if (!token) return fail('Sign in first.', 401);
  const { data: { user }, error } = await auth.getUser(token);
  if (error || !user?.email_confirmed_at || user.app_metadata.app_role !== 'admin')
    return fail('Admin access required.', 403);

  const { action, email, role, id } = await req.json().catch(() => null) || {};
  const instructors = ['fitness_coach', 'nutritionist'];
  if (action === 'invite') {
    if (!instructors.includes(role) || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      return fail('Choose a valid email and instructor role.');
    const invite = await auth.admin.inviteUserByEmail(email.trim());
    if (invite.error) return fail(invite.error.message);
    const assigned = await auth.admin.updateUserById(invite.data.user.id, { app_metadata: { app_role: role } });
    if (assigned.error) return fail('Invite sent. Set the role in Accounts to finish.');
  } else {
    if (typeof id !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) || id === user.id)
      return fail('Choose another account.');
    if (action !== 'delete' && !(action === 'role' && [...instructors, 'admin', 'client'].includes(role)))
      return fail('Invalid account action.');
    const result = action === 'delete'
      ? await auth.admin.deleteUser(id)
      : await auth.admin.updateUserById(id, { app_metadata: { app_role: role } });
    if (result.error) return fail(result.error.message);
  }
  return Response.json({ ok: true });
});