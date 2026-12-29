import crypto from 'node:crypto';
import { getDb, resolveDbPath, utcNow } from '../config/database.js';
import { HttpError } from '../middleware/errorHandler.js';
import { recordAuditEvent } from '../models/sourceJobModel.js';
import { createSession, createUser, findUserByEmail, normalizeEmail } from '../models/userModel.js';
import { recordUserActivity } from './telemetryService.js';

const GMAIL_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/gmail.send',
];

function getEncryptionKey() {
  const seed = process.env.ALIGNCV_ENCRYPTION_SECRET || `aligncv-oauth:${resolveDbPath()}:local-key`;
  return crypto.createHash('sha256').update(seed).digest();
}

export function encryptSecret(plain = '') {
  const text = String(plain || '');
  if (!text) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

export function decryptSecret(cipherText = '') {
  const parts = String(cipherText || '').split(':');
  if (parts.length !== 3) return '';
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const plain = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return plain.toString('utf8');
}

function getEndpoints() {
  return {
    authUrl: process.env.ALIGNCV_GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: process.env.ALIGNCV_GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token',
    userInfoUrl: process.env.ALIGNCV_GOOGLE_USERINFO_URL || 'https://www.googleapis.com/oauth2/v2/userinfo',
    revokeUrl: process.env.ALIGNCV_GOOGLE_REVOKE_URL || 'https://oauth2.googleapis.com/revoke',
    gmailSendUrl: process.env.ALIGNCV_GMAIL_SEND_URL || 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
  };
}

export function getGoogleOAuthCredentials() {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || '').trim();
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
  };
}

export function signOAuthState(payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getEncryptionKey()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyOAuthState(stateToken = '') {
  const parts = String(stateToken || '').split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', getEncryptionKey()).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function buildGoogleAuthUrl({
  userId = '',
  mode = 'connect_gmail',
  redirectUri,
  returnUrl = 'http://localhost:5173',
  returnPage = 'outreach',
}) {
  const { configured, clientId } = getGoogleOAuthCredentials();
  if (!configured) {
    throw new HttpError(
      400,
      'Google OAuth is not configured on the server yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env.',
    );
  }
  const state = signOAuthState({
    userId,
    mode,
    redirectUri,
    returnUrl,
    returnPage,
    nonce: crypto.randomBytes(10).toString('hex'),
    exp: Date.now() + 15 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: GMAIL_SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return {
    authUrl: `${getEndpoints().authUrl}?${params.toString()}`,
    state,
  };
}

export function getGmailIntegrationStatus(userId) {
  const { configured } = getGoogleOAuthCredentials();
  if (!userId) {
    return { configuredOnServer: configured, connected: false, googleEmail: '', connectedAt: null, expiresAt: null };
  }
  const row = getDb()
    .prepare('SELECT google_email, token_expires_at, scopes, connected_at FROM user_email_integrations WHERE user_id = ?')
    .get(userId);
  return {
    configuredOnServer: configured,
    connected: Boolean(row && row.google_email),
    googleEmail: row?.google_email || '',
    scopes: row?.scopes || '',
    connectedAt: row?.connected_at || null,
    expiresAt: row?.token_expires_at || null,
  };
}

export async function exchangeCodeAndConnectGmail({ code, stateToken, fallbackRedirectUri = '' }) {
  const state = verifyOAuthState(stateToken);
  if (!state) {
    throw new HttpError(400, 'Invalid or expired Google OAuth state. Please try connecting again.');
  }
  const { configured, clientId, clientSecret } = getGoogleOAuthCredentials();
  if (!configured) {
    throw new HttpError(400, 'Google OAuth credentials missing in backend/.env.');
  }

  const endpoints = getEndpoints();
  const tokenRes = await fetch(endpoints.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    signal: AbortSignal.timeout(15000),
    body: new URLSearchParams({
      code: String(code || ''),
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: state.redirectUri || fallbackRedirectUri,
      grant_type: 'authorization_code',
    }),
  });
  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new HttpError(400, tokenData.error_description || tokenData.error || 'Failed to exchange Google OAuth code.');
  }

  const infoRes = await fetch(endpoints.userInfoUrl, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
    signal: AbortSignal.timeout(10000),
  });
  const userInfo = await infoRes.json().catch(() => ({}));
  const googleEmail = normalizeEmail(userInfo.email);
  if (!infoRes.ok || !googleEmail) {
    throw new HttpError(400, 'Could not verify your Google email address from Google UserInfo.');
  }

  const db = getDb();
  let targetUserId = state.userId;
  let sessionToken = '';

  if (state.mode === 'login' || !targetUserId) {
    let existing = findUserByEmail(googleEmail);
    if (!existing) {
      const created = createUser({
        name: String(userInfo.name || googleEmail.split('@')[0]).slice(0, 120),
        email: googleEmail,
        password: crypto.randomBytes(24).toString('hex'),
        role: 'user',
        emailVerified: true,
      });
      existing = findUserByEmail(created.email);
      recordUserActivity(existing.id, { eventType: 'auth_register', feature: 'google_oauth' });
    }
    if (existing.status && existing.status !== 'active') {
      throw new HttpError(403, `Account is ${existing.status}.`);
    }
    targetUserId = existing.id;
    sessionToken = createSession(targetUserId, { currentFeature: 'google_oauth', clientType: 'web' });
    recordUserActivity(targetUserId, { eventType: 'auth_login', feature: 'google_oauth' });
  }

  const now = utcNow();
  const expiresInSec = Number(tokenData.expires_in || 3600);
  const expiresAt = new Date(Date.now() + expiresInSec * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00');
  const existingRow = db.prepare('SELECT refresh_token_enc FROM user_email_integrations WHERE user_id = ?').get(targetUserId);
  const nextRefreshEnc = tokenData.refresh_token
    ? encryptSecret(tokenData.refresh_token)
    : existingRow?.refresh_token_enc || '';

  db.prepare(
    `INSERT INTO user_email_integrations(
      user_id, provider, google_email, access_token_enc, refresh_token_enc, token_expires_at, scopes, connected_at, updated_at
    ) VALUES(?, 'google_gmail', ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      google_email = excluded.google_email,
      access_token_enc = excluded.access_token_enc,
      refresh_token_enc = excluded.refresh_token_enc,
      token_expires_at = excluded.token_expires_at,
      scopes = excluded.scopes,
      updated_at = excluded.updated_at`,
  ).run(
    targetUserId,
    googleEmail,
    encryptSecret(tokenData.access_token),
    nextRefreshEnc,
    expiresAt,
    String(tokenData.scope || GMAIL_SCOPES.join(' ')),
    now,
    now,
  );

  // Mark user email_verified when their Google verified email matches account email
  if (userInfo.verified_email !== false) {
    db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(targetUserId);
  }

  recordAuditEvent(targetUserId, {
    eventType: 'gmail_oauth_connected',
    entityType: 'integration',
    entityId: 'google_gmail',
    summary: `Connected verified Gmail sender: ${googleEmail}`,
  });
  recordUserActivity(targetUserId, {
    eventType: 'gmail_connected',
    feature: 'outreach_hub',
    meta: { googleEmail },
  });

  return {
    userId: targetUserId,
    googleEmail,
    mode: state.mode,
    sessionToken,
    returnUrl: state.returnUrl || 'http://localhost:5173',
    returnPage: state.returnPage || 'outreach',
  };
}

export async function getValidGmailAccessToken(userId) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM user_email_integrations WHERE user_id = ?').get(userId);
  if (!row || !row.access_token_enc) return null;

  const expiresMs = row.token_expires_at ? Date.parse(row.token_expires_at) : 0;
  if (expiresMs && Date.now() < expiresMs - 60 * 1000) {
    return {
      accessToken: decryptSecret(row.access_token_enc),
      googleEmail: row.google_email,
    };
  }

  const refreshToken = decryptSecret(row.refresh_token_enc);
  const { configured, clientId, clientSecret } = getGoogleOAuthCredentials();
  if (!refreshToken || !configured) {
    throw new HttpError(401, 'Gmail authorization expired. Please reconnect your Gmail account.');
  }

  const tokenRes = await fetch(getEndpoints().tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    signal: AbortSignal.timeout(15000),
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new HttpError(401, 'Gmail refresh token expired or revoked. Please click "Connect with Gmail" again.');
  }

  const expiresAt = new Date(Date.now() + Number(tokenData.expires_in || 3600) * 1000)
    .toISOString()
    .replace(/\.\d{3}Z$/, '+00:00');
  db.prepare('UPDATE user_email_integrations SET access_token_enc = ?, token_expires_at = ?, updated_at = ? WHERE user_id = ?')
    .run(encryptSecret(tokenData.access_token), expiresAt, utcNow(), userId);

  return {
    accessToken: tokenData.access_token,
    googleEmail: row.google_email,
  };
}

export function buildRawMimeMessage({
  from,
  to,
  replyTo = '',
  subject = 'Job Application',
  body = '',
  attachmentBuffer = null,
  attachmentFilename = 'tailored_resume.docx',
}) {
  const safeSubject = `=?UTF-8?B?${Buffer.from(String(subject || 'Job Application'), 'utf8').toString('base64')}?=`;
  const boundary = `aligncv_${crypto.randomBytes(12).toString('hex')}`;
  const isPdf = String(attachmentFilename || '').toLowerCase().endsWith('.pdf');
  const mimeType = isPdf
    ? 'application/pdf'
    : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  const headers = [
    `From: ${from}`,
    `To: ${to}`,
    ...(replyTo ? [`Reply-To: ${replyTo}`] : []),
    `Subject: ${safeSubject}`,
    'MIME-Version: 1.0',
  ];

  let raw = '';
  if (attachmentBuffer && Buffer.isBuffer(attachmentBuffer)) {
    headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
    const safeFilename = String(attachmentFilename || 'resume.docx').replace(/["\r\n]/g, '');
    const b64File = attachmentBuffer.toString('base64').replace(/.{1,76}/g, '$&\r\n');
    raw = [
      headers.join('\r\n'),
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: 8bit',
      '',
      String(body || '').replace(/\r?\n/g, '\r\n'),
      '',
      `--${boundary}`,
      `Content-Type: ${mimeType}; name="${safeFilename}"`,
      `Content-Disposition: attachment; filename="${safeFilename}"`,
      'Content-Transfer-Encoding: base64',
      '',
      b64File,
      `--${boundary}--`,
    ].join('\r\n');
  } else {
    headers.push('Content-Type: text/plain; charset="UTF-8"');
    raw = `${headers.join('\r\n')}\r\n\r\n${String(body || '').replace(/\r?\n/g, '\r\n')}`;
  }

  return Buffer.from(raw, 'utf8').toString('base64url');
}

export async function sendEmailViaGmailOAuth(
  userId,
  { to, subject, body, replyTo = '', attachmentBuffer = null, attachmentFilename = 'tailored_resume.docx' },
) {
  if (!to || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(to).trim())) {
    throw new HttpError(422, 'Enter a valid recipient email address.');
  }
  const auth = await getValidGmailAccessToken(userId);
  if (!auth?.accessToken || !auth?.googleEmail) {
    throw new HttpError(400, 'Gmail account is not connected.');
  }

  const raw = buildRawMimeMessage({
    from: auth.googleEmail,
    to: String(to).trim(),
    replyTo: replyTo || auth.googleEmail,
    subject,
    body,
    attachmentBuffer,
    attachmentFilename,
  });

  try {
    const res = await fetch(getEndpoints().gmailSendUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${auth.accessToken}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ raw }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errMsg = data?.error?.message || `Gmail API send failed (${res.status})`;
      const wrapped = new HttpError(res.status === 401 ? 401 : 502, errMsg);
      wrapped.uncertain = res.status >= 500 || res.status === 429;
      throw wrapped;
    }
    return {
      sent: true,
      uncertain: false,
      messageId: data.id || '',
      senderEmail: auth.googleEmail,
      transport: 'gmail_oauth2',
      to: String(to).trim(),
    };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    const wrapped = new HttpError(502, err?.message || 'Gmail network failure');
    wrapped.uncertain = true;
    throw wrapped;
  }
}

export async function disconnectGmailIntegration(userId) {
  const db = getDb();
  const row = db.prepare('SELECT access_token_enc, google_email FROM user_email_integrations WHERE user_id = ?').get(userId);
  if (!row) return false;
  try {
    const tok = decryptSecret(row.access_token_enc);
    if (tok) {
      await fetch(`${getEndpoints().revokeUrl}?token=${encodeURIComponent(tok)}`, {
        method: 'POST',
        signal: AbortSignal.timeout(5000),
      }).catch(() => {});
    }
  } catch {
    /* best-effort remote revoke */
  }
  db.prepare('DELETE FROM user_email_integrations WHERE user_id = ?').run(userId);
  recordAuditEvent(userId, {
    eventType: 'gmail_oauth_disconnected',
    entityType: 'integration',
    entityId: 'google_gmail',
    summary: `Disconnected Gmail account (${row.google_email})`,
  });
  recordUserActivity(userId, {
    eventType: 'gmail_disconnected',
    feature: 'outreach_hub',
    meta: { googleEmail: row.google_email },
  });
  return true;
}
