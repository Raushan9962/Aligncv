import { Router } from 'express';
import {
  createOutreach,
  deleteOutreach,
  listOutreach,
  sendAllOutreach,
  sendFollowUpItem,
  sendOutreachItem,
  updateOutreach,
} from '../controllers/outreachController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, listOutreach);
router.post('/', requireAuth, createOutreach);
router.post('/send-all', requireAuth, sendAllOutreach);
router.patch('/:id', requireAuth, updateOutreach);
router.delete('/:id', requireAuth, deleteOutreach);
router.post('/:id/send', requireAuth, sendOutreachItem);
router.post('/:id/followup', requireAuth, sendFollowUpItem);

export default router;
