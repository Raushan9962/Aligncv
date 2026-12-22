import { utcNow } from '../config/database.js';
import { getAgentSettingsRaw } from '../models/agentModel.js';
import {
  deleteOutreachById,
  findOutreachByIdForUser,
  getOutreachStats,
  hasSentToRecruiter,
  listOutreachByUserId,
  updateOutreachById,
  upsertOutreachItem,
} from '../models/outreachModel.js';
import { getProfileByUserId } from '../models/profileModel.js';
import { findResumeByIdForUser, upsertResumeForUser } from '../models/resumeModel.js';
import { isSmtpConfigured, sendApplicationEmail } from '../services/emailService.js';
import { createDocx } from '../services/fileService.js';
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

async function sendSingleOutreachRecord({ userId, userEmail, item, smtpOverride = null, isFollowUp = false }) {
  const email = String(item.recipientEmail || '').trim();
  if (!email) {
    throw new Error('Recipient email is missing for this recruiter.');
  }

  if (!isFollowUp && hasSentToRecruiter(userId, email, item.jobUrl)) {
    return { skippedDuplicate: true, item };
  }

  let attachmentBuffer = null;
  let attachmentFilename = 'tailored_resume.docx';
  let replyTo = userEmail || '';

  if (item.resumeId) {
    const resumeRecord = findResumeByIdForUser(item.resumeId, userId);
    if (resumeRecord) {
      attachmentBuffer = await createDocx(resumeRecord);
      const personal = resumeRecord.profileSnapshot?.personal || {};
      if (personal.email) replyTo = personal.email;
      const slug =
        `${personal.name || 'resume'}_${resumeRecord.title || 'tailored_resume'}`
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '') || 'resume';
      attachmentFilename = `${slug}.docx`;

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
  await sendApplicationEmail({
    to: email,
    subject: isFollowUp ? item.followUpSubject : item.emailSubject,
    body: isFollowUp ? item.followUpBody : item.emailBody,
    replyTo,
    attachmentBuffer: isFollowUp ? null : attachmentBuffer,
    attachmentFilename,
    smtpConfig,
  });

  const nextStatus = isFollowUp ? 'followed_up' : 'sent';
  const updated = updateOutreachById(item.id, userId, {
    status: nextStatus,
    lastError: '',
    sentAt: isFollowUp ? item.sentAt : utcNow(),
  });
  return { skippedDuplicate: false, item: updated, attachedFilename: isFollowUp ? null : attachmentFilename };
}

export function listOutreach(req, res) {
  const items = listOutreachByUserId(req.user.id);
  const smtp = getSmtpForUser(req.user.id);
  res.json({
    items,
    stats: getOutreachStats(items),
    smtpConfigured: isSmtpConfigured(smtp),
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
    matchScore: Number(body.matchScore || 0),
    atsScore: Number(body.atsScore || 0),
    emailSubject: body.emailSubject || draft.subject,
    emailBody: body.emailBody || draft.body,
    whatsappMessage: body.whatsappMessage || draft.whatsappMessage,
    smsMessage: body.smsMessage || draft.smsMessage,
    followUpSubject: body.followUpSubject || draft.followUpSubject,
    followUpBody: body.followUpBody || draft.followUpBody,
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
      });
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
      updateOutreachById(item.id, req.user.id, { status: 'failed', lastError: sendErr.message });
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
    const smtp = getSmtpForUser(req.user.id, smtpOverride);
    if (!isSmtpConfigured(smtp)) {
      res.status(400).json({
        detail: 'SMTP credentials not configured. Save your Gmail + App Password in AI Agent settings (or enter below) before sending all emails.',
      });
      return;
    }

    const candidates = listOutreachByUserId(req.user.id).filter((item) => {
      if (ids && !ids.has(item.id)) return false;
      return (item.status === 'pending_review' || item.status === 'failed') && Boolean(String(item.recipientEmail || '').trim());
    });

    if (!candidates.length) {
      res.status(422).json({
        detail: 'No pending outreach emails with a valid recipient email address.',
      });
      return;
    }

    const results = [];
    let sentCount = 0;
    let skippedDuplicates = 0;
    let failedCount = 0;

    for (const item of candidates) {
      try {
        const outcome = await sendSingleOutreachRecord({
          userId: req.user.id,
          userEmail: req.user.email,
          item,
          smtpOverride,
          isFollowUp: false,
        });
        if (outcome.skippedDuplicate) {
          skippedDuplicates += 1;
          results.push({ id: item.id, email: item.recipientEmail, status: 'skipped_duplicate' });
        } else {
          sentCount += 1;
          results.push({ id: item.id, email: item.recipientEmail, status: 'sent', attachedFilename: outcome.attachedFilename });
        }
      } catch (error) {
        failedCount += 1;
        updateOutreachById(item.id, req.user.id, { status: 'failed', lastError: error.message });
        results.push({ id: item.id, email: item.recipientEmail, status: 'failed', error: error.message });
      }
    }

    const items = listOutreachByUserId(req.user.id);
    res.json({
      sentCount,
      skippedDuplicates,
      failedCount,
      results,
      items,
      stats: getOutreachStats(items),
    });
  } catch (error) {
    next(error);
  }
}

export async function sendFollowUpItem(req, res, next) {
  try {
    const item = findOutreachByIdForUser(req.params.id, req.user.id);
    if (!item) {
      res.status(404).json({ detail: 'Outreach item not found' });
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
