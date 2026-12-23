import { Router } from 'express';
import {
  downloadCustomResume,
  listCustomResumes,
  markDefaultCustomResume,
  removeCustomResume,
  uploadCustomResume,
} from '../controllers/customResumeController.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadResumeFile } from '../middleware/upload.js';

const router = Router();

router.get('/', requireAuth, listCustomResumes);
router.post('/', requireAuth, uploadResumeFile.single('file'), uploadCustomResume);
router.patch('/:id/default', requireAuth, markDefaultCustomResume);
router.get('/:id/download', requireAuth, downloadCustomResume);
router.delete('/:id', requireAuth, removeCustomResume);

export default router;
