import { Router } from 'express';
import { getProfile, saveProfile } from '../controllers/profileController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, getProfile);
router.put('/', requireAuth, saveProfile);

export default router;
