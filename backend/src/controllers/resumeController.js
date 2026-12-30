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
import { getAgentSettingsRaw } from '../models/agentModel.js';
import { getUserSourceConfig } from '../models/sourceJobModel.js';
import { createDocx, createPdf, MAX_TEXT_CHARS, readResumeFile } from '../services/fileService.js';
import { extractResumeProfileWithLlm } from '../services/llmService.js';
import { checkUserQuota, recordUserActivity } from '../services/telemetryService.js';
import {
  analyzeJobDescription,
  detectResumeDetails,
  evaluateAtsResume,
  parseResumeProfile,
  tailorProfile,
} from '../services/tailorService.js';

const ALLOWED_STATUSES = new Set(['Not applied', 'Portal opened', 'Applied']);

function mergeParsedProfiles(regexDraft, llmData, sourceText = '') {
  if (!llmData || typeof llmData !== 'object') return regexDraft;
  const hay = String(sourceText || '').toLowerCase();
  const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const lp = llmData.personal && typeof llmData.personal === 'object' ? llmData.personal : {};
  const rp = regexDraft.personal || {};

  const llmSkills = Array.isArray(llmData.skills)
    ? llmData.skills.map((s) => str(s)).filter((s) => s && s.length <= 45 && hay.includes(s.toLowerCase()))
    : [];
  const mergedSkills = [...(regexDraft.skills || [])];
  const seenSkills = new Set(mergedSkills.map((s) => s.toLowerCase()));
  for (const sk of llmSkills) {
    if (!seenSkills.has(sk.toLowerCase())) {
      seenSkills.add(sk.toLowerCase());
      mergedSkills.push(sk);
    }
  }

  const cleanExp = Array.isArray(llmData.experience)
    ? llmData.experience
        .filter((e) => e && typeof e === 'object' && (str(e.role) || str(e.company)))
        .map((e) => ({
          role: str(e.role),
          company: str(e.company),
          dates: str(e.dates),
          location: str(e.location),
          bullets: Array.isArray(e.bullets) ? e.bullets.map((b) => str(b)).filter(Boolean).slice(0, 8) : [],
        }))
    : [];
  const regexHasExp = (regexDraft.experience || []).some((e) => e.role || e.company || e.bullets?.length);

  const cleanEdu = Array.isArray(llmData.education)
    ? llmData.education
        .filter((e) => e && typeof e === 'object' && (str(e.degree) || str(e.school)))
        .map((e) => ({
          degree: str(e.degree),
          school: str(e.school),
          dates: str(e.dates),
        }))
    : [];
  const regexHasEdu = (regexDraft.education || []).some((e) => e.degree || e.school);

  const cleanProj = Array.isArray(llmData.projects)
    ? llmData.projects
        .filter((p) => p && typeof p === 'object' && (str(p.name) || str(p.description)))
        .map((p) => ({
          name: str(p.name),
          description: str(p.description),
        }))
    : [];
  const regexHasProj = (regexDraft.projects || []).some((p) => p.name || p.description);

  const cleanCerts = Array.isArray(llmData.certifications)
    ? llmData.certifications.map((c) => str(c)).filter(Boolean).slice(0, 12)
    : [];

  return {
    personal: {
      name: rp.name || str(lp.name),
      role: str(lp.role) || rp.role,
      email: rp.email || str(lp.email),
      phone: rp.phone || str(lp.phone),
      location: str(lp.location) || rp.location,
      linkedin: rp.linkedin || str(lp.linkedin),
      github: rp.github || str(lp.github),
      portfolio: rp.portfolio || str(lp.portfolio),
      totalExperience: str(lp.totalExperience) || rp.totalExperience,
      relevantExperience: str(lp.relevantExperience) || rp.relevantExperience || '',
      currentCompany: str(lp.currentCompany) || rp.currentCompany,
    },
    summary: str(llmData.summary) || regexDraft.summary,
    experience: cleanExp.length >= (regexHasExp ? regexDraft.experience.length : 1) ? cleanExp : regexDraft.experience,
    education: cleanEdu.length >= (regexHasEdu ? regexDraft.education.length : 1) ? cleanEdu : regexDraft.education,
    skills: mergedSkills.slice(0, 45),
    projects: cleanProj.length >= (regexHasProj ? regexDraft.projects.length : 1) ? cleanProj : regexDraft.projects,
    certifications: cleanCerts.length ? cleanCerts : regexDraft.certifications,
  };
}

export async function parseResume(req, res, next) {
  try {
    if (!req.file) {
      res.status(422).json({ detail: 'Please attach a resume file.' });
      return;
    }
    if (!req.file.buffer || req.file.buffer.length === 0) {
      res.status(422).json({ detail: 'Uploaded file is empty.' });
      return;
    }
    const text = await readResumeFile(req.file.originalname || '', req.file.buffer);
    recordUserActivity(req.user.id, {
      eventType: 'resume_uploaded',
      feature: 'resume_builder',
      meta: { fileName: req.file.originalname, chars: text.length },
    });
    const scannedWarning =
      !text.trim() && String(req.file.originalname || '').toLowerCase().endsWith('.pdf')
        ? 'No selectable text detected in this PDF (scanned or image-only PDF). Please enter or review details manually.'
        : '';
    const detected = detectResumeDetails(text);
    const regexDraft = parseResumeProfile(text);
    let profileDraft = regexDraft;
    let parserEngine = 'local-rules';

    if (text.trim().length >= 40) {
      try {
        const settings = getAgentSettingsRaw(req.user.id);
        const llmRes = await extractResumeProfileWithLlm(text, { userId: req.user.id, settings });
        if (llmRes?.data) {
          profileDraft = mergeParsedProfiles(regexDraft, llmRes.data, text);
          parserEngine = llmRes.providerUsed || 'llm';
        }
      } catch {
        /* keep regexDraft cleanly on LLM failure */
      }
    }

    res.json({
      fileName: req.file.originalname,
      text,
      detected,
      profileDraft,
      parserEngine,
      pagesOrChars: text.length,
      scannedWarning,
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
  const weights = req.body?.weights && typeof req.body.weights === 'object' ? req.body.weights : getUserSourceConfig(req.user.id).matchWeights;
  const analysis = analyzeJobDescription(profile, jdText, { title: req.body?.title || '', weights });
  res.json({ analysis, injectionAttemptDetected: Boolean(analysis.injectionAttemptDetected) });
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
  if (!existing) {
    const quota = checkUserQuota(req.user.id, 'monthly_resumes');
    if (!quota.allowed) {
      res.status(429).json({
        detail: `Monthly resume limit reached (${quota.used}/${quota.limit} on ${quota.planName} plan).`,
      });
      return;
    }
  }
  const saved = upsertResumeForUser(req.user.id, record);
  recordUserActivity(req.user.id, {
    eventType: existing ? 'resume_updated' : 'resume_generated',
    feature: 'resume_builder',
    meta: { resumeId: saved.id, title: saved.title || '' },
  });
  res.json(saved);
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
  recordUserActivity(req.user.id, {
    eventType: 'application_status_updated',
    feature: 'resume_builder',
    meta: { resumeId: req.params.id, applicationStatus: status },
  });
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
    recordUserActivity(req.user.id, {
      eventType: 'resume_downloaded',
      feature: 'resume_builder',
      meta: { resumeId: req.params.id, format: 'docx' },
    });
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

export async function exportResumePdf(req, res, next) {
  try {
    const record = findResumeByIdForUser(req.params.id, req.user.id);
    if (!record) {
      res.status(404).json({ detail: 'Resume not found' });
      return;
    }
    const buffer = await createPdf(record);
    const personal = record.profileSnapshot?.personal || {};
    const slug =
      `${personal.name || 'resume'}_${record.title || 'tailored_resume'}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'resume';
    const filename = `${slug}.pdf`;
    recordUserActivity(req.user.id, {
      eventType: 'resume_downloaded',
      feature: 'resume_builder',
      meta: { resumeId: req.params.id, format: 'pdf' },
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
    res.send(buffer);
  } catch (error) {
    next(error);
  }
}

export async function atsCheckResume(req, res, next) {
  try {
    const jdText = String(req.body?.jdText || '').slice(0, MAX_TEXT_CHARS);
    const title = String(req.body?.title || '').slice(0, 300);
    let profile = null;
    let rawText = String(req.body?.resumeText || '').slice(0, MAX_TEXT_CHARS);
    let isScannedPdf = false;
    let fileName = '';

    if (req.file) {
      if (!req.file.buffer || req.file.buffer.length === 0) {
        res.status(422).json({ detail: 'Uploaded resume file is empty.' });
        return;
      }
      fileName = req.file.originalname || 'resume';
      rawText = await readResumeFile(fileName, req.file.buffer);
      if (!rawText.trim() && fileName.toLowerCase().endsWith('.pdf')) {
        isScannedPdf = true;
      }
    } else if (req.body?.resumeId) {
      const record = findResumeByIdForUser(String(req.body.resumeId), req.user.id);
      if (!record) {
        res.status(404).json({ detail: 'Saved resume not found.' });
        return;
      }
      profile = {
        ...(record.profileSnapshot || {}),
        ...(record.tailored || {}),
        personal: { ...(record.profileSnapshot?.personal || {}), ...(record.tailored?.personal || {}) },
      };
    } else if (req.body?.profile && typeof req.body.profile === 'object' && !Array.isArray(req.body.profile)) {
      profile = req.body.profile;
    } else if (!rawText.trim()) {
      res.status(422).json({ detail: 'Upload a resume file, select a profile/resume, or paste resume text.' });
      return;
    }

    const report = evaluateAtsResume({ profile, rawText, jdText, title, isScannedPdf, fileName });
    recordUserActivity(req.user.id, {
      eventType: 'ats_resume_checked',
      feature: 'ats_checker',
      meta: { score: report.overallScore, hasJd: Boolean(jdText.trim()), fileName },
    });
    res.json({ report });
  } catch (error) {
    next(error);
  }
}
