import multer from 'multer';

export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

export const uploadResumeFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});
