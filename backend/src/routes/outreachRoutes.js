import { Router } from 'express';
import {
  approveOutreachBatch,
  cancelBatch,
  createOutreach,
  deleteOutreach,
  discoverOutreachContact,
  getContactDiscoveryJob,
  getLatestBatch,
  getSendAttempts,
  listDiscoveredContacts,
  listOutreach,
  refreshOutreachContact,
  regenerateOutreachEmail,
  sendAllOutreach,
  sendAutomatedWhatsapp,
  sendFollowUpItem,
  sendOutreachItem,
  startBatchContactDiscovery,
  updateOutreach,
} from '../controllers/outreachController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, listOutreach);
router.post('/', requireAuth, createOutreach);
router.get('/contacts', requireAuth, listDiscoveredContacts);
router.post('/discover-contacts-batch', requireAuth, startBatchContactDiscovery);
router.get('/contact-jobs/:jobId', requireAuth, getContactDiscoveryJob);
router.post('/approve', requireAuth, approveOutreachBatch);
router.post('/send-all', requireAuth, sendAllOutreach);
router.get('/batches/latest', requireAuth, getLatestBatch);
router.post('/batches/:batchId/cancel', requireAuth, cancelBatch);
router.get('/attempts', requireAuth, getSendAttempts);
router.patch('/:id', requireAuth, updateOutreach);
router.delete('/:id', requireAuth, deleteOutreach);
router.post('/:id/discover-contact', requireAuth, discoverOutreachContact);
router.post('/:id/refresh-contact', requireAuth, refreshOutreachContact);
router.post('/:id/generate-email', requireAuth, regenerateOutreachEmail);
router.post('/:id/send', requireAuth, sendOutreachItem);
router.post('/:id/followup', requireAuth, sendFollowUpItem);
router.post('/:id/whatsapp', requireAuth, sendAutomatedWhatsapp);

export default router;
