import { utcNow } from '../config/database.js';
import { deleteSessionByToken, findSessionWithUser, touchSessionActivity } from '../models/userModel.js';
import { getPermissionsForRole, hasPermission } from '../services/telemetryService.js';

export function extractBearerToken(authHeader) {
  if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
    return '';
  }
  return authHeader.slice(7).trim();
}

export function inferFeatureFromPath(reqPath = '') {
  const p = String(reqPath || '').toLowerCase();
  if (p.includes('/admin')) return 'admin_portal';
  if (p.includes('/jobs/discover') || p.includes('/agent/discover') || p.startsWith('/jobs')) return 'job_discovery';
  if (p.includes('/agent/run')) return 'ai_agent';
  if (p.includes('/outreach')) return 'outreach_hub';
  if (p.includes('/resumes') || p.includes('/tailor') || p.includes('/jd')) return 'resume_builder';
  if (p.includes('/profile')) return 'master_profile';
  return 'workspace';
}

export function requireAuth(req, res, next) {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ detail: 'Authentication required. Please log in.' });
    return;
  }
  const row = findSessionWithUser(token);
  if (!row) {
    res.status(401).json({ detail: 'Session expired or invalid. Please log in again.' });
    return;
  }
  if (row.expires_at < utcNow()) {
    deleteSessionByToken(token);
    res.status(401).json({ detail: 'Session expired. Please log in again.' });
    return;
  }
  if (row.status && row.status !== 'active') {
    res.status(403).json({ detail: `Account is ${row.status}. Contact platform support.` });
    return;
  }
  const role = row.role || 'user';
  req.user = {
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: Boolean(row.email_verified),
    role,
    status: row.status || 'active',
    permissions: getPermissionsForRole(role),
    createdAt: row.created_at,
  };
  req.authToken = token;

  const clientType = String(req.headers['x-aligncv-client'] || row.client_type || 'web').slice(0, 32);
  const extensionVersion = String(req.headers['x-aligncv-ext-version'] || '').slice(0, 32);
  touchSessionActivity(token, row.id, {
    feature: inferFeatureFromPath(req.path),
    clientType,
    extensionVersion,
  });
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) {
    res.status(401).json({ detail: 'Authentication required.' });
    return;
  }
  if (!['super_admin', 'admin', 'support_admin', 'analytics_admin'].includes(req.user.role)) {
    res.status(403).json({ detail: 'Admin access required.' });
    return;
  }
  next();
}

export function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401).json({ detail: 'Authentication required.' });
      return;
    }
    if (!hasPermission(req.user.role, permission)) {
      res.status(403).json({ detail: `Permission "${permission}" required (${req.user.role} cannot access this action).` });
      return;
    }
    next();
  };
}

export function requireSuperAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'super_admin') {
    res.status(403).json({ detail: 'Super Admin privileges required.' });
    return;
  }
  next();
}
