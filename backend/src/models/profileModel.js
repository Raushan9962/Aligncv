import crypto from 'node:crypto';
import { getDb, utcNow } from '../config/database.js';

export function getProfileByUserId(userId) {
  const row = getDb()
    .prepare('SELECT value_json, profile_is_demo FROM profiles WHERE user_id = ?')
    .get(userId);
  if (!row) return null;
  return {
    profile: JSON.parse(row.value_json),
    profileIsDemo: Boolean(row.profile_is_demo),
  };
}

export function upsertProfileByUserId(userId, profile, profileIsDemo = false) {
  const savedAt = utcNow();
  getDb()
    .prepare(
      `INSERT INTO profiles(user_id, value_json, profile_is_demo, updated_at) VALUES(?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         value_json = excluded.value_json,
         profile_is_demo = excluded.profile_is_demo,
         updated_at = excluded.updated_at`,
    )
    .run(userId, JSON.stringify(profile), profileIsDemo ? 1 : 0, savedAt);
  // Sync into active user_profiles row if multi-profiles exist (or bootstrap primary profile)
  const db = getDb();
  const active = db
    .prepare('SELECT id FROM user_profiles WHERE user_id = ? AND is_active = 1 LIMIT 1')
    .get(userId);
  const preferredCountry = String(profile?.preferences?.preferredCountry || profile?.personal?.country || '').trim();
  const inferredName = String(profile?.profileName || profile?.personal?.role || 'Primary Profile').trim().slice(0, 100);
  if (active) {
    db.prepare(
      'UPDATE user_profiles SET value_json = ?, preferred_country = COALESCE(NULLIF(?, \'\'), preferred_country), profile_is_demo = ?, updated_at = ? WHERE id = ? AND user_id = ?',
    ).run(JSON.stringify(profile), preferredCountry, profileIsDemo ? 1 : 0, savedAt, active.id, userId);
  } else {
    const any = db.prepare('SELECT id FROM user_profiles WHERE user_id = ? LIMIT 1').get(userId);
    if (!any) {
      db.prepare(
        `INSERT INTO user_profiles(id, user_id, profile_name, preferred_country, is_active, value_json, profile_is_demo, created_at, updated_at)
         VALUES(?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      ).run(crypto.randomUUID(), userId, inferredName, preferredCountry, JSON.stringify(profile), profileIsDemo ? 1 : 0, savedAt, savedAt);
    }
  }
  return { initialized: true, profile, profileIsDemo: Boolean(profileIsDemo), savedAt };
}

function mapMultiProfileRow(row) {
  if (!row) return null;
  const profile = JSON.parse(row.value_json || '{}');
  return {
    id: row.id,
    userId: row.user_id,
    profileName: row.profile_name,
    preferredCountry: row.preferred_country || profile?.preferences?.preferredCountry || '',
    isActive: Boolean(row.is_active),
    profile,
    profileIsDemo: Boolean(row.profile_is_demo),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listProfilesForUser(userId) {
  const db = getDb();
  let rows = db
    .prepare('SELECT * FROM user_profiles WHERE user_id = ? ORDER BY is_active DESC, updated_at DESC')
    .all(userId);
  if (!rows.length) {
    const legacy = getProfileByUserId(userId);
    if (legacy?.profile) {
      const now = utcNow();
      const id = crypto.randomUUID();
      const name = String(legacy.profile?.personal?.role || 'Primary Profile').trim().slice(0, 100);
      const country = String(legacy.profile?.preferences?.preferredCountry || '').trim();
      db.prepare(
        `INSERT INTO user_profiles(id, user_id, profile_name, preferred_country, is_active, value_json, profile_is_demo, created_at, updated_at)
         VALUES(?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      ).run(id, userId, name, country, JSON.stringify(legacy.profile), legacy.profileIsDemo ? 1 : 0, now, now);
      rows = db.prepare('SELECT * FROM user_profiles WHERE user_id = ? ORDER BY is_active DESC, updated_at DESC').all(userId);
    }
  }
  return rows.map(mapMultiProfileRow);
}

export function getProfileItemById(userId, profileId) {
  const row = getDb()
    .prepare('SELECT * FROM user_profiles WHERE id = ? AND user_id = ?')
    .get(profileId, userId);
  return mapMultiProfileRow(row);
}

export function createUserProfile(userId, { profileName, preferredCountry = '', profile = {}, isActive = false, profileIsDemo = false }) {
  const db = getDb();
  const existingCount = Number(db.prepare('SELECT COUNT(*) AS cnt FROM user_profiles WHERE user_id = ?').get(userId)?.cnt || 0);
  const activeFlag = isActive || existingCount === 0;
  const now = utcNow();
  const id = crypto.randomUUID();
  const cleanName = String(profileName || profile?.personal?.role || 'Developer Profile').trim().slice(0, 100);
  const cleanCountry = String(preferredCountry || profile?.preferences?.preferredCountry || '').trim().slice(0, 80);
  if (activeFlag) {
    db.prepare('UPDATE user_profiles SET is_active = 0 WHERE user_id = ?').run(userId);
  }
  db.prepare(
    `INSERT INTO user_profiles(id, user_id, profile_name, preferred_country, is_active, value_json, profile_is_demo, created_at, updated_at)
     VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, userId, cleanName, cleanCountry, activeFlag ? 1 : 0, JSON.stringify(profile), profileIsDemo ? 1 : 0, now, now);
  if (activeFlag) {
    db.prepare(
      `INSERT INTO profiles(user_id, value_json, profile_is_demo, updated_at) VALUES(?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET value_json = excluded.value_json, profile_is_demo = excluded.profile_is_demo, updated_at = excluded.updated_at`,
    ).run(userId, JSON.stringify(profile), profileIsDemo ? 1 : 0, now);
  }
  return getProfileItemById(userId, id);
}

export function updateUserProfileById(userId, profileId, { profileName, preferredCountry, profile, isActive }) {
  const existing = getProfileItemById(userId, profileId);
  if (!existing) return null;
  const db = getDb();
  const now = utcNow();
  const nextName = profileName !== undefined ? String(profileName).trim().slice(0, 100) || existing.profileName : existing.profileName;
  const nextCountry = preferredCountry !== undefined ? String(preferredCountry).trim().slice(0, 80) : existing.preferredCountry;
  const nextProfile = profile && typeof profile === 'object' ? profile : existing.profile;
  const nextActive = isActive !== undefined ? Boolean(isActive) : existing.isActive;
  if (nextActive) {
    db.prepare('UPDATE user_profiles SET is_active = 0 WHERE user_id = ?').run(userId);
  }
  db.prepare(
    `UPDATE user_profiles SET profile_name = ?, preferred_country = ?, value_json = ?, is_active = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`,
  ).run(nextName, nextCountry, JSON.stringify(nextProfile), nextActive ? 1 : 0, now, profileId, userId);
  if (nextActive) {
    db.prepare(
      `INSERT INTO profiles(user_id, value_json, profile_is_demo, updated_at) VALUES(?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET value_json = excluded.value_json, profile_is_demo = excluded.profile_is_demo, updated_at = excluded.updated_at`,
    ).run(userId, JSON.stringify(nextProfile), existing.profileIsDemo ? 1 : 0, now);
  }
  return getProfileItemById(userId, profileId);
}

export function activateUserProfile(userId, profileId) {
  const item = getProfileItemById(userId, profileId);
  if (!item) return null;
  const db = getDb();
  const now = utcNow();
  db.prepare('UPDATE user_profiles SET is_active = 0 WHERE user_id = ?').run(userId);
  db.prepare('UPDATE user_profiles SET is_active = 1, updated_at = ? WHERE id = ? AND user_id = ?').run(now, profileId, userId);
  db.prepare(
    `INSERT INTO profiles(user_id, value_json, profile_is_demo, updated_at) VALUES(?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET value_json = excluded.value_json, profile_is_demo = excluded.profile_is_demo, updated_at = excluded.updated_at`,
  ).run(userId, JSON.stringify(item.profile), item.profileIsDemo ? 1 : 0, now);
  return getProfileItemById(userId, profileId);
}

export function deleteUserProfileById(userId, profileId) {
  const db = getDb();
  const target = getProfileItemById(userId, profileId);
  if (!target) return false;
  const info = db.prepare('DELETE FROM user_profiles WHERE id = ? AND user_id = ?').run(profileId, userId);
  if (info.changes > 0 && target.isActive) {
    const next = db.prepare('SELECT id FROM user_profiles WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1').get(userId);
    if (next) {
      activateUserProfile(userId, next.id);
    }
  }
  return info.changes > 0;
}

