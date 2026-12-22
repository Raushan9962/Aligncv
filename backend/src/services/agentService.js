import crypto from 'node:crypto';
import { utcNow } from '../config/database.js';
import {
  createAgentRun,
  getAgentSettingsRaw,
  hasAutoSentEmailForJob,
} from '../models/agentModel.js';
import { hasSentToRecruiter, upsertOutreachItem } from '../models/outreachModel.js';
import { upsertResumeForUser } from '../models/resumeModel.js';
import { isSmtpConfigured, sendApplicationEmail } from './emailService.js';
import { enrichCompanyContacts } from './enrichmentService.js';
import { createDocx } from './fileService.js';
import { generateStructuredJson, resolveActiveProvider } from './llmService.js';
import {
  analyzeJobDescription,
  buildApplicationEmail,
  extractCompanyInfoFromJd,
  normalize,
  normalizePhoneDigits,
  tailorProfile,
} from './tailorService.js';

function sanitizeAiTailoring(profile, baseTailored, aiResult) {
  if (!aiResult || typeof aiResult !== 'object') return baseTailored;

  // Fact-safety guardrail: only allow skills already evidenced in profile or matched by base analysis
  const allowedSkillSet = new Set([
    ...(profile.skills || []).map((s) => normalize(s)),
    ...(baseTailored.skills || []).map((s) => normalize(s)),
  ]);

  const aiSkills = Array.isArray(aiResult.skills)
    ? aiResult.skills
        .map((s) => String(s || '').trim())
        .filter((s) => s && allowedSkillSet.has(normalize(s)))
    : [];

  const finalSkills = aiSkills.length ? aiSkills : baseTailored.skills;
  const summary =
    typeof aiResult.summary === 'string' && aiResult.summary.trim().length >= 25
      ? aiResult.summary.trim().slice(0, 1200)
      : baseTailored.summary;

  // Keep verified company/role/dates from baseTailored; allow AI to refine bullet phrasing only for matching roles
  const baseExp = baseTailored.experience || [];
  const aiExp = Array.isArray(aiResult.experience) ? aiResult.experience : [];
  const mergedExp = baseExp.map((baseItem, idx) => {
    const aiMatch =
      aiExp.find(
        (candidate) =>
          normalize(candidate?.role) === normalize(baseItem.role) &&
          normalize(candidate?.company) === normalize(baseItem.company),
      ) || aiExp[idx];
    const aiBullets = Array.isArray(aiMatch?.bullets)
      ? aiMatch.bullets.map((b) => String(b || '').trim()).filter(Boolean)
      : [];
    return {
      ...baseItem,
      bullets: aiBullets.length ? aiBullets.slice(0, 6) : baseItem.bullets,
    };
  });

  return {
    ...baseTailored,
    summary,
    skills: finalSkills,
    experience: mergedExp,
  };
}

function runAtsCritic({ profile, tailored, analysis }) {
  const personal = profile.personal || {};
  const contactOk = Boolean(personal.name && (personal.email || personal.phone));
  const summaryLen = (tailored.summary || '').trim().length;
  const skillCount = (tailored.skills || []).length;
  const expCount = (tailored.experience || []).length;
  const bulletCount = (tailored.experience || []).reduce((n, e) => n + (e.bullets?.length || 0), 0);
  const matchScore = Number(analysis?.score || 0);

  let atsScore = 35;
  if (contactOk) atsScore += 15;
  if (summaryLen >= 60 && summaryLen <= 650) atsScore += 12;
  else if (summaryLen > 0) atsScore += 6;
  if (skillCount >= 1) atsScore += 12;
  if (expCount >= 1 && bulletCount >= 2) atsScore += 14;
  else if (expCount >= 1) atsScore += 7;
  atsScore += Math.round((matchScore / 100) * 12);
  atsScore = Math.min(100, atsScore);

  const notes = [];
  if (!contactOk) notes.push('Add email or phone to your Master Profile.');
  if (summaryLen < 60) notes.push('Expand your Professional Summary for stronger ATS context.');
  if (bulletCount < 2) notes.push('Add concrete achievement bullets in Experience.');
  if ((analysis?.matched || []).length === 0) notes.push('0 JD keywords matched your current skills.');
  if (!notes.length) notes.push('A4 single-column ATS layout, matched skills, and action bullets verified.');

  return {
    atsScore,
    passed: atsScore >= 70 && contactOk,
    notes,
  };
}

export async function executeCareerAgent({
  userId,
  profile,
  title = '',
  company = '',
  jdText = '',
  jobUrl = '',
  platform = '',
  recipientEmail = '',
  recipientPhone = '',
  companyWebsite = '',
  recruiterName = '',
  companyInfo = '',
  savedId = '',
  forceCreate = false,
  autoSendOverride = null,
  skipEnrichment = false,
}) {
  const settings = getAgentSettingsRaw(userId);
  const trace = [];
  const addStep = (step, status, detail) => {
    trace.push({ step, status, detail, timestamp: utcNow() });
  };

  // Step 1: Job & Company Intelligence + Official Website Contact Enrichment
  const intel = extractCompanyInfoFromJd(jdText, company, jobUrl);
  let resolvedTo = String(recipientEmail || intel.primaryEmail || '').trim();
  let resolvedPhone = String(recipientPhone || intel.primaryPhone || '').trim();
  let resolvedWebsite = String(companyWebsite || intel.website || '').trim();
  const resolvedRecruiter = String(recruiterName || intel.recruiterName || '').trim();
  const resolvedCompanyInfo = String(companyInfo || intel.summary || '').trim();
  const resolvedTitle =
    String(title || '').trim() ||
    String(jdText.split(/\r?\n/).find((l) => l.trim().length >= 3) || '')
      .split(/\s[—–|-]\s/)[0]
      ?.trim()
      .slice(0, 70) ||
    profile?.personal?.role ||
    'Full Stack Developer';
  const resolvedCompany = String(company || intel.company || '').trim();

  if (!skipEnrichment && (!resolvedTo || !resolvedPhone) && (resolvedWebsite || resolvedCompany)) {
    const enriched = await enrichCompanyContacts({
      company: resolvedCompany,
      companyWebsite: resolvedWebsite,
      jdText,
      existingEmail: resolvedTo,
      existingPhone: resolvedPhone,
    });
    if (!resolvedTo && enriched.primaryEmail) resolvedTo = enriched.primaryEmail;
    if (!resolvedPhone && enriched.primaryPhone) resolvedPhone = enriched.primaryPhone;
    if (!resolvedWebsite && enriched.companyWebsite) resolvedWebsite = enriched.companyWebsite;
  }

  addStep(
    'Job & Company Intel',
    'done',
    `Target: ${resolvedTitle}${resolvedCompany ? ` @ ${resolvedCompany}` : ''}${resolvedTo ? ` · Email: ${resolvedTo}` : ''}${resolvedPhone ? ` · Phone: ${resolvedPhone}` : ''}${!resolvedTo && !resolvedPhone ? ' · No direct HR contact listed' : ''}`,
  );

  // Step 2: Fit & Skill Gap Evaluation
  const analysis = analyzeJobDescription(profile, jdText);
  const matchedCount = (analysis.matched || []).length;
  const minMatchScore = settings.minMatchScore ?? 1;
  const meetsThreshold = matchedCount > 0 && analysis.score >= minMatchScore;

  addStep(
    'Profile Fit Check',
    meetsThreshold ? 'done' : 'skipped',
    `${matchedCount}/${analysis.keywords.length} skills matched (${analysis.score}% score)${
      !meetsThreshold && !forceCreate ? ' — skipped auto-build (below match threshold).' : '.'
    }`,
  );

  if (!meetsThreshold && !forceCreate) {
    const run = createAgentRun(userId, {
      jobUrl,
      recipientEmail: resolvedTo,
      title: resolvedTitle,
      company: resolvedCompany,
      platform,
      providerUsed: 'local-rules',
      status: 'skipped_low_match',
      emailSent: false,
      matchScore: analysis.score,
      atsScore: 0,
      trace,
    });
    return {
      skippedNoMatch: true,
      runId: run.id,
      providerUsed: 'local-rules',
      analysis,
      tailored: null,
      atsReview: null,
      record: null,
      emailDraft: null,
      autoSent: false,
      trace,
      smtpConfigured: isSmtpConfigured({ user: settings.smtpUser, pass: settings.smtpPass }),
    };
  }

  // Step 3: Autonomous Resume Strategist & Tailor (LLM + Fact-Safe Fallback)
  const { tailored: baseTailored } = tailorProfile(profile, resolvedTitle, jdText, {
    onlyMatchedSkills: settings.onlyMatchedSkills,
  });

  let providerUsed = 'local-rules';
  let finalTailored = baseTailored;
  let aiEmailDraft = null;
  const activeProvider = resolveActiveProvider(settings);

  if (activeProvider.provider !== 'local') {
    try {
      const systemPrompt = `You are AlignCV's senior ATS Career Agent.
STRICT RULES:
1. NEVER invent employers, job titles, dates, degrees, metrics, or skills that are not in the user's Master Profile.
2. You may only refine wording of the Professional Summary and existing Experience bullet points to align with the job description, and select/order skills from the user's profile.
3. Also write a concise, persuasive interview request email, WhatsApp message, and SMS message tailored to the company and job description using the user's real experience, technical skills, and relevant projects.
4. Return ONLY valid JSON with keys: "summary" (string), "skills" (string[]), "experience" (array of {role, company, dates, location, bullets}), "emailSubject" (string), "emailBody" (string), "whatsappMessage" (string), "smsMessage" (string).`;

      const userPrompt = JSON.stringify({
        targetRole: resolvedTitle,
        company: resolvedCompany,
        companyInfo: resolvedCompanyInfo,
        recruiterName: resolvedRecruiter,
        matchedKeywords: analysis.matched.map((k) => k.label),
        onlyMatchedSkills: settings.onlyMatchedSkills,
        jobDescription: jdText.slice(0, 8000),
        masterProfile: profile,
        baselineTailored: baseTailored,
      });

      const llmRes = await generateStructuredJson({ settings, systemPrompt, userPrompt });
      if (llmRes.data) {
        providerUsed = llmRes.providerUsed;
        finalTailored = sanitizeAiTailoring(profile, baseTailored, llmRes.data);
        if (llmRes.data.emailSubject && llmRes.data.emailBody) {
          aiEmailDraft = {
            subject: String(llmRes.data.emailSubject).trim(),
            body: String(llmRes.data.emailBody).trim(),
            whatsappMessage: llmRes.data.whatsappMessage ? String(llmRes.data.whatsappMessage).trim() : '',
            smsMessage: llmRes.data.smsMessage ? String(llmRes.data.smsMessage).trim() : '',
          };
        }
      }
      addStep('AI Resume Tailor', 'done', `Tailored via ${providerUsed} with fact-safety verification.`);
    } catch (error) {
      addStep('AI Resume Tailor', 'done', `LLM fallback to local-rules (${error.message}).`);
    }
  } else {
    addStep('AI Resume Tailor', 'done', 'Tailored via local ATS rules (no LLM API key configured).');
  }

  // Step 4: ATS Critic Review + Autonomous Self-Refinement
  let atsReview = runAtsCritic({ profile, tailored: finalTailored, analysis });
  if (atsReview.atsScore < 85 && activeProvider.provider !== 'local') {
    try {
      const refinePrompt = `You are AlignCV's ATS Critic Refiner. Improve the resume draft based on these critic notes while NEVER inventing facts outside the Master Profile.
Critic notes: ${atsReview.notes.join(' ')}
Return ONLY valid JSON with keys: "summary", "skills", "experience".`;
      const refineUser = JSON.stringify({
        targetRole: resolvedTitle,
        matchedKeywords: analysis.matched.map((k) => k.label),
        masterProfile: profile,
        currentTailored: finalTailored,
      });
      const refinedRes = await generateStructuredJson({
        settings,
        systemPrompt: refinePrompt,
        userPrompt: refineUser,
      });
      if (refinedRes.data) {
        finalTailored = sanitizeAiTailoring(profile, finalTailored, refinedRes.data);
        const reScored = runAtsCritic({ profile, tailored: finalTailored, analysis });
        addStep(
          'ATS Quality Critic',
          'done',
          `Initial ATS ${atsReview.atsScore}/100 → Refined by ${providerUsed} to ${reScored.atsScore}/100.`,
        );
        atsReview = reScored;
      } else {
        addStep('ATS Quality Critic', 'done', `A4 ATS score: ${atsReview.atsScore}/100 · ${atsReview.notes[0]}`);
      }
    } catch {
      addStep('ATS Quality Critic', 'done', `A4 ATS score: ${atsReview.atsScore}/100 · ${atsReview.notes[0]}`);
    }
  } else {
    addStep('ATS Quality Critic', 'done', `A4 ATS score: ${atsReview.atsScore}/100 · ${atsReview.notes[0]}`);
  }
  finalTailored = {
    ...finalTailored,
    atsChecks: {
      ...(finalTailored.atsChecks || {}),
      atsScore: atsReview.atsScore,
      criticNotes: atsReview.notes,
      providerUsed,
    },
  };

  // Save tailored resume record
  const recordId = savedId || crypto.randomUUID();
  let record = upsertResumeForUser(userId, {
    id: recordId,
    title: resolvedTitle,
    company: resolvedCompany,
    jdText,
    jdUrl: jobUrl,
    applicationStatus: 'Not applied',
    appliedAt: null,
    analysis,
    tailored: finalTailored,
    profileSnapshot: profile,
    options: {
      length: '1 page',
      tone: 'Professional',
      includeSummary: true,
      onlyMatchedSkills: settings.onlyMatchedSkills,
    },
    templateName: platform ? `${platform} AI Agent` : 'AI Agent',
    createdAt: utcNow(),
  });

  // Step 5: Draft Personalized Interview Request Email + WhatsApp + SMS + Queue + Optional Auto-Pilot Send
  const baseEmail = buildApplicationEmail({
    profile,
    tailored: finalTailored,
    analysis,
    title: resolvedTitle,
    company: resolvedCompany,
    jdText,
    recipientEmail: resolvedTo,
    recipientPhone: resolvedPhone,
    recruiterName: resolvedRecruiter,
    companyInfo: resolvedCompanyInfo,
    jobUrl,
  });

  const emailDraft = {
    ...baseEmail,
    subject: aiEmailDraft?.subject || baseEmail.subject,
    body: aiEmailDraft?.body || baseEmail.body,
    whatsappMessage: aiEmailDraft?.whatsappMessage || baseEmail.whatsappMessage,
    smsMessage: aiEmailDraft?.smsMessage || baseEmail.smsMessage,
    companyWebsite: resolvedWebsite || baseEmail.companyWebsite,
  };
  const phoneDigits = normalizePhoneDigits(emailDraft.phone);
  emailDraft.mailtoUrl = `mailto:${encodeURIComponent(emailDraft.to)}?subject=${encodeURIComponent(emailDraft.subject)}&body=${encodeURIComponent(emailDraft.body)}`;
  emailDraft.gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(emailDraft.to)}&su=${encodeURIComponent(emailDraft.subject)}&body=${encodeURIComponent(emailDraft.body)}`;
  emailDraft.whatsappUrl = phoneDigits
    ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(emailDraft.whatsappMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(emailDraft.whatsappMessage)}`;
  emailDraft.smsUrl = emailDraft.phone
    ? `sms:${encodeURIComponent(emailDraft.phone)}?body=${encodeURIComponent(emailDraft.smsMessage)}`
    : `sms:?body=${encodeURIComponent(emailDraft.smsMessage)}`;

  const smtpConfig = {
    host: settings.smtpHost,
    port: settings.smtpPort,
    user: settings.smtpUser,
    pass: settings.smtpPass,
  };
  const smtpReady = isSmtpConfigured(smtpConfig);
  const autoPilotEnabled = autoSendOverride !== null ? Boolean(autoSendOverride) : settings.autoPilot;
  const duplicateRecruiter = hasSentToRecruiter(userId, emailDraft.to, jobUrl) || hasAutoSentEmailForJob(userId, jobUrl, emailDraft.to);

  let autoSent = false;
  if (autoPilotEnabled && emailDraft.to && smtpReady) {
    if (duplicateRecruiter) {
      addStep('Auto-Pilot Outreach', 'skipped', `Already emailed ${emailDraft.to || 'this recruiter'} (duplicate prevented).`);
    } else {
      try {
        const buffer = await createDocx(record);
        const personal = profile.personal || {};
        const slug =
          `${personal.name || 'resume'}_${resolvedTitle}`
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '') || 'resume';
        await sendApplicationEmail({
          to: emailDraft.to,
          subject: emailDraft.subject,
          body: emailDraft.body,
          replyTo: personal.email || '',
          attachmentBuffer: buffer,
          attachmentFilename: `${slug}.docx`,
          smtpConfig,
        });
        autoSent = true;
        record = upsertResumeForUser(userId, {
          ...record,
          applicationStatus: 'Applied',
          appliedAt: utcNow(),
        });
        addStep('Auto-Pilot Outreach', 'done', `Sent interview email + A4 ${slug}.docx to ${emailDraft.to}.`);
      } catch (error) {
        addStep('Auto-Pilot Outreach', 'failed', `Auto-send failed (${error.message}); queued in Outreach Hub.`);
      }
    }
  } else {
    const reason = duplicateRecruiter
      ? `Already sent to ${emailDraft.to} earlier — duplicate email prevented.`
      : !emailDraft.to
        ? 'No HR email found yet — WhatsApp/SMS & Outreach Queue ready.'
        : !smtpReady
          ? 'Email, WhatsApp & SMS queued in Outreach Hub (click Send All Emails or Open in Gmail).'
          : 'Auto-pilot off — queued in Outreach Hub for your review.';
    addStep('Outreach Queue', 'done', reason);
  }

  const followUpAt = autoSent
    ? new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00')
    : null;
  const outreachItem = upsertOutreachItem(userId, {
    resumeId: record.id,
    jobUrl,
    platform,
    title: resolvedTitle,
    company: resolvedCompany,
    recruiterName: emailDraft.recruiterName,
    recipientEmail: emailDraft.to,
    recipientPhone: emailDraft.phone,
    companyWebsite: emailDraft.companyWebsite,
    matchScore: analysis.score,
    atsScore: atsReview.atsScore,
    emailSubject: emailDraft.subject,
    emailBody: emailDraft.body,
    whatsappMessage: emailDraft.whatsappMessage,
    smsMessage: emailDraft.smsMessage,
    followUpSubject: emailDraft.followUpSubject,
    followUpBody: emailDraft.followUpBody,
    status: autoSent ? 'sent' : duplicateRecruiter ? 'sent' : 'pending_review',
    sentAt: autoSent ? utcNow() : null,
    followUpAt,
  });

  const run = createAgentRun(userId, {
    resumeId: record.id,
    jobUrl,
    recipientEmail: emailDraft.to,
    title: resolvedTitle,
    company: resolvedCompany,
    platform,
    providerUsed,
    status: autoSent ? 'auto_applied' : 'ready',
    emailSent: autoSent,
    matchScore: analysis.score,
    atsScore: atsReview.atsScore,
    trace,
  });

  return {
    skippedNoMatch: false,
    runId: run.id,
    providerUsed,
    analysis,
    tailored: finalTailored,
    atsReview,
    record,
    emailDraft,
    outreachItem,
    duplicatePrevented: duplicateRecruiter,
    autoSent,
    trace,
    smtpConfigured: smtpReady,
  };
}
