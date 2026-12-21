import nodemailer from 'nodemailer';
import { HttpError } from '../middleware/errorHandler.js';

export function isSmtpConfigured(smtpConfig = null) {
  const user = smtpConfig?.user || process.env.ALIGNCV_SMTP_USER;
  const pass = smtpConfig?.pass || process.env.ALIGNCV_SMTP_PASS;
  return Boolean(user && pass);
}

export async function sendApplicationEmail({
  to,
  subject,
  body,
  replyTo = '',
  attachmentBuffer = null,
  attachmentFilename = 'tailored_resume.docx',
  smtpConfig = null,
}) {
  const host = String(smtpConfig?.host || process.env.ALIGNCV_SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(smtpConfig?.port || process.env.ALIGNCV_SMTP_PORT || 587);
  const user = String(smtpConfig?.user || process.env.ALIGNCV_SMTP_USER || '').trim();
  const pass = String(smtpConfig?.pass || process.env.ALIGNCV_SMTP_PASS || '').trim();
  const from = String(smtpConfig?.from || process.env.ALIGNCV_SMTP_FROM || user).trim();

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
    auth: { user, pass },
  });

  const attachments = attachmentBuffer
    ? [
        {
          filename: attachmentFilename,
          content: attachmentBuffer,
          contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        },
      ]
    : [];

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
    messageId: info.messageId,
    to: String(to).trim(),
  };
}
