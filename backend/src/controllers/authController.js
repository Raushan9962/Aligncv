import { extractBearerToken } from '../middleware/auth.js';
import {
  createSession,
  createUser,
  deleteSessionByToken,
  findUserByEmail,
  normalizeEmail,
  verifyPassword,
} from '../models/userModel.js';

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function register(req, res) {
  const name = String(req.body?.name || '').trim().slice(0, 120);
  const email = normalizeEmail(req.body?.email);
  const password = String(req.body?.password || '');

  if (name.length < 2) {
    res.status(422).json({ detail: 'Enter your full name (at least 2 characters).' });
    return;
  }
  if (!EMAIL_PATTERN.test(email)) {
    res.status(422).json({ detail: 'Enter a valid email address.' });
    return;
  }
  if (password.length < 6) {
    res.status(422).json({ detail: 'Password must be at least 6 characters long.' });
    return;
  }

  if (findUserByEmail(email)) {
    res.status(409).json({ detail: 'An account with this email already exists. Please log in.' });
    return;
  }

  const user = createUser({ name, email, password });
  const token = createSession(user.id);
  res.json({ token, user });
}

export function login(req, res) {
  const email = normalizeEmail(req.body?.email);
  const password = String(req.body?.password || '');
  if (!email || !password) {
    res.status(422).json({ detail: 'Email and password are required.' });
    return;
  }

  const row = findUserByEmail(email);
  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ detail: 'Invalid email or password.' });
    return;
  }

  const token = createSession(row.id);
  res.json({
    token,
    user: { id: row.id, name: row.name, email: row.email, createdAt: row.created_at },
  });
}

export function getMe(req, res) {
  res.json({ user: req.user });
}

export function logout(req, res) {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ detail: 'Authentication required. Please log in.' });
    return;
  }
  deleteSessionByToken(token);
  res.json({ ok: true });
}
