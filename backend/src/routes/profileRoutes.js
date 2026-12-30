import { Router } from 'express';
import {
  createMultiProfile,
  deleteMultiProfile,
  getProfile,
  getSingleProfile,
  listMultiProfiles,
  saveProfile,
  setActiveMultiProfile,
  updateMultiProfile,
} from '../controllers/profileController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, getProfile);
router.put('/', requireAuth, saveProfile);

router.get('/list', requireAuth, listMultiProfiles);
router.post('/list', requireAuth, createMultiProfile);
router.get('/:id', requireAuth, getSingleProfile);
router.put('/:id', requireAuth, updateMultiProfile);
router.post('/:id/activate', requireAuth, setActiveMultiProfile);
router.delete('/:id', requireAuth, deleteMultiProfile);

export default router;
