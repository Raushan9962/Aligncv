import crypto from 'node:crypto';
import { getDb, utcNow } from '../config/database.js';

const DEFAULT_SETTINGS = {
  provider: 'auto',
  geminiApiKey: '',
  openaiApiKey: '',
  groqApiKey: '',
  model: '',
  autoPilot: true,
  minMatchScore: 1,
  onlyMatchedSkills: true,
  smtpHost: 'smtp.gmail.com',
  smtpPort: 587,
  smtpUser: '',
  smtpPass: '',
};

export function getAgentSettingsRaw(userId) {
  const row = getDb()
    .prepare('SELECT * FROM agent_settings WHERE user_id = ?')
    .get(userId);
  if (!row) return { ...DEFAULT_SETTINGS };
  return {
    provider: row.provider || 'auto',
    geminiApiKey: row.gemini_api_key || '',
    openaiApiKey: row.openai_api_key || '',
    groqApiKey: row.groq_api_key || '',
    model: row.model || '',
    autoPilot: Boolean(row.auto_pilot),
    minMatchScore: Number(row.min_match_score ?? 1),
    onlyMatchedSkills: Boolean(row.only_matched_skills),
    smtpHost: row.smtp_host || 'smtp.gmail.com',
    smtpPort: Number(row.smtp_port || 587),
    smtpUser: row.smtp_user || '',
    smtpPass: row.smtp_pass || '',
    updatedAt: row.updated_at,
  };
}

export function sanitizeAgentSettings(raw) {
  const hasEnvGemini = Boolean(process.env.GEMINI_API_KEY);
  const hasEnvOpenai = Boolean(process.env.OPENAI_API_KEY);
  const hasEnvGroq = Boolean(process.env.GROQ_API_KEY);
  const hasEnvSmtp = Boolean(process.env.ALIGNCV_SMTP_USER && process.env.ALIGNCV_SMTP_PASS);
  return {
    provider: raw.provider,
    model: raw.model,
    autoPilot: raw.autoPilot,
    minMatchScore: raw.minMatchScore,
    onlyMatchedSkills: raw.onlyMatchedSkills,
    smtpHost: raw.smtpHost,
    smtpPort: raw.smtpPort,
    smtpUser: raw.smtpUser || process.env.ALIGNCV_SMTP_USER || '',
    hasGeminiKey: Boolean(raw.geminiApiKey || hasEnvGemini),
    hasOpenaiKey: Boolean(raw.openaiApiKey || hasEnvOpenai),
    hasGroqKey: Boolean(raw.groqApiKey || hasEnvGroq),
    hasSmtpPass: Boolean(raw.smtpPass || hasEnvSmtp),
    updatedAt: raw.updatedAt || null,
  };
}

export function upsertAgentSettings(userId, patch = {}) {
  const current = getAgentSettingsRaw(userId);
  const allowedProviders = new Set(['auto', 'gemini', 'groq', 'openai', 'local']);
  const next = {
    provider: allowedProviders.has(patch.provider) ? patch.provider : current.provider,
    geminiApiKey:
      patch.clearGeminiKey
        ? ''
        : typeof patch.geminiApiKey === 'string' && patch.geminiApiKey.trim()
          ? patch.geminiApiKey.trim()
          : current.geminiApiKey,
    openaiApiKey:
      patch.clearOpenaiKey
        ? ''
        : typeof patch.openaiApiKey === 'string' && patch.openaiApiKey.trim()
          ? patch.openaiApiKey.trim()
          : current.openaiApiKey,
    groqApiKey:
      patch.clearGroqKey
        ? ''
        : typeof patch.groqApiKey === 'string' && patch.groqApiKey.trim()
          ? patch.groqApiKey.trim()
          : current.groqApiKey,
    model: typeof patch.model === 'string' ? patch.model.trim().slice(0, 120) : current.model,
    autoPilot: patch.autoPilot !== undefined ? Boolean(patch.autoPilot) : current.autoPilot,
    minMatchScore:
      patch.minMatchScore !== undefined
        ? Math.max(0, Math.min(100, Number(patch.minMatchScore) || 0))
        : current.minMatchScore,
    onlyMatchedSkills:
      patch.onlyMatchedSkills !== undefined ? Boolean(patch.onlyMatchedSkills) : current.onlyMatchedSkills,
    smtpHost: typeof patch.smtpHost === 'string' && patch.smtpHost.trim() ? patch.smtpHost.trim() : current.smtpHost,
    smtpPort: patch.smtpPort !== undefined ? Number(patch.smtpPort) || 587 : current.smtpPort,
    smtpUser: typeof patch.smtpUser === 'string' ? patch.smtpUser.trim() : current.smtpUser,
    smtpPass:
      patch.clearSmtpPass
        ? ''
        : typeof patch.smtpPass === 'string' && patch.smtpPass.trim()
          ? patch.smtpPass.trim()
          : current.smtpPass,
  };
  const now = utcNow();
  getDb()
    .prepare(
      `INSERT INTO agent_settings(
        user_id, provider, gemini_api_key, openai_api_key, groq_api_key, model,
        auto_pilot, min_match_score, only_matched_skills,
        smtp_host, smtp_port, smtp_user, smtp_pass, updated_at
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        provider = excluded.provider,
        gemini_api_key = excluded.gemini_api_key,
        openai_api_key = excluded.openai_api_key,
        groq_api_key = excluded.groq_api_key,
        model = excluded.model,
        auto_pilot = excluded.auto_pilot,
        min_match_score = excluded.min_match_score,
        only_matched_skills = excluded.only_matched_skills,
        smtp_host = excluded.smtp_host,
        smtp_port = excluded.smtp_port,
        smtp_user = excluded.smtp_user,
        smtp_pass = excluded.smtp_pass,
        updated_at = excluded.updated_at`,
    )
    .run(
      userId,
      next.provider,
      next.geminiApiKey,
      next.openaiApiKey,
      next.groqApiKey,
      next.model,
      next.autoPilot ? 1 : 0,
      next.minMatchScore,
      next.onlyMatchedSkills ? 1 : 0,
      next.smtpHost,
      next.smtpPort,
      next.smtpUser,
      next.smtpPass,
      now,
    );
  return { ...next, updatedAt: now };
}

export function createAgentRun(userId, run) {
  const id = run.id || crypto.randomUUID();
  const createdAt = utcNow();
  getDb()
    .prepare(
      `INSERT INTO agent_runs(
        id, user_id, resume_id, job_url, recipient_email, title, company, platform,
        provider_used, status, email_sent, match_score, ats_score, trace_json, created_at
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      userId,
      run.resumeId || null,
      run.jobUrl || '',
      run.recipientEmail || '',
      run.title || '',
      run.company || '',
      run.platform || '',
      run.providerUsed || 'local-rules',
      run.status || 'completed',
      run.emailSent ? 1 : 0,
      Number(run.matchScore || 0),
      Number(run.atsScore || 0),
      JSON.stringify(run.trace || []),
      createdAt,
    );
  return { id, ...run, createdAt };
}

export function hasAutoSentEmailForJob(userId, jobUrl, recipientEmail) {
  if (!jobUrl || !recipientEmail) return false;
  const row = getDb()
    .prepare(
      `SELECT id FROM agent_runs
       WHERE user_id = ? AND job_url = ? AND lower(recipient_email) = lower(?) AND email_sent = 1
       LIMIT 1`,
    )
    .get(userId, jobUrl, recipientEmail);
  return Boolean(row);
}

export function listAgentRuns(userId, limit = 25) {
  const rows = getDb()
    .prepare('SELECT * FROM agent_runs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(userId, limit);
  return rows.map((row) => ({
    id: row.id,
    resumeId: row.resume_id,
    jobUrl: row.job_url,
    recipientEmail: row.recipient_email,
    title: row.title,
    company: row.company,
    platform: row.platform,
    providerUsed: row.provider_used,
    status: row.status,
    emailSent: Boolean(row.email_sent),
    matchScore: row.match_score,
    atsScore: row.ats_score,
    trace: JSON.parse(row.trace_json || '[]'),
    createdAt: row.created_at,
  }));
}
