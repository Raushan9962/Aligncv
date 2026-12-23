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
  const intervalMinutes = Math.max(15, Math.min(1440, Number(patch.intervalMinutes ?? cur.intervalMinutes) || 60));
  const minMatchScore = Math.max(0, Math.min(95, Number(patch.minMatchScore ?? cur.minMatchScore) || 40));
  const preferredQuery = patch.preferredQuery !== undefined ? String(patch.preferredQuery || '').slice(0, 200) : cur.preferredQuery;
  const workMode = patch.workMode !== undefined ? String(patch.workMode || '').slice(0, 40) : cur.workMode;
  const location = patch.location !== undefined ? String(patch.location || '').slice(0, 120) : cur.location;
  const now = utcNow();
  const nextRunAt = enabled
    ? patch.nextRunAt || new Date(Date.now() + intervalMinutes * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00')
    : null;

  getDb()
    .prepare(
      `INSERT INTO discovery_schedules(
        user_id, enabled, interval_minutes, min_match_score, preferred_query, work_mode, location,
        last_run_at, next_run_at, last_status, last_found_count, daily_runs_count, daily_runs_date, updated_at
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        enabled = excluded.enabled,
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
    .prepare('SELECT user_id FROM discovery_schedules WHERE enabled = 1 AND (next_run_at IS NULL OR next_run_at <= ?) LIMIT ?')
    .all(now, limit)
    .map((r) => getDiscoveryScheduleForUser(r.user_id));
}

export function touchScheduleRun(userId, { status = 'completed', foundCount = 0 } = {}) {
  const cur = getDiscoveryScheduleForUser(userId);
  const now = utcNow();
  const today = now.slice(0, 10);
  const dailyRunsCount = cur.dailyRunsDate === today ? cur.dailyRunsCount + 1 : 1;
  const nextRunAt = cur.enabled
    ? new Date(Date.now() + cur.intervalMinutes * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00')
    : null;
  getDb()
    .prepare(
      `UPDATE discovery_schedules SET
        last_run_at = ?, next_run_at = ?, last_status = ?, last_found_count = ?,
        daily_runs_count = ?, daily_runs_date = ?, updated_at = ?
       WHERE user_id = ?`,
    )
    .run(now, nextRunAt, status, Number(foundCount || 0), dailyRunsCount, today, now, userId);
}

export function createDiscoveryJob(userId, query = '') {
  const id = crypto.randomUUID();
  const now = utcNow();
  getDb()
    .prepare(
      `INSERT INTO discovery_jobs(
        id, user_id, status, query, total_sources, processed_sources, found_count, queued_count, skipped_count,
        errors_json, result_json, created_at, updated_at
      ) VALUES(?, ?, 'queued', ?, 0, 0, 0, 0, 0, '[]', '{}', ?, ?)`,
    )
    .run(id, userId, String(query || '').slice(0, 200), now, now);
  return getDiscoveryJobForUser(id, userId);
}

export function updateDiscoveryJob(id, userId, patch = {}) {
  const cur = getDiscoveryJobForUser(id, userId);
  if (!cur) return null;
  const now = utcNow();
  getDb()
    .prepare(
      `UPDATE discovery_jobs SET
        status = ?, total_sources = ?, processed_sources = ?, found_count = ?, queued_count = ?, skipped_count = ?,
        errors_json = ?, result_json = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
    )
    .run(
      patch.status ?? cur.status,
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

export function getDiscoveryJobForUser(id, userId) {
  const r = getDb().prepare('SELECT * FROM discovery_jobs WHERE id = ? AND user_id = ?').get(id, userId);
  if (!r) return null;
  return {
    id: r.id,
    status: r.status,
    query: r.query,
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
