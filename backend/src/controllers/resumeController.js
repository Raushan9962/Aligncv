import crypto from 'node:crypto';
import { utcNow } from '../config/database.js';
import {
  deleteResumeForUser,
  findResumeByIdForUser,
  findResumeOwner,
  listResumesByUserId,
  updateResumeStatusForUser,
  upsertResumeForUser,
} from '../models/resumeModel.js';
import { createDocx, MAX_TEXT_CHARS, readResumeFile } from '../services/fileService.js';
import {
  analyzeJobDescription,
  detectResumeDetails,
  parseResumeProfile,
  tailorProfile,
} from '../services/tailorService.js';

const ALLOWED_STATUSES = new Set(['Not applied', 'Portal opened', 'Applied']);

export async function parseResume(req, res, next) {
  try {
    if (!req.file) {
      res.status(422).json({ detail: 'Please attach a resume file.' });
      return;
    }
    const text = await readResumeFile(req.file.originalname || '', req.file.buffer);
    res.json({
      fileName: req.file.originalname,
      text,
      detected: detectResumeDetails(text),
      profileDraft: parseResumeProfile(text),
      pagesOrChars: text.length,
      stored: false,
    });
  } catch (error) {
    next(error);
  }
}

export function analyzeJd(req, res) {
  const jdText = String(req.body?.jdText || '').slice(0, MAX_TEXT_CHARS);
  const profile = req.body?.profile ?? {};
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    res.status(422).json({ detail: 'profile must be a JSON object' });
    return;
  }
  if (jdText.trim().length < 10) {
    res.status(422).json({ detail: 'Paste more of the job description before analysis' });
    return;
  }
  res.json({ analysis: analyzeJobDescription(profile, jdText) });
}

export function tailorResume(req, res) {
  const jdText = String(req.body?.jdText || '').slice(0, MAX_TEXT_CHARS);
  const profile = req.body?.profile ?? {};
  const jobTitle = String(req.body?.title || '').slice(0, 300);
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    res.status(422).json({ detail: 'profile must be a JSON object' });
    return;
  }
  if (jdText.trim().length < 10) {
    res.status(422).json({ detail: 'A job description is required' });
    return;
  }
  const options = req.body?.options && typeof req.body.options === 'object' ? req.body.options : {};
  const { analysis, tailored } = tailorProfile(profile, jobTitle, jdText, options);
  res.json({
    analysis,
    tailored,
    engine: 'local-rules',
    validation: {
      factsAdded: false,
      summary: 'Existing skills and experience are reordered; no profile facts are added.',
    },
  });
}

export function listResumes(req, res) {
  res.json({ resumes: listResumesByUserId(req.user.id) });
}

export function saveResume(req, res) {
  const record = { ...(req.body || {}) };
  record.id = String(record.id || crypto.randomUUID());
  if (!record.createdAt) record.createdAt = utcNow();
  if (!record.applicationStatus) record.applicationStatus = 'Not applied';
  if (record.appliedAt === undefined) record.appliedAt = null;
  if (record.jdUrl === undefined) record.jdUrl = '';

  if (
    !record.profileSnapshot ||
    typeof record.profileSnapshot !== 'object' ||
    Array.isArray(record.profileSnapshot) ||
    !record.tailored ||
    typeof record.tailored !== 'object' ||
    Array.isArray(record.tailored)
  ) {
    res.status(422).json({ detail: 'profileSnapshot and tailored must be JSON objects' });
    return;
  }

  const existing = findResumeOwner(record.id);
  if (existing && existing.user_id && existing.user_id !== req.user.id) {
    res.status(403).json({ detail: 'You do not have permission to update this resume' });
    return;
  }
  res.json(upsertResumeForUser(req.user.id, record));
}

export function getResume(req, res) {
  const record = findResumeByIdForUser(req.params.id, req.user.id);
  if (!record) {
    res.status(404).json({ detail: 'Resume not found' });
    return;
  }
  res.json(record);
}

export function updateResumeStatus(req, res) {
  const status = String(req.body?.applicationStatus || '');
  if (!ALLOWED_STATUSES.has(status)) {
    res.status(422).json({
      detail: `applicationStatus must be one of: ${Array.from(ALLOWED_STATUSES).sort().join(', ')}`,
    });
    return;
  }
  const updated = updateResumeStatusForUser(req.params.id, req.user.id, status);
  if (!updated) {
    res.status(404).json({ detail: 'Resume not found' });
    return;
  }
  res.json(updated);
}

export function deleteResume(req, res) {
  const deleted = deleteResumeForUser(req.params.id, req.user.id);
  if (!deleted) {
    res.status(404).json({ detail: 'Resume not found' });
    return;
  }
  res.json({ deleted: true });
}

export async function exportResumeDocx(req, res, next) {
  try {
    const record = findResumeByIdForUser(req.params.id, req.user.id);
    if (!record) {
      res.status(404).json({ detail: 'Resume not found' });
      return;
    }
    const buffer = await createDocx(record);
    const personal = record.profileSnapshot?.personal || {};
    const slug =
      `${personal.name || 'resume'}_${record.title || 'tailored_resume'}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'resume';
    const filename = `${slug}.docx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    res.send(buffer);
  } catch (error) {
    next(error);
  }
}
