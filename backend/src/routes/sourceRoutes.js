import { Router } from 'express';
import {
  getSources,
  listAuditEvents,
  listJobs,
  markJobExpired,
  queueDiscoveredJob,
  saveSources,
} from '../controllers/sourceController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/sources', requireAuth, getSources);
router.put('/sources', requireAuth, saveSources);
router.get('/jobs', requireAuth, listJobs);
router.patch('/jobs/:id/expire', requireAuth, markJobExpired);
router.post('/jobs/:id/queue', requireAuth, queueDiscoveredJob);
router.get('/audit/events', requireAuth, listAuditEvents);

export default router;
