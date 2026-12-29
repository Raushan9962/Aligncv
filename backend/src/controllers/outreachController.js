import crypto from 'node:crypto';
import { utcNow } from '../config/database.js';
import { getAgentSettingsRaw } from '../models/agentModel.js';
import { listContactsByUserId } from '../models/contactModel.js';
import {
  findCustomResumeByIdForUser,
  findDefaultCustomResumeForUser,
  listCustomResumesByUserId,
} from '../models/customResumeModel.js';
import {
  cancelSendBatchForUser,
  createSendBatch,
  deleteOutreachById,
  findLatestSendBatchForUser,
  findOutreachByIdForUser,
  findSendAttemptByIdempotencyKey,
  getOutreachStats,
  hasSentToRecruiter,
  isSendBatchCancelled,
  listOutreachByUserId,
  listSendAttemptsByUser,
  recordSendAttempt,
  updateOutreachById,
  updateSendBatch,
  upsertOutreachItem,
} from '../models/outreachModel.js';
import { recordUserActivity } from '../services/telemetryService.js';
import { getProfileByUserId } from '../models/profileModel.js';
import { findResumeByIdForUser, upsertResumeForUser } from '../models/resumeModel.js';
import { recordAuditEvent } from '../models/sourceJobModel.js';
import { isUserEmailSenderReady, sendPerUserOutreachEmail } from '../services/emailService.js';
import { getGmailIntegrationStatus } from '../services/gmailOAuthService.js';
import {
  enrichCompanyContacts,
  getContactDiscoveryJobStatus,
  isPortalOrAtsHost,
  startContactDiscoveryBatchJob,
} from '../services/enrichmentService.js';
import { createDocx, createPdf } from '../services/fileService.js';
import { buildApplicationEmail } from '../services/tailorService.js';

function getSmtpForUser(userId, overrideSmtp = null) {
  if (overrideSmtp && typeof overrideSmtp === 'object' && overrideSmtp.user && overrideSmtp.pass) {
    return overrideSmtp;
  }
  const settings = getAgentSettingsRaw(userId);
  if (settings.smtpUser && settings.smtpPass) {
    return {
      host: settings.smtpHost,
      port: settings.smtpPort,
      user: settings.smtpUser,
      pass: settings.smtpPass,
    };
  }
  return null;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function sendSingleOutreachRecord({
  userId,
  userEmail,
  item,
  smtpOverride = null,
  isFollowUp = false,
  idempotencyKey = '',
  batchId = '',
}) {
  const email = String(item.recipientEmail || '').trim();
  if (!email) {
    throw new Error('Recipient email is missing for this recruiter.');
  }

  const effectiveKey =
    idempotencyKey ||
    `outreach:${userId}:${item.id}:${isFollowUp ? 'followup' : 'initial'}:${email.toLowerCase()}`;

  const existingAttempt = findSendAttemptByIdempotencyKey(effectiveKey);
  if (existingAttempt && (existingAttempt.status === 'sent' || existingAttempt.status === 'uncertain')) {
    return {
      skippedDuplicate: existingAttempt.status === 'sent',
      idempotentReplay: existingAttempt.status === 'sent',
      uncertainReconciled: existingAttempt.status === 'uncertain',
      item,
      attempt: existingAttempt,
    };
  }

  if (!isFollowUp && hasSentToRecruiter(userId, email, item.jobUrl)) {
    return { skippedDuplicate: true, item };
  }

  const format = ['pdf', 'docx', 'custom'].includes(item.attachmentFormat) ? item.attachmentFormat : 'docx';
  let attachmentBuffer = null;
  let attachmentFilename = `tailored_resume.${format === 'custom' ? 'pdf' : format}`;
  let replyTo = userEmail || '';
  const storedProfile = getProfileByUserId(userId);
  if (storedProfile?.profile?.personal?.email) {
    replyTo = storedProfile.profile.personal.email;
  }

  if (format === 'custom') {
    const custom = item.customResumeId
      ? findCustomResumeByIdForUser(item.customResumeId, userId)
      : findDefaultCustomResumeForUser(userId);
    if (!custom) {
      const err = new Error(
        'No uploaded custom resume found. Upload your PDF/DOCX resume in My Resumes or Outreach Hub first, or switch attachment format to .docx/.pdf.',
      );
      err.status = 422;
      throw err;
    }
    attachmentBuffer = custom.contentBuffer;
    attachmentFilename = custom.fileName || `custom_resume.${custom.format || 'pdf'}`;
  } else if (item.resumeId) {
    const resumeRecord = findResumeByIdForUser(item.resumeId, userId);
    if (resumeRecord) {
      attachmentBuffer = format === 'pdf' ? await createPdf(resumeRecord) : await createDocx(resumeRecord);
      const personal = resumeRecord.profileSnapshot?.personal || {};
      if (personal.email) replyTo = personal.email;
      const slug =
        `${personal.name || 'resume'}_${resumeRecord.title || 'tailored_resume'}`
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '') || 'resume';
      attachmentFilename = `${slug}.${format}`;

      if (!isFollowUp) {
        upsertResumeForUser(userId, {
          ...resumeRecord,
          applicationStatus: 'Applied',
          appliedAt: utcNow(),
        });
      }
    }
  }

  const smtpConfig = getSmtpForUser(userId, smtpOverride);
  try {
    const sendRes = await sendPerUserOutreachEmail({
      userId,
      to: email,
      subject: isFollowUp ? item.followUpSubject : item.emailSubject,
      body: isFollowUp ? item.followUpBody : item.emailBody,
      replyTo,
      attachmentBuffer: isFollowUp ? null : attachmentBuffer,
      attachmentFilename,
      smtpConfig,
    });

    recordSendAttempt(userId, {
      outreachId: item.id,
      batchId,
      idempotencyKey: effectiveKey,
      recipientEmail: email,
      attachmentFormat: format,
      status: 'sent',
      providerMessageId: sendRes.messageId || '',
    });

    const nextStatus = isFollowUp ? 'followed_up' : 'sent';
    const updated = updateOutreachById(item.id, userId, {
      status: nextStatus,
      lastError: '',
      sentAt: isFollowUp ? item.sentAt : utcNow(),
    });
    recordAuditEvent(userId, {
      eventType: isFollowUp ? 'outreach_followup_sent' : 'outreach_email_sent',
      entityType: 'outreach_item',
      entityId: item.id,
      summary: `Dispatched ${isFollowUp ? 'follow-up' : 'interview'} email to ${email} (attachment: ${attachmentFilename})`,
    });
    recordUserActivity(userId, {
      eventType: isFollowUp ? 'followup_sent' : 'email_sent',
      feature: 'outreach_hub',
      meta: { outreachId: item.id, attachmentFormat: format },
    });
    return {
      skippedDuplicate: false,
      item: updated,
      attachedFilename: isFollowUp ? null : attachmentFilename,
      idempotencyKey: effectiveKey,
    };
  } catch (err) {
    const uncertain = Boolean(err?.uncertain);
    recordSendAttempt(userId, {
      outreachId: item.id,
      batchId,
      idempotencyKey: effectiveKey,
      recipientEmail: email,
      attachmentFormat: format,
      status: uncertain ? 'uncertain' : 'failed',
      errorDetail: err?.message || 'Send failed',
    });
    if (uncertain) {
      updateOutreachById(item.id, userId, { status: 'uncertain', lastError: `Uncertain delivery: ${err.message}` });
    }
    recordUserActivity(userId, {
      eventType: 'email_failed',
      feature: 'outreach_hub',
      status: 'failed',
      meta: { outreachId: item.id, error: err?.message || 'Send failed' },
    });
    throw err;
  }
}

export function listOutreach(req, res) {
  const items = listOutreachByUserId(req.user.id);
  const smtp = getSmtpForUser(req.user.id);
  const gmailIntegration = getGmailIntegrationStatus(req.user.id);
  res.json({
    items,
    stats: getOutreachStats(items),
    smtpConfigured: isUserEmailSenderReady(req.user.id, smtp),
    gmailIntegration,
    latestBatch: findLatestSendBatchForUser(req.user.id),
    customResumes: listCustomResumesByUserId(req.user.id),
  });
}

export function createOutreach(req, res) {
  const body = req.body || {};
  const storedProfile = getProfileByUserId(req.user.id);
  const profile = storedProfile?.profile || {};
  const draft = buildApplicationEmail({
    profile,
    title: body.title || '',
    company: body.company || '',
    location: body.location || '',
    jdText: body.jdText || '',
    recipientEmail: body.recipientEmail || '',
    recipientPhone: body.recipientPhone || '',
    recruiterName: body.recruiterName || '',
    contactType: body.contactType || '',
    jobUrl: body.jobUrl || '',
  });

  const item = upsertOutreachItem(req.user.id, {
    resumeId: body.resumeId || null,
    jobUrl: body.jobUrl || '',
    platform: body.platform || 'Manual',
    title: body.title || '',
    company: body.company || '',
    location: body.location || '',
    jdText: body.jdText || '',
    recruiterName: body.recruiterName || draft.recruiterName,
    recruiterDesignation: body.recruiterDesignation || '',
    applicationMethod: body.applicationMethod || (body.recipientEmail ? 'direct_email' : 'portal_apply'),
    recipientEmail: body.recipientEmail || draft.to,
    recipientPhone: body.recipientPhone || draft.phone,
    companyWebsite: body.companyWebsite || draft.companyWebsite,
    careersUrl: body.careersUrl || '',
    contactFormUrl: body.contactFormUrl || '',
    contactType: body.contactType || (body.recipientEmail ? 'job_specific_recruiter' : 'none'),
    discoveryStatus: body.discoveryStatus || (body.recipientEmail ? 'job_specific_contact_found' : body.jobUrl ? 'application_link_only' : 'no_public_contact_found'),
    relevanceScore: Number(body.relevanceScore || (body.recipientEmail ? 90 : 0)),
    contactSourceUrl: body.contactSourceUrl || body.jobUrl || '',
    verificationStatus: body.verificationStatus || (body.recipientEmail ? 'unverified_format_only' : 'not_found'),
    matchScore: Number(body.matchScore || 0),
    atsScore: Number(body.atsScore || 0),
    emailSubject: body.emailSubject || draft.subject,
    emailBody: body.emailBody || draft.body,
    whatsappMessage: body.whatsappMessage || draft.whatsappMessage,
    smsMessage: body.smsMessage || draft.smsMessage,
    followUpSubject: body.followUpSubject || draft.followUpSubject,
    followUpBody: body.followUpBody || draft.followUpBody,
    approved: Boolean(body.approved),
    attachmentFormat: ['pdf', 'docx', 'custom'].includes(body.attachmentFormat) ? body.attachmentFormat : 'docx',
    customResumeId: String(body.customResumeId || ''),
  });
  recordUserActivity(req.user.id, {
    eventType: 'email_generated',
    feature: 'outreach_hub',
    meta: { outreachId: item.id, company: item.company || '' },
  });

  res.json({ item });
}

export function updateOutreach(req, res) {
  const updated = updateOutreachById(req.params.id, req.user.id, req.body || {});
  if (!updated) {
    res.status(404).json({ detail: 'Outreach item not found' });
    return;
  }
  res.json({ item: updated });
}

export function approveOutreachBatch(req, res) {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
  const approved = req.body?.approved !== undefined ? Boolean(req.body.approved) : true;
  if (!ids.length) {
    res.status(422).json({ detail: 'Select at least one outreach item to approve.' });
    return;
  }
  const updated = [];
  for (const id of ids) {
    const cur = findOutreachByIdForUser(id, req.user.id);
    if (!cur) continue;
    const nextStatus = approved && cur.status === 'pending_review' ? 'approved' : !approved && cur.status === 'approved' ? 'pending_review' : cur.status;
    updated.push(updateOutreachById(id, req.user.id, { approved, status: nextStatus }));
  }
  recordAuditEvent(req.user.id, {
    eventType: approved ? 'outreach_batch_approved' : 'outreach_batch_unapproved',
    summary: `${approved ? 'Approved' : 'Unapproved'} ${updated.length} outreach drafts`,
  });
  const items = listOutreachByUserId(req.user.id);
  res.json({ updatedCount: updated.length, items, stats: getOutreachStats(items) });
}

export function deleteOutreach(req, res) {
  const deleted = deleteOutreachById(req.params.id, req.user.id);
  if (!deleted) {
    res.status(404).json({ detail: 'Outreach item not found' });
    return;
  }
  res.json({ deleted: true });
}

export async function sendOutreachItem(req, res, next) {
  try {
    const item = findOutreachByIdForUser(req.params.id, req.user.id);
    if (!item) {
      res.status(404).json({ detail: 'Outreach item not found' });
      return;
    }
    try {
      const result = await sendSingleOutreachRecord({
        userId: req.user.id,
        userEmail: req.user.email,
        item,
        smtpOverride: req.body?.smtp || null,
        isFollowUp: false,
        idempotencyKey: String(req.body?.idempotencyKey || '').slice(0, 120),
      });
      if (result.uncertainReconciled) {
        res.status(409).json({
          detail: `Previous send attempt for ${item.recipientEmail} had an uncertain timeout. Reconcile your Sent mailbox before retrying.`,
          uncertain: true,
          item,
        });
        return;
      }
      if (result.idempotentReplay) {
        res.json({
          sent: false,
          idempotentReplay: true,
          skippedDuplicate: true,
          detail: 'Idempotent replay: already dispatched for this idempotency key.',
          ...result,
        });
        return;
      }
      if (result.skippedDuplicate) {
        res.status(409).json({
          detail: `Duplicate prevented: already sent an application email to ${item.recipientEmail}.`,
          duplicatePrevented: true,
          item,
        });
        return;
      }
      res.json({ sent: true, ...result });
    } catch (sendErr) {
      if (!sendErr?.uncertain) {
        updateOutreachById(item.id, req.user.id, { status: 'failed', lastError: sendErr.message });
      }
      throw sendErr;
    }
  } catch (error) {
    next(error);
  }
}

export async function sendAllOutreach(req, res, next) {
  try {
    const ids = Array.isArray(req.body?.ids) ? new Set(req.body.ids) : null;
    const smtpOverride = req.body?.smtp || null;
    const requireApproved = Boolean(req.body?.requireApproved);
    const delayMs = Math.max(0, Math.min(2000, Number(req.body?.delayMs ?? 120)));
    const batchKeyPrefix = String(req.body?.idempotencyKey || crypto.randomUUID()).slice(0, 60);

    const smtp = getSmtpForUser(req.user.id, smtpOverride);
    if (!isUserEmailSenderReady(req.user.id, smtp)) {
      res.status(400).json({
        detail: 'Connect Gmail or save your Gmail + App Password in AI Agent settings (or enter SMTP below) before sending all emails.',
      });
      return;
    }

    const candidates = listOutreachByUserId(req.user.id).filter((item) => {
      if (ids && !ids.has(item.id)) return false;
      if (requireApproved && !item.approved && item.status !== 'approved') return false;
      return (
        (item.status === 'pending_review' || item.status === 'approved' || item.status === 'failed') &&
        Boolean(String(item.recipientEmail || '').trim())
      );
    });

    if (!candidates.length) {
      res.status(422).json({
        detail: requireApproved
          ? 'No approved pending emails with a valid recipient email address.'
          : 'No pending outreach emails with a valid recipient email address.',
      });
      return;
    }

    const batch = createSendBatch(req.user.id, candidates.length);
    const results = [];
    let sentCount = 0;
    let skippedDuplicates = 0;
    let failedCount = 0;
    let uncertainCount = 0;
    let cancelled = false;

    for (let idx = 0; idx < candidates.length; idx += 1) {
      if (isSendBatchCancelled(batch.id)) {
        cancelled = true;
        break;
      }
      const item = candidates[idx];
      try {
        const outcome = await sendSingleOutreachRecord({
          userId: req.user.id,
          userEmail: req.user.email,
          item,
          smtpOverride,
          isFollowUp: false,
          batchId: batch.id,
          idempotencyKey: `${batchKeyPrefix}:${item.id}`,
        });
        if (outcome.uncertainReconciled) {
          uncertainCount += 1;
          results.push({ id: item.id, email: item.recipientEmail, status: 'uncertain' });
        } else if (outcome.skippedDuplicate) {
          skippedDuplicates += 1;
          results.push({ id: item.id, email: item.recipientEmail, status: 'skipped_duplicate' });
        } else {
          sentCount += 1;
          results.push({
            id: item.id,
            email: item.recipientEmail,
            status: 'sent',
            attachedFilename: outcome.attachedFilename,
          });
        }
      } catch (error) {
        if (error?.uncertain) {
          uncertainCount += 1;
          results.push({ id: item.id, email: item.recipientEmail, status: 'uncertain', error: error.message });
        } else {
          failedCount += 1;
          updateOutreachById(item.id, req.user.id, { status: 'failed', lastError: error.message });
          results.push({ id: item.id, email: item.recipientEmail, status: 'failed', error: error.message });
        }
      }
      updateSendBatch(batch.id, {
        sentCount,
        failedCount,
        uncertainCount,
        skippedCount: skippedDuplicates,
        status: 'running',
      });
      if (delayMs > 0 && idx < candidates.length - 1) {
        await wait(delayMs);
      }
    }

    const updatedBatch = updateSendBatch(batch.id, {
      sentCount,
      failedCount,
      uncertainCount,
      skippedCount: skippedDuplicates,
      cancelled,
      status: cancelled ? 'cancelled' : 'completed',
    });

    recordAuditEvent(req.user.id, {
      eventType: 'outreach_batch_send',
      entityType: 'send_batch',
      entityId: batch.id,
      summary: `Batch ${cancelled ? 'cancelled' : 'completed'}: ${sentCount} sent, ${skippedDuplicates} duplicates skipped, ${failedCount} failed, ${uncertainCount} uncertain`,
    });

    const items = listOutreachByUserId(req.user.id);
    res.json({
      batchId: batch.id,
      batch: updatedBatch,
      cancelled,
      sentCount,
      skippedDuplicates,
      failedCount,
      uncertainCount,
      results,
      items,
      stats: getOutreachStats(items),
    });
  } catch (error) {
    next(error);
  }
}

export function cancelBatch(req, res) {
  const ok = cancelSendBatchForUser(req.params.batchId, req.user.id);
  if (!ok) {
    res.status(404).json({ detail: 'Batch not found' });
    return;
  }
  res.json({ cancelled: true });
}

export function getLatestBatch(req, res) {
  res.json({ batch: findLatestSendBatchForUser(req.user.id) });
}

export function getSendAttempts(req, res) {
  res.json({ attempts: listSendAttemptsByUser(req.user.id, req.query?.limit || 50) });
}

export async function sendFollowUpItem(req, res, next) {
  try {
    const item = findOutreachByIdForUser(req.params.id, req.user.id);
    if (!item) {
      res.status(404).json({ detail: 'Outreach item not found' });
      return;
    }
    if (['responded', 'interview_scheduled', 'rejected', 'offer_received'].includes(item.status)) {
      res.status(409).json({
        detail: 'Follow-up cancelled automatically because this application already received a response or outcome.',
      });
      return;
    }
    const result = await sendSingleOutreachRecord({
      userId: req.user.id,
      userEmail: req.user.email,
      item,
      smtpOverride: req.body?.smtp || null,
      isFollowUp: true,
    });
    res.json({ sent: true, ...result });
  } catch (error) {
    next(error);
  }
}

export function sendAutomatedWhatsapp(req, res) {
  const item = findOutreachByIdForUser(req.params.id, req.user.id);
  if (!item) {
    res.status(404).json({ detail: 'Outreach item not found' });
    return;
  }
  if (!item.whatsappConsent && !req.body?.whatsappConsent) {
    res.status(403).json({
      detail: 'Explicit WhatsApp outreach consent is required before automated dispatch.',
    });
    return;
  }
  if (!process.env.ALIGNCV_WHATSAPP_TOKEN || !process.env.ALIGNCV_WHATSAPP_PHONE_ID) {
    res.status(501).json({
      detail: 'Official WhatsApp Cloud API credentials (ALIGNCV_WHATSAPP_TOKEN / ALIGNCV_WHATSAPP_PHONE_ID) are not configured. Use the user-initiated WhatsApp link instead.',
    });
    return;
  }
  res.status(501).json({ detail: 'Automated WhatsApp Cloud API dispatch is not enabled in this workspace.' });
}

async function runContactDiscoveryForItem(req, res, forceRefresh) {
  const item = findOutreachByIdForUser(req.params.id, req.user.id);
  if (!item) {
    res.status(404).json({ detail: 'Outreach item not found' });
    return;
  }
  const storedProfile = getProfileByUserId(req.user.id);
  const profile = storedProfile?.profile || {};
  const companyWebsite = String(req.body?.companyWebsite || item.companyWebsite || '').trim();
  const discovery = await enrichCompanyContacts({
    userId: req.user.id,
    company: item.company,
    jobTitle: item.title,
    jobLocation: item.location,
    companyWebsite,
    jdText: item.jdText || item.emailBody || '',
    jobUrl: item.jobUrl,
    existingEmail: forceRefresh ? '' : item.recipientEmail,
    existingPhone: forceRefresh ? '' : item.recipientPhone,
    recruiterName: item.recruiterName,
    recruiterDesignation: item.recruiterDesignation,
    forceRefresh,
  });

  const nextEmail = discovery.primaryEmail || (forceRefresh ? '' : item.recipientEmail) || '';
  const nextPhone = discovery.primaryPhone || (forceRefresh ? '' : item.recipientPhone) || '';
  const draft = buildApplicationEmail({
    profile,
    title: item.title,
    company: item.company,
    location: item.location,
    jdText: item.jdText || '',
    recipientEmail: nextEmail,
    recipientPhone: nextPhone,
    recruiterName: discovery.recruiterName || item.recruiterName,
    contactType: discovery.contactType,
    jobUrl: item.jobUrl,
  });

  const updated = updateOutreachById(item.id, req.user.id, {
    recipientEmail: nextEmail,
    recipientPhone: nextPhone,
    recruiterName: discovery.recruiterName || item.recruiterName,
    recruiterDesignation: discovery.recruiterDesignation || item.recruiterDesignation,
    companyWebsite: discovery.companyWebsite || (companyWebsite && !isPortalOrAtsHost(companyWebsite) ? companyWebsite : ''),
    careersUrl: discovery.careersUrl || item.careersUrl,
    contactFormUrl: discovery.contactFormUrl || item.contactFormUrl,
    contactType: discovery.contactType,
    discoveryStatus: discovery.discoveryStatus,
    relevanceScore: discovery.relevanceScore,
    verificationStatus: discovery.verificationStatus,
    contactSourceUrl: discovery.contactSourceUrl,
    contactDiscoveredAt: discovery.contactDiscoveredAt || item.contactDiscoveredAt,
    ...(req.body?.regenerateDraft !== false
      ? {
          emailSubject: draft.subject,
          emailBody: draft.body,
          whatsappMessage: draft.whatsappMessage,
          smsMessage: draft.smsMessage,
        }
      : {}),
  });

  recordAuditEvent(req.user.id, {
    eventType: forceRefresh ? 'contact_refreshed' : 'contact_discovered',
    entityType: 'outreach_item',
    entityId: item.id,
    summary: `${forceRefresh ? 'Refreshed' : 'Searched'} contact for ${item.title} @ ${item.company}: ${discovery.discoveryStatus}${nextEmail ? ` (${nextEmail})` : ''}`,
  });

  res.json({ item: updated, discovery });
}

export async function discoverOutreachContact(req, res, next) {
  try {
    await runContactDiscoveryForItem(req, res, false);
  } catch (error) {
    next(error);
  }
}

export async function refreshOutreachContact(req, res, next) {
  try {
    await runContactDiscoveryForItem(req, res, true);
  } catch (error) {
    next(error);
  }
}

export function regenerateOutreachEmail(req, res) {
  const item = findOutreachByIdForUser(req.params.id, req.user.id);
  if (!item) {
    res.status(404).json({ detail: 'Outreach item not found' });
    return;
  }
  const storedProfile = getProfileByUserId(req.user.id);
  const profile = storedProfile?.profile || {};
  const resumeRecord = item.resumeId ? findResumeByIdForUser(item.resumeId, req.user.id) : null;
  const draft = buildApplicationEmail({
    profile,
    tailored: resumeRecord?.tailored || null,
    analysis: resumeRecord?.analysis || null,
    title: item.title,
    company: item.company,
    location: item.location,
    jdText: item.jdText || '',
    recipientEmail: item.recipientEmail,
    recipientPhone: item.recipientPhone,
    recruiterName: item.recruiterName,
    contactType: item.contactType,
    jobUrl: item.jobUrl,
  });

  const updated = updateOutreachById(item.id, req.user.id, {
    emailSubject: draft.subject,
    emailBody: draft.body,
    whatsappMessage: draft.whatsappMessage,
    smsMessage: draft.smsMessage,
    followUpSubject: draft.followUpSubject,
    followUpBody: draft.followUpBody,
  });
  res.json({ item: updated });
}

export function startBatchContactDiscovery(req, res) {
  const ids = Array.isArray(req.body?.ids) && req.body.ids.length
    ? req.body.ids
    : listOutreachByUserId(req.user.id)
        .filter((i) => !i.recipientEmail || Boolean(req.body?.forceRefresh))
        .slice(0, 25)
        .map((i) => i.id);
  if (!ids.length) {
    res.status(422).json({ detail: 'All outreach items already have contacts. Pass forceRefresh: true to re-verify.' });
    return;
  }
  const job = startContactDiscoveryBatchJob({
    userId: req.user.id,
    outreachIds: ids,
    forceRefresh: Boolean(req.body?.forceRefresh),
  });
  res.status(202).json({ job });
}

export function getContactDiscoveryJob(req, res) {
  const job = getContactDiscoveryJobStatus(req.params.jobId, req.user.id);
  if (!job) {
    res.status(404).json({ detail: 'Contact discovery job not found' });
    return;
  }
  res.json({ job });
}

export function listDiscoveredContacts(req, res) {
  res.json({ contacts: listContactsByUserId(req.user.id) });
}
