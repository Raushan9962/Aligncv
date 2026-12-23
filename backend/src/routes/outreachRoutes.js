import { Router } from 'express';
import {
  approveOutreachBatch,
  cancelBatch,
  createOutreach,
  deleteOutreach,
  getLatestBatch,
  getSendAttempts,
  listOutreach,
  sendAllOutreach,
  sendAutomatedWhatsapp,
  sendFollowUpItem,
  sendOutreachItem,
  updateOutreach,
} from '../controllers/outreachController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, listOutreach);
router.post('/', requireAuth, createOutreach);
router.post('/approve', requireAuth, approveOutreachBatch);
router.post('/send-all', requireAuth, sendAllOutreach);
router.get('/batches/latest', requireAuth, getLatestBatch);
router.post('/batches/:batchId/cancel', requireAuth, cancelBatch);
router.get('/attempts', requireAuth, getSendAttempts);
router.patch('/:id', requireAuth, updateOutreach);
router.delete('/:id', requireAuth, deleteOutreach);
router.post('/:id/send', requireAuth, sendOutreachItem);
router.post('/:id/followup', requireAuth, sendFollowUpItem);
router.post('/:id/whatsapp', requireAuth, sendAutomatedWhatsapp);

export default router;
