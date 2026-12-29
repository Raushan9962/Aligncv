import {
  cancelAgentRunForUser,
  getAgentSettingsRaw,
  listAgentRuns,
  sanitizeAgentSettings,
  upsertAgentSettings,
} from '../models/agentModel.js';
import { getProfileByUserId } from '../models/profileModel.js';
import { recordAuditEvent } from '../models/sourceJobModel.js';
import { executeCareerAgent } from '../services/agentService.js';
import { discoverAndQueueJobs } from '../services/discoveryService.js';
import { MAX_TEXT_CHARS } from '../services/fileService.js';
import { getGmailIntegrationStatus } from '../services/gmailOAuthService.js';
import { resolveActiveProviderVerified } from '../services/llmService.js';
import { checkUserQuota, recordExtensionTelemetry } from '../services/telemetryService.js';

export async function getAgentSettings(req, res, next) {
  try {
    const raw = getAgentSettingsRaw(req.user.id);
    const resolved = await resolveActiveProviderVerified(raw);
    res.json({
      settings: sanitizeAgentSettings(raw),
      activeProvider: resolved.provider,
      activeModel: resolved.model || null,
      gmailIntegration: getGmailIntegrationStatus(req.user.id),
    });
  } catch (error) {
    next(error);
  }
}

export async function saveAgentSettings(req, res, next) {
  try {
    const updated = upsertAgentSettings(req.user.id, req.body || {});
    const resolved = await resolveActiveProviderVerified(updated);
    recordAuditEvent(req.user.id, {
      eventType: 'agent_settings_updated',
      summary: `Updated AI Agent settings (provider=${updated.provider}, autoPilot=${updated.autoPilot})`,
    });
    res.json({
      settings: sanitizeAgentSettings(updated),
      activeProvider: resolved.provider,
      activeModel: resolved.model || null,
    });
  } catch (error) {
    next(error);
  }
}

export function getAgentRuns(req, res) {
  const limit = Math.max(1, Math.min(50, Number(req.query?.limit || 25)));
  res.json({ runs: listAgentRuns(req.user.id, limit) });
}

export function cancelAgentRun(req, res) {
  const ok = cancelAgentRunForUser(req.params.id, req.user.id);
  if (!ok) {
    res.status(404).json({ detail: 'Agent run not found' });
    return;
  }
  recordAuditEvent(req.user.id, {
    eventType: 'agent_run_cancelled',
    entityType: 'agent_run',
    entityId: req.params.id,
    summary: 'Agent run cancelled by user',
  });
  res.json({ cancelled: true });
}

export async function discoverJobsForAgent(req, res, next) {
  try {
    const storedProfile = getProfileByUserId(req.user.id);
    const profile =
      req.body?.profile && typeof req.body.profile === 'object' && !Array.isArray(req.body.profile)
        ? req.body.profile
        : storedProfile?.profile;

    if (!profile || typeof profile !== 'object') {
      res.status(422).json({ detail: 'Save your Master Profile first before discovering matching jobs.' });
      return;
    }

    const result = await discoverAndQueueJobs({
      userId: req.user.id,
      profile,
      query: String(req.body?.query || '').slice(0, 200),
      filters: req.body?.filters && typeof req.body.filters === 'object' ? req.body.filters : {},
      maxJobs: Number(req.body?.maxJobs || 4),
      queueToOutreach: req.body?.queueToOutreach !== undefined ? Boolean(req.body.queueToOutreach) : true,
      companyUrls: Array.isArray(req.body?.companyUrls) ? req.body.companyUrls.slice(0, 6) : [],
      includeWebDiscovery: req.body?.includeWebDiscovery !== undefined ? Boolean(req.body.includeWebDiscovery) : true,
    });
    if (String(req.headers['x-aligncv-client'] || '').toLowerCase() === 'extension') {
      recordExtensionTelemetry(req.user.id, {
        extensionVersion: String(req.headers['x-aligncv-ext-version'] || '0.2.1'),
        connected: true,
        captureInc: 1,
        matchInc: 1,
        resumeInc: result.record ? 1 : 0,
      });
    }

    res.json(result);
  } catch (error) {
    next(error);
  }
}

export async function runAgent(req, res, next) {
  try {
    const jdText = String(req.body?.jdText || '').slice(0, MAX_TEXT_CHARS);
    if (jdText.trim().length < 20) {
      res.status(422).json({ detail: 'A job description (at least 20 characters) is required for the AI Agent.' });
      return;
    }
    const storedProfile = getProfileByUserId(req.user.id);
    const profile =
      req.body?.profile && typeof req.body.profile === 'object' && !Array.isArray(req.body.profile)
        ? req.body.profile
        : storedProfile?.profile;

    if (!profile || typeof profile !== 'object') {
      res.status(422).json({ detail: 'Save your Master Profile first before running the AI Agent.' });
      return;
    }

    const quota = checkUserQuota(req.user.id, 'monthly_ai');
    if (!quota.allowed) {
      res.status(429).json({
        detail: `Monthly AI limit reached (${quota.used}/${quota.limit} requests on ${quota.planName} plan).`,
      });
      return;
    }

    const result = await executeCareerAgent({
      userId: req.user.id,
      profile,
      title: String(req.body?.title || '').slice(0, 300),
      company: String(req.body?.company || '').slice(0, 200),
      location: String(req.body?.location || '').slice(0, 200),
      jdText,
      jobUrl: String(req.body?.jobUrl || '').slice(0, 1000),
      platform: String(req.body?.platform || '').slice(0, 80),
      recipientEmail: String(req.body?.recipientEmail || '').slice(0, 200),
      recipientPhone: String(req.body?.recipientPhone || '').slice(0, 60),
      companyWebsite: String(req.body?.companyWebsite || '').slice(0, 500),
      recruiterName: String(req.body?.recruiterName || '').slice(0, 150),
      recruiterDesignation: String(req.body?.recruiterDesignation || '').slice(0, 150),
      applicationMethod: String(req.body?.applicationMethod || '').slice(0, 80),
      companyInfo: String(req.body?.companyInfo || '').slice(0, 1000),
      savedId: String(req.body?.savedId || '').slice(0, 100),
      forceCreate: Boolean(req.body?.forceCreate),
      autoSendOverride: req.body?.autoSend !== undefined ? Boolean(req.body.autoSend) : null,
      skipEnrichment: Boolean(req.body?.skipEnrichment),
      runId: String(req.body?.runId || '').slice(0, 100),
    });

    if (String(req.headers['x-aligncv-client'] || '').toLowerCase() === 'extension') {
      recordExtensionTelemetry(req.user.id, {
        extensionVersion: String(req.headers['x-aligncv-ext-version'] || '0.2.1'),
        connected: true,
        captureInc: 1,
        matchInc: 1,
        resumeInc: result.record ? 1 : 0,
      });
    }

    res.json(result);
  } catch (error) {
    next(error);
  }
}
