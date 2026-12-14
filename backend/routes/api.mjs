import { workspace } from './workspace.mjs';
import { admin } from './admin.mjs';
import { Router } from 'express';
import { profile, sessions, plans, notifications } from '../controllers/dashboardController.mjs';
import { trackingController } from '../controllers/trackingController.mjs';
import { trackingService } from '../services/trackingService.mjs';
import { trackingRepository } from '../repositories/trackingRepository.mjs';

import { clientActivity, completeOnboarding, editClientProfile } from '../controllers/clientProfileController.mjs';

export const api = Router();
const tracking = trackingController(client => trackingService(trackingRepository(client)));

api.get('/profile', profile);
api.post('/profile/onboarding', completeOnboarding);
api.post('/profile/edit', editClientProfile);
api.get('/profile/activity', clientActivity);
api.get('/notifications', notifications);
api.get('/sessions', sessions);
api.get('/plans', plans);
api.get('/tracking', tracking.list);
api.post('/tracking', tracking.record);

api.use('/admin', admin);


api.use('/workspace', workspace);

