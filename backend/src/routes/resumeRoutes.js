import { Router } from 'express';
import { draftApplicationEmail, sendEmailWithResume } from '../controllers/emailController.js';
import {
  analyzeJd,
  atsCheckResume,
  deleteResume,
  exportResumeDocx,
  exportResumePdf,
  getResume,
  listResumes,
  parseResume,
  saveResume,
  tailorResume,
  updateResumeStatus,
} from '../controllers/resumeController.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadResumeFile } from '../middleware/upload.js';

const router = Router();

router.post('/jd/analyze', requireAuth, analyzeJd);
router.post('/resume/parse', requireAuth, uploadResumeFile.single('file'), parseResume);
router.post('/resume/ats-check', requireAuth, uploadResumeFile.single('file'), atsCheckResume);
router.post('/resume/tailor', requireAuth, tailorResume);

router.get('/resumes', requireAuth, listResumes);
router.post('/resumes', requireAuth, saveResume);
router.get('/resumes/:id', requireAuth, getResume);
router.patch('/resumes/:id/status', requireAuth, updateResumeStatus);
router.delete('/resumes/:id', requireAuth, deleteResume);
router.get('/resumes/:id/export.docx', requireAuth, exportResumeDocx);
router.get('/resumes/:id/export.pdf', requireAuth, exportResumePdf);

router.post('/email/draft', requireAuth, draftApplicationEmail);
router.post('/email/send', requireAuth, sendEmailWithResume);

export default router;
