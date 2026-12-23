import multer from 'multer';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ detail: 'File is larger than 12 MB' });
    return;
  }
  const status = err?.status || 500;
  if (status >= 500) {
    console.error('[AlignCV API 500]', err?.stack || err);
  }
  res.status(status).json({ detail: err?.message || 'Internal server error' });
}
