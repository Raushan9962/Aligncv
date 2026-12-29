import { getProfileByUserId, upsertProfileByUserId } from '../models/profileModel.js';
import { recordUserActivity } from '../services/telemetryService.js';

export function getProfile(req, res) {
  const stored = getProfileByUserId(req.user.id);
  if (!stored) {
    res.json({ initialized: false, profile: null, profileIsDemo: false });
    return;
  }
  res.json({ initialized: true, ...stored });
}

export function saveProfile(req, res) {
  const profile = req.body?.profile;
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    res.status(422).json({ detail: 'profile must be a JSON object' });
    return;
  }
  const existing = getProfileByUserId(req.user.id);
  const saved = upsertProfileByUserId(req.user.id, profile, Boolean(req.body?.profileIsDemo));
  recordUserActivity(req.user.id, {
    eventType: existing ? 'profile_updated' : 'profile_created',
    feature: 'master_profile',
    meta: { role: profile?.personal?.role || '' },
  });
  res.json(saved);
}
