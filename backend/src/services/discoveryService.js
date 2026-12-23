import crypto from 'node:crypto';
import { getProfileByUserId } from '../models/profileModel.js';
import {
  createDiscoveryJob,
  createNotification,
  getCachedSearch,
  getDiscoveryScheduleForUser,
  listDueDiscoverySchedules,
  setCachedSearch,
  touchScheduleRun,
  updateDiscoveryJob,
} from '../models/discoveryModel.js';
import {
  getJobByIdForUser,
  getUserSourceConfig,
  recordAuditEvent,
  upsertJobForUser,
} from '../models/sourceJobModel.js';
import { executeCareerAgent } from './agentService.js';
import { enrichCompanyContacts } from './enrichmentService.js';
import { analyzeJobDescription, buildCoverLetter } from './tailorService.js';

const USER_AGENT = 'AlignCV-JobDiscovery/1.0 (+https://aligncv.local)';
const DOMAIN_LAST_FETCH = new Map();
const MIN_DOMAIN_GAP_MS = 250;
const DAILY_DISCOVERY_LIMIT = 40;

const BLOCKED_SEARCH_HOSTS = new Set([
  'linkedin.com',
  'www.linkedin.com',
  'in.linkedin.com',
  'indeed.com',
  'www.indeed.com',
  'naukri.com',
  'www.naukri.com',
  'glassdoor.com',
  'www.glassdoor.com',
  'glassdoor.co.in',
  'duckduckgo.com',
  'html.duckduckgo.com',
  'google.com',
  'www.google.com',
  'youtube.com',
  'www.youtube.com',
  'facebook.com',
  'www.facebook.com',
  'twitter.com',
  'x.com',
  'instagram.com',
  'wikipedia.org',
  'en.wikipedia.org',
  'ambitionbox.com',
  'www.ambitionbox.com',
]);

export function isSafeHttpUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (!['http:', 'https:'].includes(u.protocol)) return false;
    const host = u.hostname.toLowerCase();
    const allowLocal = process.env.ALIGNCV_ALLOW_LOCALHOST_FETCH === '1';
    if (!allowLocal) {
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '::1' ||
        host === '0.0.0.0' ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        host.startsWith('169.254.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
        host.endsWith('.local') ||
        host.endsWith('.internal')
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

async function paceDomain(urlStr) {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    const last = DOMAIN_LAST_FETCH.get(host) || 0;
    const elapsed = Date.now() - last;
    if (elapsed < MIN_DOMAIN_GAP_MS) {
      await new Promise((r) => setTimeout(r, MIN_DOMAIN_GAP_MS - elapsed));
    }
    DOMAIN_LAST_FETCH.set(host, Date.now());
  } catch {
    // ignore invalid URL
  }
}

async function safeFetch(url, options = {}, retries = 2) {
  if (!isSafeHttpUrl(url)) {
    throw new Error('Unsafe or unsupported URL blocked');
  }
  let attempt = 0;
  let lastErr = null;
  while (attempt <= retries) {
    attempt += 1;
    await paceDomain(url);
    try {
      const res = await fetch(url, {
        ...options,
        signal: options.signal || AbortSignal.timeout(8000),
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
          ...(options.headers || {}),
        },
      });
      if ((res.status === 429 || res.status >= 500) && attempt <= retries) {
        await new Promise((r) => setTimeout(r, attempt * 350));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt <= retries) {
        await new Promise((r) => setTimeout(r, attempt * 300));
      }
    }
  }
  throw lastErr || new Error('Fetch failed');
}

function stripHtml(html = '') {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|div|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractTitleTag(html = '') {
  const m = String(html || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? stripHtml(m[1]).slice(0, 140) : '';
}

function extractMetaDescription(html = '') {
  const m =
    String(html || '').match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
    String(html || '').match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
  return m ? stripHtml(m[1]).slice(0, 260) : '';
}

function extractCompanyNameFromOrigin(urlStr, pageTitle = '') {
  const cleanedTitle = String(pageTitle || '')
    .split(/[-|—–:]/)[0]
    .replace(/\b(careers|jobs|home|hiring|official site)\b/gi, '')
    .trim();
  if (cleanedTitle && cleanedTitle.length >= 2 && cleanedTitle.length <= 45) return cleanedTitle;
  try {
    const host = new URL(urlStr).hostname.replace(/^www\./i, '');
    const core = host.split('.')[0] || host;
    return core.charAt(0).toUpperCase() + core.slice(1);
  } catch {
    return '';
  }
}

function extractIndustryHint(text = '') {
  const lower = String(text || '').toLowerCase();
  const hints = [
    ['Fintech', /\b(fintech|payments|banking|lending|upi|financial technology)\b/],
    ['AI & ML', /\b(artificial intelligence|machine learning|generative ai|llm|ai platform)\b/],
    ['SaaS / Cloud', /\b(saas|cloud platform|enterprise software|b2b software|devtools)\b/],
    ['E-commerce', /\b(e-commerce|ecommerce|retail tech|marketplace|commerce)\b/],
    ['Healthcare Tech', /\b(healthtech|healthcare|telemedicine|medical software)\b/],
    ['EdTech', /\b(edtech|learning platform|education technology)\b/],
  ];
  for (const [label, regex] of hints) {
    if (regex.test(lower)) return label;
  }
  return '';
}

function extractLinksFromHtml(html = '', baseUrl = '') {
  const links = [];
  const seen = new Set();
  const regex = /<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const rawHref = String(match[1] || '').trim();
    const label = stripHtml(match[2] || '').trim();
    if (!rawHref || /^(mailto:|tel:|javascript:)/i.test(rawHref)) continue;
    try {
      const abs = new URL(rawHref, baseUrl).href;
      if (!isSafeHttpUrl(abs) || seen.has(abs)) continue;
      seen.add(abs);
      links.push({ url: abs, label });
    } catch {
      // ignore invalid link
    }
  }
  return links;
}

function detectAtsFromUrl(urlStr = '') {
  try {
    const u = new URL(urlStr);
    const host = u.hostname.toLowerCase();
    const parts = u.pathname.split('/').filter(Boolean);
    if (host.includes('greenhouse.io') && parts[0]) {
      return { provider: 'greenhouse', slug: parts[0] };
    }
    if (host.includes('lever.co') && parts[0]) {
      return { provider: 'lever', slug: parts[0] };
    }
    if (host.includes('ashbyhq.com') && parts[0]) {
      return { provider: 'ashby', slug: parts[0] };
    }
  } catch {
    // ignore
  }
  return null;
}

function extractJsonLdJobPostings(html = '', pageUrl = '', companyFallback = '', companyWebsite = '') {
  const jobs = [];
  const scriptRegex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1]);
      const items = Array.isArray(parsed) ? parsed : parsed['@graph'] ? parsed['@graph'] : [parsed];
      for (const item of items) {
        if (!item || String(item['@type'] || '').toLowerCase() !== 'jobposting') continue;
        const locObj = Array.isArray(item.jobLocation) ? item.jobLocation[0] : item.jobLocation;
        const locAddr = locObj?.address;
        const locStr =
          typeof locAddr === 'string'
            ? locAddr
            : [locAddr?.addressLocality, locAddr?.addressRegion, locAddr?.addressCountry].filter(Boolean).join(', ') ||
              (item.jobLocationType === 'TELECOMMUTE' ? 'Remote' : '');
        const salaryVal = item.baseSalary?.value;
        const salaryStr = salaryVal
          ? `${item.baseSalary?.currency || ''} ${salaryVal.minValue || salaryVal.value || ''}${salaryVal.maxValue ? `-${salaryVal.maxValue}` : ''}`.trim()
          : '';
        const jobUrl = item.url && isSafeHttpUrl(item.url) ? item.url : pageUrl;
        jobs.push({
          source: 'Company Career Page',
          externalId: String(item.identifier?.value || item.identifier || ''),
          title: String(item.title || '').trim(),
          company: String(item.hiringOrganization?.name || companyFallback || '').trim(),
          companyWebsite: String(item.hiringOrganization?.sameAs || companyWebsite || '').trim(),
          careersUrl: pageUrl,
          location: String(locStr || '').trim(),
          employmentType: String(item.employmentType || '').trim(),
          workMode: item.jobLocationType === 'TELECOMMUTE' ? 'remote' : '',
          salary: salaryStr,
          publishedAt: String(item.datePosted || '').trim(),
          jobUrl,
          applicationUrl: jobUrl,
          jdText: stripHtml(item.description || ''),
        });
      }
    } catch {
      // ignore invalid JSON-LD
    }
  }
  return jobs.filter((j) => j.title);
}

async function fetchRemotiveJobs(searchQuery) {
  try {
    const url = `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(searchQuery)}&limit=15`;
    const res = await safeFetch(url);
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
        workMode: 'remote',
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
    const res = await safeFetch('https://www.arbeitnow.com/api/job-board-api');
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
        workMode: job.remote ? 'remote' : '',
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

async function fetchGreenhouseBoard(boardSlug, meta = {}) {
  try {
    const slug = encodeURIComponent(String(boardSlug || '').trim());
    if (!slug) return { source: 'Greenhouse', ok: false, jobs: [], error: 'Empty board' };
    const res = await safeFetch(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`);
    if (!res.ok) return { source: `Greenhouse:${boardSlug}`, ok: false, jobs: [], error: `HTTP ${res.status}` };
    const data = await res.json().catch(() => ({}));
    return {
      source: `Greenhouse (${boardSlug})`,
      ok: true,
      jobs: (data?.jobs || []).slice(0, 25).map((job) => ({
        source: 'Greenhouse',
        externalId: String(job.id || ''),
        title: String(job.title || '').trim(),
        company: String(meta.company || boardSlug),
        companyWebsite: meta.companyWebsite || '',
        careersUrl: meta.careersUrl || `https://boards.greenhouse.io/${slug}`,
        industry: meta.industry || '',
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

async function fetchLeverSite(siteSlug, meta = {}) {
  try {
    const slug = encodeURIComponent(String(siteSlug || '').trim());
    if (!slug) return { source: 'Lever', ok: false, jobs: [], error: 'Empty site' };
    const res = await safeFetch(`https://api.lever.co/v0/postings/${slug}?mode=json`);
    if (!res.ok) return { source: `Lever:${siteSlug}`, ok: false, jobs: [], error: `HTTP ${res.status}` };
    const data = await res.json().catch(() => []);
    return {
      source: `Lever (${siteSlug})`,
      ok: true,
      jobs: (Array.isArray(data) ? data : []).slice(0, 25).map((job) => ({
        source: 'Lever',
        externalId: String(job.id || ''),
        title: String(job.text || '').trim(),
        company: String(meta.company || siteSlug),
        companyWebsite: meta.companyWebsite || '',
        careersUrl: meta.careersUrl || `https://jobs.lever.co/${slug}`,
        industry: meta.industry || '',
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

async function fetchAshbyBoard(boardName, meta = {}) {
  try {
    const slug = encodeURIComponent(String(boardName || '').trim());
    if (!slug) return { source: 'Ashby', ok: false, jobs: [], error: 'Empty board' };
    const res = await safeFetch(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
    if (!res.ok) return { source: `Ashby:${boardName}`, ok: false, jobs: [], error: `HTTP ${res.status}` };
    const data = await res.json().catch(() => ({}));
    return {
      source: `Ashby (${boardName})`,
      ok: true,
      jobs: (data?.jobs || []).slice(0, 25).map((job) => ({
        source: 'Ashby',
        externalId: String(job.id || ''),
        title: String(job.title || '').trim(),
        company: String(meta.company || boardName),
        companyWebsite: meta.companyWebsite || '',
        careersUrl: meta.careersUrl || `https://jobs.ashbyhq.com/${slug}`,
        industry: meta.industry || '',
        location: String(job.location || '').trim(),
        employmentType: String(job.employmentType || '').trim(),
        salary: '',
        publishedAt: String(job.publishedAt || '').trim(),
        jobUrl: String(job.jobUrl || job.applyUrl || '').trim(),
        applicationUrl: String(job.applyUrl || job.jobUrl || '').trim(),
        jdText: stripHtml(job.descriptionHtml || job.descriptionPlain || ''),
      })),
    };
  } catch (err) {
    return { source: `Ashby:${boardName}`, ok: false, jobs: [], error: err?.message || 'Unavailable' };
  }
}

export async function searchCompaniesOnWeb(query, { maxResults = 6 } = {}) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return { ok: false, provider: 'none', urls: [], error: 'Empty query' };

  const cacheKey = `search:${crypto.createHash('sha1').update(cleanQuery.toLowerCase()).digest('hex')}`;
  const cached = getCachedSearch(cacheKey);
  if (cached) {
    return { ok: true, provider: 'cache', urls: cached.slice(0, maxResults), fromCache: true };
  }

  const urls = [];
  const seenHosts = new Set();
  const addUrl = (rawUrl) => {
    if (!isSafeHttpUrl(rawUrl)) return;
    try {
      const u = new URL(rawUrl);
      const host = u.hostname.toLowerCase();
      const ats = detectAtsFromUrl(rawUrl);
      if (BLOCKED_SEARCH_HOSTS.has(host) && !ats) return;
      const dedupeKey = ats ? `${ats.provider}:${ats.slug}` : `${u.origin}${u.pathname}`;
      if (seenHosts.has(dedupeKey)) return;
      seenHosts.add(dedupeKey);
      urls.push(rawUrl);
    } catch {
      // ignore
    }
  };

  let provider = 'duckduckgo_html';
  try {
    if (process.env.SERPER_API_KEY) {
      provider = 'serper';
      const res = await safeFetch('https://google.serper.dev/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-KEY': process.env.SERPER_API_KEY },
        body: JSON.stringify({ q: `${cleanQuery} careers OR "open positions"`, num: maxResults * 2 }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        for (const item of data?.organic || []) addUrl(item.link);
      }
    } else if (process.env.BRAVE_SEARCH_API_KEY) {
      provider = 'brave';
      const res = await safeFetch(
        `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(`${cleanQuery} careers OR jobs`)}&count=${maxResults * 2}`,
        { headers: { 'X-Subscription-Token': process.env.BRAVE_SEARCH_API_KEY } },
      );
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        for (const item of data?.web?.results || []) addUrl(item.url);
      }
    } else {
      const res = await safeFetch(
        `https://html.duckduckgo.com/html/?q=${encodeURIComponent(`${cleanQuery} careers hiring "open positions"`)}`,
      );
      if (res.ok) {
        const html = await res.text();
        const links = extractLinksFromHtml(html, 'https://html.duckduckgo.com');
        for (const l of links) {
          let target = l.url;
          try {
            const parsed = new URL(l.url);
            if (parsed.hostname.includes('duckduckgo.com') && parsed.searchParams.get('uddg')) {
              target = parsed.searchParams.get('uddg');
            }
          } catch {
            // ignore
          }
          addUrl(target);
        }
      }
    }
  } catch (err) {
    return { ok: false, provider, urls: [], error: err?.message || 'Web search unavailable' };
  }

  if (urls.length) {
    setCachedSearch(cacheKey, cleanQuery, provider, urls, 30);
  }
  return { ok: urls.length > 0, provider, urls: urls.slice(0, maxResults), fromCache: false };
}

export async function crawlCompanyCareerSite(companyUrl, hints = {}) {
  const result = {
    companyWebsite: '',
    companyName: String(hints.companyName || '').trim(),
    industry: '',
    careersUrl: '',
    jobs: [],
    checkedUrls: [],
    errors: [],
  };

  if (!isSafeHttpUrl(companyUrl)) {
    result.errors.push('Invalid or blocked company URL');
    return result;
  }

  const directAts = detectAtsFromUrl(companyUrl);
  if (directAts) {
    const fn =
      directAts.provider === 'greenhouse'
        ? fetchGreenhouseBoard
        : directAts.provider === 'lever'
          ? fetchLeverSite
          : fetchAshbyBoard;
    const atsRes = await fn(directAts.slug, { careersUrl: companyUrl, company: result.companyName || directAts.slug });
    result.careersUrl = companyUrl;
    result.jobs.push(...(atsRes.jobs || []));
    return result;
  }

  const origin = new URL(companyUrl).origin;
  result.companyWebsite = origin;

  let homeHtml = '';
  try {
    const res = await safeFetch(companyUrl);
    if (!res.ok) {
      result.errors.push(`HTTP ${res.status} loading ${companyUrl}`);
      return result;
    }
    homeHtml = await res.text();
    result.checkedUrls.push(companyUrl);
  } catch (err) {
    result.errors.push(err?.message || `Failed to load ${companyUrl}`);
    return result;
  }

  const homeTitle = extractTitleTag(homeHtml);
  const homeDesc = extractMetaDescription(homeHtml);
  const homeText = stripHtml(homeHtml);
  if (!result.companyName) result.companyName = extractCompanyNameFromOrigin(origin, homeTitle);
  result.industry = extractIndustryHint(`${homeTitle} ${homeDesc} ${homeText.slice(0, 1500)}`);

  // 1) Check JSON-LD right on entry URL
  result.jobs.push(...extractJsonLdJobPostings(homeHtml, companyUrl, result.companyName, origin));

  // 2) Navigate to Careers / Jobs / Join Our Team / Work With Us / Open Positions / Recruitment / Current Openings
  const homeLinks = extractLinksFromHtml(homeHtml, companyUrl);
  const careerRegex = /(careers|jobs|join[-_ ]?our[-_ ]?team|work[-_ ]?with[-_ ]?us|open[-_ ]?positions|recruitment|current[-_ ]?openings|hiring)/i;
  const careerPages = [];
  const seenUrls = new Set([companyUrl]);

  for (const link of homeLinks) {
    const ats = detectAtsFromUrl(link.url);
    if (ats) {
      const fn = ats.provider === 'greenhouse' ? fetchGreenhouseBoard : ats.provider === 'lever' ? fetchLeverSite : fetchAshbyBoard;
      const atsRes = await fn(ats.slug, {
        company: result.companyName || ats.slug,
        companyWebsite: origin,
        careersUrl: link.url,
        industry: result.industry,
      });
      result.careersUrl = result.careersUrl || link.url;
      result.jobs.push(...(atsRes.jobs || []));
      continue;
    }
    if ((careerRegex.test(link.url) || careerRegex.test(link.label)) && !seenUrls.has(link.url)) {
      if (new URL(link.url).origin === origin && careerPages.length < 4) {
        seenUrls.add(link.url);
        careerPages.push(link.url);
      }
    }
  }

  if (careerRegex.test(companyUrl)) {
    result.careersUrl = result.careersUrl || companyUrl;
  } else if (careerPages.length) {
    result.careersUrl = result.careersUrl || careerPages[0];
  } else {
    // Probe common fallback career routes if no explicit anchor matched
    for (const suffix of ['/careers', '/jobs', '/join-our-team', '/open-positions']) {
      const probeUrl = `${origin}${suffix}`;
      if (!seenUrls.has(probeUrl) && careerPages.length < 2) {
        careerPages.push(probeUrl);
      }
    }
  }

  const candidateJobLinks = [];
  const jobDetailRegex = /(job|opening|position|role|vacancy|apply|career)/i;
  const inspectPageForJobs = (pageHtml, pageUrl) => {
    const jsonLdJobs = extractJsonLdJobPostings(pageHtml, pageUrl, result.companyName, origin);
    result.jobs.push(...jsonLdJobs);

    const links = extractLinksFromHtml(pageHtml, pageUrl);
    for (const l of links) {
      const ats = detectAtsFromUrl(l.url);
      if (ats) {
        candidateJobLinks.push({ url: l.url, label: l.label, ats, careersUrl: pageUrl });
        continue;
      }
      if (new URL(l.url).origin !== origin) continue;
      if (seenUrls.has(l.url)) continue;
      if (
        (jobDetailRegex.test(l.url) || (l.label.length >= 6 && l.label.length <= 90 && /developer|engineer|designer|manager|intern|analyst|architect|lead|ai|ml|stack/i.test(l.label))) &&
        candidateJobLinks.length < 8
      ) {
        seenUrls.add(l.url);
        candidateJobLinks.push({ url: l.url, label: l.label, careersUrl: pageUrl });
      }
    }
  };

  inspectPageForJobs(homeHtml, companyUrl);

  for (const cUrl of careerPages) {
    try {
      const res = await safeFetch(cUrl);
      if (!res.ok) continue;
      const html = await res.text();
      result.checkedUrls.push(cUrl);
      if (!result.careersUrl && careerRegex.test(cUrl)) result.careersUrl = cUrl;
      inspectPageForJobs(html, cUrl);
    } catch {
      // ignore unreachable career route
    }
  }

  // 3) Visit individual HTML job posting pages (max 6)
  for (const item of candidateJobLinks.slice(0, 6)) {
    if (item.ats) {
      const fn =
        item.ats.provider === 'greenhouse'
          ? fetchGreenhouseBoard
          : item.ats.provider === 'lever'
            ? fetchLeverSite
            : fetchAshbyBoard;
      const atsRes = await fn(item.ats.slug, {
        company: result.companyName || item.ats.slug,
        companyWebsite: origin,
        careersUrl: item.careersUrl,
        industry: result.industry,
      });
      result.jobs.push(...(atsRes.jobs || []));
      continue;
    }

    try {
      const res = await safeFetch(item.url);
      if (!res.ok) continue;
      const html = await res.text();
      result.checkedUrls.push(item.url);
      const ld = extractJsonLdJobPostings(html, item.url, result.companyName, origin);
      if (ld.length) {
        result.jobs.push(...ld.map((j) => ({ ...j, careersUrl: j.careersUrl || item.careersUrl || result.careersUrl })));
        continue;
      }

      const text = stripHtml(html);
      if (text.length < 80 || !/(responsibilit|requirement|qualification|experience|skills|apply)/i.test(text)) {
        continue;
      }
      const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
      const extractedTitle = (h1Match ? stripHtml(h1Match[1]) : '') || item.label || extractTitleTag(html);
      if (!extractedTitle || /^(careers|jobs|home|about|contact)$/i.test(extractedTitle.trim())) continue;

      const applyLink = extractLinksFromHtml(html, item.url).find((l) => /apply/i.test(l.label) || /apply/i.test(l.url));
      const locMatch = text.match(/(?:location|based in|office)\s*[:\-]\s*([^\n|]{2,60})/i);
      const idMatch = text.match(/(?:job\s*id|req(?:uisition)?\s*(?:id|#|no\.?))\s*[:\-#]*\s*([A-Za-z0-9_-]{2,24})/i);
      const typeMatch = text.match(/\b(full[- ]?time|part[- ]?time|contract|internship)\b/i);
      const modeMatch = text.match(/\b(remote|hybrid|on[- ]?site|onsite)\b/i);

      result.jobs.push({
        source: 'Company Career Page',
        externalId: idMatch ? idMatch[1].trim() : '',
        title: extractedTitle.slice(0, 120),
        company: result.companyName,
        companyWebsite: origin,
        careersUrl: result.careersUrl || item.careersUrl || companyUrl,
        industry: result.industry,
        location: locMatch ? locMatch[1].trim() : '',
        employmentType: typeMatch ? typeMatch[1].trim() : '',
        workMode: modeMatch ? modeMatch[1].trim().toLowerCase().replace('on-site', 'onsite') : '',
        salary: '',
        publishedAt: '',
        jobUrl: item.url,
        applicationUrl: applyLink?.url || item.url,
        jdText: text.slice(0, 20000),
      });
    } catch {
      // skip failed job detail
    }
  }

  // Deduplicate within site
  const seenJobUrls = new Set();
  result.jobs = result.jobs.filter((j) => {
    if (!j.jobUrl || seenJobUrls.has(j.jobUrl)) return false;
    seenJobUrls.add(j.jobUrl);
    return true;
  });

  return result;
}

export async function discoverAndQueueJobs({
  userId,
  profile,
  query = '',
  filters = {},
  maxJobs = 5,
  queueToOutreach = true,
  enrichContacts = true,
  companyUrls = [],
  includeWebDiscovery = true,
  onProgress = null,
}) {
  const limit = Math.max(1, Math.min(20, Number(maxJobs || 5)));
  const role = String(query || filters.role || profile?.personal?.role || 'Full Stack Developer').trim();
  const topSkills = Array.isArray(profile?.skills) ? profile.skills.slice(0, 3).join(' ') : '';
  const config = getUserSourceConfig(userId);
  const minMatchScore = Number(filters.minMatchScore ?? filters.minScore ?? 0);

  const sourceTasks = [];
  if (config.sources.includes('remotive')) {
    sourceTasks.push(fetchRemotiveJobs(role));
  }
  if (config.sources.includes('arbeitnow')) {
    sourceTasks.push(fetchArbeitnowJobs());
  }
  if (config.sources.includes('greenhouse')) {
    for (const board of config.greenhouseBoards) {
      sourceTasks.push(fetchGreenhouseBoard(board));
    }
  }
  if (config.sources.includes('lever')) {
    for (const site of config.leverSites) {
      sourceTasks.push(fetchLeverSite(site));
    }
  }
  if (config.sources.includes('ashby')) {
    for (const board of config.ashbyBoards) {
      sourceTasks.push(fetchAshbyBoard(board));
    }
  }

  const targetCompanySites = Array.isArray(companyUrls) ? [...companyUrls] : [];
  let webSearchInfo = { provider: 'disabled', urls: [], ok: false };
  if (includeWebDiscovery && config.sources.length > 0 && targetCompanySites.length < 4) {
    const searchQ = [role, topSkills, filters.location || profile?.personal?.preferredLocations || '']
      .filter(Boolean)
      .join(' ')
      .trim();
    webSearchInfo = await searchCompaniesOnWeb(searchQ, { maxResults: 4 });
    for (const u of webSearchInfo.urls || []) {
      if (!targetCompanySites.includes(u)) targetCompanySites.push(u);
    }
  }

  const results = await Promise.all(sourceTasks);
  const sourceStatus = results.map((r) => ({ source: r.source, ok: r.ok, count: r.jobs.length, error: r.error || null }));

  if (targetCompanySites.length) {
    let crawledJobsCount = 0;
    const crawlErrors = [];
    for (const siteUrl of targetCompanySites.slice(0, 5)) {
      const crawled = await crawlCompanyCareerSite(siteUrl);
      crawledJobsCount += crawled.jobs.length;
      if (crawled.errors.length) crawlErrors.push(...crawled.errors);
      results.push({ source: 'Company Career Page', ok: crawled.jobs.length > 0, jobs: crawled.jobs });
    }
    sourceStatus.push({
      source: `Company Career Pages (${targetCompanySites.length} visited via ${webSearchInfo.provider})`,
      ok: crawledJobsCount > 0,
      count: crawledJobsCount,
      error: crawlErrors[0] || null,
    });
  }

  if (typeof onProgress === 'function') {
    onProgress({ totalSources: sourceStatus.length, processedSources: sourceStatus.length });
  }

  const combined = results.flatMap((r) => r.jobs || []);
  const locFilter = String(filters.location || '').trim().toLowerCase();
  const empFilter = String(filters.employmentType || '').trim().toLowerCase();
  const modeFilter = String(filters.workMode || '').trim().toLowerCase();
  const expFilter = String(filters.experience || '').trim().toLowerCase();
  const skillFilter = String(filters.skill || filters.skills || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const maxAgeDays = Number(filters.postedWithinDays || 0);
  const cutoffMs = maxAgeDays > 0 ? Date.now() - maxAgeDays * 24 * 60 * 60 * 1000 : 0;

  const scored = combined
    .filter((job) => job.title && job.jdText && job.jobUrl)
    .map((job) => ({
      ...job,
      analysis: analyzeJobDescription(profile, job.jdText, {
        title: job.title,
        weights: config.matchWeights,
      }),
    }))
    .filter((job) => {
      if (minMatchScore > 0 && job.analysis.score < minMatchScore) return false;
      if (job.analysis.score < 5) return false;
      if (locFilter && !job.location.toLowerCase().includes(locFilter)) return false;
      if (empFilter && !job.employmentType.toLowerCase().includes(empFilter)) return false;
      if (modeFilter) {
        const wm = `${job.workMode || ''} ${job.analysis.detectedWorkMode || ''} ${job.location} ${job.employmentType}`.toLowerCase();
        if (!wm.includes(modeFilter)) return false;
      }
      if (expFilter && !`${job.analysis.facts?.experienceRequirement || ''} ${job.title}`.toLowerCase().includes(expFilter)) {
        return false;
      }
      if (skillFilter.length) {
        const hay = `${job.title} ${job.jdText}`.toLowerCase();
        if (!skillFilter.some((sk) => hay.includes(sk))) return false;
      }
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
      workMode: job.workMode || job.analysis.detectedWorkMode || '',
      skills: job.analysis.keywords.map((k) => k.label),
      missingSkills: job.analysis.missing.map((m) => m.label),
      matchScore: job.analysis.score,
      matchExplanation: job.analysis.explanation,
      unknownFields: job.analysis.unknownFields,
      status: 'matched',
    });
    deduped.push({ raw: job, saved: savedJob });
  }

  const selected = deduped.slice(0, limit);
  const processed = [];

  for (const { raw: job, saved: savedJob } of selected) {
    try {
      if (queueToOutreach) {
        const res = await executeCareerAgent({
          userId,
          profile,
          title: job.title,
          company: job.company,
          location: job.location,
          jdText: job.jdText,
          jobUrl: job.jobUrl,
          platform: job.source,
          companyWebsite: job.companyWebsite || '',
          forceCreate: false,
          autoSendOverride: false,
        });
        upsertJobForUser(userId, {
          ...savedJob,
          outreachId: res.outreachItem?.id || '',
          resumeId: res.record?.id || '',
          recipientEmail: res.emailDraft?.to || '',
          recipientPhone: res.emailDraft?.phone || '',
          recruiterName: res.emailDraft?.recruiterName || '',
          companyWebsite: res.emailDraft?.companyWebsite || job.companyWebsite || '',
          careersUrl: res.outreachItem?.careersUrl || job.careersUrl || '',
          contactFormUrl: res.outreachItem?.contactFormUrl || '',
          contactType: res.outreachItem?.contactType || 'none',
          contactSourceUrl: res.outreachItem?.contactSourceUrl || '',
          discoveryStatus: res.outreachItem?.discoveryStatus || 'no_public_contact_found',
          relevanceScore: res.outreachItem?.relevanceScore || 0,
          status: res.outreachItem ? 'queued' : 'matched',
        });
        processed.push({
          jobId: savedJob.id,
          title: job.title,
          company: job.company,
          platform: job.source,
          location: job.location,
          salary: savedJob.salary,
          jobUrl: job.jobUrl,
          companyWebsite: res.emailDraft?.companyWebsite || job.companyWebsite || '',
          careersUrl: res.outreachItem?.careersUrl || job.careersUrl || '',
          matchScore: res.analysis?.score ?? job.analysis.score,
          atsScore: res.atsReview?.atsScore ?? 0,
          recipientEmail: res.emailDraft?.to || '',
          recipientPhone: res.emailDraft?.phone || '',
          contactType: res.outreachItem?.contactType || 'none',
          contactSourceUrl: res.outreachItem?.contactSourceUrl || '',
          discoveryStatus: res.outreachItem?.discoveryStatus || 'no_public_contact_found',
          verificationStatus: res.outreachItem?.verificationStatus || 'not_found',
          resumeId: res.record?.id || '',
          outreachId: res.outreachItem?.id || '',
          providerUsed: res.providerUsed,
        });
      } else if (enrichContacts) {
        const contact = await enrichCompanyContacts({
          userId,
          company: job.company,
          jobTitle: job.title,
          jobLocation: job.location,
          companyWebsite: job.companyWebsite || '',
          jdText: job.jdText,
          jobUrl: job.jobUrl,
        });
        const updated = upsertJobForUser(userId, {
          ...savedJob,
          companyWebsite: contact.companyWebsite || job.companyWebsite || '',
          careersUrl: contact.careersUrl || job.careersUrl || '',
          contactFormUrl: contact.contactFormUrl || '',
          recipientEmail: contact.primaryEmail || '',
          recipientPhone: contact.primaryPhone || '',
          recruiterName: contact.recruiterName || '',
          contactType: contact.contactType || 'none',
          contactSourceUrl: contact.contactSourceUrl || '',
          discoveryStatus: contact.discoveryStatus || 'no_public_contact_found',
          relevanceScore: contact.relevanceScore || 0,
        });
        processed.push({
          jobId: updated.id,
          title: updated.title,
          company: updated.company,
          platform: updated.source,
          location: updated.location,
          salary: updated.salary,
          jobUrl: updated.jobUrl,
          companyWebsite: updated.companyWebsite,
          careersUrl: updated.careersUrl,
          matchScore: updated.matchScore,
          recipientEmail: updated.recipientEmail,
          recipientPhone: updated.recipientPhone,
          contactType: updated.contactType,
          contactSourceUrl: updated.contactSourceUrl,
          discoveryStatus: updated.discoveryStatus,
        });
      }
    } catch (err) {
      console.error(`[AlignCV Discovery] Skipping ${job.title}:`, err?.message || err);
    }
  }

  if (deduped.length > 0) {
    createNotification(userId, {
      kind: 'discovery',
      title: `Discovered ${deduped.length} matching job${deduped.length === 1 ? '' : 's'} for ${role}`,
      message: `${processed.length} job${processed.length === 1 ? '' : 's'} enriched with contact research and saved to AI Job Discovery.`,
      meta: { query: role, matchedCount: deduped.length, queuedCount: processed.length },
    });
  }

  recordAuditEvent(userId, {
    eventType: 'job_discovery',
    entityType: 'jobs',
    summary: `Scanned ${combined.length} jobs for "${role}", matched ${deduped.length}, processed ${processed.length}`,
    meta: { sourceStatus, minMatchScore },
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

export function generateJobCoverLetter({ userId, jobId, profile, recruiterName = '' }) {
  const job = getJobByIdForUser(jobId, userId);
  if (!job) return null;
  const coverLetter = buildCoverLetter({
    profile,
    title: job.title,
    company: job.company,
    location: job.location,
    jdText: job.jdText,
    recruiterName: recruiterName || job.recruiterName || '',
  });
  const updated = upsertJobForUser(userId, { ...job, coverLetter });
  recordAuditEvent(userId, {
    eventType: 'cover_letter_generated',
    entityType: 'job',
    entityId: job.id,
    summary: `Generated tailored cover letter for ${job.title}${job.company ? ` at ${job.company}` : ''}`,
  });
  return updated;
}

export function startDiscoveryBackgroundJob({
  userId,
  profile,
  query = '',
  filters = {},
  maxJobs = 5,
  queueToOutreach = true,
  companyUrls = [],
  includeWebDiscovery = true,
}) {
  const schedule = getDiscoveryScheduleForUser(userId);
  if (schedule.dailyRunsCount >= DAILY_DISCOVERY_LIMIT) {
    const err = new Error(`Daily discovery run limit (${DAILY_DISCOVERY_LIMIT}) reached. Try again tomorrow.`);
    err.status = 429;
    throw err;
  }

  const jobRecord = createDiscoveryJob(userId, query || profile?.personal?.role || 'Full Stack Developer');

  queueMicrotask(async () => {
    try {
      updateDiscoveryJob(jobRecord.id, userId, { status: 'running' });
      const res = await discoverAndQueueJobs({
        userId,
        profile,
        query,
        filters,
        maxJobs,
        queueToOutreach,
        companyUrls,
        includeWebDiscovery,
        onProgress: (p) => updateDiscoveryJob(jobRecord.id, userId, p),
      });
      touchScheduleRun(userId, { status: 'completed', foundCount: res.matchedCount });
      updateDiscoveryJob(jobRecord.id, userId, {
        status: 'completed',
        foundCount: res.matchedCount,
        queuedCount: res.queuedCount,
        skippedCount: Math.max(0, (res.totalScanned || 0) - (res.matchedCount || 0)),
        result: res,
      });
    } catch (err) {
      touchScheduleRun(userId, { status: 'failed', foundCount: 0 });
      updateDiscoveryJob(jobRecord.id, userId, {
        status: 'failed',
        errors: [err?.message || 'Discovery job failed'],
      });
    }
  });

  return jobRecord;
}

let schedulerTimer = null;

export async function runDueDiscoverySchedulesTick() {
  const due = listDueDiscoverySchedules(3);
  const results = [];
  for (const sched of due) {
    if (sched.dailyRunsCount >= DAILY_DISCOVERY_LIMIT) continue;
    const storedProfile = getProfileByUserId(sched.userId);
    if (!storedProfile?.profile) {
      touchScheduleRun(sched.userId, { status: 'skipped_no_profile', foundCount: 0 });
      continue;
    }
    try {
      const res = await discoverAndQueueJobs({
        userId: sched.userId,
        profile: storedProfile.profile,
        query: sched.preferredQuery || storedProfile.profile?.personal?.role || '',
        filters: {
          minMatchScore: sched.minMatchScore,
          workMode: sched.workMode,
          location: sched.location,
        },
        maxJobs: 4,
        queueToOutreach: true,
        includeWebDiscovery: true,
      });
      touchScheduleRun(sched.userId, { status: 'completed', foundCount: res.matchedCount });
      results.push({ userId: sched.userId, matchedCount: res.matchedCount });
    } catch {
      touchScheduleRun(sched.userId, { status: 'failed', foundCount: 0 });
    }
  }
  return results;
}

export function startDiscoveryScheduler() {
  if (schedulerTimer || process.env.NODE_ENV === 'test' || process.env.ALIGNCV_DISABLE_SCHEDULER === '1') {
    return schedulerTimer;
  }
  schedulerTimer = setInterval(() => {
    runDueDiscoverySchedulesTick().catch((err) => {
      console.error('[AlignCV Scheduler] Tick error:', err?.message || err);
    });
  }, 60 * 1000);
  if (typeof schedulerTimer.unref === 'function') schedulerTimer.unref();
  return schedulerTimer;
}
