import { getAgentSettingsRaw } from '../models/agentModel.js';
import {
  buildGoogleAuthUrl,
  disconnectGmailIntegration,
  exchangeCodeAndConnectGmail,
  getGmailIntegrationStatus,
  getGoogleOAuthCredentials,
} from '../services/gmailOAuthService.js';

function resolveRedirectUri(req) {
  if (process.env.GOOGLE_REDIRECT_URI) return process.env.GOOGLE_REDIRECT_URI;
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.get('host') || '127.0.0.1:8000';
  return `${proto}://${host}/api/integrations/gmail/callback`;
}

function resolveFrontendUrl(req) {
  if (process.env.ALIGNCV_FRONTEND_URL) return process.env.ALIGNCV_FRONTEND_URL.replace(/\/+$/, '');
  const origin = req.headers.origin;
  if (origin && /^https?:\/\//i.test(origin)) return origin.replace(/\/+$/, '');
  return 'http://localhost:5173';
}

export function getGoogleConfig(_req, res) {
  const { configured } = getGoogleOAuthCredentials();
  res.json({ configured });
}

export function getGoogleLoginUrl(req, res, next) {
  try {
    const out = buildGoogleAuthUrl({
      mode: 'login',
      redirectUri: resolveRedirectUri(req),
      returnUrl: resolveFrontendUrl(req),
      returnPage: 'overview',
    });
    res.json(out);
  } catch (err) {
    next(err);
  }
}

export function getGmailConnectUrl(req, res, next) {
  try {
    const returnPage = ['outreach', 'agent', 'profile', 'discovery', 'overview'].includes(req.query?.returnPage)
      ? req.query.returnPage
      : 'outreach';
    const out = buildGoogleAuthUrl({
      userId: req.user.id,
      mode: 'connect_gmail',
      redirectUri: resolveRedirectUri(req),
      returnUrl: resolveFrontendUrl(req),
      returnPage,
    });
    res.json(out);
  } catch (err) {
    next(err);
  }
}

export function getGmailStatus(req, res) {
  const status = getGmailIntegrationStatus(req.user.id);
  const raw = getAgentSettingsRaw(req.user.id);
  res.json({
    ...status,
    smtpConfigured: Boolean(raw.smtpUser && raw.smtpPass),
    smtpUser: raw.smtpUser || '',
  });
}

export async function handleGmailCallback(req, res) {
  const fallbackOrigin = resolveFrontendUrl(req);
  if (req.query?.error) {
    const url = new URL(fallbackOrigin);
    url.searchParams.set('gmailError', String(req.query.error_description || req.query.error));
    res.redirect(url.toString());
    return;
  }
  try {
    const result = await exchangeCodeAndConnectGmail({
      code: String(req.query?.code || ''),
      stateToken: String(req.query?.state || ''),
      fallbackRedirectUri: resolveRedirectUri(req),
    });
    const url = new URL(result.returnUrl || fallbackOrigin);
    if (result.sessionToken) {
      url.searchParams.set('googleToken', result.sessionToken);
    }
    url.searchParams.set('page', result.returnPage || 'outreach');
    url.searchParams.set('gmailConnected', '1');
    url.searchParams.set('gmailEmail', result.googleEmail);
    res.redirect(url.toString());
  } catch (err) {
    const url = new URL(fallbackOrigin);
    url.searchParams.set('gmailError', err?.message || 'Google OAuth failed');
    res.redirect(url.toString());
  }
}

export async function disconnectGmail(req, res, next) {
  try {
    await disconnectGmailIntegration(req.user.id);
    res.json({ disconnected: true, ...getGmailIntegrationStatus(req.user.id) });
  } catch (err) {
    next(err);
  }
}
