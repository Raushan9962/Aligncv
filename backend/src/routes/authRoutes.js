import { Router } from 'express';
import {
  deleteAccount,
  forgotPassword,
  getMe,
  listSessions,
  login,
  logout,
  register,
  resendVerification,
  resetPassword,
  revokeSession,
  verifyEmail,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', requireAuth, getMe);
router.post('/logout', logout);
router.post('/verify-email', verifyEmail);
router.post('/resend-verification', requireAuth, resendVerification);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.get('/sessions', requireAuth, listSessions);
router.delete('/sessions/:prefix', requireAuth, revokeSession);
router.delete('/account', requireAuth, deleteAccount);

export default router;
