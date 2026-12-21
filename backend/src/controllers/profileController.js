import { getProfileByUserId, upsertProfileByUserId } from '../models/profileModel.js';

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
  const saved = upsertProfileByUserId(req.user.id, profile, Boolean(req.body?.profileIsDemo));
  res.json(saved);
}
