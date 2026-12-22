import {
  getAgentSettingsRaw,
  listAgentRuns,
  sanitizeAgentSettings,
  upsertAgentSettings,
} from '../models/agentModel.js';
import { getProfileByUserId } from '../models/profileModel.js';
import { executeCareerAgent } from '../services/agentService.js';
import { MAX_TEXT_CHARS } from '../services/fileService.js';
import { resolveActiveProvider } from '../services/llmService.js';

export function getAgentSettings(req, res) {
  const raw = getAgentSettingsRaw(req.user.id);
  const resolved = resolveActiveProvider(raw);
  res.json({
    settings: sanitizeAgentSettings(raw),
    activeProvider: resolved.provider,
    activeModel: resolved.model || null,
  });
}

export function saveAgentSettings(req, res) {
  const updated = upsertAgentSettings(req.user.id, req.body || {});
  const resolved = resolveActiveProvider(updated);
  res.json({
    settings: sanitizeAgentSettings(updated),
    activeProvider: resolved.provider,
    activeModel: resolved.model || null,
  });
}

export function getAgentRuns(req, res) {
  const limit = Math.max(1, Math.min(50, Number(req.query?.limit || 25)));
  res.json({ runs: listAgentRuns(req.user.id, limit) });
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

    const result = await executeCareerAgent({
      userId: req.user.id,
      profile,
      title: String(req.body?.title || '').slice(0, 300),
      company: String(req.body?.company || '').slice(0, 200),
      jdText,
      jobUrl: String(req.body?.jobUrl || '').slice(0, 1000),
      platform: String(req.body?.platform || '').slice(0, 80),
      recipientEmail: String(req.body?.recipientEmail || '').slice(0, 200),
      recipientPhone: String(req.body?.recipientPhone || '').slice(0, 60),
      companyWebsite: String(req.body?.companyWebsite || '').slice(0, 500),
      recruiterName: String(req.body?.recruiterName || '').slice(0, 150),
      companyInfo: String(req.body?.companyInfo || '').slice(0, 1000),
      savedId: String(req.body?.savedId || '').slice(0, 100),
      forceCreate: Boolean(req.body?.forceCreate),
      autoSendOverride: req.body?.autoSend !== undefined ? Boolean(req.body.autoSend) : null,
      skipEnrichment: Boolean(req.body?.skipEnrichment),
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
}
