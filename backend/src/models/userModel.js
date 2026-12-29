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
    .prepare(
      `SELECT id, name, email, password_hash, email_verified, verification_token, reset_token, reset_expires_at,
              role, status, last_login_at, last_active_at, deletion_requested_at, created_at
       FROM users WHERE email = ?`,
    )
    .get(normalizeEmail(email));
}

export function findUserById(id) {
  return getDb()
    .prepare(
      `SELECT id, name, email, email_verified, role, status, last_login_at, last_active_at, deletion_requested_at, created_at
       FROM users WHERE id = ?`,
    )
    .get(id);
}

export function createUser({ name, email, password, role = 'user', emailVerified = false }) {
  const id = crypto.randomUUID();
  const createdAt = utcNow();
  const normalizedEmail = normalizeEmail(email);
  const passwordHash = hashPassword(password);
  const verificationToken = emailVerified ? '' : crypto.randomBytes(24).toString('hex');
  const safeRole = ['super_admin', 'admin', 'support_admin', 'analytics_admin', 'user'].includes(role) ? role : 'user';
  getDb()
    .prepare(
      `INSERT INTO users(id, name, email, password_hash, email_verified, verification_token, role, status, last_active_at, created_at)
       VALUES(?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
    )
    .run(id, name, normalizedEmail, passwordHash, emailVerified ? 1 : 0, verificationToken, safeRole, createdAt, createdAt);
  getDb()
    .prepare("INSERT OR IGNORE INTO user_subscriptions(user_id, plan_id, status, updated_at) VALUES(?, 'free', 'active', ?)")
    .run(id, createdAt);
  if (safeRole !== 'user') {
    getDb()
      .prepare('INSERT OR REPLACE INTO admins(user_id, role, granted_by, is_active, created_at, updated_at) VALUES(?, ?, ?, 1, ?, ?)')
      .run(id, safeRole, 'system', createdAt, createdAt);
  }
  return {
    id,
    name,
    email: normalizedEmail,
    emailVerified: Boolean(emailVerified),
    verificationToken,
    role: safeRole,
    status: 'active',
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

export function createSession(userId, meta = {}) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = new Date();
  const expires = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const createdAt = now.toISOString().replace(/\.\d{3}Z$/, '+00:00');
  const expiresAt = expires.toISOString().replace(/\.\d{3}Z$/, '+00:00');
  getDb()
    .prepare(
      `INSERT INTO sessions(token, user_id, created_at, expires_at, last_seen_at, current_feature, client_type, extension_version, ip_hint, user_agent)
       VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      token,
      userId,
      createdAt,
      expiresAt,
      createdAt,
      String(meta.currentFeature || 'login'),
      String(meta.clientType || 'web'),
      String(meta.extensionVersion || ''),
      String(meta.ipHint || ''),
      String(meta.userAgent || '').slice(0, 180),
    );
  getDb().prepare('UPDATE users SET last_login_at = ?, last_active_at = ? WHERE id = ?').run(createdAt, createdAt, userId);
  return token;
}

export function findSessionWithUser(token) {
  return getDb()
    .prepare(
      `SELECT u.id, u.name, u.email, u.email_verified, u.role, u.status, u.created_at, s.expires_at, s.client_type
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`,
    )
    .get(token);
}

export function touchSessionActivity(token, userId, { feature = '', clientType = '', extensionVersion = '' } = {}) {
  const now = utcNow();
  getDb()
    .prepare(
      `UPDATE sessions SET
         last_seen_at = ?,
         current_feature = CASE WHEN ? != '' THEN ? ELSE current_feature END,
         client_type = CASE WHEN ? != '' THEN ? ELSE client_type END,
         extension_version = CASE WHEN ? != '' THEN ? ELSE extension_version END
       WHERE token = ?`,
    )
    .run(now, feature, feature, clientType, clientType, extensionVersion, extensionVersion, token);
  getDb().prepare('UPDATE users SET last_active_at = ? WHERE id = ?').run(now, userId);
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
      'user_activities',
      'ai_usage_logs',
      'api_usage_logs',
      'user_subscriptions',
      'user_email_integrations',
      'extension_telemetry',
      'admins',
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
