import { Router } from 'express';
import { requireAdmin, readSection, manageAccount } from '../controllers/adminController.mjs';

export const admin = Router();
admin.use(requireAdmin);
admin.get('/:section', readSection);
admin.post('/invite', manageAccount);
admin.post('/users/:id/:action', manageAccount);
