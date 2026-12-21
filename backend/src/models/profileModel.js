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
  return { initialized: true, profile, profileIsDemo: Boolean(profileIsDemo), savedAt };
}
