import { Router } from 'express';
import { getHealth } from '../controllers/healthController.js';
import authRoutes from './authRoutes.js';
import agentRoutes from './agentRoutes.js';
import outreachRoutes from './outreachRoutes.js';
import profileRoutes from './profileRoutes.js';
import resumeRoutes from './resumeRoutes.js';

const router = Router();

router.get('/health', getHealth);
router.use('/auth', authRoutes);
router.use('/agent', agentRoutes);
router.use('/outreach', outreachRoutes);
router.use('/profile', profileRoutes);
router.use('/', resumeRoutes);

export default router;
