import crypto from 'node:crypto';
import { getDb, utcNow } from '../config/database.js';

export const DEFAULT_SOURCES = ['remotive', 'arbeitnow', 'greenhouse', 'lever', 'ashby', 'extension_capture'];
export const DEFAULT_MATCH_WEIGHTS = { skills: 70, role: 20, location: 10 };

export const PORTAL_CAPABILITIES = [
  { id: 'remotive', label: 'Remotive API', mode: 'public_api', requiresAuth: false, note: 'Official public remote tech jobs API' },
  { id: 'arbeitnow', label: 'Arbeitnow API', mode: 'public_api', requiresAuth: false, note: 'Official public job board JSON feed' },
  { id: 'greenhouse', label: 'Greenhouse Boards', mode: 'public_api', requiresAuth: false, note: 'Public company ATS boards via board slug' },
  { id: 'lever', label: 'Lever Postings', mode: 'public_api', requiresAuth: false, note: 'Public company ATS postings via company slug' },
  { id: 'ashby', label: 'Ashby Job Boards', mode: 'public_api', requiresAuth: false, note: 'Public Ashby job posting feeds' },
  { id: 'linkedin', label: 'LinkedIn', mode: 'extension_user_session', requiresAuth: true, note: 'Captured only via Extension when user visits job pages (no server scraping)' },
  { id: 'naukri', label: 'Naukri.com', mode: 'extension_user_session', requiresAuth: true, note: 'Captured via Extension when user visits job pages' },
  { id: 'indeed', label: 'Indeed', mode: 'extension_user_session', requiresAuth: true, note: 'Captured via Extension when user visits job pages' },
  { id: 'wellfound', label: 'Wellfound', mode: 'extension_user_session', requiresAuth: true, note: 'Captured via Extension in user browser' },
  { id: 'foundit', label: 'Foundit', mode: 'extension_user_session', requiresAuth: true, note: 'Captured via Extension in user browser' },
  { id: 'internshala', label: 'Internshala', mode: 'extension_user_session', requiresAuth: true, note: 'Captured via Extension in user browser' },
];

export function getUserSourceConfig(userId) {
  const row = getDb().prepare('SELECT * FROM user_sources WHERE user_id = ?').get(userId);
  if (!row) {
    return {
      sources: [...DEFAULT_SOURCES],
      greenhouseBoards: [],
      leverSites: [],
      ashbyBoards: [],
      matchWeights: { ...DEFAULT_MATCH_WEIGHTS },
      updatedAt: null,
    };
  }
  return {
    sources: JSON.parse(row.sources_json || '[]'),
    greenhouseBoards: JSON.parse(row.greenhouse_boards_json || '[]'),
    leverSites: JSON.parse(row.lever_sites_json || '[]'),
    ashbyBoards: JSON.parse(row.ashby_boards_json || '[]'),
    matchWeights: JSON.parse(row.match_weights_json || JSON.stringify(DEFAULT_MATCH_WEIGHTS)),
    updatedAt: row.updated_at,
  };
}

export function upsertUserSourceConfig(userId, patch = {}) {
  const current = getUserSourceConfig(userId);
  const sanitizeList = (arr) =>
    Array.isArray(arr)
      ? Array.from(new Set(arr.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean))).slice(0, 20)
      : null;

  const sources = sanitizeList(patch.sources) || current.sources;
  const greenhouseBoards = sanitizeList(patch.greenhouseBoards) || current.greenhouseBoards;
  const leverSites = sanitizeList(patch.leverSites) || current.leverSites;
  const ashbyBoards = sanitizeList(patch.ashbyBoards) || current.ashbyBoards;

  let matchWeights = current.matchWeights;
  if (patch.matchWeights && typeof patch.matchWeights === 'object') {
    const skills = Math.max(10, Math.min(90, Number(patch.matchWeights.skills ?? current.matchWeights.skills)));
    const role = Math.max(5, Math.min(70, Number(patch.matchWeights.role ?? current.matchWeights.role)));
    const location = Math.max(0, Math.min(50, Number(patch.matchWeights.location ?? current.matchWeights.location)));
    const total = skills + role + location || 100;
    matchWeights = {
      skills: Math.round((skills / total) * 100),
      role: Math.round((role / total) * 100),
      location: Math.max(0, 100 - Math.round((skills / total) * 100) - Math.round((role / total) * 100)),
    };
  }

  const now = utcNow();
  getDb()
    .prepare(
      `INSERT INTO user_sources(user_id, sources_json, greenhouse_boards_json, lever_sites_json, ashby_boards_json, match_weights_json, updated_at)
       VALUES(?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         sources_json = excluded.sources_json,
         greenhouse_boards_json = excluded.greenhouse_boards_json,
         lever_sites_json = excluded.lever_sites_json,
         ashby_boards_json = excluded.ashby_boards_json,
         match_weights_json = excluded.match_weights_json,
         updated_at = excluded.updated_at`,
    )
    .run(
      userId,
      JSON.stringify(sources),
      JSON.stringify(greenhouseBoards),
      JSON.stringify(leverSites),
      JSON.stringify(ashbyBoards),
      JSON.stringify(matchWeights),
      now,
    );

  return { sources, greenhouseBoards, leverSites, ashbyBoards, matchWeights, updatedAt: now };
}

function mapJobRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    source: row.source,
    externalId: row.external_id,
    jobUrl: row.job_url,
    applicationUrl: row.application_url || row.job_url,
    title: row.title,
    company: row.company,
    location: row.location,
    salary: row.salary,
    employmentType: row.employment_type,
    experienceReq: row.experience_req,
    jdText: row.jd_text,
    skills: JSON.parse(row.skills_json || '[]'),
    matchScore: row.match_score,
    matchExplanation: row.match_explanation,
    unknownFields: JSON.parse(row.unknown_fields_json || '[]'),
    publishedAt: row.published_at,
    discoveredAt: row.discovered_at,
    isExpired: Boolean(row.is_expired),
    status: row.status,
    updatedAt: row.updated_at,
  };
}

export function upsertJobForUser(userId, job) {
  const existing = getDb()
    .prepare('SELECT * FROM jobs WHERE user_id = ? AND job_url = ? LIMIT 1')
    .get(userId, job.jobUrl);
  const id = existing?.id || job.id || crypto.randomUUID();
  const now = utcNow();
  const discoveredAt = existing?.discovered_at || job.discoveredAt || now;
  const status = job.status || existing?.status || 'discovered';
  const incomingSkills = Array.isArray(job.skills)
    ? job.skills
    : Array.isArray(job.requiredSkills)
      ? job.requiredSkills
      : null;
  const skillsJson =
    incomingSkills && incomingSkills.length
      ? JSON.stringify(incomingSkills)
      : existing?.skills_json || '[]';
  const jdTextVal = String(job.jdText || '').trim()
    ? String(job.jdText).slice(0, 50000)
    : existing?.jd_text || '';
  const salaryVal = String(job.salary || '').trim() || existing?.salary || '';
  const employmentTypeVal = String(job.employmentType || '').trim() || existing?.employment_type || '';
  const experienceReqVal = String(job.experienceReq || '').trim() || existing?.experience_req || '';
  const explanationVal = String(job.matchExplanation || '').trim() || existing?.match_explanation || '';
  const unknownJson = Array.isArray(job.unknownFields)
    ? JSON.stringify(job.unknownFields)
    : existing?.unknown_fields_json || '[]';

  getDb()
    .prepare(
      `INSERT INTO jobs(
        id, user_id, source, external_id, job_url, application_url, title, company, location,
        salary, employment_type, experience_req, jd_text, skills_json, match_score,
        match_explanation, unknown_fields_json, published_at, discovered_at, is_expired, status, updated_at
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        source = excluded.source,
        external_id = excluded.external_id,
        application_url = excluded.application_url,
        title = excluded.title,
        company = excluded.company,
        location = excluded.location,
        salary = excluded.salary,
        employment_type = excluded.employment_type,
        experience_req = excluded.experience_req,
        jd_text = excluded.jd_text,
        skills_json = excluded.skills_json,
        match_score = excluded.match_score,
        match_explanation = excluded.match_explanation,
        unknown_fields_json = excluded.unknown_fields_json,
        published_at = excluded.published_at,
        is_expired = excluded.is_expired,
        status = excluded.status,
        updated_at = excluded.updated_at`,
    )
    .run(
      id,
      userId,
      String(job.source || existing?.source || 'Web'),
      String(job.externalId || existing?.external_id || ''),
      String(job.jobUrl || existing?.job_url || ''),
      String(job.applicationUrl || job.jobUrl || existing?.application_url || ''),
      String(job.title || existing?.title || ''),
      String(job.company || existing?.company || ''),
      String(job.location || existing?.location || ''),
      salaryVal,
      employmentTypeVal,
      experienceReqVal,
      jdTextVal,
      skillsJson,
      Number(job.matchScore ?? existing?.match_score ?? 0),
      explanationVal,
      unknownJson,
      job.publishedAt || existing?.published_at || null,
      discoveredAt,
      job.isExpired !== undefined ? (job.isExpired ? 1 : 0) : existing?.is_expired || 0,
      status,
      now,
    );

  return mapJobRow(getDb().prepare('SELECT * FROM jobs WHERE id = ?').get(id));
}

export function listJobsForUser(userId, filters = {}) {
  const rows = getDb()
    .prepare('SELECT * FROM jobs WHERE user_id = ? ORDER BY match_score DESC, discovered_at DESC LIMIT 300')
    .all(userId)
    .map(mapJobRow);

  const q = String(filters.q || '').trim().toLowerCase();
  const skill = String(filters.skill || '').trim().toLowerCase();
  const location = String(filters.location || '').trim().toLowerCase();
  const source = String(filters.source || '').trim().toLowerCase();
  const employmentType = String(filters.employmentType || '').trim().toLowerCase();
  const hideExpired = Boolean(filters.hideExpired);
  const maxAgeDays = Number(filters.postedWithinDays || 0);
  const cutoffMs = maxAgeDays > 0 ? Date.now() - maxAgeDays * 24 * 60 * 60 * 1000 : 0;

  return rows.filter((item) => {
    if (hideExpired && item.isExpired) return false;
    if (source && item.source.toLowerCase() !== source) return false;
    if (location && !item.location.toLowerCase().includes(location)) return false;
    if (employmentType && !item.employmentType.toLowerCase().includes(employmentType)) return false;
    if (skill && !item.skills.some((s) => s.toLowerCase().includes(skill)) && !item.jdText.toLowerCase().includes(skill)) return false;
    if (cutoffMs && item.publishedAt) {
      const ts = Date.parse(item.publishedAt);
      if (!Number.isNaN(ts) && ts < cutoffMs) return false;
    }
    if (q) {
      const hay = `${item.title} ${item.company} ${item.location} ${item.skills.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function markJobExpiredForUser(id, userId, isExpired = true) {
  const res = getDb()
    .prepare('UPDATE jobs SET is_expired = ?, updated_at = ? WHERE id = ? AND user_id = ?')
    .run(isExpired ? 1 : 0, utcNow(), id, userId);
  if (res.changes === 0) return null;
  return mapJobRow(getDb().prepare('SELECT * FROM jobs WHERE id = ?').get(id));
}

export function recordAuditEvent(userId, { eventType, entityType = '', entityId = '', summary, meta = {} }) {
  const id = crypto.randomUUID();
  const createdAt = utcNow();
  getDb()
    .prepare(
      `INSERT INTO audit_events(id, user_id, event_type, entity_type, entity_id, summary, meta_json, created_at)
       VALUES(?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(id, userId, String(eventType), String(entityType), String(entityId), String(summary), JSON.stringify(meta), createdAt);
  return { id, eventType, entityType, entityId, summary, meta, createdAt };
}

export function listAuditEventsByUserId(userId, limit = 50) {
  const rows = getDb()
    .prepare('SELECT * FROM audit_events WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(userId, Math.max(1, Math.min(200, Number(limit) || 50)));
  return rows.map((r) => ({
    id: r.id,
    eventType: r.event_type,
    entityType: r.entity_type,
    entityId: r.entity_id,
    summary: r.summary,
    meta: JSON.parse(r.meta_json || '{}'),
    createdAt: r.created_at,
  }));
}
