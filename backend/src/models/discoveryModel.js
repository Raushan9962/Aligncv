import crypto from 'node:crypto';
import { getDb, utcNow } from '../config/database.js';

export function createNotification(userId, { kind = 'discovery', title, message = '', linkUrl = '', meta = {} }) {
  const id = crypto.randomUUID();
  const createdAt = utcNow();
  getDb()
    .prepare(
      `INSERT INTO notifications(id, user_id, kind, title, message, link_url, meta_json, is_read, created_at)
       VALUES(?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    )
    .run(id, userId, String(kind), String(title || ''), String(message || ''), String(linkUrl || ''), JSON.stringify(meta || {}), createdAt);
  return { id, kind, title, message, linkUrl, meta, isRead: false, createdAt };
}

export function createNotificationIfNotDuplicate(userId, { dedupeKey = '', kind = 'discovery', title, message = '', linkUrl = '', meta = {} }) {
  const key = String(dedupeKey || linkUrl || title || '').trim();
  if (key) {
    const recent = getDb()
      .prepare('SELECT id, link_url, meta_json FROM notifications WHERE user_id = ? AND kind = ? ORDER BY created_at DESC LIMIT 80')
      .all(userId, String(kind));
    for (const r of recent) {
      const m = JSON.parse(r.meta_json || '{}');
      if ((m.dedupeKey && m.dedupeKey === key) || (linkUrl && r.link_url === linkUrl)) {
        return { duplicate: true, id: r.id };
      }
    }
  }
  return createNotification(userId, {
    kind,
    title,
    message,
    linkUrl,
    meta: { ...(meta || {}), ...(key ? { dedupeKey: key } : {}) },
  });
}

export function listNotificationsForUser(userId, limit = 30) {
  const rows = getDb()
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(userId, Math.max(1, Math.min(100, Number(limit) || 30)));
  const unreadCount = rows.filter((r) => !r.is_read).length;
  return {
    unreadCount,
    notifications: rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      message: r.message,
      linkUrl: r.link_url,
      meta: JSON.parse(r.meta_json || '{}'),
      isRead: Boolean(r.is_read),
      createdAt: r.created_at,
    })),
  };
}

export function markNotificationRead(id, userId) {
  if (id === 'all') {
    getDb().prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(userId);
    return { ok: true };
  }
  const res = getDb().prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(id, userId);
  return { ok: res.changes > 0 };
}

export function getDiscoveryScheduleForUser(userId) {
  const row = getDb().prepare('SELECT * FROM discovery_schedules WHERE user_id = ?').get(userId);
  const today = utcNow().slice(0, 10);
  if (!row) {
    return {
      userId,
      enabled: false,
      paused: false,
      profileId: '',
      designations: [],
      locations: [],
      notifyInApp: true,
      notifyEmail: false,
      runHistory: [],
      intervalMinutes: 60,
      minMatchScore: 40,
      preferredQuery: '',
      workMode: '',
      location: '',
      lastRunAt: null,
      nextRunAt: null,
      lastStatus: 'idle',
      lastFoundCount: 0,
      dailyRunsCount: 0,
      dailyRunsDate: today,
      updatedAt: null,
    };
  }
  return {
    userId: row.user_id,
    enabled: Boolean(row.enabled),
    paused: Boolean(row.paused),
    profileId: row.profile_id || '',
    designations: JSON.parse(row.designations_json || '[]'),
    locations: JSON.parse(row.locations_json || '[]'),
    notifyInApp: row.notify_in_app !== undefined ? Boolean(row.notify_in_app) : true,
    notifyEmail: Boolean(row.notify_email),
    runHistory: JSON.parse(row.run_history_json || '[]'),
    intervalMinutes: row.interval_minutes,
    minMatchScore: row.min_match_score,
    preferredQuery: row.preferred_query,
    workMode: row.work_mode,
    location: row.location,
    lastRunAt: row.last_run_at,
    nextRunAt: row.next_run_at,
    lastStatus: row.last_status,
    lastFoundCount: row.last_found_count,
    dailyRunsCount: row.daily_runs_date === today ? row.daily_runs_count : 0,
    dailyRunsDate: today,
    updatedAt: row.updated_at,
  };
}

export function upsertDiscoveryScheduleForUser(userId, patch = {}) {
  const cur = getDiscoveryScheduleForUser(userId);
  const enabled = patch.enabled !== undefined ? Boolean(patch.enabled) : cur.enabled;
  const paused = patch.paused !== undefined ? Boolean(patch.paused) : cur.paused;
  const intervalMinutes = Math.max(15, Math.min(10080, Number(patch.intervalMinutes ?? cur.intervalMinutes) || 60));
  const minMatchScore = Math.max(0, Math.min(95, Number(patch.minMatchScore ?? cur.minMatchScore) || 40));
  const preferredQuery = patch.preferredQuery !== undefined ? String(patch.preferredQuery || '').slice(0, 200) : cur.preferredQuery;
  const workMode = patch.workMode !== undefined ? String(patch.workMode || '').slice(0, 40) : cur.workMode;
  const location = patch.location !== undefined ? String(patch.location || '').slice(0, 120) : cur.location;
  const profileId = patch.profileId !== undefined ? String(patch.profileId || '').slice(0, 80) : cur.profileId;
  const designations = Array.isArray(patch.designations) ? patch.designations.slice(0, 15) : cur.designations;
  const locations = Array.isArray(patch.locations) ? patch.locations.slice(0, 15) : cur.locations;
  const notifyInApp = patch.notifyInApp !== undefined ? Boolean(patch.notifyInApp) : cur.notifyInApp;
  const notifyEmail = patch.notifyEmail !== undefined ? Boolean(patch.notifyEmail) : cur.notifyEmail;
  const now = utcNow();
  const nextRunAt = enabled && !paused
    ? patch.nextRunAt || new Date(Date.now() + intervalMinutes * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00')
    : null;

  getDb()
    .prepare(
      `INSERT INTO discovery_schedules(
        user_id, enabled, paused, profile_id, designations_json, locations_json,
        notify_in_app, notify_email, run_history_json,
        interval_minutes, min_match_score, preferred_query, work_mode, location,
        last_run_at, next_run_at, last_status, last_found_count, daily_runs_count, daily_runs_date, updated_at
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        enabled = excluded.enabled,
        paused = excluded.paused,
        profile_id = excluded.profile_id,
        designations_json = excluded.designations_json,
        locations_json = excluded.locations_json,
        notify_in_app = excluded.notify_in_app,
        notify_email = excluded.notify_email,
        interval_minutes = excluded.interval_minutes,
        min_match_score = excluded.min_match_score,
        preferred_query = excluded.preferred_query,
        work_mode = excluded.work_mode,
        location = excluded.location,
        next_run_at = excluded.next_run_at,
        updated_at = excluded.updated_at`,
    )
    .run(
      userId,
      enabled ? 1 : 0,
      paused ? 1 : 0,
      profileId,
      JSON.stringify(designations),
      JSON.stringify(locations),
      notifyInApp ? 1 : 0,
      notifyEmail ? 1 : 0,
      JSON.stringify(cur.runHistory || []),
      intervalMinutes,
      minMatchScore,
      preferredQuery,
      workMode,
      location,
      cur.lastRunAt,
      nextRunAt,
      cur.lastStatus,
      cur.lastFoundCount,
      cur.dailyRunsCount,
      cur.dailyRunsDate,
      now,
    );
  return getDiscoveryScheduleForUser(userId);
}

export function listDueDiscoverySchedules(limit = 5) {
  const now = utcNow();
  return getDb()
    .prepare('SELECT user_id FROM discovery_schedules WHERE enabled = 1 AND paused = 0 AND (next_run_at IS NULL OR next_run_at <= ?) LIMIT ?')
    .all(now, limit)
    .map((r) => getDiscoveryScheduleForUser(r.user_id));
}

export function touchScheduleRun(userId, { status = 'completed', foundCount = 0, error = '' } = {}) {
  const cur = getDiscoveryScheduleForUser(userId);
  const now = utcNow();
  const today = now.slice(0, 10);
  const dailyRunsCount = cur.dailyRunsDate === today ? cur.dailyRunsCount + 1 : 1;
  const nextRunAt = cur.enabled && !cur.paused
    ? new Date(Date.now() + cur.intervalMinutes * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00')
    : null;
  const history = [
    { runAt: now, status, foundCount: Number(foundCount || 0), ...(error ? { error: String(error).slice(0, 200) } : {}) },
    ...(Array.isArray(cur.runHistory) ? cur.runHistory : []),
  ].slice(0, 25);
  getDb()
    .prepare(
      `UPDATE discovery_schedules SET
        last_run_at = ?, next_run_at = ?, last_status = ?, last_found_count = ?,
        daily_runs_count = ?, daily_runs_date = ?, run_history_json = ?, updated_at = ?
       WHERE user_id = ?`,
    )
    .run(now, nextRunAt, status, Number(foundCount || 0), dailyRunsCount, today, JSON.stringify(history), now, userId);
}

export function createDiscoveryJob(userId, query = '', { profileId = '', criteria = {} } = {}) {
  const id = crypto.randomUUID();
  const now = utcNow();
  const initialStages = [
    { key: 'profile_analysis', label: 'Profile Analysis Agent', status: 'pending', detail: '' },
    { key: 'company_discovery', label: 'Company Discovery Agent', status: 'pending', detail: '' },
    { key: 'website_verification', label: 'Official Website Verification Agent', status: 'pending', detail: '' },
    { key: 'job_extraction', label: 'Job Extraction Agent', status: 'pending', detail: '' },
    { key: 'eligibility_check', label: 'Job Eligibility Agent', status: 'pending', detail: '' },
    { key: 'ai_matching', label: 'AI Job Matching Agent', status: 'pending', detail: '' },
    { key: 'duplicate_detection', label: 'Duplicate Detection Agent', status: 'pending', detail: '' },
    { key: 'active_verification', label: 'Active Job Verification Agent', status: 'pending', detail: '' },
  ];
  getDb()
    .prepare(
      `INSERT INTO discovery_jobs(
        id, user_id, status, query, profile_id, current_stage, stages_json, criteria_json, cancelled,
        total_sources, processed_sources, found_count, queued_count, skipped_count,
        errors_json, result_json, created_at, updated_at
      ) VALUES(?, ?, 'queued', ?, ?, 'queued', ?, ?, 0, 0, 0, 0, 0, 0, '[]', '{}', ?, ?)`,
    )
    .run(id, userId, String(query || '').slice(0, 200), String(profileId || ''), JSON.stringify(initialStages), JSON.stringify(criteria || {}), now, now);
  return getDiscoveryJobForUser(id, userId);
}

export function updateDiscoveryJob(id, userId, patch = {}) {
  const cur = getDiscoveryJobForUser(id, userId);
  if (!cur) return null;
  const now = utcNow();
  getDb()
    .prepare(
      `UPDATE discovery_jobs SET
        status = ?, current_stage = ?, stages_json = ?, cancelled = ?,
        total_sources = ?, processed_sources = ?, found_count = ?, queued_count = ?, skipped_count = ?,
        errors_json = ?, result_json = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
    )
    .run(
      patch.status ?? cur.status,
      patch.currentStage ?? cur.currentStage ?? 'queued',
      JSON.stringify(patch.stages ?? cur.stages ?? []),
      patch.cancelled !== undefined ? (patch.cancelled ? 1 : 0) : (cur.cancelled ? 1 : 0),
      Number(patch.totalSources ?? cur.totalSources),
      Number(patch.processedSources ?? cur.processedSources),
      Number(patch.foundCount ?? cur.foundCount),
      Number(patch.queuedCount ?? cur.queuedCount),
      Number(patch.skippedCount ?? cur.skippedCount),
      JSON.stringify(patch.errors ?? cur.errors ?? []),
      JSON.stringify(patch.result ?? cur.result ?? {}),
      now,
      id,
      userId,
    );
  return getDiscoveryJobForUser(id, userId);
}

export function cancelDiscoveryJob(id, userId) {
  const cur = getDiscoveryJobForUser(id, userId);
  if (!cur) return null;
  if (['completed', 'failed', 'cancelled'].includes(cur.status)) return cur;
  return updateDiscoveryJob(id, userId, {
    status: 'cancelled',
    cancelled: true,
    currentStage: 'cancelled',
  });
}

export function isDiscoveryJobCancelled(id) {
  if (!id) return false;
  const row = getDb().prepare('SELECT cancelled, status FROM discovery_jobs WHERE id = ?').get(id);
  return Boolean(row?.cancelled) || row?.status === 'cancelled';
}

export function getDiscoveryJobForUser(id, userId) {
  const r = getDb().prepare('SELECT * FROM discovery_jobs WHERE id = ? AND user_id = ?').get(id, userId);
  if (!r) return null;
  return {
    id: r.id,
    status: r.status,
    query: r.query,
    profileId: r.profile_id || '',
    currentStage: r.current_stage || 'queued',
    stages: JSON.parse(r.stages_json || '[]'),
    criteria: JSON.parse(r.criteria_json || '{}'),
    cancelled: Boolean(r.cancelled),
    totalSources: r.total_sources,
    processedSources: r.processed_sources,
    foundCount: r.found_count,
    queuedCount: r.queued_count,
    skippedCount: r.skipped_count,
    errors: JSON.parse(r.errors_json || '[]'),
    result: JSON.parse(r.result_json || '{}'),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function listDiscoveryJobsForUser(userId, limit = 10) {
  return getDb()
    .prepare('SELECT id FROM discovery_jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(userId, limit)
    .map((r) => getDiscoveryJobForUser(r.id, userId));
}

export function getCachedSearch(cacheKey) {
  const row = getDb().prepare('SELECT * FROM search_cache WHERE cache_key = ?').get(cacheKey);
  if (!row) return null;
  if (!row.expires_at || row.expires_at < utcNow()) {
    getDb().prepare('DELETE FROM search_cache WHERE cache_key = ?').run(cacheKey);
    return null;
  }
  return JSON.parse(row.payload_json || '[]');
}

export function setCachedSearch(cacheKey, query, source, payload, ttlMinutes = 30) {
  const now = utcNow();
  const expiresAt = new Date(Date.now() + Math.max(1, ttlMinutes) * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00');
  getDb()
    .prepare(
      `INSERT INTO search_cache(cache_key, query, source, payload_json, expires_at, created_at)
       VALUES(?, ?, ?, ?, ?, ?)
       ON CONFLICT(cache_key) DO UPDATE SET
         payload_json = excluded.payload_json,
         expires_at = excluded.expires_at,
         created_at = excluded.created_at`,
    )
    .run(cacheKey, String(query || ''), String(source || 'web'), JSON.stringify(payload || []), expiresAt, now);
}

export function getJobPreferencesForUser(userId) {
  const row = getDb().prepare('SELECT * FROM job_preferences WHERE user_id = ?').get(userId);
  if (!row) {
    return {
      userId,
      profileId: '',
      designations: [],
      locations: [],
      preferredCountry: '',
      experienceRange: '',
      minExperienceYears: null,
      maxExperienceYears: null,
      jobTypes: ['Full-time'],
      workModes: [],
      minMatchScore: 40,
      salaryMin: '',
      salaryMax: '',
      companySize: '',
      companyStage: '',
      requiredSkills: [],
      excludedCompanies: [],
      maxJobAgeDays: 30,
      maxResults: 15,
      updatedAt: null,
    };
  }
  return {
    userId: row.user_id,
    profileId: row.profile_id || '',
    designations: JSON.parse(row.designations_json || '[]'),
    locations: JSON.parse(row.locations_json || '[]'),
    preferredCountry: row.preferred_country || '',
    experienceRange: row.experience_range || '',
    minExperienceYears: row.min_experience_years,
    maxExperienceYears: row.max_experience_years,
    jobTypes: JSON.parse(row.job_types_json || '["Full-time"]'),
    workModes: JSON.parse(row.work_modes_json || '[]'),
    minMatchScore: Number(row.min_match_score ?? 40),
    salaryMin: row.salary_min || '',
    salaryMax: row.salary_max || '',
    companySize: row.company_size || '',
    companyStage: row.company_stage || '',
    requiredSkills: JSON.parse(row.required_skills_json || '[]'),
    excludedCompanies: JSON.parse(row.excluded_companies_json || '[]'),
    maxJobAgeDays: Number(row.max_job_age_days ?? 30),
    maxResults: Number(row.max_results ?? 15),
    updatedAt: row.updated_at,
  };
}

export function upsertJobPreferencesForUser(userId, patch = {}) {
  const cur = getJobPreferencesForUser(userId);
  const now = utcNow();
  const next = {
    profileId: patch.profileId !== undefined ? String(patch.profileId || '').slice(0, 80) : cur.profileId,
    designations: Array.isArray(patch.designations) ? patch.designations.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 20) : cur.designations,
    locations: Array.isArray(patch.locations) ? patch.locations.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 20) : cur.locations,
    preferredCountry: patch.preferredCountry !== undefined ? String(patch.preferredCountry || '').slice(0, 80) : cur.preferredCountry,
    experienceRange: patch.experienceRange !== undefined ? String(patch.experienceRange || '').slice(0, 40) : cur.experienceRange,
    minExperienceYears: patch.minExperienceYears !== undefined ? (patch.minExperienceYears === '' || patch.minExperienceYears === null ? null : Number(patch.minExperienceYears)) : cur.minExperienceYears,
    maxExperienceYears: patch.maxExperienceYears !== undefined ? (patch.maxExperienceYears === '' || patch.maxExperienceYears === null ? null : Number(patch.maxExperienceYears)) : cur.maxExperienceYears,
    jobTypes: Array.isArray(patch.jobTypes) && patch.jobTypes.length ? patch.jobTypes.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 10) : cur.jobTypes,
    workModes: Array.isArray(patch.workModes) ? patch.workModes.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 10) : cur.workModes,
    minMatchScore: patch.minMatchScore !== undefined ? Math.max(0, Math.min(95, Number(patch.minMatchScore) || 0)) : cur.minMatchScore,
    salaryMin: patch.salaryMin !== undefined ? String(patch.salaryMin || '').slice(0, 40) : cur.salaryMin,
    salaryMax: patch.salaryMax !== undefined ? String(patch.salaryMax || '').slice(0, 40) : cur.salaryMax,
    companySize: patch.companySize !== undefined ? String(patch.companySize || '').slice(0, 40) : cur.companySize,
    companyStage: patch.companyStage !== undefined ? String(patch.companyStage || '').slice(0, 40) : cur.companyStage,
    requiredSkills: Array.isArray(patch.requiredSkills) ? patch.requiredSkills.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 40) : cur.requiredSkills,
    excludedCompanies: Array.isArray(patch.excludedCompanies) ? patch.excludedCompanies.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 40) : cur.excludedCompanies,
    maxJobAgeDays: patch.maxJobAgeDays !== undefined ? Math.max(1, Math.min(180, Number(patch.maxJobAgeDays) || 30)) : cur.maxJobAgeDays,
    maxResults: patch.maxResults !== undefined ? Math.max(3, Math.min(50, Number(patch.maxResults) || 15)) : cur.maxResults,
  };
  getDb()
    .prepare(
      `INSERT INTO job_preferences(
        user_id, profile_id, designations_json, locations_json, preferred_country,
        experience_range, min_experience_years, max_experience_years, job_types_json, work_modes_json,
        min_match_score, salary_min, salary_max, company_size, company_stage,
        required_skills_json, excluded_companies_json, max_job_age_days, max_results, updated_at
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        profile_id = excluded.profile_id,
        designations_json = excluded.designations_json,
        locations_json = excluded.locations_json,
        preferred_country = excluded.preferred_country,
        experience_range = excluded.experience_range,
        min_experience_years = excluded.min_experience_years,
        max_experience_years = excluded.max_experience_years,
        job_types_json = excluded.job_types_json,
        work_modes_json = excluded.work_modes_json,
        min_match_score = excluded.min_match_score,
        salary_min = excluded.salary_min,
        salary_max = excluded.salary_max,
        company_size = excluded.company_size,
        company_stage = excluded.company_stage,
        required_skills_json = excluded.required_skills_json,
        excluded_companies_json = excluded.excluded_companies_json,
        max_job_age_days = excluded.max_job_age_days,
        max_results = excluded.max_results,
        updated_at = excluded.updated_at`,
    )
    .run(
      userId,
      next.profileId,
      JSON.stringify(next.designations),
      JSON.stringify(next.locations),
      next.preferredCountry,
      next.experienceRange,
      next.minExperienceYears,
      next.maxExperienceYears,
      JSON.stringify(next.jobTypes),
      JSON.stringify(next.workModes),
      next.minMatchScore,
      next.salaryMin,
      next.salaryMax,
      next.companySize,
      next.companyStage,
      JSON.stringify(next.requiredSkills),
      JSON.stringify(next.excludedCompanies),
      next.maxJobAgeDays,
      next.maxResults,
      now,
    );
  return getJobPreferencesForUser(userId);
}

export function createSearchHistoryEntry(userId, entry = {}) {
  const id = crypto.randomUUID();
  const createdAt = utcNow();
  getDb()
    .prepare(
      `INSERT INTO search_history(
        id, user_id, profile_id, profile_name, discovery_job_id, query, criteria_json,
        companies_checked, verified_companies_count, jobs_extracted, eligible_count,
        duplicates_skipped, expired_skipped, final_saved_count, status, duration_ms, created_at
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      userId,
      String(entry.profileId || ''),
      String(entry.profileName || ''),
      String(entry.discoveryJobId || ''),
      String(entry.query || '').slice(0, 200),
      JSON.stringify(entry.criteria || {}),
      Number(entry.companiesChecked || 0),
      Number(entry.verifiedCompaniesCount || 0),
      Number(entry.jobsExtracted || 0),
      Number(entry.eligibleCount || 0),
      Number(entry.duplicatesSkipped || 0),
      Number(entry.expiredSkipped || 0),
      Number(entry.finalSavedCount || 0),
      String(entry.status || 'completed').slice(0, 40),
      Number(entry.durationMs || 0),
      createdAt,
    );
  return { id, userId, ...entry, createdAt };
}

export function listSearchHistoryForUser(userId, limit = 25) {
  return getDb()
    .prepare('SELECT * FROM search_history WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(userId, Math.max(1, Math.min(100, Number(limit) || 25)))
    .map((r) => ({
      id: r.id,
      profileId: r.profile_id,
      profileName: r.profile_name,
      discoveryJobId: r.discovery_job_id,
      query: r.query,
      criteria: JSON.parse(r.criteria_json || '{}'),
      companiesChecked: r.companies_checked,
      verifiedCompaniesCount: r.verified_companies_count,
      jobsExtracted: r.jobs_extracted,
      eligibleCount: r.eligible_count,
      duplicatesSkipped: r.duplicates_skipped,
      expiredSkipped: r.expired_skipped,
      finalSavedCount: r.final_saved_count,
      status: r.status,
      durationMs: r.duration_ms,
      createdAt: r.created_at,
    }));
}
