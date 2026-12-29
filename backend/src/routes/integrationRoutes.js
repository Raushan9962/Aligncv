import { Router } from 'express';
import {
  disconnectGmail,
  getGmailConnectUrl,
  getGmailStatus,
  getGoogleConfig,
  getGoogleLoginUrl,
  handleGmailCallback,
} from '../controllers/integrationController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/gmail/config', getGoogleConfig);
router.get('/gmail/login-url', getGoogleLoginUrl);
router.get('/gmail/connect-url', requireAuth, getGmailConnectUrl);
router.get('/gmail/status', requireAuth, getGmailStatus);
router.get('/gmail/callback', handleGmailCallback);
router.delete('/gmail', requireAuth, disconnectGmail);

export default router;
