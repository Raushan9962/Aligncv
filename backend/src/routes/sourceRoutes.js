import { Router } from 'express';
import {
  cancelBackgroundDiscovery,
  createJobCoverLetter,
  deleteJob,
  getBackgroundDiscoveryStatus,
  getDiscoverySchedule,
  getJobPreferences,
  getNotifications,
  getPublicCompanyVerificationHistory,
  getSearchHistory,
  getSources,
  hideJob,
  listAuditEvents,
  listBackgroundDiscoveryJobs,
  listJobs,
  listPublicVerifiedCompanies,
  markJobExpired,
  queueDiscoveredJob,
  readNotification,
  reportJob,
  revalidateJob,
  saveDiscoverySchedule,
  saveJobPreferences,
  saveSources,
  startBackgroundDiscovery,
  toggleSaveJob,
  updateJobStatus,
} from '../controllers/sourceController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/sources', requireAuth, getSources);
router.put('/sources', requireAuth, saveSources);

router.get('/companies', requireAuth, listPublicVerifiedCompanies);
router.get('/companies/:id/history', requireAuth, getPublicCompanyVerificationHistory);

router.get('/jobs/preferences', requireAuth, getJobPreferences);
router.put('/jobs/preferences', requireAuth, saveJobPreferences);
router.get('/jobs/search-history', requireAuth, getSearchHistory);

router.get('/jobs/schedule', requireAuth, getDiscoverySchedule);
router.put('/jobs/schedule', requireAuth, saveDiscoverySchedule);
router.post('/jobs/discover-background', requireAuth, startBackgroundDiscovery);
router.get('/jobs/discover-jobs', requireAuth, listBackgroundDiscoveryJobs);
router.get('/jobs/discover-jobs/:jobId', requireAuth, getBackgroundDiscoveryStatus);
router.post('/jobs/discover-jobs/:jobId/cancel', requireAuth, cancelBackgroundDiscovery);

router.get('/jobs', requireAuth, listJobs);
router.patch('/jobs/:id/expire', requireAuth, markJobExpired);
router.patch('/jobs/:id/save', requireAuth, toggleSaveJob);
router.patch('/jobs/:id/status', requireAuth, updateJobStatus);
router.post('/jobs/:id/hide', requireAuth, hideJob);
router.patch('/jobs/:id/hide', requireAuth, hideJob);
router.post('/jobs/:id/report', requireAuth, reportJob);
router.post('/jobs/:id/revalidate', requireAuth, revalidateJob);
router.delete('/jobs/:id', requireAuth, deleteJob);
router.post('/jobs/:id/cover-letter', requireAuth, createJobCoverLetter);
router.post('/jobs/:id/queue', requireAuth, queueDiscoveredJob);
router.post('/jobs/:id/tailor-resume', requireAuth, queueDiscoveredJob);

router.get('/notifications', requireAuth, getNotifications);
router.patch('/notifications/:id/read', requireAuth, readNotification);

router.get('/audit/events', requireAuth, listAuditEvents);

export default router;
