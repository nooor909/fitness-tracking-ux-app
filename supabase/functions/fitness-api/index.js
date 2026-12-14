import express from 'npm:express@5.3.0';
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { authenticate } from '../../../backend/auth/authenticate.mjs';
import { api } from '../../../backend/routes/api.mjs';

const app = express();
app.disable('x-powered-by');
function userClient(token) {
  return createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: 'Bearer ' + token } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

app.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});
app.get('/fitness-api/health', (_req, res) => res.json({ status: 'ok' }));
// Verify each token against Auth before routing, using the same middleware as the local API.
app.use('/fitness-api/api', authenticate(userClient), express.json({ limit: '16kb' }), api);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = [400, 413].includes(err.status) ? err.status : 500;
  res.status(status).json({ error: status === 500 ? 'Unable to complete the request.' : err.message });
});
app.listen(8000);
