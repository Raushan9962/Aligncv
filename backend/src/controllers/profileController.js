import {
  activateUserProfile,
  createUserProfile,
  deleteUserProfileById,
  getProfileByUserId,
  getProfileItemById,
  listProfilesForUser,
  updateUserProfileById,
  upsertProfileByUserId,
} from '../models/profileModel.js';
import { recordUserActivity } from '../services/telemetryService.js';

export function getProfile(req, res) {
  const stored = getProfileByUserId(req.user.id);
  if (!stored) {
    res.json({ initialized: false, profile: null, profileIsDemo: false, profiles: [] });
    return;
  }
  const profiles = listProfilesForUser(req.user.id);
  const activeProfile = profiles.find((p) => p.isActive) || profiles[0] || null;
  res.json({ initialized: true, ...stored, activeProfileId: activeProfile?.id || '', profiles });
}

export function saveProfile(req, res) {
  const profile = req.body?.profile;
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    res.status(422).json({ detail: 'profile must be a JSON object' });
    return;
  }
  const existing = getProfileByUserId(req.user.id);
  const saved = upsertProfileByUserId(req.user.id, profile, Boolean(req.body?.profileIsDemo));
  const profiles = listProfilesForUser(req.user.id);
  recordUserActivity(req.user.id, {
    eventType: existing ? 'profile_updated' : 'profile_created',
    feature: 'master_profile',
    meta: { role: profile?.personal?.role || '' },
  });
  res.json({ ...saved, profiles });
}

export function listMultiProfiles(req, res) {
  const profiles = listProfilesForUser(req.user.id);
  const active = profiles.find((p) => p.isActive) || profiles[0] || null;
  res.json({ profiles, activeProfileId: active?.id || '' });
}

export function getSingleProfile(req, res) {
  const item = getProfileItemById(req.user.id, req.params.id);
  if (!item) {
    res.status(404).json({ detail: 'Profile not found' });
    return;
  }
  res.json({ profileItem: item });
}

export function createMultiProfile(req, res) {
  const profile = req.body?.profile;
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    res.status(422).json({ detail: 'profile must be a JSON object' });
    return;
  }
  const created = createUserProfile(req.user.id, {
    profileName: req.body?.profileName,
    preferredCountry: req.body?.preferredCountry,
    profile,
    isActive: Boolean(req.body?.isActive),
    profileIsDemo: Boolean(req.body?.profileIsDemo),
  });
  recordUserActivity(req.user.id, {
    eventType: 'profile_created',
    feature: 'master_profile',
    meta: { profileId: created.id, profileName: created.profileName },
  });
  res.status(201).json({ profileItem: created, profiles: listProfilesForUser(req.user.id) });
}

export function updateMultiProfile(req, res) {
  const updated = updateUserProfileById(req.user.id, req.params.id, {
    profileName: req.body?.profileName,
    preferredCountry: req.body?.preferredCountry,
    profile: req.body?.profile,
    isActive: req.body?.isActive,
  });
  if (!updated) {
    res.status(404).json({ detail: 'Profile not found' });
    return;
  }
  recordUserActivity(req.user.id, {
    eventType: 'profile_updated',
    feature: 'master_profile',
    meta: { profileId: updated.id, profileName: updated.profileName },
  });
  res.json({ profileItem: updated, profiles: listProfilesForUser(req.user.id) });
}

export function setActiveMultiProfile(req, res) {
  const activated = activateUserProfile(req.user.id, req.params.id);
  if (!activated) {
    res.status(404).json({ detail: 'Profile not found' });
    return;
  }
  res.json({ profileItem: activated, profiles: listProfilesForUser(req.user.id) });
}

export function deleteMultiProfile(req, res) {
  const target = getProfileItemById(req.user.id, req.params.id);
  if (!target) {
    res.status(404).json({ detail: 'Profile not found' });
    return;
  }
  const all = listProfilesForUser(req.user.id);
  if (all.length <= 1) {
    res.status(400).json({ detail: 'At least one profile must remain' });
    return;
  }
  const removed = deleteUserProfileById(req.user.id, req.params.id);
  if (!removed) {
    res.status(404).json({ detail: 'Profile not found' });
    return;
  }
  res.json({ deleted: true, profiles: listProfilesForUser(req.user.id) });
}

