import { extractBearerToken } from '../middleware/auth.js';
import {
  createPasswordResetToken,
  createSession,
  createUser,
  deleteSessionByPrefixForUser,
  deleteSessionByToken,
  deleteUserAccountCascade,
  findSessionWithUser,
  findUserByEmail,
  listSessionsForUser,
  normalizeEmail,
  resetPasswordWithToken,
  setVerificationTokenForUser,
  verifyPassword,
  verifyUserEmailByToken,
} from '../models/userModel.js';
import { getAgentSettingsRaw } from '../models/agentModel.js';
import { recordAuditEvent } from '../models/sourceJobModel.js';
import {
  isSmtpConfigured,
  isUserEmailSenderReady,
  sendApplicationEmail,
  sendPerUserOutreachEmail,
} from '../services/emailService.js';
import { getPermissionsForRole, getUserSubscriptionSummary, recordUserActivity } from '../services/telemetryService.js';

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function getSystemSmtp(userId = null) {
  if (userId) {
    const s = getAgentSettingsRaw(userId);
    if (s.smtpUser && s.smtpPass) {
      return { host: s.smtpHost, port: s.smtpPort, user: s.smtpUser, pass: s.smtpPass };
    }
  }
  if (process.env.ALIGNCV_SMTP_USER && process.env.ALIGNCV_SMTP_PASS) {
    return {
      host: process.env.ALIGNCV_SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.ALIGNCV_SMTP_PORT || 587),
      user: process.env.ALIGNCV_SMTP_USER,
      pass: process.env.ALIGNCV_SMTP_PASS,
    };
  }
  return null;
}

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
  const token = createSession(user.id, {
    clientType: String(req.headers['x-aligncv-client'] || 'web').slice(0, 32),
    extensionVersion: String(req.headers['x-aligncv-ext-version'] || '').slice(0, 32),
    ipHint: String(req.ip || '').slice(0, 48),
    userAgent: req.headers['user-agent'] || '',
  });
  recordAuditEvent(user.id, { eventType: 'auth_register', entityType: 'user', entityId: user.id, summary: 'Account registered' });
  recordUserActivity(user.id, { eventType: 'auth_register', feature: 'auth' });
  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: false,
      role: user.role,
      status: user.status,
      permissions: getPermissionsForRole(user.role),
      subscription: getUserSubscriptionSummary(user.id),
      createdAt: user.createdAt,
    },
  });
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
  if (row.status && row.status !== 'active') {
    res.status(403).json({ detail: `Your account is ${row.status}. Contact support for assistance.` });
    return;
  }

  const token = createSession(row.id, {
    clientType: String(req.headers['x-aligncv-client'] || 'web').slice(0, 32),
    extensionVersion: String(req.headers['x-aligncv-ext-version'] || '').slice(0, 32),
    ipHint: String(req.ip || '').slice(0, 48),
    userAgent: req.headers['user-agent'] || '',
  });
  recordAuditEvent(row.id, { eventType: 'auth_login', entityType: 'user', entityId: row.id, summary: 'Logged in' });
  recordUserActivity(row.id, { eventType: 'auth_login', feature: 'auth' });
  const role = row.role || 'user';
  res.json({
    token,
    user: {
      id: row.id,
      name: row.name,
      email: row.email,
      emailVerified: Boolean(row.email_verified),
      role,
      status: row.status || 'active',
      permissions: getPermissionsForRole(role),
      subscription: getUserSubscriptionSummary(row.id),
      createdAt: row.created_at,
    },
  });
}

export function getMe(req, res) {
  res.json({
    user: {
      ...req.user,
      subscription: getUserSubscriptionSummary(req.user.id),
    },
  });
}

export function logout(req, res) {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ detail: 'Authentication required. Please log in.' });
    return;
  }
  const sess = findSessionWithUser(token);
  if (sess?.id) {
    recordUserActivity(sess.id, { eventType: 'auth_logout', feature: 'auth' });
  }
  deleteSessionByToken(token);
  res.json({ ok: true });
}

export async function resendVerification(req, res) {
  const smtp = getSystemSmtp(req.user.id);
  const canSendViaUser = isUserEmailSenderReady(req.user.id, smtp);
  const canSendViaEnv = isSmtpConfigured(null, true);
  if (!canSendViaUser && !canSendViaEnv) {
    res.status(400).json({
      sentViaEmail: false,
      detail:
        'SMTP / Gmail is not configured yet. Either configure ALIGNCV_SMTP_USER & ALIGNCV_SMTP_PASS in backend/.env, or connect Gmail / save your Gmail App Password in AI Agent settings.',
    });
    return;
  }
  const token = setVerificationTokenForUser(req.user.id);
  const body = `Hello ${req.user.name},\n\nEnter this verification code in AlignCV to verify your email:\n\n${token}\n`;
  try {
    if (canSendViaUser) {
      await sendPerUserOutreachEmail({
        userId: req.user.id,
        to: req.user.email,
        subject: 'Verify your AlignCV email address',
        body,
        smtpConfig: smtp,
      });
    } else {
      await sendApplicationEmail({
        to: req.user.email,
        subject: 'Verify your AlignCV email address',
        body,
        smtpConfig: smtp,
      });
    }
    recordAuditEvent(req.user.id, { eventType: 'auth_verification_sent', summary: 'Verification email dispatched' });
    res.json({ sentViaEmail: true, detail: `Verification code sent to ${req.user.email}.` });
  } catch (err) {
    res.status(400).json({
      sentViaEmail: false,
      detail: `Email send failed (${err?.message || 'SMTP error'}). Check Gmail App Password in AI Agent settings or backend/.env ALIGNCV_SMTP_USER / ALIGNCV_SMTP_PASS.`,
    });
  }
}

export function verifyEmail(req, res) {
  const token = String(req.body?.token || '').trim();
  const user = verifyUserEmailByToken(token);
  if (!user) {
    res.status(400).json({ detail: 'Invalid or already used verification token.' });
    return;
  }
  recordAuditEvent(user.id, { eventType: 'auth_email_verified', summary: 'Email verified' });
  res.json({ verified: true, user });
}

export async function forgotPassword(req, res) {
  const email = normalizeEmail(req.body?.email);
  if (!EMAIL_PATTERN.test(email)) {
    res.status(422).json({ detail: 'Enter a valid email address.' });
    return;
  }
  const reset = createPasswordResetToken(email);
  if (reset) {
    const smtp = getSystemSmtp(reset.user.id);
    if (isSmtpConfigured(smtp)) {
      try {
        await sendApplicationEmail({
          to: reset.user.email,
          subject: 'AlignCV Password Reset Code',
          body: `Hello ${reset.user.name},\n\nUse this one-time reset code within 60 minutes:\n\n${reset.token}\n`,
          smtpConfig: smtp,
        });
      } catch {
        /* avoid enumerating SMTP errors to unauthenticated callers */
      }
    }
    recordAuditEvent(reset.user.id, { eventType: 'auth_password_reset_requested', summary: 'Password reset requested' });
  }
  res.json({
    ok: true,
    detail: 'If an account matches that email and SMTP is configured, a password reset code has been sent.',
  });
}

export function resetPassword(req, res) {
  const token = String(req.body?.token || '').trim();
  const newPassword = String(req.body?.newPassword || '');
  if (newPassword.length < 6) {
    res.status(422).json({ detail: 'New password must be at least 6 characters long.' });
    return;
  }
  const outcome = resetPasswordWithToken(token, newPassword);
  if (!outcome.ok) {
    res.status(400).json({
      detail: outcome.reason === 'expired' ? 'Reset code expired. Request a new code.' : 'Invalid reset code.',
    });
    return;
  }
  recordAuditEvent(outcome.userId, { eventType: 'auth_password_reset', summary: 'Password updated via reset token' });
  res.json({ ok: true, detail: 'Password reset successful. Please log in with your new password.' });
}

export function listSessions(req, res) {
  res.json({ sessions: listSessionsForUser(req.user.id, req.authToken) });
}

export function revokeSession(req, res) {
  const revoked = deleteSessionByPrefixForUser(req.params.prefix, req.user.id);
  if (!revoked) {
    res.status(404).json({ detail: 'Session not found' });
    return;
  }
  res.json({ revoked: true });
}

export function deleteAccount(req, res) {
  const password = String(req.body?.password || '');
  const row = findUserByEmail(req.user.email);
  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ detail: 'Enter your current password to confirm account deletion.' });
    return;
  }
  deleteUserAccountCascade(req.user.id);
  res.json({ deleted: true });
}
