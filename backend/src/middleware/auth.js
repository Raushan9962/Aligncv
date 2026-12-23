import { utcNow } from '../config/database.js';
import { deleteSessionByToken, findSessionWithUser } from '../models/userModel.js';

export function extractBearerToken(authHeader) {
  if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
    return '';
  }
  return authHeader.slice(7).trim();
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
  req.user = {
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: Boolean(row.email_verified),
    createdAt: row.created_at,
  };
  req.authToken = token;
  next();
}
