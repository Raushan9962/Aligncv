import { Router } from 'express';
import { getAgentRuns, getAgentSettings, runAgent, saveAgentSettings } from '../controllers/agentController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/settings', requireAuth, getAgentSettings);
router.put('/settings', requireAuth, saveAgentSettings);
router.get('/runs', requireAuth, getAgentRuns);
router.post('/run', requireAuth, runAgent);

export default router;
