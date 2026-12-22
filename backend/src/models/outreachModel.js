import crypto from 'node:crypto';
import { getDb, utcNow } from '../config/database.js';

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
    recruiterName: row.recruiter_name,
    recipientEmail: row.recipient_email,
    recipientPhone: row.recipient_phone,
    companyWebsite: row.company_website,
    matchScore: row.match_score,
    atsScore: row.ats_score,
    emailSubject: row.email_subject,
    emailBody: row.email_body,
    whatsappMessage: row.whatsapp_message,
    smsMessage: row.sms_message,
    followUpSubject: row.follow_up_subject,
    followUpBody: row.follow_up_body,
    status: row.status,
    isFollowUpDue: Boolean(isFollowUpDue),
    lastError: row.last_error,
    sentAt: row.sent_at,
    followUpAt: row.follow_up_at,
    respondedAt: row.responded_at,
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
    pendingReview: items.filter((i) => i.status === 'pending_review').length,
    sent: items.filter((i) => i.status === 'sent' || i.status === 'followed_up' || i.status === 'responded').length,
    pendingResponses: items.filter((i) => i.status === 'sent' || i.status === 'followed_up').length,
    followUpDue: items.filter((i) => i.isFollowUpDue).length,
    responded: items.filter((i) => i.status === 'responded').length,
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
         WHERE user_id = ? AND lower(recipient_email) = ? AND status IN ('sent', 'followed_up', 'responded')
         LIMIT 1`,
      )
      .get(userId, email);
    if (row) return true;
  }
  if (jobUrl) {
    const row = getDb()
      .prepare(
        `SELECT id FROM outreach_items
         WHERE user_id = ? AND job_url = ? AND status IN ('sent', 'followed_up', 'responded')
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
  const status = existing && ['sent', 'followed_up', 'responded'].includes(existing.status) && !data.forceStatus
    ? existing.status
    : data.status || existing?.status || 'pending_review';

  getDb()
    .prepare(
      `INSERT INTO outreach_items(
        id, user_id, resume_id, job_url, platform, title, company, recruiter_name,
        recipient_email, recipient_phone, company_website, match_score, ats_score,
        email_subject, email_body, whatsapp_message, sms_message, follow_up_subject, follow_up_body,
        status, last_error, sent_at, follow_up_at, responded_at, created_at, updated_at
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        resume_id = excluded.resume_id,
        job_url = excluded.job_url,
        platform = excluded.platform,
        title = excluded.title,
        company = excluded.company,
        recruiter_name = excluded.recruiter_name,
        recipient_email = excluded.recipient_email,
        recipient_phone = excluded.recipient_phone,
        company_website = excluded.company_website,
        match_score = excluded.match_score,
        ats_score = excluded.ats_score,
        email_subject = excluded.email_subject,
        email_body = excluded.email_body,
        whatsapp_message = excluded.whatsapp_message,
        sms_message = excluded.sms_message,
        follow_up_subject = excluded.follow_up_subject,
        follow_up_body = excluded.follow_up_body,
        status = excluded.status,
        last_error = excluded.last_error,
        sent_at = excluded.sent_at,
        follow_up_at = excluded.follow_up_at,
        responded_at = excluded.responded_at,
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
      data.recruiterName ?? existing?.recruiterName ?? '',
      data.recipientEmail ?? existing?.recipientEmail ?? '',
      data.recipientPhone ?? existing?.recipientPhone ?? '',
      data.companyWebsite ?? existing?.companyWebsite ?? '',
      Number(data.matchScore ?? existing?.matchScore ?? 0),
      Number(data.atsScore ?? existing?.atsScore ?? 0),
      data.emailSubject ?? existing?.emailSubject ?? '',
      data.emailBody ?? existing?.emailBody ?? '',
      data.whatsappMessage ?? existing?.whatsappMessage ?? '',
      data.smsMessage ?? existing?.smsMessage ?? '',
      data.followUpSubject ?? existing?.followUpSubject ?? '',
      data.followUpBody ?? existing?.followUpBody ?? '',
      status,
      data.lastError ?? '',
      data.sentAt ?? existing?.sentAt ?? null,
      data.followUpAt ?? existing?.followUpAt ?? null,
      data.respondedAt ?? existing?.respondedAt ?? null,
      createdAt,
      now,
    );

  return findOutreachByIdForUser(id, userId);
}

export function updateOutreachById(id, userId, patch = {}) {
  const current = findOutreachByIdForUser(id, userId);
  if (!current) return null;

  const allowedStatuses = new Set(['pending_review', 'sent', 'followed_up', 'responded', 'skipped']);
  const nextStatus = allowedStatuses.has(patch.status) ? patch.status : current.status;
  const now = utcNow();
  const followUpAt =
    nextStatus === 'sent' && !current.followUpAt
      ? new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00')
      : patch.followUpAt !== undefined
        ? patch.followUpAt
        : current.followUpAt;

  return upsertOutreachItem(userId, {
    ...current,
    ...patch,
    id,
    forceStatus: true,
    status: nextStatus,
    sentAt: nextStatus === 'sent' && !current.sentAt ? now : patch.sentAt ?? current.sentAt,
    followUpAt,
    respondedAt: nextStatus === 'responded' && !current.respondedAt ? now : patch.respondedAt ?? current.respondedAt,
  });
}

export function deleteOutreachById(id, userId) {
  const res = getDb()
    .prepare('DELETE FROM outreach_items WHERE id = ? AND user_id = ?')
    .run(id, userId);
  return res.changes > 0;
}
