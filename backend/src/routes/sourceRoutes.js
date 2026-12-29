import { Router } from 'express';
import {
  createJobCoverLetter,
  deleteJob,
  getBackgroundDiscoveryStatus,
  getDiscoverySchedule,
  getNotifications,
  getSources,
  listAuditEvents,
  listBackgroundDiscoveryJobs,
  listJobs,
  markJobExpired,
  queueDiscoveredJob,
  readNotification,
  saveDiscoverySchedule,
  saveSources,
  startBackgroundDiscovery,
  toggleSaveJob,
  updateJobStatus,
} from '../controllers/sourceController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/sources', requireAuth, getSources);
router.put('/sources', requireAuth, saveSources);

router.get('/jobs/schedule', requireAuth, getDiscoverySchedule);
router.put('/jobs/schedule', requireAuth, saveDiscoverySchedule);
router.post('/jobs/discover-background', requireAuth, startBackgroundDiscovery);
router.get('/jobs/discover-jobs', requireAuth, listBackgroundDiscoveryJobs);
router.get('/jobs/discover-jobs/:jobId', requireAuth, getBackgroundDiscoveryStatus);

router.get('/jobs', requireAuth, listJobs);
router.patch('/jobs/:id/expire', requireAuth, markJobExpired);
router.patch('/jobs/:id/save', requireAuth, toggleSaveJob);
router.patch('/jobs/:id/status', requireAuth, updateJobStatus);
router.delete('/jobs/:id', requireAuth, deleteJob);
router.post('/jobs/:id/cover-letter', requireAuth, createJobCoverLetter);
router.post('/jobs/:id/queue', requireAuth, queueDiscoveredJob);
router.post('/jobs/:id/tailor-resume', requireAuth, queueDiscoveredJob);

router.get('/notifications', requireAuth, getNotifications);
router.patch('/notifications/:id/read', requireAuth, readNotification);

router.get('/audit/events', requireAuth, listAuditEvents);

export default router;
