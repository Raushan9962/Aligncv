import cors from 'cors';
import express from 'express';
import { getDb } from './config/database.js';
import { errorHandler, HttpError } from './middleware/errorHandler.js';
import apiRoutes from './routes/index.js';

const allowedOrigins = (
  process.env.ALIGNCV_ALLOWED_ORIGINS ||
  'http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174'
)
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

const originRegex = new RegExp(
  process.env.ALIGNCV_ALLOWED_ORIGIN_REGEX ||
    '^(chrome-extension|moz-extension)://.*|^https?://(localhost|127\\.0\\.0\\.1)(:\\d+)?$',
);

export function createApp() {
  getDb();
  const app = express();

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin) || originRegex.test(origin)) {
          callback(null, true);
        } else {
          callback(new HttpError(403, 'Origin not allowed by CORS'));
        }
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    }),
  );

  app.use(express.json({ limit: '5mb' }));
  app.use('/api', apiRoutes);
  app.use(errorHandler);

  return app;
}
