import crypto from 'node:crypto';
import { getDb, utcNow } from '../config/database.js';

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const digest = crypto.scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return `${salt}$${digest.toString('hex')}`;
}

export function verifyPassword(password, storedHash) {
  const parts = String(storedHash || '').split('$');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const digest = crypto.scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (digest.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(digest, expectedBuf);
}

export function findUserByEmail(email) {
  return getDb()
    .prepare('SELECT id, name, email, password_hash, email_verified, verification_token, reset_token, reset_expires_at, created_at FROM users WHERE email = ?')
    .get(normalizeEmail(email));
}

export function findUserById(id) {
  return getDb()
    .prepare('SELECT id, name, email, email_verified, created_at FROM users WHERE id = ?')
    .get(id);
}

export function createUser({ name, email, password }) {
  const id = crypto.randomUUID();
  const createdAt = utcNow();
  const normalizedEmail = normalizeEmail(email);
  const passwordHash = hashPassword(password);
  const verificationToken = crypto.randomBytes(24).toString('hex');
  getDb()
    .prepare(
      `INSERT INTO users(id, name, email, password_hash, email_verified, verification_token, created_at)
       VALUES(?, ?, ?, ?, 0, ?, ?)`,
    )
    .run(id, name, normalizedEmail, passwordHash, verificationToken, createdAt);
  return {
    id,
    name,
    email: normalizedEmail,
    emailVerified: false,
    verificationToken,
    createdAt,
  };
}

export function verifyUserEmailByToken(token) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) return null;
  const user = getDb()
    .prepare('SELECT id, name, email, created_at FROM users WHERE verification_token = ?')
    .get(cleanToken);
  if (!user) return null;
  getDb()
    .prepare("UPDATE users SET email_verified = 1, verification_token = '' WHERE id = ?")
    .run(user.id);
  return { ...user, emailVerified: true };
}

export function setVerificationTokenForUser(userId) {
  const token = crypto.randomBytes(24).toString('hex');
  getDb().prepare('UPDATE users SET verification_token = ? WHERE id = ?').run(token, userId);
  return token;
}

export function createPasswordResetToken(email) {
  const row = findUserByEmail(email);
  if (!row) return null;
  const token = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00');
  getDb()
    .prepare('UPDATE users SET reset_token = ?, reset_expires_at = ? WHERE id = ?')
    .run(token, expiresAt, row.id);
  return { user: row, token, expiresAt };
}

export function resetPasswordWithToken(token, newPassword) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) return { ok: false, reason: 'invalid' };
  const row = getDb()
    .prepare('SELECT id, email, reset_expires_at FROM users WHERE reset_token = ?')
    .get(cleanToken);
  if (!row) return { ok: false, reason: 'invalid' };
  if (!row.reset_expires_at || row.reset_expires_at < utcNow()) {
    getDb().prepare("UPDATE users SET reset_token = '', reset_expires_at = NULL WHERE id = ?").run(row.id);
    return { ok: false, reason: 'expired' };
  }
  const nextHash = hashPassword(newPassword);
  getDb()
    .prepare("UPDATE users SET password_hash = ?, reset_token = '', reset_expires_at = NULL WHERE id = ?")
    .run(nextHash, row.id);
  getDb().prepare('DELETE FROM sessions WHERE user_id = ?').run(row.id);
  return { ok: true, userId: row.id };
}

export function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = new Date();
  const expires = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const createdAt = now.toISOString().replace(/\.\d{3}Z$/, '+00:00');
  const expiresAt = expires.toISOString().replace(/\.\d{3}Z$/, '+00:00');
  getDb()
    .prepare('INSERT INTO sessions(token, user_id, created_at, expires_at) VALUES(?, ?, ?, ?)')
    .run(token, userId, createdAt, expiresAt);
  return token;
}

export function findSessionWithUser(token) {
  return getDb()
    .prepare(
      `SELECT u.id, u.name, u.email, u.email_verified, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`,
    )
    .get(token);
}

export function listSessionsForUser(userId, currentToken = '') {
  const rows = getDb()
    .prepare('SELECT token, created_at, expires_at FROM sessions WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId);
  return rows.map((row) => ({
    idPrefix: row.token.slice(0, 12),
    current: row.token === currentToken,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  }));
}

export function deleteSessionByPrefixForUser(prefix, userId) {
  const cleanPrefix = String(prefix || '').trim();
  if (cleanPrefix.length < 6) return false;
  const rows = getDb().prepare('SELECT token FROM sessions WHERE user_id = ?').all(userId);
  const target = rows.find((r) => r.token.startsWith(cleanPrefix));
  if (!target) return false;
  const res = getDb().prepare('DELETE FROM sessions WHERE token = ? AND user_id = ?').run(target.token, userId);
  return res.changes > 0;
}

export function deleteSessionByToken(token) {
  return getDb().prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function deleteUserAccountCascade(userId) {
  const db = getDb();
  db.exec('BEGIN');
  try {
    for (const table of [
      'send_attempts',
      'send_batches',
      'outreach_items',
      'discovered_contacts',
      'custom_resumes',
      'agent_runs',
      'agent_settings',
      'discovery_jobs',
      'discovery_schedules',
      'notifications',
      'jobs',
      'user_sources',
      'resumes',
      'profiles',
      'sessions',
      'audit_events',
    ]) {
      db.prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(userId);
    }
    const delUser = db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    db.exec('COMMIT');
    return delUser.changes > 0;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
