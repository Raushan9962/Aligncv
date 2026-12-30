import { Router } from 'express';
import { captureExtensionHeartbeat } from '../controllers/adminController.js';
import { handleGmailCallback } from '../controllers/integrationController.js';
import { getHealth } from '../controllers/healthController.js';
import { requireAuth } from '../middleware/auth.js';
import adminRoutes from './adminRoutes.js';
import authRoutes from './authRoutes.js';
import agentRoutes from './agentRoutes.js';
import customResumeRoutes from './customResumeRoutes.js';
import integrationRoutes from './integrationRoutes.js';
import outreachRoutes from './outreachRoutes.js';
import profileRoutes from './profileRoutes.js';
import resumeRoutes from './resumeRoutes.js';
import sourceRoutes from './sourceRoutes.js';
import {
  createMultiProfile,
  deleteMultiProfile,
  getSingleProfile,
  listMultiProfiles,
  setActiveMultiProfile,
  updateMultiProfile,
} from '../controllers/profileController.js';

const router = Router();

router.get('/health', getHealth);
router.use('/auth', authRoutes);
router.get('/auth/google/callback', handleGmailCallback);
router.use('/integrations', integrationRoutes);
router.use('/admin', adminRoutes);
router.post('/extension/telemetry', requireAuth, captureExtensionHeartbeat);
router.use('/agent', agentRoutes);
router.use('/custom-resumes', customResumeRoutes);
router.use('/outreach', outreachRoutes);
router.use('/profile', profileRoutes);
router.get('/profiles', requireAuth, listMultiProfiles);
router.post('/profiles', requireAuth, createMultiProfile);
router.get('/profiles/:id', requireAuth, getSingleProfile);
router.put('/profiles/:id', requireAuth, updateMultiProfile);
router.post('/profiles/:id/activate', requireAuth, setActiveMultiProfile);
router.delete('/profiles/:id', requireAuth, deleteMultiProfile);
router.use('/', sourceRoutes);
router.use('/', resumeRoutes);

export default router;
