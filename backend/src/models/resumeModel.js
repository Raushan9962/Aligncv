import { getDb, utcNow } from '../config/database.js';

export function listResumesByUserId(userId) {
  const rows = getDb()
    .prepare('SELECT value_json FROM resumes WHERE user_id = ? ORDER BY updated_at DESC')
    .all(userId);
  return rows.map((row) => JSON.parse(row.value_json));
}

export function findResumeOwner(id) {
  return getDb().prepare('SELECT user_id FROM resumes WHERE id = ?').get(id);
}

export function findResumeByIdForUser(id, userId) {
  const row = getDb()
    .prepare('SELECT value_json FROM resumes WHERE id = ? AND user_id = ?')
    .get(id, userId);
  return row ? JSON.parse(row.value_json) : null;
}

export function upsertResumeForUser(userId, record) {
  const now = utcNow();
  getDb()
    .prepare(
      `INSERT INTO resumes(id, user_id, value_json, created_at, updated_at) VALUES(?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         user_id = excluded.user_id,
         value_json = excluded.value_json,
         updated_at = excluded.updated_at`,
    )
    .run(record.id, userId, JSON.stringify(record), record.createdAt, now);
  return record;
}

export function updateResumeStatusForUser(id, userId, status) {
  const record = findResumeByIdForUser(id, userId);
  if (!record) return null;
  record.applicationStatus = status;
  record.appliedAt = status === 'Applied' ? utcNow() : null;
  getDb()
    .prepare('UPDATE resumes SET value_json = ?, updated_at = ? WHERE id = ? AND user_id = ?')
    .run(JSON.stringify(record), utcNow(), id, userId);
  return record;
}

export function deleteResumeForUser(id, userId) {
  const result = getDb()
    .prepare('DELETE FROM resumes WHERE id = ? AND user_id = ?')
    .run(id, userId);
  return result.changes > 0;
}
