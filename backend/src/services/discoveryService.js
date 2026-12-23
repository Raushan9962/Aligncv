import { getUserSourceConfig, recordAuditEvent, upsertJobForUser } from '../models/sourceJobModel.js';
import { executeCareerAgent } from './agentService.js';
import { analyzeJobDescription } from './tailorService.js';

function stripHtml(html = '') {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|div|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function fetchRemotiveJobs(searchQuery) {
  try {
    const url = `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(searchQuery)}&limit=15`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'AlignCV-Agent/1.0' } });
    if (!res.ok) return { source: 'Remotive', ok: false, jobs: [], error: `HTTP ${res.status}` };
    const data = await res.json().catch(() => ({}));
    return {
      source: 'Remotive',
      ok: true,
      jobs: (data?.jobs || []).map((job) => ({
        source: 'Remotive',
        externalId: String(job.id || ''),
        title: String(job.title || '').trim(),
        company: String(job.company_name || '').trim(),
        location: String(job.candidate_required_location || 'Remote').trim(),
        employmentType: String(job.job_type || 'Full-time').trim(),
        salary: String(job.salary || '').trim(),
        publishedAt: String(job.publication_date || '').trim(),
        jobUrl: String(job.url || '').trim(),
        applicationUrl: String(job.url || '').trim(),
        jdText: stripHtml(job.description || ''),
      })),
    };
  } catch (err) {
    return { source: 'Remotive', ok: false, jobs: [], error: err?.message || 'Unavailable' };
  }
}

async function fetchArbeitnowJobs() {
  try {
    const res = await fetch('https://www.arbeitnow.com/api/job-board-api', {
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': 'AlignCV-Agent/1.0' },
    });
    if (!res.ok) return { source: 'Arbeitnow', ok: false, jobs: [], error: `HTTP ${res.status}` };
    const data = await res.json().catch(() => ({}));
    return {
      source: 'Arbeitnow',
      ok: true,
      jobs: (data?.data || []).slice(0, 60).map((job) => ({
        source: 'Arbeitnow',
        externalId: String(job.slug || ''),
        title: String(job.title || '').trim(),
        company: String(job.company_name || '').trim(),
        location: String(job.location || (job.remote ? 'Remote' : '')).trim(),
        employmentType: job.remote ? 'Remote' : 'On-site/Hybrid',
        salary: '',
        publishedAt: job.created_at ? new Date(job.created_at * 1000).toISOString() : '',
        jobUrl: String(job.url || '').trim(),
        applicationUrl: String(job.url || '').trim(),
        jdText: stripHtml(`${job.description || ''}\nSkills: ${(job.tags || []).join(', ')}`),
      })),
    };
  } catch (err) {
    return { source: 'Arbeitnow', ok: false, jobs: [], error: err?.message || 'Unavailable' };
  }
}

async function fetchGreenhouseBoard(boardSlug) {
  try {
    const slug = encodeURIComponent(String(boardSlug || '').trim());
    if (!slug) return { source: 'Greenhouse', ok: false, jobs: [], error: 'Empty board' };
    const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { source: `Greenhouse:${boardSlug}`, ok: false, jobs: [], error: `HTTP ${res.status}` };
    const data = await res.json().catch(() => ({}));
    return {
      source: `Greenhouse (${boardSlug})`,
      ok: true,
      jobs: (data?.jobs || []).slice(0, 25).map((job) => ({
        source: 'Greenhouse',
        externalId: String(job.id || ''),
        title: String(job.title || '').trim(),
        company: String(boardSlug),
        location: String(job.location?.name || '').trim(),
        employmentType: '',
        salary: '',
        publishedAt: String(job.updated_at || '').trim(),
        jobUrl: String(job.absolute_url || '').trim(),
        applicationUrl: String(job.absolute_url || '').trim(),
        jdText: stripHtml(job.content || ''),
      })),
    };
  } catch (err) {
    return { source: `Greenhouse:${boardSlug}`, ok: false, jobs: [], error: err?.message || 'Unavailable' };
  }
}

async function fetchLeverSite(siteSlug) {
  try {
    const slug = encodeURIComponent(String(siteSlug || '').trim());
    if (!slug) return { source: 'Lever', ok: false, jobs: [], error: 'Empty site' };
    const res = await fetch(`https://api.lever.co/v0/postings/${slug}?mode=json`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { source: `Lever:${siteSlug}`, ok: false, jobs: [], error: `HTTP ${res.status}` };
    const data = await res.json().catch(() => []);
    return {
      source: `Lever (${siteSlug})`,
      ok: true,
      jobs: (Array.isArray(data) ? data : []).slice(0, 25).map((job) => ({
        source: 'Lever',
        externalId: String(job.id || ''),
        title: String(job.text || '').trim(),
        company: String(siteSlug),
        location: String(job.categories?.location || '').trim(),
        employmentType: String(job.categories?.commitment || '').trim(),
        salary: '',
        publishedAt: job.createdAt ? new Date(job.createdAt).toISOString() : '',
        jobUrl: String(job.hostedUrl || '').trim(),
        applicationUrl: String(job.applyUrl || job.hostedUrl || '').trim(),
        jdText: stripHtml(`${job.descriptionPlain || job.description || ''}\n${(job.lists || []).map((l) => `${l.text}: ${l.content}`).join('\n')}`),
      })),
    };
  } catch (err) {
    return { source: `Lever:${siteSlug}`, ok: false, jobs: [], error: err?.message || 'Unavailable' };
  }
}

async function fetchAshbyBoard(boardName) {
  try {
    const slug = encodeURIComponent(String(boardName || '').trim());
    if (!slug) return { source: 'Ashby', ok: false, jobs: [], error: 'Empty board' };
    const res = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${slug}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { source: `Ashby:${boardName}`, ok: false, jobs: [], error: `HTTP ${res.status}` };
    const data = await res.json().catch(() => ({}));
    return {
      source: `Ashby (${boardName})`,
      ok: true,
      jobs: (data?.jobs || []).slice(0, 25).map((job) => ({
        source: 'Ashby',
        externalId: String(job.id || ''),
        title: String(job.title || '').trim(),
        company: String(boardName),
        location: String(job.location || '').trim(),
        employmentType: String(job.employmentType || '').trim(),
        salary: String(job.compensation?.compensationTierSummary || '').trim(),
        publishedAt: String(job.publishedAt || '').trim(),
        jobUrl: String(job.jobUrl || '').trim(),
        applicationUrl: String(job.applyUrl || job.jobUrl || '').trim(),
        jdText: stripHtml(job.descriptionPlain || job.descriptionHtml || ''),
      })),
    };
  } catch (err) {
    return { source: `Ashby:${boardName}`, ok: false, jobs: [], error: err?.message || 'Unavailable' };
  }
}

export async function discoverAndQueueJobs({ userId, profile, query = '', filters = {}, maxJobs = 20, queueToOutreach = true }) {
  const sourceCfg = getUserSourceConfig(userId);
  const enabledSources = new Set(Array.isArray(filters.sources) && filters.sources.length ? filters.sources : sourceCfg.sources);
  const role = String(query || profile?.personal?.role || (profile?.skills || []).slice(0, 3).join(' ') || 'Full Stack Developer').trim();
  const limit = Math.max(1, Math.min(25, Number(maxJobs) || 20));

  const tasks = [];
  if (enabledSources.has('remotive')) tasks.push(fetchRemotiveJobs(role));
  if (enabledSources.has('arbeitnow')) tasks.push(fetchArbeitnowJobs());
  if (enabledSources.has('greenhouse')) {
    for (const board of sourceCfg.greenhouseBoards.slice(0, 3)) tasks.push(fetchGreenhouseBoard(board));
  }
  if (enabledSources.has('lever')) {
    for (const site of sourceCfg.leverSites.slice(0, 3)) tasks.push(fetchLeverSite(site));
  }
  if (enabledSources.has('ashby')) {
    for (const board of sourceCfg.ashbyBoards.slice(0, 3)) tasks.push(fetchAshbyBoard(board));
  }

  const feedResults = await Promise.all(tasks);
  const sourceStatus = feedResults.map((r) => ({ source: r.source, ok: r.ok, count: r.jobs.length, error: r.error || null }));
  const combined = feedResults.flatMap((r) => r.jobs).filter((j) => j.title && j.jobUrl && j.jdText.length >= 60);

  const locFilter = String(filters.location || '').trim().toLowerCase();
  const empFilter = String(filters.employmentType || '').trim().toLowerCase();
  const skillFilter = String(filters.skill || '').trim().toLowerCase();
  const salaryOnly = Boolean(filters.salaryDisclosedOnly);
  const postedDays = Number(filters.postedWithinDays || 0);
  const cutoffMs = postedDays > 0 ? Date.now() - postedDays * 24 * 60 * 60 * 1000 : 0;

  const scored = combined
    .map((job) => {
      const analysis = analyzeJobDescription(profile, `${job.title}\n${job.jdText}`, {
        title: job.title,
        weights: sourceCfg.matchWeights,
      });
      return { ...job, analysis };
    })
    .filter((job) => {
      if ((job.analysis.matched || []).length === 0 || job.analysis.score <= 0) return false;
      if (locFilter && !job.location.toLowerCase().includes(locFilter)) return false;
      if (empFilter && !`${job.employmentType} ${job.location} ${job.jdText.slice(0, 500)}`.toLowerCase().includes(empFilter)) return false;
      if (skillFilter && !job.analysis.matched.some((k) => k.label.toLowerCase().includes(skillFilter)) && !job.jdText.toLowerCase().includes(skillFilter)) return false;
      if (salaryOnly && !job.salary && !job.analysis.facts?.salary) return false;
      if (cutoffMs && job.publishedAt) {
        const ts = Date.parse(job.publishedAt);
        if (!Number.isNaN(ts) && ts < cutoffMs) return false;
      }
      return true;
    })
    .sort((a, b) => b.analysis.score - a.analysis.score || b.analysis.matched.length - a.analysis.matched.length);

  const seenUrls = new Set();
  const deduped = [];
  for (const job of scored) {
    if (seenUrls.has(job.jobUrl)) continue;
    seenUrls.add(job.jobUrl);
    const savedJob = upsertJobForUser(userId, {
      ...job,
      salary: job.salary || job.analysis.facts?.salary || '',
      experienceReq: job.analysis.facts?.experienceRequirement || '',
      skills: job.analysis.keywords.map((k) => k.label),
      matchScore: job.analysis.score,
      matchExplanation: job.analysis.explanation,
      unknownFields: job.analysis.unknownFields,
      status: 'matched',
    });
    deduped.push({ raw: job, saved: savedJob });
  }

  const selected = deduped.slice(0, limit);
  const processed = [];

  if (queueToOutreach) {
    for (const { raw: job, saved: savedJob } of selected) {
      try {
        const res = await executeCareerAgent({
          userId,
          profile,
          title: job.title,
          company: job.company,
          jdText: job.jdText,
          jobUrl: job.jobUrl,
          platform: job.source,
          forceCreate: false,
          autoSendOverride: false,
        });
        upsertJobForUser(userId, { ...savedJob, status: res.outreachItem ? 'queued' : 'matched' });
        processed.push({
          jobId: savedJob.id,
          title: job.title,
          company: job.company,
          platform: job.source,
          location: job.location,
          salary: savedJob.salary,
          jobUrl: job.jobUrl,
          matchScore: res.analysis?.score ?? job.analysis.score,
          atsScore: res.atsReview?.atsScore ?? 0,
          recipientEmail: res.emailDraft?.to || '',
          recipientPhone: res.emailDraft?.phone || '',
          verificationStatus: res.outreachItem?.verificationStatus || 'not_found',
          resumeId: res.record?.id || '',
          outreachId: res.outreachItem?.id || '',
          providerUsed: res.providerUsed,
        });
      } catch (err) {
        console.error(`[AlignCV Discovery] Skipping ${job.title}:`, err?.message || err);
      }
    }
  }

  recordAuditEvent(userId, {
    eventType: 'job_discovery',
    entityType: 'jobs',
    summary: `Scanned ${combined.length} jobs for "${role}", matched ${deduped.length}, queued ${processed.length}`,
    meta: { sourceStatus },
  });

  return {
    query: role,
    totalScanned: combined.length,
    matchedCount: deduped.length,
    queuedCount: processed.length,
    sourceStatus,
    jobs: processed,
  };
}
