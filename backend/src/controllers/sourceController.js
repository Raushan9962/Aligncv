import { utcNow } from '../config/database.js';
import {
  cancelDiscoveryJob,
  getDiscoveryJobForUser,
  getDiscoveryScheduleForUser,
  getJobPreferencesForUser,
  listDiscoveryJobsForUser,
  listNotificationsForUser,
  listSearchHistoryForUser,
  markNotificationRead,
  upsertDiscoveryScheduleForUser,
  upsertJobPreferencesForUser,
} from '../models/discoveryModel.js';
import { getProfileByUserId, getProfileItemById } from '../models/profileModel.js';
import {
  deleteJobForUser,
  getJobByIdForUser,
  getUserSourceConfig,
  hideJobForUser,
  listAuditEventsByUserId,
  listJobsPaginatedForUser,
  markJobExpiredForUser,
  PORTAL_CAPABILITIES,
  recordAuditEvent,
  reportJobForUser,
  toggleSaveJobForUser,
  updateJobFieldsForUser,
  upsertJobForUser,
  upsertUserSourceConfig,
} from '../models/sourceJobModel.js';
import {
  getCompanyById,
  listVerificationHistoryForCompany,
  listVerifiedCompanies,
} from '../models/verifiedCompanyModel.js';
import { executeCareerAgent } from '../services/agentService.js';
import {
  generateJobCoverLetter,
  runActiveJobVerificationAgent,
  startDiscoveryBackgroundJob,
} from '../services/discoveryService.js';
import { checkUserQuota, recordUserActivity } from '../services/telemetryService.js';

const ALLOWED_JOB_STATUSES = [
  'discovered',
  'matched',
  'queued',
  'saved',
  'applied',
  'under_review',
  'shortlisted',
  'interview_scheduled',
  'interview_completed',
  'offer_received',
  'rejected',
  'withdrawn',
  'skipped',
];

export function getSources(req, res) {
  const config = getUserSourceConfig(req.user.id);
  res.json({ config, portals: PORTAL_CAPABILITIES, capabilities: PORTAL_CAPABILITIES });
}

export function saveSources(req, res) {
  const config = upsertUserSourceConfig(req.user.id, req.body || {});
  recordAuditEvent(req.user.id, {
    eventType: 'sources_updated',
    summary: `Updated job discovery sources (${config.sources.length} enabled)`,
  });
  res.json({ config, portals: PORTAL_CAPABILITIES, capabilities: PORTAL_CAPABILITIES });
}

export function listJobs(req, res) {
  const result = listJobsPaginatedForUser(req.user.id, {
    q: req.query?.q,
    skill: req.query?.skill || req.query?.skills,
    location: req.query?.location,
    source: req.query?.source,
    employmentType: req.query?.employmentType,
    workMode: req.query?.workMode,
    experience: req.query?.experience,
    status: req.query?.status,
    minScore: req.query?.minScore,
    savedOnly: req.query?.savedOnly === '1' || req.query?.savedOnly === 'true',
    hideExpired: req.query?.hideExpired === '1' || req.query?.hideExpired === 'true',
    includeHidden: req.query?.includeHidden === '1' || req.query?.includeHidden === 'true',
    postedWithinDays: req.query?.postedWithinDays,
    page: req.query?.page,
    limit: req.query?.limit,
  });
  res.json(result);
}

export function markJobExpired(req, res) {
  const job = markJobExpiredForUser(req.params.id, req.user.id, req.body?.isExpired ?? true);
  if (!job) {
    res.status(404).json({ detail: 'Job not found' });
    return;
  }
  res.json({ job });
}

export function deleteJob(req, res) {
  const deleted = deleteJobForUser(req.params.id, req.user.id);
  if (!deleted) {
    res.status(404).json({ detail: 'Job not found' });
    return;
  }
  recordAuditEvent(req.user.id, {
    eventType: 'job_deleted',
    entityType: 'job',
    entityId: deleted.id,
    summary: `Deleted ${deleted.title}${deleted.company ? ` at ${deleted.company}` : ''}`,
  });
  res.json({ deleted: true, id: deleted.id });
}

export function toggleSaveJob(req, res) {
  const job = toggleSaveJobForUser(req.params.id, req.user.id, req.body?.saved);
  if (!job) {
    res.status(404).json({ detail: 'Job not found' });
    return;
  }
  recordUserActivity(req.user.id, {
    eventType: 'job_saved',
    feature: 'job_discovery',
    meta: { jobId: job.id, saved: job.saved },
  });
  res.json({ job });
}

export function updateJobStatus(req, res) {
  const status = String(req.body?.status || '').trim().toLowerCase().replace(/\s+/g, '_');
  if (!ALLOWED_JOB_STATUSES.includes(status)) {
    res.status(422).json({ detail: `Invalid job status. Allowed: ${ALLOWED_JOB_STATUSES.join(', ')}` });
    return;
  }
  const patch = { status };
  if (status === 'applied' && !req.body?.keepAppliedAt) patch.appliedAt = utcNow();
  if (status === 'saved') patch.saved = true;
  const job = updateJobFieldsForUser(req.params.id, req.user.id, patch);
  if (!job) {
    res.status(404).json({ detail: 'Job not found' });
    return;
  }
  recordAuditEvent(req.user.id, {
    eventType: 'job_status_updated',
    entityType: 'job',
    entityId: job.id,
    summary: `Marked ${job.title}${job.company ? ` at ${job.company}` : ''} as ${status}`,
  });
  recordUserActivity(req.user.id, {
    eventType: status === 'applied' ? 'application_submitted' : 'application_status_updated',
    feature: 'job_discovery',
    meta: { jobId: job.id, status },
  });
  res.json({ job });
}

export function hideJob(req, res) {
  const hidden = req.body?.hidden !== undefined ? Boolean(req.body.hidden) : true;
  const job = hideJobForUser(req.params.id, req.user.id, hidden);
  if (!job) {
    res.status(404).json({ detail: 'Job not found' });
    return;
  }
  recordAuditEvent(req.user.id, {
    eventType: hidden ? 'job_hidden' : 'job_unhidden',
    entityType: 'job',
    entityId: job.id,
    summary: `${hidden ? 'Hid' : 'Restored'} ${job.title}${job.company ? ` at ${job.company}` : ''}`,
  });
  res.json({ job });
}

export function reportJob(req, res) {
  const reason = String(req.body?.reason || 'Incorrect or expired job listing').trim();
  const job = reportJobForUser(req.params.id, req.user.id, reason);
  if (!job) {
    res.status(404).json({ detail: 'Job not found' });
    return;
  }
  recordAuditEvent(req.user.id, {
    eventType: 'job_reported',
    entityType: 'job',
    entityId: job.id,
    summary: `Reported incorrect job: ${job.title} (${reason})`,
  });
  res.json({ job, reported: true });
}

export async function revalidateJob(req, res, next) {
  try {
    const existing = getJobByIdForUser(req.params.id, req.user.id);
    if (!existing) {
      res.status(404).json({ detail: 'Job not found' });
      return;
    }
    const check = await runActiveJobVerificationAgent(existing, { verifyRemoteHttp: true });
    const updated = updateJobFieldsForUser(existing.id, req.user.id, {
      isExpired: check.status === 'expired',
      activeStatus: check.status,
      lastVerifiedAt: check.checkedAt,
    });
    res.json({ job: updated, verification: check });
  } catch (err) {
    next(err);
  }
}

export function createJobCoverLetter(req, res) {
  const existingJob = getJobByIdForUser(req.params.id, req.user.id);
  if (!existingJob) {
    res.status(404).json({ detail: 'Job not found' });
    return;
  }
  const storedProfile = getProfileByUserId(req.user.id);
  const profile = storedProfile?.profile;
  if (!profile) {
    res.status(422).json({ detail: 'Save your Master Profile first before generating a cover letter.' });
    return;
  }
  const updated = generateJobCoverLetter({
    userId: req.user.id,
    jobId: req.params.id,
    profile,
    recruiterName: String(req.body?.recruiterName || ''),
  });
  res.json({ job: updated, coverLetter: updated.coverLetter });
}

export async function queueDiscoveredJob(req, res, next) {
  try {
    const job = getJobByIdForUser(req.params.id, req.user.id);
    if (!job) {
      res.status(404).json({ detail: 'Discovered job not found' });
      return;
    }
    const storedProfile = getProfileByUserId(req.user.id);
    if (!storedProfile?.profile) {
      res.status(422).json({ detail: 'Save your Master Profile first' });
      return;
    }
    const result = await executeCareerAgent({
      userId: req.user.id,
      profile: storedProfile.profile,
      title: job.title,
      company: job.company,
      location: job.location,
      jdText: job.jdText,
      jobUrl: job.jobUrl,
      platform: job.source,
      companyWebsite: job.companyWebsite,
      recipientEmail: job.recipientEmail,
      recipientPhone: job.recipientPhone,
      recruiterName: job.recruiterName,
      forceCreate: Boolean(req.body?.forceCreate ?? true),
      autoSendOverride: false,
    });
    const updatedJob = upsertJobForUser(req.user.id, {
      ...job,
      status: 'queued',
      outreachId: result.outreachItem?.id || job.outreachId || '',
      resumeId: result.record?.id || job.resumeId || '',
      recipientEmail: result.emailDraft?.to || job.recipientEmail || '',
      recipientPhone: result.emailDraft?.phone || job.recipientPhone || '',
      recruiterName: result.emailDraft?.recruiterName || job.recruiterName || '',
      companyWebsite: result.emailDraft?.companyWebsite || job.companyWebsite || '',
      careersUrl: result.outreachItem?.careersUrl || job.careersUrl || '',
      contactFormUrl: result.outreachItem?.contactFormUrl || job.contactFormUrl || '',
      contactType: result.outreachItem?.contactType || job.contactType || 'none',
      contactSourceUrl: result.outreachItem?.contactSourceUrl || job.contactSourceUrl || '',
      discoveryStatus: result.outreachItem?.discoveryStatus || job.discoveryStatus || 'no_public_contact_found',
      relevanceScore: result.outreachItem?.relevanceScore ?? job.relevanceScore ?? 0,
    });
    res.json({ ...result, job: updatedJob });
  } catch (err) {
    next(err);
  }
}

export function startBackgroundDiscovery(req, res, next) {
  try {
    const profileId = String(req.body?.profileId || '').trim();
    const chosenProfile = profileId ? getProfileItemById(req.user.id, profileId) : null;
    const storedProfile = chosenProfile?.profile ? chosenProfile : getProfileByUserId(req.user.id);
    const profile =
      req.body?.profile && typeof req.body.profile === 'object' && !Array.isArray(req.body.profile)
        ? req.body.profile
        : storedProfile?.profile;
    if (!profile || typeof profile !== 'object') {
      res.status(422).json({ detail: 'Save your Master Profile first before discovering matching jobs.' });
      return;
    }
    const quota = checkUserQuota(req.user.id, 'daily_jobs');
    if (!quota.allowed) {
      res.status(429).json({
        detail: `Daily job discovery limit reached (${quota.used}/${quota.limit} on ${quota.planName} plan).`,
      });
      return;
    }
    const job = startDiscoveryBackgroundJob({
      userId: req.user.id,
      profile,
      profileId: profileId || chosenProfile?.id || '',
      query: String(req.body?.query || '').slice(0, 200),
      filters: req.body?.filters && typeof req.body.filters === 'object' ? req.body.filters : {},
      maxJobs: Number(req.body?.maxJobs || 6),
      queueToOutreach: req.body?.queueToOutreach !== undefined ? Boolean(req.body.queueToOutreach) : true,
      companyUrls: Array.isArray(req.body?.companyUrls) ? req.body.companyUrls.slice(0, 6) : [],
      includeWebDiscovery: req.body?.includeWebDiscovery !== undefined ? Boolean(req.body.includeWebDiscovery) : true,
      careerPagesOnly: req.body?.careerPagesOnly !== undefined ? Boolean(req.body.careerPagesOnly) : true,
    });
    res.status(202).json({ job });
  } catch (err) {
    if (err?.status === 429) {
      res.status(429).json({ detail: err.message });
      return;
    }
    next(err);
  }
}

export function cancelBackgroundDiscovery(req, res) {
  const job = cancelDiscoveryJob(req.params.jobId, req.user.id);
  if (!job) {
    res.status(404).json({ detail: 'Discovery job not found' });
    return;
  }
  recordAuditEvent(req.user.id, {
    eventType: 'job_discovery_cancelled',
    entityType: 'discovery_job',
    entityId: job.id,
    summary: `Cancelled discovery job ${job.id}`,
  });
  res.json({ job });
}

export function getJobPreferences(req, res) {
  res.json({ preferences: getJobPreferencesForUser(req.user.id) });
}

export function saveJobPreferences(req, res) {
  const preferences = upsertJobPreferencesForUser(req.user.id, req.body || {});
  recordAuditEvent(req.user.id, {
    eventType: 'job_preferences_updated',
    summary: `Saved discovery preferences (${preferences.designations.length} designations, ${preferences.locations.length} locations)`,
  });
  res.json({ preferences });
}

export function getSearchHistory(req, res) {
  res.json({ history: listSearchHistoryForUser(req.user.id, req.query?.limit || 25) });
}

export function listPublicVerifiedCompanies(req, res) {
  const result = listVerifiedCompanies({
    status: req.query?.status || 'verified',
    location: req.query?.location || '',
    query: req.query?.q || '',
    limit: req.query?.limit || 40,
    offset: req.query?.offset || 0,
  });
  res.json(result);
}

export function getPublicCompanyVerificationHistory(req, res) {
  const company = getCompanyById(req.params.id);
  if (!company) {
    res.status(404).json({ detail: 'Company not found' });
    return;
  }
  res.json({ company, history: listVerificationHistoryForCompany(company.id) });
}

export function getBackgroundDiscoveryStatus(req, res) {
  const job = getDiscoveryJobForUser(req.params.jobId, req.user.id);
  if (!job) {
    res.status(404).json({ detail: 'Discovery job not found' });
    return;
  }
  res.json({ job });
}

export function listBackgroundDiscoveryJobs(req, res) {
  res.json({ jobs: listDiscoveryJobsForUser(req.user.id, 10) });
}

export function getDiscoverySchedule(req, res) {
  res.json({ schedule: getDiscoveryScheduleForUser(req.user.id) });
}

export function saveDiscoverySchedule(req, res) {
  const schedule = upsertDiscoveryScheduleForUser(req.user.id, req.body || {});
  recordAuditEvent(req.user.id, {
    eventType: 'discovery_schedule_updated',
    summary: `Auto-discovery ${schedule.enabled ? 'enabled' : 'disabled'} (${schedule.intervalMinutes}m, min score ${schedule.minMatchScore}%)`,
  });
  res.json({ schedule });
}

export function getNotifications(req, res) {
  res.json(listNotificationsForUser(req.user.id, req.query?.limit || 30));
}

export function readNotification(req, res) {
  const out = markNotificationRead(req.params.id, req.user.id);
  if (!out.ok && req.params.id !== 'all') {
    res.status(404).json({ detail: 'Notification not found' });
    return;
  }
  res.json({ ok: true });
}

export function listAuditEvents(req, res) {
  const events = listAuditEventsByUserId(req.user.id, req.query?.limit || 50);
  res.json({ events });
}
