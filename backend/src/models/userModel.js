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
    .prepare('SELECT id, name, email, password_hash, created_at FROM users WHERE email = ?')
    .get(normalizeEmail(email));
}

export function createUser({ name, email, password }) {
  const id = crypto.randomUUID();
  const createdAt = utcNow();
  const normalizedEmail = normalizeEmail(email);
  const passwordHash = hashPassword(password);
  getDb()
    .prepare('INSERT INTO users(id, name, email, password_hash, created_at) VALUES(?, ?, ?, ?, ?)')
    .run(id, name, normalizedEmail, passwordHash, createdAt);
  return { id, name, email: normalizedEmail, createdAt };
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
      `SELECT u.id, u.name, u.email, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`,
    )
    .get(token);
}

export function deleteSessionByToken(token) {
  return getDb().prepare('DELETE FROM sessions WHERE token = ?').run(token);
}
