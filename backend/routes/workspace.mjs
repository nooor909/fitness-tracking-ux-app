import { profileFor } from '../models/profile.mjs';
import { Router } from 'express';
import { workspaceRepository } from '../repositories/workspaceRepository.mjs';

export const workspace = Router();
workspace.get('/', async (req, res) => {
  try {
    res.json(await workspaceRepository(res.locals.client).snapshot(profileFor(res.locals.user)));
  } catch (error) {
    if (['PGRST205', 'PGRST202', '42703', '42P01'].includes(error.code))
      return res.status(503).json({
        error:
          'The dashboard database update is required. Apply database/dashboard_workflows.sql after client_account.sql.',
      });
    throw error;
  }
});
workspace.post('/:action', async (req, res) => {
  const repo = workspaceRepository(res.locals.client);
  const action = req.params.action;
  try {
    if (action === 'goal' && req.body?.due != null) {
      const { due, id } = req.body;
      const parsed = new Date(String(due) + 'T00:00:00Z');
      if (
        typeof due !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(due) ||
        !Number.isFinite(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== due
      ) {
        return res.status(400).json({ error: 'Choose a valid due date.' });
      }
      if (due < new Date().toISOString().slice(0, 10)) {
        // Allow progress updates on an existing overdue goal without extending it.
        const previous = id && (await repo.goalDeadline(id));
        if (previous !== due) return res.status(400).json({ error: 'Choose today or a later date.' });
      }
    }
    const result = ['read', 'dismiss'].includes(action)
      ? await repo.message(req.body.id, action === 'dismiss')
      : await repo.command(action, req.body);
    res.json(result);
  } catch (error) {
    const messages = {
      23505: 'This record already exists or the slot has been taken.',
      23514: 'Check the values and dates.',
      P0002: 'The selected record could not be found.',
    };
    res.status(400).json({
      error:
        messages[error.code] ||
        (error.code === 'P0001' ? error.message : 'Unable to save. Check the details and try again.'),
    });
  }
});
