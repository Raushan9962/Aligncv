import crypto from 'node:crypto';
import { getDb, utcNow } from '../config/database.js';

export const ALLOWED_OUTREACH_STATUSES = new Set([
  'pending_review',
  'approved',
  'sent',
  'followed_up',
  'responded',
  'interview_scheduled',
  'rejected',
  'offer_received',
  'failed',
  'uncertain',
  'skipped',
]);

const TERMINAL_NO_FOLLOWUP_STATUSES = new Set(['responded', 'interview_scheduled', 'rejected', 'offer_received', 'skipped']);

function mapOutreachRow(row) {
  if (!row) return null;
  const now = utcNow();
  const isFollowUpDue = row.status === 'sent' && row.follow_up_at && row.follow_up_at <= now;
  return {
    id: row.id,
    resumeId: row.resume_id,
    jobUrl: row.job_url,
    platform: row.platform,
    title: row.title,
    company: row.company,
    location: row.location || '',
    jdText: row.jd_text || '',
    recruiterName: row.recruiter_name,
    recruiterDesignation: row.recruiter_designation || '',
    applicationMethod: row.application_method || '',
    recipientEmail: row.recipient_email,
    recipientPhone: row.recipient_phone,
    companyWebsite: row.company_website,
    careersUrl: row.careers_url || '',
    contactFormUrl: row.contact_form_url || '',
    contactType: row.contact_type || 'manual',
    discoveryStatus: row.discovery_status || 'no_public_contact_found',
    relevanceScore: Number(row.relevance_score || 0),
    contactSourceUrl: row.contact_source_url || '',
    contactDiscoveredAt: row.contact_discovered_at || null,
    verificationStatus: row.verification_status || 'unverified',
    matchScore: row.match_score,
    atsScore: row.ats_score,
    emailSubject: row.email_subject,
    emailBody: row.email_body,
    whatsappMessage: row.whatsapp_message,
    smsMessage: row.sms_message,
    followUpSubject: row.follow_up_subject,
    followUpBody: row.follow_up_body,
    approved: Boolean(row.approved),
    attachmentFormat: row.attachment_format || 'docx',
    customResumeId: row.custom_resume_id || '',
    whatsappConsent: Boolean(row.whatsapp_consent),
    status: row.status,
    isFollowUpDue: Boolean(isFollowUpDue),
    lastError: row.last_error,
    sentAt: row.sent_at,
    followUpAt: row.follow_up_at,
    respondedAt: row.responded_at,
    interviewAt: row.interview_at || null,
    interviewNotes: row.interview_notes || '',
    replySnippet: row.reply_snippet || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listOutreachByUserId(userId) {
  const rows = getDb()
    .prepare('SELECT * FROM outreach_items WHERE user_id = ? ORDER BY updated_at DESC')
    .all(userId);
  return rows.map(mapOutreachRow);
}

export function getOutreachStats(items = []) {
  return {
    total: items.length,
    pendingReview: items.filter((i) => i.status === 'pending_review' || i.status === 'approved' || i.status === 'failed').length,
    approved: items.filter((i) => i.approved || i.status === 'approved').length,
    sent: items.filter((i) => ['sent', 'followed_up', 'responded', 'interview_scheduled', 'rejected', 'offer_received'].includes(i.status)).length,
    pendingResponses: items.filter((i) => i.status === 'sent' || i.status === 'followed_up').length,
    followUpDue: items.filter((i) => i.isFollowUpDue).length,
    responded: items.filter((i) => i.status === 'responded' || i.status === 'interview_scheduled' || i.status === 'offer_received').length,
    interviewsScheduled: items.filter((i) => i.status === 'interview_scheduled').length,
    rejected: items.filter((i) => i.status === 'rejected').length,
    offers: items.filter((i) => i.status === 'offer_received').length,
    uncertain: items.filter((i) => i.status === 'uncertain').length,
    failed: items.filter((i) => i.status === 'failed').length,
  };
}

export function findOutreachByIdForUser(id, userId) {
  const row = getDb()
    .prepare('SELECT * FROM outreach_items WHERE id = ? AND user_id = ?')
    .get(id, userId);
  return mapOutreachRow(row);
}

export function hasSentToRecruiter(userId, recipientEmail, jobUrl = '') {
  const email = String(recipientEmail || '').trim().toLowerCase();
  if (email) {
    const row = getDb()
      .prepare(
        `SELECT id FROM outreach_items
         WHERE user_id = ? AND lower(recipient_email) = ?
           AND status IN ('sent', 'followed_up', 'responded', 'interview_scheduled', 'rejected', 'offer_received')
         LIMIT 1`,
      )
      .get(userId, email);
    if (row) return true;
  }
  if (jobUrl) {
    const row = getDb()
      .prepare(
        `SELECT id FROM outreach_items
         WHERE user_id = ? AND job_url = ?
           AND status IN ('sent', 'followed_up', 'responded', 'interview_scheduled', 'rejected', 'offer_received')
         LIMIT 1`,
      )
      .get(userId, jobUrl);
    if (row) return true;
  }
  return false;
}

export function findExistingQueuedOutreach(userId, { jobUrl = '', recipientEmail = '', title = '', company = '' }) {
  const db = getDb();
  if (jobUrl) {
    const byUrl = db
      .prepare('SELECT * FROM outreach_items WHERE user_id = ? AND job_url = ? LIMIT 1')
      .get(userId, jobUrl);
    if (byUrl) return mapOutreachRow(byUrl);
  }
  const email = String(recipientEmail || '').trim().toLowerCase();
  if (email) {
    const byEmail = db
      .prepare('SELECT * FROM outreach_items WHERE user_id = ? AND lower(recipient_email) = ? LIMIT 1')
      .get(userId, email);
    if (byEmail) return mapOutreachRow(byEmail);
  }
  if (title && company) {
    const byRole = db
      .prepare('SELECT * FROM outreach_items WHERE user_id = ? AND lower(title) = lower(?) AND lower(company) = lower(?) LIMIT 1')
      .get(userId, title, company);
    if (byRole) return mapOutreachRow(byRole);
  }
  return null;
}

export function upsertOutreachItem(userId, data) {
  const existing = data.id
    ? findOutreachByIdForUser(data.id, userId)
    : findExistingQueuedOutreach(userId, {
        jobUrl: data.jobUrl,
        recipientEmail: data.recipientEmail,
        title: data.title,
        company: data.company,
      });

  const now = utcNow();
  const id = existing?.id || data.id || crypto.randomUUID();
  const createdAt = existing?.createdAt || now;
  const protectedSent = existing && ['sent', 'followed_up', 'responded', 'interview_scheduled', 'rejected', 'offer_received'].includes(existing.status);
  const status = protectedSent && !data.forceStatus ? existing.status : data.status || existing?.status || 'pending_review';
  const contactType = data.contactType ?? existing?.contactType ?? (data.recipientEmail ? 'job_specific_recruiter' : 'manual');
  const discoveryStatus =
    data.discoveryStatus ??
    existing?.discoveryStatus ??
    (data.recipientEmail ? 'recruitment_email_found' : data.contactFormUrl ? 'contact_form_available' : data.jobUrl ? 'application_link_only' : 'no_public_contact_found');
  const relevanceScore = Number(data.relevanceScore ?? existing?.relevanceScore ?? 0);
  const verificationStatus = data.verificationStatus ?? existing?.verificationStatus ?? (data.recipientEmail ? 'unverified_format_only' : 'not_found');
  const attachmentFormat = ['pdf', 'docx', 'custom'].includes(data.attachmentFormat)
    ? data.attachmentFormat
    : existing?.attachmentFormat || 'docx';
  const customResumeId = data.customResumeId !== undefined ? String(data.customResumeId || '') : existing?.customResumeId || '';

  getDb()
    .prepare(
      `INSERT INTO outreach_items(
        id, user_id, resume_id, job_url, platform, title, company, location, jd_text,
        recruiter_name, recruiter_designation, application_method,
        recipient_email, recipient_phone, company_website, careers_url, contact_form_url,
        contact_type, discovery_status, relevance_score, contact_source_url, contact_discovered_at, verification_status,
        match_score, ats_score,
        email_subject, email_body, whatsapp_message, sms_message, follow_up_subject, follow_up_body,
        approved, attachment_format, custom_resume_id, whatsapp_consent,
        status, last_error, sent_at, follow_up_at, responded_at, interview_at, interview_notes, reply_snippet,
        created_at, updated_at
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        resume_id = excluded.resume_id,
        job_url = excluded.job_url,
        platform = excluded.platform,
        title = excluded.title,
        company = excluded.company,
        location = COALESCE(NULLIF(excluded.location, ''), outreach_items.location),
        jd_text = COALESCE(NULLIF(excluded.jd_text, ''), outreach_items.jd_text),
        recruiter_name = excluded.recruiter_name,
        recruiter_designation = COALESCE(NULLIF(excluded.recruiter_designation, ''), outreach_items.recruiter_designation),
        application_method = COALESCE(NULLIF(excluded.application_method, ''), outreach_items.application_method),
        recipient_email = excluded.recipient_email,
        recipient_phone = excluded.recipient_phone,
        company_website = excluded.company_website,
        careers_url = COALESCE(NULLIF(excluded.careers_url, ''), outreach_items.careers_url),
        contact_form_url = COALESCE(NULLIF(excluded.contact_form_url, ''), outreach_items.contact_form_url),
        contact_type = excluded.contact_type,
        discovery_status = excluded.discovery_status,
        relevance_score = excluded.relevance_score,
        contact_source_url = excluded.contact_source_url,
        contact_discovered_at = excluded.contact_discovered_at,
        verification_status = excluded.verification_status,
        match_score = excluded.match_score,
        ats_score = excluded.ats_score,
        email_subject = excluded.email_subject,
        email_body = excluded.email_body,
        whatsapp_message = excluded.whatsapp_message,
        sms_message = excluded.sms_message,
        follow_up_subject = excluded.follow_up_subject,
        follow_up_body = excluded.follow_up_body,
        approved = excluded.approved,
        attachment_format = excluded.attachment_format,
        custom_resume_id = excluded.custom_resume_id,
        whatsapp_consent = excluded.whatsapp_consent,
        status = excluded.status,
        last_error = excluded.last_error,
        sent_at = excluded.sent_at,
        follow_up_at = excluded.follow_up_at,
        responded_at = excluded.responded_at,
        interview_at = excluded.interview_at,
        interview_notes = excluded.interview_notes,
        reply_snippet = excluded.reply_snippet,
        updated_at = excluded.updated_at`,
    )
    .run(
      id,
      userId,
      data.resumeId ?? existing?.resumeId ?? null,
      data.jobUrl ?? existing?.jobUrl ?? '',
      data.platform ?? existing?.platform ?? '',
      data.title ?? existing?.title ?? '',
      data.company ?? existing?.company ?? '',
      data.location ?? existing?.location ?? '',
      String(data.jdText ?? existing?.jdText ?? '').slice(0, 15000),
      data.recruiterName ?? existing?.recruiterName ?? '',
      data.recruiterDesignation ?? existing?.recruiterDesignation ?? '',
      data.applicationMethod ?? existing?.applicationMethod ?? '',
      data.recipientEmail ?? existing?.recipientEmail ?? '',
      data.recipientPhone ?? existing?.recipientPhone ?? '',
      data.companyWebsite ?? existing?.companyWebsite ?? '',
      data.careersUrl ?? existing?.careersUrl ?? '',
      data.contactFormUrl ?? existing?.contactFormUrl ?? '',
      contactType,
      discoveryStatus,
      relevanceScore,
      data.contactSourceUrl ?? existing?.contactSourceUrl ?? data.jobUrl ?? '',
      data.contactDiscoveredAt ?? existing?.contactDiscoveredAt ?? (data.recipientEmail || data.recipientPhone ? now : null),
      verificationStatus,
      Number(data.matchScore ?? existing?.matchScore ?? 0),
      Number(data.atsScore ?? existing?.atsScore ?? 0),
      data.emailSubject ?? existing?.emailSubject ?? '',
      data.emailBody ?? existing?.emailBody ?? '',
      data.whatsappMessage ?? existing?.whatsappMessage ?? '',
      data.smsMessage ?? existing?.smsMessage ?? '',
      data.followUpSubject ?? existing?.followUpSubject ?? '',
      data.followUpBody ?? existing?.followUpBody ?? '',
      (data.approved ?? existing?.approved) ? 1 : 0,
      attachmentFormat,
      customResumeId,
      (data.whatsappConsent ?? existing?.whatsappConsent) ? 1 : 0,
      status,
      data.lastError ?? '',
      data.sentAt ?? existing?.sentAt ?? null,
      data.followUpAt !== undefined ? data.followUpAt : existing?.followUpAt ?? null,
      data.respondedAt ?? existing?.respondedAt ?? null,
      data.interviewAt !== undefined ? data.interviewAt : existing?.interviewAt ?? null,
      data.interviewNotes ?? existing?.interviewNotes ?? '',
      data.replySnippet ?? existing?.replySnippet ?? '',
      createdAt,
      now,
    );

  return findOutreachByIdForUser(id, userId);
}

export function updateOutreachById(id, userId, patch = {}) {
  const current = findOutreachByIdForUser(id, userId);
  if (!current) return null;

  const nextStatus = ALLOWED_OUTREACH_STATUSES.has(patch.status) ? patch.status : current.status;
  const now = utcNow();
  let followUpAt = patch.followUpAt !== undefined ? patch.followUpAt : current.followUpAt;
  if (nextStatus === 'sent' && !followUpAt) {
    followUpAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00');
  }
  if (TERMINAL_NO_FOLLOWUP_STATUSES.has(nextStatus)) {
    followUpAt = null;
  }

  return upsertOutreachItem(userId, {
    ...current,
    ...patch,
    id,
    forceStatus: true,
    status: nextStatus,
    approved: patch.approved !== undefined ? Boolean(patch.approved) : nextStatus === 'approved' ? true : current.approved,
    sentAt: nextStatus === 'sent' && !current.sentAt ? now : patch.sentAt ?? current.sentAt,
    followUpAt,
    respondedAt:
      TERMINAL_NO_FOLLOWUP_STATUSES.has(nextStatus) && nextStatus !== 'skipped' && !current.respondedAt
        ? now
        : patch.respondedAt ?? current.respondedAt,
  });
}

export function deleteOutreachById(id, userId) {
  const res = getDb().prepare('DELETE FROM outreach_items WHERE id = ? AND user_id = ?').run(id, userId);
  return res.changes > 0;
}

export function findSendAttemptByIdempotencyKey(key) {
  if (!key) return null;
  return getDb().prepare('SELECT * FROM send_attempts WHERE idempotency_key = ?').get(key) || null;
}

export function recordSendAttempt(userId, attempt) {
  const id = attempt.id || crypto.randomUUID();
  const now = utcNow();
  getDb()
    .prepare(
      `INSERT INTO send_attempts(
        id, user_id, outreach_id, batch_id, idempotency_key, recipient_email,
        attachment_format, status, provider_message_id, error_detail, created_at, updated_at
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(idempotency_key) DO UPDATE SET
        status = excluded.status,
        provider_message_id = excluded.provider_message_id,
        error_detail = excluded.error_detail,
        updated_at = excluded.updated_at`,
    )
    .run(
      id,
      userId,
      attempt.outreachId,
      attempt.batchId || '',
      attempt.idempotencyKey,
      attempt.recipientEmail,
      attempt.attachmentFormat || 'docx',
      attempt.status,
      attempt.providerMessageId || '',
      attempt.errorDetail || '',
      now,
      now,
    );
  return findSendAttemptByIdempotencyKey(attempt.idempotencyKey);
}

export function listSendAttemptsByUser(userId, limit = 50) {
  return getDb()
    .prepare('SELECT * FROM send_attempts WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(userId, Math.max(1, Math.min(200, Number(limit) || 50)));
}

export function createSendBatch(userId, totalCount) {
  const id = crypto.randomUUID();
  const now = utcNow();
  getDb()
    .prepare(
      `INSERT INTO send_batches(id, user_id, status, total_count, created_at, updated_at)
       VALUES(?, ?, 'running', ?, ?, ?)`,
    )
    .run(id, userId, Number(totalCount || 0), now, now);
  return getDb().prepare('SELECT * FROM send_batches WHERE id = ?').get(id);
}

export function updateSendBatch(batchId, patch = {}) {
  const current = getDb().prepare('SELECT * FROM send_batches WHERE id = ?').get(batchId);
  if (!current) return null;
  const now = utcNow();
  getDb()
    .prepare(
      `UPDATE send_batches SET
         status = ?, sent_count = ?, failed_count = ?, uncertain_count = ?, skipped_count = ?, cancelled = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(
      patch.status ?? current.status,
      Number(patch.sentCount ?? current.sent_count),
      Number(patch.failedCount ?? current.failed_count),
      Number(patch.uncertainCount ?? current.uncertain_count),
      Number(patch.skippedCount ?? current.skipped_count),
      (patch.cancelled !== undefined ? patch.cancelled : current.cancelled) ? 1 : 0,
      now,
      batchId,
    );
  return getDb().prepare('SELECT * FROM send_batches WHERE id = ?').get(batchId);
}

export function isSendBatchCancelled(batchId) {
  const row = getDb().prepare('SELECT cancelled FROM send_batches WHERE id = ?').get(batchId);
  return Boolean(row?.cancelled);
}

export function cancelSendBatchForUser(batchId, userId) {
  const res = getDb()
    .prepare("UPDATE send_batches SET cancelled = 1, status = 'cancelled', updated_at = ? WHERE id = ? AND user_id = ?")
    .run(utcNow(), batchId, userId);
  return res.changes > 0;
}

export function findLatestSendBatchForUser(userId) {
  return getDb().prepare('SELECT * FROM send_batches WHERE user_id = ? ORDER BY created_at DESC LIMIT 1').get(userId) || null;
}
