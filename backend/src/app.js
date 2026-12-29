import cors from 'cors';
import express from 'express';
import { ensureEnvSuperAdmin } from '../scripts/createAdmin.js';
import { getDb } from './config/database.js';
import { errorHandler, HttpError } from './middleware/errorHandler.js';
import apiRoutes from './routes/index.js';
import { getPlatformSettings, recordApiRequest } from './services/telemetryService.js';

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
  ensureEnvSuperAdmin();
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

  app.use('/api', (req, res, next) => {
    const startMs = Date.now();
    const p = req.path || '';
    res.on('finish', () => {
      if (p === '/health') return;
      const clientType = String(req.headers['x-aligncv-client'] || (req.user ? 'web' : 'anonymous')).slice(0, 32);
      recordApiRequest({
        userId: req.user?.id || '',
        method: req.method,
        path: p,
        statusCode: res.statusCode,
        durationMs: Date.now() - startMs,
        clientType,
      });
    });

    if (p !== '/health' && !p.startsWith('/admin') && !p.startsWith('/auth')) {
      const settings = getPlatformSettings();
      if (settings.maintenanceMode) {
        res.status(503).json({
          detail: settings.maintenanceBanner || 'Platform is temporarily in maintenance mode.',
          maintenanceMode: true,
        });
        return;
      }
    }
    next();
  });

  app.use('/api', apiRoutes);
  app.use(errorHandler);

  return app;
}
