import crypto from 'node:crypto';
import { utcNow } from '../config/database.js';
import { getAgentSettingsRaw } from '../models/agentModel.js';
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
import { getProfileByUserId } from '../models/profileModel.js';
import { findResumeByIdForUser, upsertResumeForUser } from '../models/resumeModel.js';
import { recordAuditEvent } from '../models/sourceJobModel.js';
import { isSmtpConfigured, sendApplicationEmail } from '../services/emailService.js';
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
    const sendRes = await sendApplicationEmail({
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
    throw err;
  }
}

export function listOutreach(req, res) {
  const items = listOutreachByUserId(req.user.id);
  const smtp = getSmtpForUser(req.user.id);
  res.json({
    items,
    stats: getOutreachStats(items),
    smtpConfigured: isSmtpConfigured(smtp),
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
    jdText: body.jdText || '',
    recipientEmail: body.recipientEmail || '',
    recipientPhone: body.recipientPhone || '',
    recruiterName: body.recruiterName || '',
    jobUrl: body.jobUrl || '',
  });

  const item = upsertOutreachItem(req.user.id, {
    resumeId: body.resumeId || null,
    jobUrl: body.jobUrl || '',
    platform: body.platform || 'Manual',
    title: body.title || '',
    company: body.company || '',
    recruiterName: body.recruiterName || draft.recruiterName,
    recipientEmail: body.recipientEmail || draft.to,
    recipientPhone: body.recipientPhone || draft.phone,
    companyWebsite: body.companyWebsite || draft.companyWebsite,
    contactType: body.contactType || (body.recipientEmail ? 'manual' : 'not_found'),
    contactSourceUrl: body.contactSourceUrl || body.jobUrl || '',
    verificationStatus: body.verificationStatus || (body.recipientEmail ? 'unverified' : 'not_found'),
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
    if (!isSmtpConfigured(smtp)) {
      res.status(400).json({
        detail: 'SMTP credentials not configured. Save your Gmail + App Password in AI Agent settings (or enter below) before sending all emails.',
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
