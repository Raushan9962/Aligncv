import { getDb } from '../config/database.js';
import { getProfileByUserId } from '../models/profileModel.js';
import {
  getUserSourceConfig,
  listAuditEventsByUserId,
  listJobsForUser,
  markJobExpiredForUser,
  PORTAL_CAPABILITIES,
  recordAuditEvent,
  upsertJobForUser,
  upsertUserSourceConfig,
} from '../models/sourceJobModel.js';
import { executeCareerAgent } from '../services/agentService.js';

export function getSources(req, res) {
  const config = getUserSourceConfig(req.user.id);
  res.json({ config, capabilities: PORTAL_CAPABILITIES });
}

export function saveSources(req, res) {
  const config = upsertUserSourceConfig(req.user.id, req.body || {});
  recordAuditEvent(req.user.id, {
    eventType: 'sources_updated',
    summary: `Updated job discovery sources (${config.sources.length} enabled)`,
  });
  res.json({ config, capabilities: PORTAL_CAPABILITIES });
}

export function listJobs(req, res) {
  const jobs = listJobsForUser(req.user.id, {
    q: req.query?.q,
    skill: req.query?.skill,
    location: req.query?.location,
    source: req.query?.source,
    employmentType: req.query?.employmentType,
    postedWithinDays: req.query?.postedWithinDays,
    hideExpired: req.query?.hideExpired === 'true',
  });
  res.json({ jobs });
}

export function markJobExpired(req, res) {
  const isExpired = req.body?.isExpired !== undefined ? Boolean(req.body.isExpired) : true;
  const updated = markJobExpiredForUser(req.params.id, req.user.id, isExpired);
  if (!updated) {
    res.status(404).json({ detail: 'Job not found' });
    return;
  }
  res.json({ job: updated });
}

export async function queueDiscoveredJob(req, res, next) {
  try {
    const jobRow = getDb().prepare('SELECT * FROM jobs WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!jobRow) {
      res.status(404).json({ detail: 'Job not found' });
      return;
    }
    const storedProfile = getProfileByUserId(req.user.id);
    if (!storedProfile?.profile) {
      res.status(422).json({ detail: 'Save your Master Profile first.' });
      return;
    }
    const result = await executeCareerAgent({
      userId: req.user.id,
      profile: storedProfile.profile,
      title: jobRow.title,
      company: jobRow.company,
      jdText: jobRow.jd_text,
      jobUrl: jobRow.job_url,
      platform: jobRow.source,
      forceCreate: true,
      autoSendOverride: false,
      skipEnrichment: Boolean(req.body?.skipEnrichment),
    });
    upsertJobForUser(req.user.id, {
      id: jobRow.id,
      source: jobRow.source,
      externalId: jobRow.external_id,
      jobUrl: jobRow.job_url,
      applicationUrl: jobRow.application_url,
      title: jobRow.title,
      company: jobRow.company,
      location: jobRow.location,
      salary: jobRow.salary,
      employmentType: jobRow.employment_type,
      experienceReq: jobRow.experience_req,
      jdText: jobRow.jd_text,
      status: 'queued',
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
}

export function listAuditEvents(req, res) {
  const events = listAuditEventsByUserId(req.user.id, req.query?.limit || 50);
  res.json({ events });
}
