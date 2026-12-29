import nodemailer from 'nodemailer';
import { HttpError } from '../middleware/errorHandler.js';
import { getGmailIntegrationStatus, sendEmailViaGmailOAuth } from './gmailOAuthService.js';

export function isSmtpConfigured(smtpConfig = null, allowEnvFallback = true) {
  const user = smtpConfig?.user || (allowEnvFallback ? process.env.ALIGNCV_SMTP_USER : '');
  const pass = smtpConfig?.pass || (allowEnvFallback ? process.env.ALIGNCV_SMTP_PASS : '');
  return Boolean(user && pass);
}

export function isUserEmailSenderReady(userId, smtpConfig = null) {
  const gmail = userId ? getGmailIntegrationStatus(userId) : { connected: false };
  return Boolean(gmail.connected || (smtpConfig?.user && smtpConfig?.pass));
}

export async function sendPerUserOutreachEmail({
  userId,
  to,
  subject,
  body,
  replyTo = '',
  attachmentBuffer = null,
  attachmentFilename = 'tailored_resume.docx',
  smtpConfig = null,
}) {
  const gmailStatus = userId ? getGmailIntegrationStatus(userId) : { connected: false };
  if (gmailStatus.connected) {
    return sendEmailViaGmailOAuth(userId, {
      to,
      subject,
      body,
      replyTo: replyTo || gmailStatus.googleEmail,
      attachmentBuffer,
      attachmentFilename,
    });
  }

  if (smtpConfig?.user && smtpConfig?.pass) {
    return sendApplicationEmail({
      to,
      subject,
      body,
      replyTo: replyTo || smtpConfig.user,
      attachmentBuffer,
      attachmentFilename,
      smtpConfig,
      strictPerUser: true,
    });
  }

  throw new HttpError(
    400,
    'Connect your Gmail account ("Connect with Gmail") or save your personal Gmail App Password in AI Agent settings so outreach emails send from your own email ID.',
  );
}

export async function sendApplicationEmail({
  to,
  subject,
  body,
  replyTo = '',
  attachmentBuffer = null,
  attachmentFilename = 'tailored_resume.docx',
  smtpConfig = null,
  strictPerUser = false,
}) {
  const host = String(smtpConfig?.host || (!strictPerUser ? process.env.ALIGNCV_SMTP_HOST : '') || 'smtp.gmail.com').trim();
  const port = Number(smtpConfig?.port || (!strictPerUser ? process.env.ALIGNCV_SMTP_PORT : 0) || 587);
  const user = String(smtpConfig?.user || (!strictPerUser ? process.env.ALIGNCV_SMTP_USER : '') || '').trim();
  const pass = String(smtpConfig?.pass || (!strictPerUser ? process.env.ALIGNCV_SMTP_PASS : '') || '').trim();
  const from = String(smtpConfig?.from || (!strictPerUser ? process.env.ALIGNCV_SMTP_FROM : '') || user).trim();

  if (!user || !pass) {
    throw new HttpError(
      400,
      'SMTP credentials not configured. Enter your SMTP email & app password or use "Open in Gmail" / "Open Mail App".',
    );
  }
  if (!to || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(to).trim())) {
    throw new HttpError(422, 'Enter a valid recipient email address.');
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    connectionTimeout: Number(smtpConfig?.connectionTimeout || 15000),
    greetingTimeout: Number(smtpConfig?.greetingTimeout || 12000),
    socketTimeout: Number(smtpConfig?.socketTimeout || 20000),
    auth: { user, pass },
  });

  const isPdf = String(attachmentFilename || '').toLowerCase().endsWith('.pdf');
  const attachments = attachmentBuffer
    ? [
        {
          filename: attachmentFilename,
          content: attachmentBuffer,
          contentType: isPdf
            ? 'application/pdf'
            : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        },
      ]
    : [];

  try {
    const info = await transporter.sendMail({
      from,
      to: String(to).trim(),
      ...(replyTo ? { replyTo: String(replyTo).trim() } : {}),
      subject: String(subject || 'Job Application'),
      text: String(body || ''),
      attachments,
    });

    return {
      sent: true,
      uncertain: false,
      messageId: info.messageId || '',
      to: String(to).trim(),
    };
  } catch (err) {
    // Distinguish uncertain transport states (socket drop / timeout after DATA handoff) from deterministic rejections
    const msg = String(err?.message || '');
    const code = String(err?.code || '');
    const isUncertain =
      code === 'ETIMEDOUT' ||
      code === 'ESOCKET' ||
      code === 'ECONNRESET' ||
      /timeout|timed out|socket closed/i.test(msg);
    const wrapped = new HttpError(err?.status || 502, msg || 'SMTP send failed');
    wrapped.uncertain = isUncertain;
    wrapped.smtpCode = code || err?.responseCode || '';
    throw wrapped;
  }
}
