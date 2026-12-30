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
    missingSkills: JSON.parse(row.missing_skills_json || '[]'),
    matchScore: row.match_score,
    matchExplanation: row.match_explanation,
    unknownFields: JSON.parse(row.unknown_fields_json || '[]'),
    companyWebsite: row.company_website || '',
    industry: row.industry || '',
    careersUrl: row.careers_url || '',
    workMode: row.work_mode || '',
    coverLetter: row.cover_letter || '',
    saved: Boolean(row.saved),
    appliedAt: row.applied_at || null,
    recipientEmail: row.recipient_email || '',
    recipientPhone: row.recipient_phone || '',
    recruiterName: row.recruiter_name || '',
    contactType: row.contact_type || 'none',
    contactSourceUrl: row.contact_source_url || '',
    contactFormUrl: row.contact_form_url || '',
    discoveryStatus: row.discovery_status || 'no_public_contact_found',
    relevanceScore: Number(row.relevance_score || 0),
    outreachId: row.outreach_id || '',
    resumeId: row.resume_id || '',
    publishedAt: row.published_at,
    discoveredAt: row.discovered_at,
    isExpired: Boolean(row.is_expired),
    status: row.status,
    updatedAt: row.updated_at,
    isHidden: Boolean(row.is_hidden),
    reportedReason: row.reported_reason || '',
    reportedAt: row.reported_at || null,
    verifiedCompanyId: row.verified_company_id || '',
    eligibilityStatus: row.eligibility_status || 'eligible',
    eligibilityNotes: row.eligibility_notes || '',
    lastVerifiedAt: row.last_verified_at || null,
    activeStatus: row.active_status || 'verified',
    minExperience: row.min_experience ?? null,
    maxExperience: row.max_experience ?? null,
    preferredSkills: JSON.parse(row.preferred_skills_json || '[]'),
    applicationDeadline: row.application_deadline || '',
    profileId: row.profile_id || '',
    matchBreakdown: JSON.parse(row.match_breakdown_json || '{}'),
  };
}

export function canonicalizeJobUrl(rawUrl = '') {
  try {
    const u = new URL(String(rawUrl || '').trim());
    const stripParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref', 'gh_src', 'lever-source', 'fbclid', 'gclid'];
    for (const p of stripParams) u.searchParams.delete(p);
    u.hash = '';
    const s = u.toString();
    return s.endsWith('/') && u.pathname.length > 1 ? s.slice(0, -1) : s;
  } catch {
    return String(rawUrl || '').trim();
  }
}

export function upsertJobForUser(userId, job) {
  const canonicalUrl = canonicalizeJobUrl(job.jobUrl);
  let existing = getDb()
    .prepare('SELECT * FROM jobs WHERE user_id = ? AND (job_url = ? OR job_url = ?) LIMIT 1')
    .get(userId, job.jobUrl, canonicalUrl);
  if (!existing && job.company && job.externalId) {
    existing = getDb()
      .prepare('SELECT * FROM jobs WHERE user_id = ? AND LOWER(company) = ? AND external_id = ? LIMIT 1')
      .get(userId, String(job.company).toLowerCase(), String(job.externalId));
  }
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
  const missingSkillsJson = Array.isArray(job.missingSkills)
    ? JSON.stringify(job.missingSkills)
    : existing?.missing_skills_json || '[]';
  const preferredSkillsJson = Array.isArray(job.preferredSkills)
    ? JSON.stringify(job.preferredSkills)
    : existing?.preferred_skills_json || '[]';
  const matchBreakdownJson = job.matchBreakdown && typeof job.matchBreakdown === 'object'
    ? JSON.stringify(job.matchBreakdown)
    : existing?.match_breakdown_json || '{}';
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
        match_explanation, unknown_fields_json, published_at, discovered_at, is_expired, status, updated_at,
        company_website, industry, careers_url, work_mode, cover_letter, saved, applied_at,
        recipient_email, recipient_phone, recruiter_name, contact_type, contact_source_url,
        discovery_status, relevance_score, missing_skills_json, contact_form_url, outreach_id, resume_id,
        is_hidden, reported_reason, reported_at, verified_company_id, eligibility_status, eligibility_notes,
        last_verified_at, active_status, min_experience, max_experience, preferred_skills_json,
        application_deadline, profile_id, match_breakdown_json
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        updated_at = excluded.updated_at,
        company_website = excluded.company_website,
        industry = excluded.industry,
        careers_url = excluded.careers_url,
        work_mode = excluded.work_mode,
        cover_letter = excluded.cover_letter,
        saved = excluded.saved,
        applied_at = excluded.applied_at,
        recipient_email = excluded.recipient_email,
        recipient_phone = excluded.recipient_phone,
        recruiter_name = excluded.recruiter_name,
        contact_type = excluded.contact_type,
        contact_source_url = excluded.contact_source_url,
        discovery_status = excluded.discovery_status,
        relevance_score = excluded.relevance_score,
        missing_skills_json = excluded.missing_skills_json,
        contact_form_url = excluded.contact_form_url,
        outreach_id = excluded.outreach_id,
        resume_id = excluded.resume_id,
        is_hidden = excluded.is_hidden,
        reported_reason = excluded.reported_reason,
        reported_at = excluded.reported_at,
        verified_company_id = excluded.verified_company_id,
        eligibility_status = excluded.eligibility_status,
        eligibility_notes = excluded.eligibility_notes,
        last_verified_at = excluded.last_verified_at,
        active_status = excluded.active_status,
        min_experience = excluded.min_experience,
        max_experience = excluded.max_experience,
        preferred_skills_json = excluded.preferred_skills_json,
        application_deadline = excluded.application_deadline,
        profile_id = excluded.profile_id,
        match_breakdown_json = excluded.match_breakdown_json`,
    )
    .run(
      id,
      userId,
      String(job.source || existing?.source || 'Web'),
      String(job.externalId || existing?.external_id || ''),
      String(canonicalUrl || job.jobUrl || existing?.job_url || ''),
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
      String(job.companyWebsite ?? existing?.company_website ?? ''),
      String(job.industry ?? existing?.industry ?? ''),
      String(job.careersUrl ?? existing?.careers_url ?? ''),
      String(job.workMode ?? existing?.work_mode ?? ''),
      String(job.coverLetter ?? existing?.cover_letter ?? ''),
      job.saved !== undefined ? (job.saved ? 1 : 0) : existing?.saved || 0,
      job.appliedAt !== undefined ? job.appliedAt : existing?.applied_at || null,
      String(job.recipientEmail ?? existing?.recipient_email ?? ''),
      String(job.recipientPhone ?? existing?.recipient_phone ?? ''),
      String(job.recruiterName ?? existing?.recruiter_name ?? ''),
      String(job.contactType ?? existing?.contact_type ?? 'none'),
      String(job.contactSourceUrl ?? existing?.contact_source_url ?? ''),
      String(job.discoveryStatus ?? existing?.discovery_status ?? 'no_public_contact_found'),
      Number(job.relevanceScore ?? existing?.relevance_score ?? 0),
      missingSkillsJson,
      String(job.contactFormUrl ?? existing?.contact_form_url ?? ''),
      String(job.outreachId ?? existing?.outreach_id ?? ''),
      String(job.resumeId ?? existing?.resume_id ?? ''),
      job.isHidden !== undefined ? (job.isHidden ? 1 : 0) : existing?.is_hidden || 0,
      String(job.reportedReason ?? existing?.reported_reason ?? ''),
      job.reportedAt !== undefined ? job.reportedAt : existing?.reported_at || null,
      String(job.verifiedCompanyId ?? existing?.verified_company_id ?? ''),
      String(job.eligibilityStatus ?? existing?.eligibility_status ?? 'eligible'),
      String(job.eligibilityNotes ?? existing?.eligibility_notes ?? ''),
      job.lastVerifiedAt !== undefined ? job.lastVerifiedAt : existing?.last_verified_at || now,
      String(job.activeStatus ?? existing?.active_status ?? 'verified'),
      job.minExperience !== undefined ? job.minExperience : existing?.min_experience ?? null,
      job.maxExperience !== undefined ? job.maxExperience : existing?.max_experience ?? null,
      preferredSkillsJson,
      String(job.applicationDeadline ?? existing?.application_deadline ?? ''),
      String(job.profileId ?? existing?.profile_id ?? ''),
      matchBreakdownJson,
    );

  return mapJobRow(getDb().prepare('SELECT * FROM jobs WHERE id = ?').get(id));
}

export function getJobByIdForUser(id, userId) {
  return mapJobRow(getDb().prepare('SELECT * FROM jobs WHERE id = ? AND user_id = ?').get(id, userId));
}

export function updateJobFieldsForUser(id, userId, patch = {}) {
  const cur = getJobByIdForUser(id, userId);
  if (!cur) return null;
  return upsertJobForUser(userId, { ...cur, ...patch, id: cur.id, jobUrl: cur.jobUrl });
}

export function toggleSaveJobForUser(id, userId, saved) {
  const cur = getJobByIdForUser(id, userId);
  if (!cur) return null;
  const nextSaved = saved !== undefined ? Boolean(saved) : !cur.saved;
  getDb()
    .prepare('UPDATE jobs SET saved = ?, updated_at = ? WHERE id = ? AND user_id = ?')
    .run(nextSaved ? 1 : 0, utcNow(), id, userId);
  return getJobByIdForUser(id, userId);
}

export function listJobsForUser(userId, filters = {}) {
  const rows = getDb()
    .prepare('SELECT * FROM jobs WHERE user_id = ? ORDER BY match_score DESC, discovered_at DESC LIMIT 500')
    .all(userId)
    .map(mapJobRow);

  const q = String(filters.q || '').trim().toLowerCase();
  const skill = String(filters.skill || '').trim().toLowerCase();
  const locationTokens = String(filters.location || '')
    .toLowerCase()
    .split(/[,/|]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  const source = String(filters.source || '').trim().toLowerCase();
  const employmentType = String(filters.employmentType || '').trim().toLowerCase();
  const workMode = String(filters.workMode || '').trim().toLowerCase();
  const experience = String(filters.experience || '').trim().toLowerCase();
  const status = String(filters.status || '').trim().toLowerCase();
  const minScore = Number(filters.minScore ?? 0);
  const savedOnly = Boolean(filters.savedOnly);
  const hideExpired = Boolean(filters.hideExpired);
  const includeHidden = Boolean(filters.includeHidden);
  const maxAgeDays = Number(filters.postedWithinDays || 0);
  const cutoffMs = maxAgeDays > 0 ? Date.now() - maxAgeDays * 24 * 60 * 60 * 1000 : 0;

  return rows.filter((item) => {
    if (!includeHidden && item.isHidden) return false;
    if (hideExpired && item.isExpired) return false;
    if (savedOnly && !item.saved) return false;
    if (minScore > 0 && Number(item.matchScore || 0) < minScore) return false;
    if (status && item.status.toLowerCase() !== status) return false;
    if (source && item.source.toLowerCase() !== source) return false;
    if (locationTokens.length) {
      const locHay = `${item.location} ${item.workMode || ''}`.toLowerCase();
      if (!locationTokens.some((tok) => locHay.includes(tok))) return false;
    }
    if (employmentType && !item.employmentType.toLowerCase().includes(employmentType)) return false;
    if (workMode) {
      const wm = `${item.workMode} ${item.location} ${item.employmentType}`.toLowerCase();
      if (!wm.includes(workMode)) return false;
    }
    if (experience) {
      const expText = `${item.experienceReq} ${item.title}`.toLowerCase();
      if (!expText.includes(experience)) return false;
    }
    if (skill) {
      const wanted = skill.split(',').map((s) => s.trim()).filter(Boolean);
      const itemHay = `${item.skills.join(' ')} ${item.jdText}`.toLowerCase();
      if (!wanted.some((w) => itemHay.includes(w))) return false;
    }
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

export function listJobsPaginatedForUser(userId, filters = {}) {
  const allMatched = listJobsForUser(userId, filters);
  const db = getDb();
  const allForStats = db.prepare('SELECT saved, status, recipient_email, match_score, is_expired, discovered_at FROM jobs WHERE user_id = ?').all(userId);
  const today = utcNow().slice(0, 10);
  const compTotals = db.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN verification_status = 'verified' AND is_blocked = 0 THEN 1 ELSE 0 END) AS verified, SUM(CASE WHEN career_page_url != '' THEN 1 ELSE 0 END) AS careerPages FROM verified_companies").get();
  const schedRow = db.prepare('SELECT last_run_at, next_run_at FROM discovery_schedules WHERE user_id = ?').get(userId);
  const lastHist = db.prepare('SELECT created_at FROM search_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 1').get(userId);
  const limit = Math.max(1, Math.min(100, Number(filters.limit || 20)));
  const total = allMatched.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.max(1, Math.min(totalPages, Number(filters.page || 1)));
  const start = (page - 1) * limit;
  const jobs = allMatched.slice(start, start + limit);
  const scores = allForStats.map((r) => Number(r.match_score || 0)).filter((n) => n > 0);
  const avgMatchScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;

  return {
    jobs,
    total,
    page,
    limit,
    totalPages,
    stats: {
      totalAll: allForStats.length,
      newToday: allForStats.filter((r) => String(r.discovered_at || '').startsWith(today)).length,
      saved: allForStats.filter((r) => r.saved).length,
      applied: allForStats.filter((r) => ['applied', 'under_review', 'shortlisted', 'interview_scheduled', 'interview_completed', 'offer_received'].includes(r.status)).length,
      expired: allForStats.filter((r) => r.is_expired).length,
      withContact: allForStats.filter((r) => Boolean(r.recipient_email)).length,
      highMatch: allForStats.filter((r) => Number(r.match_score || 0) >= 70).length,
      avgMatchScore,
      totalCompanies: Number(compTotals?.total || 0),
      verifiedCompanies: Number(compTotals?.verified || 0),
      verifiedCareerPages: Number(compTotals?.careerPages || 0),
      lastSearchAt: lastHist?.created_at || schedRow?.last_run_at || null,
      nextScheduledAt: schedRow?.next_run_at || null,
    },
  };
}

export function markJobExpiredForUser(id, userId, isExpired = true) {
  const res = getDb()
    .prepare('UPDATE jobs SET is_expired = ?, active_status = ?, updated_at = ? WHERE id = ? AND user_id = ?')
    .run(isExpired ? 1 : 0, isExpired ? 'expired' : 'verified', utcNow(), id, userId);
  if (res.changes === 0) return null;
  return mapJobRow(getDb().prepare('SELECT * FROM jobs WHERE id = ?').get(id));
}

export function hideJobForUser(id, userId, isHidden = true) {
  const res = getDb()
    .prepare('UPDATE jobs SET is_hidden = ?, updated_at = ? WHERE id = ? AND user_id = ?')
    .run(isHidden ? 1 : 0, utcNow(), id, userId);
  if (res.changes === 0) return null;
  return mapJobRow(getDb().prepare('SELECT * FROM jobs WHERE id = ?').get(id));
}

export function reportJobForUser(id, userId, reason = '') {
  const existing = getJobByIdForUser(id, userId);
  if (!existing) return null;
  const now = utcNow();
  getDb()
    .prepare('UPDATE jobs SET reported_reason = ?, reported_at = ?, is_hidden = 1, updated_at = ? WHERE id = ? AND user_id = ?')
    .run(String(reason || 'Incorrect or expired listing').slice(0, 400), now, now, id, userId);
  return getJobByIdForUser(id, userId);
}

export function deleteJobForUser(id, userId) {
  const existing = getJobByIdForUser(id, userId);
  if (!existing) return null;
  const res = getDb().prepare('DELETE FROM jobs WHERE id = ? AND user_id = ?').run(id, userId);
  return res.changes > 0 ? existing : null;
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
