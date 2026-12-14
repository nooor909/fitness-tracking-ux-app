import express from 'express';
import cors from 'cors';
import { userClient } from './config/supabase.mjs';
import { authenticate } from './auth/authenticate.mjs';
import { api } from './routes/api.mjs';

const app = express();
app.disable('x-powered-by');
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});
app.use(cors());
app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api', authenticate(userClient), express.json({ limit: '16kb' }), api);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = [400, 413].includes(err.status) ? err.status : 500;
  const message = status === 500 ? 'Unable to complete the request.' : err.message;
  res.status(status).json({ error: message });
});
app.listen(process.env.PORT || 3001, () => console.log('Fitness API listening on port', process.env.PORT || 3001));
