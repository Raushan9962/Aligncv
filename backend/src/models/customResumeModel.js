import crypto from 'node:crypto';
import { getDb, utcNow } from '../config/database.js';

function mapCustomResumeMeta(row) {
  if (!row) return null;
  return {
    id: row.id,
    label: row.label,
    fileName: row.file_name,
    mimeType: row.mime_type,
    fileSize: row.file_size,
    format: row.format,
    isDefault: Boolean(row.is_default),
    hasExtractedText: Boolean(row.extracted_text && row.extracted_text.trim()),
    createdAt: row.created_at,
  };
}

export function listCustomResumesByUserId(userId) {
  const rows = getDb()
    .prepare(
      `SELECT id, label, file_name, mime_type, file_size, format, extracted_text, is_default, created_at
       FROM custom_resumes
       WHERE user_id = ?
       ORDER BY is_default DESC, created_at DESC`,
    )
    .all(userId);
  return rows.map(mapCustomResumeMeta);
}

export function findCustomResumeByIdForUser(id, userId) {
  if (!id) return null;
  const row = getDb()
    .prepare('SELECT * FROM custom_resumes WHERE id = ? AND user_id = ?')
    .get(id, userId);
  if (!row) return null;
  return {
    ...mapCustomResumeMeta(row),
    extractedText: row.extracted_text || '',
    contentBuffer: Buffer.from(row.content_blob),
  };
}

export function findDefaultCustomResumeForUser(userId) {
  const row = getDb()
    .prepare(
      `SELECT * FROM custom_resumes
       WHERE user_id = ?
       ORDER BY is_default DESC, created_at DESC
       LIMIT 1`,
    )
    .get(userId);
  if (!row) return null;
  return {
    ...mapCustomResumeMeta(row),
    extractedText: row.extracted_text || '',
    contentBuffer: Buffer.from(row.content_blob),
  };
}

export function insertCustomResume(
  userId,
  { label, fileName, mimeType, fileSize, format, contentBuffer, extractedText = '', makeDefault = true },
) {
  const db = getDb();
  const id = crypto.randomUUID();
  const createdAt = utcNow();
  const existingCount = db.prepare('SELECT COUNT(*) AS cnt FROM custom_resumes WHERE user_id = ?').get(userId)?.cnt || 0;
  const shouldBeDefault = makeDefault || existingCount === 0 ? 1 : 0;

  db.exec('BEGIN');
  try {
    if (shouldBeDefault) {
      db.prepare('UPDATE custom_resumes SET is_default = 0 WHERE user_id = ?').run(userId);
    }
    db.prepare(
      `INSERT INTO custom_resumes(
        id, user_id, label, file_name, mime_type, file_size, format, content_blob, extracted_text, is_default, created_at
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      userId,
      String(label || fileName || 'My Uploaded Resume').slice(0, 120),
      String(fileName || 'resume.pdf').slice(0, 200),
      String(mimeType || 'application/pdf').slice(0, 120),
      Number(fileSize || contentBuffer.length),
      String(format || 'pdf'),
      contentBuffer,
      String(extractedText || '').slice(0, 100000),
      shouldBeDefault,
      createdAt,
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return findCustomResumeByIdForUser(id, userId);
}

export function setDefaultCustomResume(id, userId) {
  const db = getDb();
  const exists = db.prepare('SELECT id FROM custom_resumes WHERE id = ? AND user_id = ?').get(id, userId);
  if (!exists) return null;
  db.exec('BEGIN');
  try {
    db.prepare('UPDATE custom_resumes SET is_default = 0 WHERE user_id = ?').run(userId);
    db.prepare('UPDATE custom_resumes SET is_default = 1 WHERE id = ? AND user_id = ?').run(id, userId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return findCustomResumeByIdForUser(id, userId);
}

export function deleteCustomResume(id, userId) {
  const res = getDb().prepare('DELETE FROM custom_resumes WHERE id = ? AND user_id = ?').run(id, userId);
  return res.changes > 0;
}
