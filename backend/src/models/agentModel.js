import crypto from 'node:crypto';
import { getDb, utcNow } from '../config/database.js';

const DEFAULT_SETTINGS = {
  provider: 'auto',
  geminiApiKey: '',
  openaiApiKey: '',
  groqApiKey: '',
  model: '',
  autoPilot: false,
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
  const next = {
    // Platform AI provider, model, and API keys are centrally managed via backend .env
    provider: 'auto',
    geminiApiKey: '',
    openaiApiKey: '',
    groqApiKey: '',
    model: '',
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
        provider_used, status, cancelled, email_sent, match_score, ats_score, trace_json, created_at
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      run.cancelled ? 1 : 0,
      run.emailSent ? 1 : 0,
      Number(run.matchScore || 0),
      Number(run.atsScore || 0),
      JSON.stringify(run.trace || []),
      createdAt,
    );
  return { id, ...run, createdAt };
}

export function findAgentRunForUser(runId, userId) {
  const row = getDb().prepare('SELECT * FROM agent_runs WHERE id = ? AND user_id = ?').get(runId, userId);
  if (!row) return null;
  return {
    id: row.id,
    resumeId: row.resume_id,
    jobUrl: row.job_url,
    recipientEmail: row.recipient_email,
    title: row.title,
    company: row.company,
    platform: row.platform,
    providerUsed: row.provider_used,
    status: row.status,
    cancelled: Boolean(row.cancelled),
    emailSent: Boolean(row.email_sent),
    matchScore: row.match_score,
    atsScore: row.ats_score,
    trace: JSON.parse(row.trace_json || '[]'),
    createdAt: row.created_at,
  };
}

export function cancelAgentRunForUser(runId, userId) {
  const res = getDb()
    .prepare("UPDATE agent_runs SET cancelled = 1, status = 'cancelled' WHERE id = ? AND user_id = ?")
    .run(runId, userId);
  return res.changes > 0;
}

export function updateAgentRunProgress(runId, userId, patch = {}) {
  const current = findAgentRunForUser(runId, userId);
  if (!current) return null;
  getDb()
    .prepare(
      `UPDATE agent_runs SET
         resume_id = ?, provider_used = ?, status = ?, email_sent = ?, match_score = ?, ats_score = ?, trace_json = ?
       WHERE id = ? AND user_id = ?`,
    )
    .run(
      patch.resumeId ?? current.resumeId,
      patch.providerUsed ?? current.providerUsed,
      patch.status ?? current.status,
      (patch.emailSent !== undefined ? patch.emailSent : current.emailSent) ? 1 : 0,
      Number(patch.matchScore ?? current.matchScore),
      Number(patch.atsScore ?? current.atsScore),
      JSON.stringify(patch.trace ?? current.trace),
      runId,
      userId,
    );
  return findAgentRunForUser(runId, userId);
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
