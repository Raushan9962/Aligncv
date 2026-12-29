import { getAgentSettingsRaw } from '../models/agentModel.js';
import { findResumeByIdForUser } from '../models/resumeModel.js';
import { getProfileByUserId } from '../models/profileModel.js';
import { isUserEmailSenderReady, sendPerUserOutreachEmail } from '../services/emailService.js';
import { createDocx, MAX_TEXT_CHARS } from '../services/fileService.js';
import { buildApplicationEmail } from '../services/tailorService.js';

export function draftApplicationEmail(req, res) {
  const stored = getProfileByUserId(req.user.id);
  const profile = req.body?.profile && typeof req.body.profile === 'object' ? req.body.profile : stored?.profile || {};
  const draft = buildApplicationEmail({
    profile,
    tailored: req.body?.tailored || null,
    analysis: req.body?.analysis || null,
    title: String(req.body?.title || '').slice(0, 300),
    company: String(req.body?.company || '').slice(0, 200),
    jdText: String(req.body?.jdText || '').slice(0, MAX_TEXT_CHARS),
    recipientEmail: String(req.body?.recipientEmail || '').slice(0, 200),
    recipientPhone: String(req.body?.recipientPhone || '').slice(0, 60),
    recruiterName: String(req.body?.recruiterName || '').slice(0, 150),
    companyInfo: String(req.body?.companyInfo || '').slice(0, 1000),
    jobUrl: String(req.body?.jobUrl || '').slice(0, 1000),
  });
  const storedAgent = getAgentSettingsRaw(req.user.id);
  const personalSmtp = storedAgent.smtpUser && storedAgent.smtpPass ? { user: storedAgent.smtpUser, pass: storedAgent.smtpPass } : null;
  res.json({
    emailDraft: draft,
    smtpConfigured: isUserEmailSenderReady(req.user.id, personalSmtp),
  });
}

export async function sendEmailWithResume(req, res, next) {
  try {
    const to = String(req.body?.to || '').trim();
    const subject = String(req.body?.subject || '').trim();
    const body = String(req.body?.body || '').trim();
    const resumeId = String(req.body?.resumeId || '').trim();
    const storedAgent = getAgentSettingsRaw(req.user.id);
    const reqSmtp = req.body?.smtp && typeof req.body.smtp === 'object' ? req.body.smtp : null;
    const smtpConfig = reqSmtp || (storedAgent.smtpUser && storedAgent.smtpPass
      ? {
          host: storedAgent.smtpHost,
          port: storedAgent.smtpPort,
          user: storedAgent.smtpUser,
          pass: storedAgent.smtpPass,
        }
      : null);

    if (!subject || !body) {
      res.status(422).json({ detail: 'Email subject and body are required.' });
      return;
    }

    let attachmentBuffer = null;
    let attachmentFilename = 'tailored_resume.docx';
    let replyTo = req.user.email || '';

    if (resumeId) {
      const record = findResumeByIdForUser(resumeId, req.user.id);
      if (!record) {
        res.status(404).json({ detail: 'Saved resume not found for attachment.' });
        return;
      }
      attachmentBuffer = await createDocx(record);
      const personal = record.profileSnapshot?.personal || {};
      if (personal.email) replyTo = personal.email;
      const slug =
        `${personal.name || 'resume'}_${record.title || 'tailored_resume'}`
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '') || 'resume';
      attachmentFilename = `${slug}.docx`;
    } else if (req.body?.record && typeof req.body.record === 'object') {
      attachmentBuffer = await createDocx(req.body.record);
      const personal = req.body.record.profileSnapshot?.personal || {};
      if (personal.email) replyTo = personal.email;
    }

    const result = await sendPerUserOutreachEmail({
      userId: req.user.id,
      to,
      subject,
      body,
      replyTo,
      attachmentBuffer,
      attachmentFilename,
      smtpConfig,
    });

    res.json({
      ...result,
      attachedFilename: attachmentBuffer ? attachmentFilename : null,
    });
  } catch (error) {
    next(error);
  }
}
