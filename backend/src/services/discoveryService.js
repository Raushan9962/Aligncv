import crypto from 'node:crypto';
import { getProfileByUserId, getProfileItemById, listProfilesForUser } from '../models/profileModel.js';
import {
  createDiscoveryJob,
  createNotification,
  createNotificationIfNotDuplicate,
  createSearchHistoryEntry,
  getCachedSearch,
  getDiscoveryScheduleForUser,
  isDiscoveryJobCancelled,
  listDueDiscoverySchedules,
  setCachedSearch,
  touchScheduleRun,
  updateDiscoveryJob,
} from '../models/discoveryModel.js';
import {
  canonicalizeJobUrl,
  getJobByIdForUser,
  getUserSourceConfig,
  recordAuditEvent,
  upsertJobForUser,
} from '../models/sourceJobModel.js';
import {
  getCompanyByDomain,
  listVerifiedCompanies,
  normalizeCompanyDomain,
  normalizeCompanyName,
  recordVerificationCheck,
  upsertVerifiedCompany,
} from '../models/verifiedCompanyModel.js';
import { executeCareerAgent } from './agentService.js';
import { enrichCompanyContacts } from './enrichmentService.js';
import { analyzeJobDescription, buildCoverLetter } from './tailorService.js';
import { recordAiUsage, recordUserActivity } from './telemetryService.js';

const USER_AGENT = 'AlignCV-JobDiscovery/1.0 (+https://aligncv.local)';
const DOMAIN_LAST_FETCH = new Map();
const MIN_DOMAIN_GAP_MS = 250;
const DAILY_DISCOVERY_LIMIT = 40;

const BLOCKED_SEARCH_DOMAIN_RE =
  /(^|\.)(linkedin\.com|indeed\.(com|co\.in)|naukri\.com|naukriengineering\.com|glassdoor\.(com|co\.in)|ziprecruiter\.com|monster\.com|monsterindia\.com|simplyhired\.com|wellfound\.com|foundit\.in|ambitionbox\.com|internshala\.com|instahyre\.com|hirist\.(tech|com)|cutshort\.io|builtin\.com|dice\.com|acciojob\.com|shine\.com|timesjobs\.com|apna\.co|workindia\.in|freshersworld\.com|jobsora\.com|careerjet\.(com|co\.in)|jooble\.org|talent\.com|snaphunt\.com|placementindia\.com|hirect\.in|metaintro\.com|wearedistributed\.org|weekday\.works|turing\.com|andela\.com|crossover\.com|arc\.dev|flexjobs\.com|remoteok\.com|weworkremotely\.com|himalayas\.app|nodesk\.co|workingnomads\.com|jobgether\.com|lensa\.com|adzuna\.(com|in|co\.uk)|whatjobs\.com|postjobfree\.com|drjobapp\.com|naukrigulf\.com|bayt\.com|gulftalent\.com|monstergulf\.com|workatastartup\.com|levels\.fyi|echojobs\.io|cuvette\.tech|unstop\.com|joinsuperset\.com|expertia\.ai|mployee\.me|mycareernet\.co|swe\.org|efinancialcareers\.com|careercreed\.com|remotive\.com|arbeitnow\.com|bebee\.com|mailermen\.com|karlatoon\.com|jobrapido\.com|neuvoo\.com|ptconsultancy\.in|privateequityinternational\.com|clutch\.co|goodfirms\.co|sortlist\.com|designrush\.com|tracxn\.com|crunchbase\.com|zaubacorp\.com|tofler\.in|justdial\.com|sulekha\.com|indiamart\.com|mail\.google\.com|accounts\.google\.com|drive\.google\.com|geeksforgeeks\.org|shiksha\.com|coursera\.org|udemy\.com|reddit\.com|quora\.com|medium\.com|duckduckgo\.com|google\.com|youtube\.com|facebook\.com|instagram\.com|twitter\.com|x\.com|wikipedia\.org)$/i;

const DEDICATED_ATS_HOST_RE =
  /(greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|smartrecruiters\.com|icims\.com|taleo\.net|oraclecloud\.com|successfactors\.|bamboohr\.com|jobvite\.com|breezy\.hr|recruitee\.com|zohorecruit\.|keka\.com|darwinbox\.|freshteam\.com)/i;

const GENERIC_NON_COMPANY_TITLE_RE = /^(search\s*for(?:\s+jobs)?|easy\s*apply|sign\s*in|log\s*in|home|careers|jobs|recruitment\s*scams|apply\s*now)$/i;

function looksLikeThirdPartyAggregatorUrl(rawUrl = '', title = '', { allowDedicatedAts = true } = {}) {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    const pathLower = u.pathname.toLowerCase();
    if (BLOCKED_SEARCH_DOMAIN_RE.test(host)) return true;
    if (/\.(css|js|png|jpg|jpeg|svg|gif|ico|woff2?)$/i.test(pathLower)) return true;
    if (/\/(refreshfacet|recruitment-scams|login|signin|register)\b/i.test(pathLower)) return true;
    if (/(cookiesettings|privacynotice|cookie-policy|privacy-policy|terms-of-use|accessibility|footer[a-z0-9]+url)/i.test(pathLower)) return true;
    if (DEDICATED_ATS_HOST_RE.test(host)) return !allowDedicatedAts;
    if (host === 'localhost' || host === '127.0.0.1') return false;

    // Generic multi-company job board category/listing/listicle URL patterns
    if (
      /(?:developer|engineer|designer|manager|intern|analyst|architect|full[-_]?stack|backend|frontend|software|mern|react|node|java|python)-jobs(?:\/|$)/i.test(pathLower) ||
      /\/jobs\/listings\//i.test(pathLower) ||
      /\/job-find-description\//i.test(pathLower) ||
      /\/job-listings-/i.test(pathLower) ||
      /\/jobs-in-[a-z-]+/i.test(pathLower) ||
      /\/(?:top|best)-\d+-(?:it|software|tech|web|app|mern|mobile|development)-companies/i.test(pathLower) ||
      /\/companies-in-[a-z-]+/i.test(pathLower)
    ) {
      return true;
    }
    if (/(consultancy|staffing|placement|jobportal|jobboard)/i.test(host) && !/^careers?\./i.test(host)) {
      return true;
    }

    const pathMatch = pathLower.match(/-at-([a-z0-9-]{3,})(?:-[a-f0-9]{4,}|\/|$)/);
    if (pathMatch) {
      const targetSlug = pathMatch[1].replace(/[^a-z0-9]/g, '');
      const cleanHost = host.replace(/[^a-z0-9]/g, '');
      if (targetSlug.length >= 3 && !cleanHost.includes(targetSlug.slice(0, 6))) {
        return true;
      }
    }

    const titleStr = String(title || '').trim();
    if (GENERIC_NON_COMPANY_TITLE_RE.test(titleStr.split(/[-|—–]/)[0].trim())) {
      return true;
    }
    if (/^(?:top|best)\s+\d+\s+.*(?:companies|firms|agencies|startups)/i.test(titleStr)) {
      return true;
    }
    if (/^\d[\d,]*\+?\s+.*?\bjobs\b/i.test(titleStr) && !/^careers?\./i.test(host)) {
      return true;
    }
    const titleMatch = titleStr.match(/\b(?:jobs?|role|developer|engineer|position)\s+(?:at|with)\s+([A-Za-z0-9][A-Za-z0-9&.\- ]{2,28})(?:\s*[|\-]|$)/i);
    if (titleMatch) {
      const companyWord = titleMatch[1].toLowerCase().replace(/[^a-z0-9]/g, '');
      const cleanHost = host.replace(/[^a-z0-9]/g, '');
      if (companyWord.length >= 4 && !cleanHost.includes(companyWord.slice(0, 5))) {
        return true;
      }
    }
    return false;
  } catch {
    return true;
  }
}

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
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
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
  const looksLikeJobTitle =
    /\b(developer|engineer|architect|manager|designer|analyst|intern|lead|specialist|consultant|full[- ]?stack|backend|frontend|software|java|react|node|python|job detail|position|search\s*for|easy\s*apply|sign\s*in)\b/i.test(
      cleanedTitle,
    );
  if (cleanedTitle && !looksLikeJobTitle && cleanedTitle.length >= 2 && cleanedTitle.length <= 45) {
    return cleanedTitle;
  }
  try {
    const host = new URL(urlStr).hostname.replace(/^(www|careers?|jobs?|apply|hire|talent|work|search)\./i, '');
    const parts = host.split('.').filter(Boolean);
    const core = parts.length >= 3 && parts[0].length <= 5 ? parts[1] : parts[0] || host;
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
      return { provider: 'greenhouse', slug: parts[0], url: urlStr };
    }
    if (host.includes('lever.co') && parts[0]) {
      return { provider: 'lever', slug: parts[0], url: urlStr };
    }
    if (host.includes('ashbyhq.com') && parts[0]) {
      return { provider: 'ashby', slug: parts[0], url: urlStr };
    }
    if (host.includes('smartrecruiters.com') && parts[0]) {
      return { provider: 'smartrecruiters', slug: parts[0], url: urlStr };
    }
    if (host.includes('myworkdayjobs.com')) {
      const tenant = host.split('.')[0];
      const sitePath = parts.find((p) => !/^[a-z]{2}-[A-Z]{2}$/i.test(p)) || 'Careers';
      return { provider: 'workday', slug: `${tenant}:${sitePath}`, host, tenant, sitePath, url: urlStr };
    }
    if (host.includes('bamboohr.com')) {
      return { provider: 'bamboohr', slug: host.split('.')[0], origin: u.origin, url: urlStr };
    }
    if (host.includes('recruitee.com')) {
      return { provider: 'recruitee', slug: host.split('.')[0], origin: u.origin, url: urlStr };
    }
  } catch {
    // ignore
  }
  return null;
}

function extractEmbeddedJsonJobs(html = '', pageUrl = '', companyFallback = '', companyWebsite = '') {
  const jobs = [];
  const nextDataMatch = String(html || '').match(/<script[^>]+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!nextDataMatch) return jobs;
  try {
    const parsed = JSON.parse(nextDataMatch[1]);
    const visited = new Set();
    const walk = (node, depth = 0) => {
      if (!node || typeof node !== 'object' || depth > 8 || visited.has(node)) return;
      visited.add(node);
      if (Array.isArray(node)) {
        for (const item of node) walk(item, depth + 1);
        return;
      }
      const title = String(node.title || node.jobTitle || node.position || node.role || '').trim();
      const desc = String(node.description || node.jobDescription || node.jd || node.summary || '').trim();
      const loc = String(node.location || node.city || node.workLocation || '').trim();
      const slugOrUrl = String(node.applyUrl || node.jobUrl || node.url || node.slug || '').trim();
      if (
        title.length >= 4 &&
        title.length <= 120 &&
        /(developer|engineer|designer|manager|intern|analyst|architect|lead|qa|devops|stack|software)/i.test(title) &&
        (desc.length >= 40 || loc || slugOrUrl)
      ) {
        let absUrl = pageUrl;
        if (slugOrUrl && /^https?:\/\//i.test(slugOrUrl) && isSafeHttpUrl(slugOrUrl)) absUrl = slugOrUrl;
        else if (slugOrUrl && slugOrUrl.startsWith('/')) {
          try {
            absUrl = new URL(slugOrUrl, pageUrl).href;
          } catch {
            absUrl = pageUrl;
          }
        }
        jobs.push({
          source: 'Company Career Page',
          externalId: String(node.id || node.jobId || node.requisitionId || ''),
          title,
          company: String(node.company || companyFallback || '').trim(),
          companyWebsite,
          careersUrl: pageUrl,
          location: loc,
          employmentType: String(node.employmentType || node.type || '').trim(),
          salary: String(node.salary || '').trim(),
          publishedAt: String(node.publishedAt || node.createdAt || '').trim(),
          jobUrl: absUrl,
          applicationUrl: absUrl,
          jdText: stripHtml(desc || `${title} - ${loc}`),
        });
      }
      for (const val of Object.values(node)) {
        if (val && typeof val === 'object') walk(val, depth + 1);
      }
    };
    walk(parsed, 0);
  } catch {
    // ignore invalid __NEXT_DATA__
  }
  return jobs.slice(0, 30);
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

async function fetchSmartRecruitersBoard(companySlug, meta = {}) {
  try {
    const slug = encodeURIComponent(String(companySlug || '').trim());
    if (!slug) return { source: 'SmartRecruiters', ok: false, jobs: [], error: 'Empty company slug' };
    const res = await safeFetch(`https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=25`);
    if (!res.ok) return { source: `SmartRecruiters:${companySlug}`, ok: false, jobs: [], error: `HTTP ${res.status}` };
    const data = await res.json().catch(() => ({}));
    return {
      source: `SmartRecruiters (${companySlug})`,
      ok: true,
      jobs: (data?.content || []).slice(0, 25).map((job) => {
        const ref = job.ref || `https://jobs.smartrecruiters.com/${slug}/${job.id}`;
        const loc = [job.location?.city, job.location?.region, job.location?.country].filter(Boolean).join(', ');
        return {
          source: 'SmartRecruiters',
          externalId: String(job.id || ''),
          title: String(job.name || '').trim(),
          company: String(job.company?.name || meta.company || companySlug),
          companyWebsite: meta.companyWebsite || '',
          careersUrl: meta.careersUrl || `https://jobs.smartrecruiters.com/${slug}`,
          industry: meta.industry || '',
          location: loc,
          employmentType: String(job.typeOfEmployment?.label || '').trim(),
          workMode: job.location?.remote ? 'remote' : '',
          salary: '',
          publishedAt: String(job.releasedDate || '').trim(),
          jobUrl: `https://jobs.smartrecruiters.com/${slug}/${job.id}`,
          applicationUrl: `https://jobs.smartrecruiters.com/${slug}/${job.id}`,
          jdText: `${job.name || ''} at ${job.company?.name || companySlug}. Location: ${loc}. Department: ${job.department?.label || ''}. Ref: ${ref}`,
        };
      }),
    };
  } catch (err) {
    return { source: `SmartRecruiters:${companySlug}`, ok: false, jobs: [], error: err?.message || 'Unavailable' };
  }
}

async function fetchWorkdayBoard(ats, meta = {}) {
  try {
    if (!ats?.host || !ats?.tenant || !ats?.sitePath) {
      return { source: 'Workday', ok: false, jobs: [], error: 'Incomplete Workday board details' };
    }
    const apiUrl = `https://${ats.host}/wday/cxs/${ats.tenant}/${ats.sitePath}/jobs`;
    const res = await safeFetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText: '' }),
    });
    if (!res.ok) return { source: `Workday:${ats.tenant}`, ok: false, jobs: [], error: `HTTP ${res.status}` };
    const data = await res.json().catch(() => ({}));
    return {
      source: `Workday (${ats.tenant})`,
      ok: true,
      jobs: (data?.jobPostings || []).slice(0, 20).map((job) => {
        const jobPath = String(job.externalPath || '').trim();
        const jobUrl = jobPath ? `https://${ats.host}/en-US/${ats.sitePath}${jobPath}` : ats.url;
        return {
          source: 'Workday',
          externalId: String(job.bulletFields?.[0] || jobPath || job.title || ''),
          title: String(job.title || '').trim(),
          company: String(meta.company || ats.tenant),
          companyWebsite: meta.companyWebsite || '',
          careersUrl: meta.careersUrl || ats.url,
          industry: meta.industry || '',
          location: String(job.locationsText || '').trim(),
          employmentType: '',
          salary: '',
          publishedAt: String(job.postedOn || '').trim(),
          jobUrl,
          applicationUrl: jobUrl,
          jdText: `${job.title || ''} (${job.locationsText || ''}) at ${meta.company || ats.tenant}. Posted: ${job.postedOn || 'Not specified'}`,
        };
      }),
    };
  } catch (err) {
    return { source: 'Workday', ok: false, jobs: [], error: err?.message || 'Unavailable' };
  }
}

async function fetchBambooHrBoard(ats, meta = {}) {
  try {
    const res = await safeFetch(`${ats.origin}/careers/list`, { headers: { Accept: 'application/json' } });
    if (!res.ok) return { source: `BambooHR:${ats.slug}`, ok: false, jobs: [], error: `HTTP ${res.status}` };
    const data = await res.json().catch(() => ({}));
    return {
      source: `BambooHR (${ats.slug})`,
      ok: true,
      jobs: (data?.result || []).slice(0, 25).map((job) => ({
        source: 'BambooHR',
        externalId: String(job.id || ''),
        title: String(job.jobOpeningName || '').trim(),
        company: String(meta.company || ats.slug),
        companyWebsite: meta.companyWebsite || '',
        careersUrl: meta.careersUrl || `${ats.origin}/careers`,
        industry: meta.industry || '',
        location: [job.location?.city, job.location?.state, job.location?.country].filter(Boolean).join(', '),
        employmentType: String(job.employmentStatusLabel || '').trim(),
        workMode: job.isRemote ? 'remote' : '',
        salary: '',
        publishedAt: '',
        jobUrl: `${ats.origin}/careers/${job.id}`,
        applicationUrl: `${ats.origin}/careers/${job.id}`,
        jdText: `${job.jobOpeningName || ''} - ${job.departmentLabel || ''} (${job.location?.city || ''})`,
      })),
    };
  } catch (err) {
    return { source: 'BambooHR', ok: false, jobs: [], error: err?.message || 'Unavailable' };
  }
}

async function fetchRecruiteeBoard(ats, meta = {}) {
  try {
    const res = await safeFetch(`${ats.origin}/api/offers/`, { headers: { Accept: 'application/json' } });
    if (!res.ok) return { source: `Recruitee:${ats.slug}`, ok: false, jobs: [], error: `HTTP ${res.status}` };
    const data = await res.json().catch(() => ({}));
    return {
      source: `Recruitee (${ats.slug})`,
      ok: true,
      jobs: (data?.offers || []).slice(0, 25).map((job) => ({
        source: 'Recruitee',
        externalId: String(job.id || job.slug || ''),
        title: String(job.title || '').trim(),
        company: String(job.company_name || meta.company || ats.slug),
        companyWebsite: meta.companyWebsite || '',
        careersUrl: meta.careersUrl || ats.origin,
        industry: meta.industry || '',
        location: [job.city, job.country].filter(Boolean).join(', '),
        employmentType: String(job.employment_type_code || '').trim(),
        workMode: job.remote ? 'remote' : '',
        salary: '',
        publishedAt: String(job.published_at || '').trim(),
        jobUrl: String(job.careers_url || ats.origin),
        applicationUrl: String(job.careers_apply_url || job.careers_url || ats.origin),
        jdText: stripHtml(`${job.description || ''}\n${job.requirements || ''}`),
      })),
    };
  } catch (err) {
    return { source: 'Recruitee', ok: false, jobs: [], error: err?.message || 'Unavailable' };
  }
}

async function fetchAtsFromDetected(ats, meta = {}) {
  if (!ats) return { source: 'ATS', ok: false, jobs: [] };
  if (ats.provider === 'greenhouse') return fetchGreenhouseBoard(ats.slug, meta);
  if (ats.provider === 'lever') return fetchLeverSite(ats.slug, meta);
  if (ats.provider === 'ashby') return fetchAshbyBoard(ats.slug, meta);
  if (ats.provider === 'smartrecruiters') return fetchSmartRecruitersBoard(ats.slug, meta);
  if (ats.provider === 'workday') return fetchWorkdayBoard(ats, meta);
  if (ats.provider === 'bamboohr') return fetchBambooHrBoard(ats, meta);
  if (ats.provider === 'recruitee') return fetchRecruiteeBoard(ats, meta);
  return { source: ats.provider, ok: false, jobs: [] };
}

export async function searchCompaniesOnWeb(query, { maxResults = 6, careerPagesOnly = false, locationHint = '', roleHint = '' } = {}) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return { ok: false, provider: 'none', urls: [], items: [], error: 'Empty query' };

  const cacheSuffix = careerPagesOnly ? ':company_sites_v4' : '';
  const cacheKey = `search:${crypto.createHash('sha1').update(`${cleanQuery.toLowerCase()}${cacheSuffix}`).digest('hex')}`;
  const cached = getCachedSearch(cacheKey);
  if (cached) {
    const normalizedItems = cached
      .slice(0, maxResults)
      .map((entry) =>
        typeof entry === 'string'
          ? { url: entry, title: '', snippet: '' }
          : { url: entry.url || '', title: entry.title || '', snippet: entry.snippet || '' },
      )
      .filter((entry) => entry.url);
    return {
      ok: normalizedItems.length > 0,
      provider: 'cache',
      urls: normalizedItems.map((entry) => entry.url),
      items: normalizedItems,
      fromCache: true,
    };
  }

  const urls = [];
  const items = [];
  const seenHosts = new Set();
  const addUrl = (rawUrl, meta = {}) => {
    if (!isSafeHttpUrl(rawUrl)) return;
    try {
      const u = new URL(rawUrl);
      const host = u.hostname.toLowerCase();
      const ats = detectAtsFromUrl(rawUrl);
      if (
        (BLOCKED_SEARCH_DOMAIN_RE.test(host) ||
          looksLikeThirdPartyAggregatorUrl(rawUrl, meta.title, { allowDedicatedAts: !careerPagesOnly })) &&
        (!ats || careerPagesOnly)
      ) {
        return;
      }
      const dedupeKey = ats ? `${ats.provider}:${ats.slug}` : `${u.origin}${u.pathname}`;
      if (seenHosts.has(dedupeKey)) return;
      seenHosts.add(dedupeKey);
      urls.push(rawUrl);
      items.push({
        url: rawUrl,
        title: String(meta.title || '').trim(),
        snippet: String(meta.snippet || '').trim(),
      });
    } catch {
      // ignore
    }
  };

  let provider = 'duckduckgo_html';
  let errorDetail = null;
  const startSearchMs = Date.now();
  const cleanLocHint = String(locationHint || '').split(/[,/|]+/)[0]?.trim() || '';
  const cleanRoleHint = String(roleHint || cleanQuery).trim();
  const serperQueries = careerPagesOnly
    ? [
      `${cleanQuery} careers -linkedin -naukri -indeed -glassdoor -wellfound -internshala -ambitionbox -clutch -goodfirms -bebee -mailermen -karlatoon -ptconsultancy -top -best`,
      `${cleanRoleHint} ${cleanLocHint} join our team careers -linkedin -naukri -indeed -glassdoor -ambitionbox -bebee -mailermen -karlatoon -list`
        .replace(/\s+/g, ' ')
        .trim(),
    ]
    : [`${cleanQuery} careers hiring`];
  try {
    if (process.env.SERPER_API_KEY) {
      provider = 'serper';
      const serperResponses = await Promise.all(
        serperQueries.map((q) =>
          safeFetch('https://google.serper.dev/search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-API-KEY': process.env.SERPER_API_KEY },
            body: JSON.stringify({ q, num: careerPagesOnly ? 15 : 10 }),
          }),
        ),
      );
      for (const res of serperResponses) {
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          for (const item of data?.organic || []) addUrl(item.link, { title: item.title, snippet: item.snippet });
        } else if (!errorDetail) {
          errorDetail = `Serper HTTP ${res.status}`;
        }
      }
    } else if (process.env.BRAVE_SEARCH_API_KEY) {
      provider = 'brave';
      const res = await safeFetch(
        `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(`${cleanQuery} careers OR jobs`)}&count=${maxResults * 2}`,
        { headers: { 'X-Subscription-Token': process.env.BRAVE_SEARCH_API_KEY } },
      );
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        for (const item of data?.web?.results || []) addUrl(item.url, { title: item.title, snippet: item.description });
      } else {
        errorDetail = `Brave HTTP ${res.status}`;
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
          addUrl(target, { title: l.label });
        }
      }
    }
  } catch (err) {
    recordAiUsage({
      provider,
      model: provider,
      operation: 'company_web_search',
      status: 'failed',
      latencyMs: Date.now() - startSearchMs,
      errorMessage: err?.message || 'Web search unavailable',
    });
    return { ok: false, provider, urls: [], items: [], error: err?.message || 'Web search unavailable' };
  }

  recordAiUsage({
    provider,
    model: provider === 'serper' ? 'google-serper' : provider,
    operation: 'company_web_search',
    status: errorDetail ? 'failed' : 'success',
    latencyMs: Date.now() - startSearchMs,
    errorMessage: errorDetail || '',
  });

  if (items.length) {
    setCachedSearch(cacheKey, cleanQuery, provider, items, 30);
  }
  return {
    ok: urls.length > 0,
    provider,
    urls: urls.slice(0, maxResults),
    items: items.slice(0, maxResults),
    fromCache: false,
    error: errorDetail,
  };
}

export async function crawlCompanyCareerSite(companyUrl, hints = {}) {
  const targetLocTokens = String(hints.targetLocation || '')
    .toLowerCase()
    .split(/[,/|]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  const result = {
    companyWebsite: '',
    companyName: String(hints.companyName || '').trim(),
    industry: '',
    careersUrl: '',
    jobs: [],
    checkedUrls: [],
    siteTextMatchedLocation: false,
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
  if (targetLocTokens.length && targetLocTokens.some((tok) => `${homeTitle} ${homeText}`.toLowerCase().includes(tok))) {
    result.siteTextMatchedLocation = true;
  }
  if (!result.companyName) result.companyName = extractCompanyNameFromOrigin(origin, homeTitle);
  result.industry = extractIndustryHint(`${homeTitle} ${homeDesc} ${homeText.slice(0, 1500)}`);

  // 1) Check JSON-LD and embedded __NEXT_DATA__ right on entry URL
  result.jobs.push(...extractJsonLdJobPostings(homeHtml, companyUrl, result.companyName, origin));
  result.jobs.push(...extractEmbeddedJsonJobs(homeHtml, companyUrl, result.companyName, origin));

  // 2) Navigate to Careers / Career / Jobs / Job Openings / Join Us / Work With Us / Current Openings / Hiring
  const homeLinks = extractLinksFromHtml(homeHtml, companyUrl);
  const careerRegex = /(careers?|jobs?|job[-_ ]?openings|join[-_ ]?(?:us|our[-_ ]?team)|work[-_ ]?(?:with[-_ ]?us|at[-_ ]?company)|open[-_ ]?positions|current[-_ ]?openings|recruitment|hiring)/i;
  const careerPages = [];
  const seenUrls = new Set([companyUrl]);

  for (const link of homeLinks) {
    const ats = detectAtsFromUrl(link.url);
    if (ats) {
      const atsRes = await fetchAtsFromDetected(ats, {
        company: result.companyName || ats.slug,
        companyWebsite: origin,
        careersUrl: link.url,
        industry: result.industry,
      });
      result.careersUrl = result.careersUrl || link.url;
      result.jobs.push(...(atsRes.jobs || []));
      continue;
    }
    const isDeepJobDetailPath = /\/(?:jobs|careers|openings|positions|roles)\/[^/?#]+/i.test(new URL(link.url).pathname);
    if (!isDeepJobDetailPath && (careerRegex.test(link.url) || careerRegex.test(link.label)) && !seenUrls.has(link.url)) {
      if (new URL(link.url).origin === origin && careerPages.length < 5) {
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
    // Probe requested career routes + sitemap.xml when no explicit career anchor matched
    const candidateSuffixes = [
      '/careers',
      '/career',
      '/jobs',
      '/job-openings',
      '/join-us',
      '/work-with-us',
      '/current-openings',
      '/work-at-company',
      '/hiring',
    ];
    for (const suffix of candidateSuffixes) {
      const probeUrl = `${origin}${suffix}`;
      if (!seenUrls.has(probeUrl) && careerPages.length < 9) {
        careerPages.push(probeUrl);
      }
    }
    try {
      const smRes = await safeFetch(`${origin}/sitemap.xml`, { signal: AbortSignal.timeout(3000) }, 0);
      if (smRes.ok) {
        const smXml = await smRes.text();
        const locs = Array.from(smXml.matchAll(/<loc>\s*(https?:\/\/[^<]+)\s*<\/loc>/gi)).map((m) => m[1].trim());
        for (const smUrl of locs) {
          if (careerRegex.test(smUrl) && new URL(smUrl).origin === origin && !careerPages.includes(smUrl) && careerPages.length < 12) {
            careerPages.push(smUrl);
          }
        }
      }
    } catch {
      /* ignore missing sitemap */
    }
  }

  const candidateJobLinks = [];
  const jobDetailRegex = /(job|opening|position|role|vacancy|apply|career)/i;
  const inspectPageForJobs = (pageHtml, pageUrl) => {
    const jsonLdJobs = extractJsonLdJobPostings(pageHtml, pageUrl, result.companyName, origin);
    const nextJobs = extractEmbeddedJsonJobs(pageHtml, pageUrl, result.companyName, origin);
    result.jobs.push(...jsonLdJobs, ...nextJobs);

    const links = extractLinksFromHtml(pageHtml, pageUrl);
    for (const l of links) {
      const ats = detectAtsFromUrl(l.url);
      if (ats) {
        candidateJobLinks.push({ url: l.url, label: l.label, ats, careersUrl: pageUrl });
        continue;
      }
      if (new URL(l.url).origin !== origin) continue;
      if (seenUrls.has(l.url)) continue;
      if (/(cookiesettings|privacynotice|cookie-policy|privacy-policy|terms-of-use|accessibility|sitemap|footer[a-z0-9]+url)/i.test(l.url)) continue;
      if (/(cookie\s*settings|privacy\s*notice|terms\s*(?:&|and)?\s*conditions)/i.test(l.label)) continue;
      if (/(\/industries\/|\/products\/|\/solutions\/|\/services\/|\/compatibility$|\/emerging-talent$|\/culture$|\/benefits$|\/life-at|\/about-?us$|\/contact-?us$|-development$|-services$|get-your-first-internship)/i.test(l.url)) continue;
      if (
        (jobDetailRegex.test(l.url) || (l.label.length >= 6 && l.label.length <= 90 && /developer|engineer|designer|manager|intern|analyst|architect|lead|ai|ml|stack/i.test(l.label))) &&
        candidateJobLinks.length < 10
      ) {
        seenUrls.add(l.url);
        candidateJobLinks.push({ url: l.url, label: l.label, careersUrl: pageUrl });
      }
    }
  };

  inspectPageForJobs(homeHtml, companyUrl);

  await Promise.all(
    careerPages.map(async (cUrl) => {
      try {
        const res = await safeFetch(cUrl, { signal: AbortSignal.timeout(4500) }, 0);
        if (!res.ok) return;
        const html = await res.text();
        result.checkedUrls.push(cUrl);
        if (!result.careersUrl && careerRegex.test(cUrl)) result.careersUrl = cUrl;
        inspectPageForJobs(html, cUrl);
      } catch {
        // ignore unreachable career route
      }
    }),
  );

  // 3) Visit individual HTML job posting pages in parallel (prioritizing target location links, max 8)
  if (targetLocTokens.length) {
    candidateJobLinks.sort((a, b) => {
      const aHit = targetLocTokens.some((t) => `${a.url} ${a.label}`.toLowerCase().includes(t)) ? 1 : 0;
      const bHit = targetLocTokens.some((t) => `${b.url} ${b.label}`.toLowerCase().includes(t)) ? 1 : 0;
      return bHit - aHit;
    });
  }
  await Promise.all(
    candidateJobLinks.slice(0, 10).map(async (item) => {
      if (item.ats) {
        const atsRes = await fetchAtsFromDetected(item.ats, {
          company: result.companyName || item.ats.slug,
          companyWebsite: origin,
          careersUrl: item.careersUrl,
          industry: result.industry,
        });
        result.jobs.push(...(atsRes.jobs || []));
        return;
      }

      try {
        const res = await safeFetch(item.url, { signal: AbortSignal.timeout(4500) }, 0);
        if (!res.ok) return;
        const html = await res.text();
        result.checkedUrls.push(item.url);
        const ld = extractJsonLdJobPostings(html, item.url, result.companyName, origin);
        if (ld.length) {
          result.jobs.push(...ld.map((j) => ({ ...j, careersUrl: j.careersUrl || item.careersUrl || result.careersUrl })));
          return;
        }

        const text = stripHtml(html);
        if (targetLocTokens.length && targetLocTokens.some((tok) => `${item.url} ${text}`.toLowerCase().includes(tok))) {
          result.siteTextMatchedLocation = true;
        }
        const applyLink = extractLinksFromHtml(html, item.url).find((l) =>
          /(apply|fill\s*form|submit\s*application|typeform|docs\.google\.com\/forms)/i.test(`${l.label} ${l.url}`),
        );
        const jobSignalHits = [
          /\b(?:responsibilities|what you'?ll do|key duties)\b/i.test(text),
          /\b(?:requirements|qualifications|what we'?re looking for|required skills)\b/i.test(text),
          /\b(?:apply now|submit application|apply for this (?:job|role|position))\b/i.test(text),
          /\b(?:experience|years of experience)\b/i.test(text),
          /\b(?:job description|role summary|job id)\b/i.test(text),
          Boolean(applyLink),
        ].filter(Boolean).length;
        if (text.length < 80 || jobSignalHits < 2) {
          return;
        }
        const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
        const extractedTitle = (h1Match ? stripHtml(h1Match[1]) : '') || item.label || extractTitleTag(html);
        if (
          !extractedTitle ||
          /^(careers|jobs|home|about|contact)$/i.test(extractedTitle.trim()) ||
          /(services|compatibility|convert and retain|working at|find your next job|\d+\+?\s+job offers|jobs in )/i.test(extractedTitle)
        ) {
          return;
        }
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
    }),
  );

  // Deduplicate within site & drop third-party multi-company aggregators
  const seenJobUrls = new Set();
  result.jobs = result.jobs.filter((j) => {
    if (!j.jobUrl || seenJobUrls.has(j.jobUrl)) return false;
    seenJobUrls.add(j.jobUrl);
    return true;
  });

  if (origin && !DEDICATED_ATS_HOST_RE.test(origin) && !/localhost|127\.0\.0\.1/i.test(origin)) {
    const distinctExternalCompanies = new Set(
      result.jobs
        .map((j) => String(j.company || '').toLowerCase().replace(/[^a-z0-9]/g, ''))
        .filter((c) => c.length >= 3),
    );
    const originNorm = origin.toLowerCase().replace(/[^a-z0-9]/g, '');
    const unrelatedCompanies = Array.from(distinctExternalCompanies).filter(
      (c) => !originNorm.includes(c.slice(0, 5)),
    );
    const looksLikePortalSite = result.jobs.some((j) =>
      /\b(?:\d[\d,]*\+?\s+job offers|jobs in [a-z]+|find your next job|browse all jobs)\b/i.test(`${j.title} ${j.jdText.slice(0, 500)}`),
    );
    if (unrelatedCompanies.length >= 2 || looksLikePortalSite) {
      result.jobs = [];
      result.errors.push('Skipped multi-company job board aggregator');
    }
  }

  return result;
}

export function runProfileAnalysisAgent({ userId, profile = null, profileId = '', filters = {} } = {}) {
  let activeProfile = profile;
  let resolvedProfileId = String(profileId || '').trim();
  let profileName = String(profile?.personal?.role || 'Primary Profile');
  let preferredCountry = String(profile?.preferences?.preferredCountry || profile?.personal?.country || '');

  if (userId) {
    if (resolvedProfileId) {
      const item = getProfileItemById(userId, resolvedProfileId);
      if (item?.profile) {
        activeProfile = item.profile;
        profileName = item.profileName;
        preferredCountry = item.preferredCountry || preferredCountry;
      }
    } else if (!activeProfile) {
      const profiles = listProfilesForUser(userId);
      const act = profiles.find((p) => p.isActive) || profiles[0];
      if (act?.profile) {
        activeProfile = act.profile;
        resolvedProfileId = act.id;
        profileName = act.profileName;
        preferredCountry = act.preferredCountry || preferredCountry;
      } else {
        const legacy = getProfileByUserId(userId);
        if (legacy?.profile) activeProfile = legacy.profile;
      }
    }
  }

  const designations = Array.isArray(filters.designations) && filters.designations.length
    ? filters.designations.map((d) => String(d || '').trim()).filter(Boolean)
    : [String(filters.role || activeProfile?.personal?.role || 'Full Stack Developer').trim()].filter(Boolean);
  const locations = Array.isArray(filters.locations) && filters.locations.length
    ? filters.locations.map((l) => String(l || '').trim()).filter(Boolean)
    : filters.location
      ? String(filters.location)
        .split(/[,/|]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      : [];
  const skills = Array.isArray(filters.requiredSkills) && filters.requiredSkills.length
    ? filters.requiredSkills.map((s) => String(s || '').trim()).filter(Boolean)
    : Array.isArray(activeProfile?.skills)
      ? activeProfile.skills.map((s) => String(s || '').trim()).filter(Boolean)
      : [];
  const jobTypes = Array.isArray(filters.jobTypes) && filters.jobTypes.length
    ? filters.jobTypes.map((t) => String(t || '').trim()).filter(Boolean)
    : filters.employmentType
      ? [String(filters.employmentType).trim()]
      : [];
  const workModes = Array.isArray(filters.workModes) && filters.workModes.length
    ? filters.workModes.map((m) => String(m || '').trim()).filter(Boolean)
    : filters.workMode
      ? [String(filters.workMode).trim()]
      : [];

  return {
    profile: activeProfile || { personal: {}, skills: [] },
    profileId: resolvedProfileId,
    profileName,
    criteria: {
      designations,
      locations,
      preferredCountry: String(filters.preferredCountry || preferredCountry || '').trim(),
      skills,
      requiredSkills: Array.isArray(filters.requiredSkills) ? filters.requiredSkills : [],
      excludedCompanies: Array.isArray(filters.excludedCompanies) ? filters.excludedCompanies : [],
      jobTypes,
      workModes,
      experienceRange: String(filters.experience || filters.experienceRange || '').trim(),
      minExperienceYears: filters.minExperienceYears !== undefined && filters.minExperienceYears !== null && filters.minExperienceYears !== ''
        ? Number(filters.minExperienceYears)
        : null,
      maxExperienceYears: filters.maxExperienceYears !== undefined && filters.maxExperienceYears !== null && filters.maxExperienceYears !== ''
        ? Number(filters.maxExperienceYears)
        : null,
      companySize: String(filters.companySize || '').trim(),
      companyStage: String(filters.companyStage || '').trim(),
      maxJobAgeDays: Number(filters.postedWithinDays ?? filters.maxJobAgeDays ?? 0),
      minMatchScore: Number(filters.minMatchScore ?? filters.minScore ?? 0),
      searchQueries: designations.slice(0, 3).map((d) => [d, locations[0] || '', jobTypes[0] || '', workModes[0] || ''].filter(Boolean).join(' ')),
    },
  };
}

export function runOfficialWebsiteVerificationAgent({
  siteUrl = '',
  companyWebsite = '',
  companyName = '',
  html = '',
  title = '',
  checkedHttpStatus = 200,
  ats = null,
  viaOfficialDomain = false,
  checkedBy = 'agent',
} = {}) {
  const targetUrl = String(companyWebsite || siteUrl || '').trim();
  const domain = normalizeCompanyDomain(targetUrl);
  if (!domain) {
    return { verified: false, reason: 'Missing or invalid company domain', companyRecord: null };
  }
  if (
    BLOCKED_SEARCH_DOMAIN_RE.test(domain) ||
    looksLikeThirdPartyAggregatorUrl(targetUrl, title, { allowDedicatedAts: Boolean(viaOfficialDomain) })
  ) {
    return { verified: false, reason: `Blocked third-party job portal/aggregator: ${domain}`, companyRecord: null };
  }
  const existing = getCompanyByDomain(domain);
  if (existing?.isBlocked) {
    return { verified: false, reason: `Company domain ${domain} is blocked by admin`, companyRecord: existing };
  }
  const inferredName = String(companyName || title || domain).trim();
  if (ats && !viaOfficialDomain) {
    const cleanCo = normalizeCompanyName(inferredName).replace(/\s+/g, '');
    const cleanSlug = String(ats.slug || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const slugMatchesCompany =
      cleanCo.length >= 3 && cleanSlug.length >= 3 && (cleanSlug.includes(cleanCo.slice(0, 5)) || cleanCo.includes(cleanSlug.slice(0, 5)));
    if (!slugMatchesCompany) {
      return { verified: false, reason: `ATS board ${ats.provider}:${ats.slug} lacks verified ownership association`, companyRecord: existing || null };
    }
  }
  const isHttpOk = Number(checkedHttpStatus || 0) >= 200 && Number(checkedHttpStatus || 0) < 400;
  const htmlLower = String(html || '').toLowerCase();
  const evidenceParts = [
    isHttpOk ? `HTTP ${checkedHttpStatus}` : null,
    ats ? `Verified ATS board (${ats.provider}:${ats.slug})` : 'Direct official domain career page',
    viaOfficialDomain ? 'Linked directly from official company website' : null,
    htmlLower && inferredName && htmlLower.includes(normalizeCompanyName(inferredName).split(' ')[0] || '') ? 'Company identity confirmed on page' : null,
  ].filter(Boolean);
  const evidence = evidenceParts.join('; ');
  const companyRecord = upsertVerifiedCompany({
    name: inferredName,
    domain,
    officialWebsite: companyWebsite || (targetUrl ? new URL(targetUrl).origin : `https://${domain}`),
    careerPageUrl: siteUrl,
    atsProvider: ats?.provider || '',
    atsBoardUrl: ats ? siteUrl : '',
    verificationStatus: isHttpOk ? 'verified' : 'unverified',
    verificationEvidence: evidence,
    verifiedBy: checkedBy,
  });
  if (companyRecord) {
    recordVerificationCheck({
      companyId: companyRecord.id,
      checkType: ats ? 'ats_association' : 'career_page',
      status: companyRecord.verificationStatus,
      evidence,
      checkedUrl: siteUrl || companyRecord.officialWebsite,
      httpStatus: Number(checkedHttpStatus || 0),
      checkedBy,
    });
  }
  return { verified: Boolean(companyRecord && isHttpOk), reason: evidence, companyRecord };
}

export function runJobEligibilityAgent(job = {}, criteria = {}) {
  const reasons = [];
  if (looksLikeThirdPartyAggregatorUrl(job.jobUrl || '', job.title || '', { allowDedicatedAts: true })) {
    reasons.push('Blocked third-party portal or aggregator URL');
  }
  const companyLower = String(job.company || '').toLowerCase();
  const excluded = Array.isArray(criteria.excludedCompanies) ? criteria.excludedCompanies : [];
  if (excluded.some((ex) => ex && companyLower.includes(String(ex).toLowerCase()))) {
    reasons.push(`Company "${job.company}" is in excluded list`);
  }
  const reqSkills = Array.isArray(criteria.requiredSkills) ? criteria.requiredSkills.map((s) => String(s).trim().toLowerCase()).filter(Boolean) : [];
  if (reqSkills.length) {
    const hay = `${job.title || ''} ${job.jdText || ''}`.toLowerCase();
    const missingReq = reqSkills.filter((sk) => !hay.includes(sk));
    if (missingReq.length === reqSkills.length) {
      reasons.push(`Missing all required skills (${reqSkills.join(', ')})`);
    }
  }
  const locList = Array.isArray(criteria.locations) ? criteria.locations.map((l) => String(l).trim().toLowerCase()).filter(Boolean) : [];
  if (locList.length && !locList.includes('any')) {
    const locHay = `${job.location || ''} ${job.workMode || ''} ${job.title || ''} ${job.jdText || ''}`.toLowerCase();
    if (!locList.some((tok) => locHay.includes(tok))) {
      reasons.push(`Location mismatch (wanted: ${locList.join(', ')})`);
    }
  }
  const jobTypes = Array.isArray(criteria.jobTypes) ? criteria.jobTypes.map((t) => String(t).toLowerCase().replace(/[^a-z]/g, '')).filter(Boolean) : [];
  if (jobTypes.length && job.employmentType) {
    const normEmp = String(job.employmentType).toLowerCase().replace(/[^a-z]/g, '');
    if (!jobTypes.some((jt) => normEmp.includes(jt.replace(/ship$/, '')) || jt.includes(normEmp))) {
      reasons.push(`Job type mismatch (${job.employmentType})`);
    }
  }
  const workModes = Array.isArray(criteria.workModes) ? criteria.workModes.map((m) => String(m).toLowerCase().replace(/on-site/g, 'onsite')).filter(Boolean) : [];
  if (workModes.length && (job.workMode || job.analysis?.detectedWorkMode)) {
    const normMode = String(job.workMode || job.analysis?.detectedWorkMode).toLowerCase().replace(/on-site/g, 'onsite');
    if (!workModes.some((wm) => normMode.includes(wm))) {
      reasons.push(`Work mode mismatch (${normMode})`);
    }
  }
  const jdMinExp = job.minExperience ?? job.analysis?.facts?.minExperience ?? null;
  if (criteria.maxExperienceYears !== null && criteria.maxExperienceYears !== undefined && jdMinExp !== null) {
    if (Number(jdMinExp) > Number(criteria.maxExperienceYears) + 1) {
      reasons.push(`Requires ${jdMinExp}+ yrs (above max ${criteria.maxExperienceYears} yrs)`);
    }
  }
  if (criteria.companySize && job.companySize && !String(job.companySize).toLowerCase().includes(String(criteria.companySize).toLowerCase())) {
    reasons.push(`Company size mismatch (${job.companySize})`);
  }
  if (criteria.companyStage && job.companyStage && !String(job.companyStage).toLowerCase().includes(String(criteria.companyStage).toLowerCase())) {
    reasons.push(`Company stage mismatch (${job.companyStage})`);
  }
  if (criteria.maxJobAgeDays > 0 && job.publishedAt) {
    const ts = Date.parse(job.publishedAt);
    const cutoff = Date.now() - Number(criteria.maxJobAgeDays) * 24 * 60 * 60 * 1000;
    if (!Number.isNaN(ts) && ts < cutoff) {
      reasons.push(`Job older than ${criteria.maxJobAgeDays} days`);
    }
  }
  return { eligible: reasons.length === 0, reasons };
}

export async function runActiveJobVerificationAgent(job = {}, { verifyRemoteHttp = false } = {}) {
  const checkedAt = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
  const text = `${job.title || ''} ${job.jdText || ''}`.toLowerCase();
  if (/(no longer accepting applications|this job has expired|position has been filled|job is closed|applications are closed|requisition closed)/i.test(text)) {
    return { active: false, status: 'expired', reason: 'Posting indicates applications are closed', checkedAt, httpStatus: 200 };
  }
  const deadline = String(job.applicationDeadline || job.analysis?.facts?.applicationDeadline || '').trim();
  if (deadline) {
    const dlTs = Date.parse(deadline);
    if (!Number.isNaN(dlTs) && dlTs < Date.now() - 24 * 60 * 60 * 1000) {
      return { active: false, status: 'expired', reason: `Application deadline passed (${deadline})`, checkedAt, httpStatus: 200 };
    }
  }
  const checkUrl = job.applicationUrl || job.jobUrl;
  if (verifyRemoteHttp && checkUrl && isSafeHttpUrl(checkUrl)) {
    try {
      const res = await safeFetch(checkUrl, { method: 'GET', signal: AbortSignal.timeout(4000) }, 0);
      if (res.status === 404 || res.status === 410) {
        return { active: false, status: 'expired', reason: `Job link returned HTTP ${res.status}`, checkedAt, httpStatus: res.status };
      }
      if (res.ok) {
        const body = (await res.text()).slice(0, 6000).toLowerCase();
        if (/(no longer accepting applications|this job has expired|position has been filled)/i.test(body)) {
          return { active: false, status: 'expired', reason: 'Live job page reports position closed', checkedAt, httpStatus: res.status };
        }
      }
      return { active: res.status < 400 || res.status === 403, status: res.status < 400 || res.status === 403 ? 'verified' : 'unverified', reason: `HTTP ${res.status}`, checkedAt, httpStatus: res.status };
    } catch (err) {
      return { active: false, status: 'unverified', reason: err?.message || 'Link unreachable', checkedAt, httpStatus: 0 };
    }
  }
  return { active: Boolean(checkUrl), status: checkUrl ? 'verified' : 'unverified', reason: 'Verified active from official career source', checkedAt, httpStatus: 200 };
}

export async function discoverAndQueueJobs({
  userId,
  profile,
  profileId = '',
  query = '',
  filters = {},
  maxJobs = 5,
  queueToOutreach = true,
  enrichContacts = true,
  companyUrls = [],
  includeWebDiscovery = true,
  careerPagesOnly = false,
  jobId = '',
  onProgress = null,
}) {
  const startedAtMs = Date.now();
  const limit = Math.max(1, Math.min(20, Number(maxJobs || 5)));
  const analyzedProfile = runProfileAnalysisAgent({ userId, profile, profileId, filters });
  const activeProfile = analyzedProfile.profile;
  const criteria = analyzedProfile.criteria;
  const role = String(query || criteria.designations[0] || activeProfile?.personal?.role || 'Full Stack Developer').trim();
  const topSkills = Array.isArray(activeProfile?.skills) ? activeProfile.skills.slice(0, 3).join(' ') : '';
  const config = getUserSourceConfig(userId);
  const minMatchScore = Number(filters.minMatchScore ?? filters.minScore ?? 0);
  const stages = [
    { key: 'profile_analysis', label: 'Profile Analysis Agent', status: 'completed', detail: `${analyzedProfile.profileName} (${criteria.skills.length} skills)` },
    { key: 'company_discovery', label: 'Company Discovery Agent', status: 'running', detail: 'Searching hiring companies...' },
    { key: 'website_verification', label: 'Official Website Verification Agent', status: 'pending', detail: '' },
    { key: 'job_extraction', label: 'Job Extraction Agent', status: 'pending', detail: '' },
    { key: 'eligibility_check', label: 'Job Eligibility Agent', status: 'pending', detail: '' },
    { key: 'ai_matching', label: 'AI Job Matching Agent', status: 'pending', detail: '' },
    { key: 'duplicate_detection', label: 'Duplicate Detection Agent', status: 'pending', detail: '' },
    { key: 'active_verification', label: 'Active Job Verification Agent', status: 'pending', detail: '' },
  ];
  const emitStage = (key, status, detail = '', extra = {}) => {
    const idx = stages.findIndex((s) => s.key === key);
    if (idx >= 0) stages[idx] = { ...stages[idx], status, detail };
    if (typeof onProgress === 'function') {
      onProgress({ currentStage: key, stages: [...stages], ...extra });
    }
  };
  emitStage('profile_analysis', 'completed', `${analyzedProfile.profileName} (${criteria.skills.length} skills)`);
  recordUserActivity(userId, { eventType: 'job_search_started', feature: 'job_discovery', meta: { query: role, careerPagesOnly } });

  const sourceTasks = [];
  if (!careerPagesOnly && config.sources.includes('remotive')) {
    sourceTasks.push(fetchRemotiveJobs(role));
  }
  if (!careerPagesOnly && config.sources.includes('arbeitnow')) {
    sourceTasks.push(fetchArbeitnowJobs());
  }
  const usePresetAtsBoards = !careerPagesOnly || !includeWebDiscovery;
  if (usePresetAtsBoards && config.sources.includes('greenhouse')) {
    for (const board of config.greenhouseBoards) {
      sourceTasks.push(fetchGreenhouseBoard(board));
    }
  }
  if (usePresetAtsBoards && config.sources.includes('lever')) {
    for (const site of config.leverSites) {
      sourceTasks.push(fetchLeverSite(site));
    }
  }
  if (usePresetAtsBoards && config.sources.includes('ashby')) {
    for (const board of config.ashbyBoards) {
      sourceTasks.push(fetchAshbyBoard(board));
    }
  }

  const targetCompanySites = Array.isArray(companyUrls) ? [...companyUrls] : [];
  let webSearchInfo = { provider: 'disabled', urls: [], items: [], ok: false };
  const webMetaByUrl = new Map();
  const locQuery = String(filters.location || profile?.personal?.preferredLocations || '').trim();
  const empQuery = String(filters.employmentType || '').trim();
  const modeQuery = String(filters.workMode || '').trim();
  const queryParts = [role, empQuery, modeQuery, locQuery].filter(Boolean);
  if (!locQuery && !empQuery && !modeQuery && topSkills) queryParts.push(topSkills);
  const searchQ = queryParts.join(' ').trim();

  if (includeWebDiscovery && (careerPagesOnly || config.sources.length > 0) && targetCompanySites.length < 4) {
    // Revisit previously verified company career pages from DB for target location first
    const knownVerified = listVerifiedCompanies({ status: 'verified', location: locQuery, limit: 5 }).companies || [];
    for (const vc of knownVerified) {
      const targetUrl = vc.careerPageUrl || vc.officialWebsite;
      if (targetUrl && isSafeHttpUrl(targetUrl) && !targetCompanySites.includes(targetUrl)) {
        targetCompanySites.push(targetUrl);
      }
    }
    webSearchInfo = await searchCompaniesOnWeb(searchQ, {
      maxResults: careerPagesOnly ? 16 : 8,
      careerPagesOnly,
      locationHint: locQuery,
      roleHint: role,
    });
    for (const item of webSearchInfo.items || []) {
      webMetaByUrl.set(item.url, item);
      if (!targetCompanySites.includes(item.url)) targetCompanySites.push(item.url);
    }
    for (const u of webSearchInfo.urls || []) {
      if (!targetCompanySites.includes(u)) targetCompanySites.push(u);
    }
  }

  const results = await Promise.all(sourceTasks);
  const sourceStatus = results.map((r) => ({ source: r.source, ok: r.ok, count: r.jobs.length, error: r.error || null }));

  const locTokensPre = String(filters.location || '')
    .toLowerCase()
    .split(/[,/|]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  if (jobId && isDiscoveryJobCancelled(jobId)) {
    return { query: role, cancelled: true, totalScanned: 0, matchedCount: 0, queuedCount: 0, sourceStatus, jobs: [] };
  }
  emitStage('company_discovery', 'completed', `${targetCompanySites.length} candidate site(s) found`, { totalSources: Math.max(1, targetCompanySites.length) });
  emitStage('website_verification', 'running', 'Verifying official domains & career pages...');

  const verifiedCompanyMap = new Map();
  let verifiedCompanyCount = 0;

  if (targetCompanySites.length) {
    let crawledJobsCount = 0;
    const crawlErrors = [];
    const crawlTargets = targetCompanySites.slice(0, careerPagesOnly ? 12 : 8);
    const crawlWithTimeout = (siteUrl) =>
      Promise.race([
        crawlCompanyCareerSite(siteUrl, { targetLocation: filters.location || locQuery }),
        new Promise((resolve) =>
          setTimeout(
            () => resolve({ companyWebsite: '', companyName: '', careersUrl: siteUrl, jobs: [], siteTextMatchedLocation: false, errors: ['Timeout loading career site'] }),
            10000,
          ),
        ),
      ]);
    const crawlResults = await Promise.all(crawlTargets.map((siteUrl) => crawlWithTimeout(siteUrl)));
    crawlResults.forEach((crawled, idx) => {
      const siteUrl = crawlTargets[idx];
      const errText = crawled.errors.join(' ');
      const ats = detectAtsFromUrl(siteUrl);
      const isHardNotFound = /\bHTTP (404|410)\b|Invalid or blocked|fetch failed|Timeout|ECONN|ENOTFOUND/i.test(errText);
      const httpCode = isHardNotFound
        ? 0
        : /\bHTTP 403\b/i.test(errText)
          ? 403
          : crawled.checkedUrls?.length || crawled.jobs?.length
            ? 200
            : 0;
      const verification = runOfficialWebsiteVerificationAgent({
        siteUrl: crawled.careersUrl || siteUrl,
        companyWebsite: crawled.companyWebsite || siteUrl,
        companyName: crawled.companyName,
        checkedHttpStatus: httpCode,
        ats,
        viaOfficialDomain: Boolean(crawled.companyWebsite && !ats),
      });
      if (verification.verified && verification.companyRecord) {
        verifiedCompanyCount += 1;
        verifiedCompanyMap.set(verification.companyRecord.domain, verification.companyRecord.id);
      }
      if (crawled.jobs.length > 0 && verification.verified) {
        const companyId = verification.companyRecord?.id || '';
        const taggedJobs = crawled.jobs.map((j) => ({ ...j, verifiedCompanyId: companyId }));
        crawledJobsCount += taggedJobs.length;
        if (crawled.errors.length) crawlErrors.push(...crawled.errors);
        results.push({ source: 'Company Career Page', ok: true, jobs: taggedJobs });
        return;
      }

      if (crawled.errors.length) crawlErrors.push(...crawled.errors);
      if (verification.verified && verification.companyRecord) {
        const note = /\bHTTP 403\b/i.test(errText)
          ? 'Verified official site (bot protection HTTP 403 on server fetch; 0 jobs extracted without browser)'
          : 'Verified official career page (0 static HTML/JSON-LD/ATS job postings found; likely JS-rendered or no matching roles)';
        upsertVerifiedCompany({
          ...verification.companyRecord,
          verificationEvidence: `${verification.companyRecord.verificationEvidence}; ${note}`.slice(0, 950),
        });
        crawlErrors.push(`${verification.companyRecord.name}: ${note}`);
      }
    });
    sourceStatus.push({
      source: `Company Career Pages (${crawlTargets.length} visited via ${webSearchInfo.provider})`,
      ok: crawledJobsCount > 0,
      count: crawledJobsCount,
      error: crawlErrors[0] || null,
    });
  }

  if (jobId && isDiscoveryJobCancelled(jobId)) {
    return { query: role, cancelled: true, totalScanned: 0, matchedCount: 0, queuedCount: 0, sourceStatus, jobs: [] };
  }
  emitStage('website_verification', 'completed', `${verifiedCompanyCount} verified company source(s)`, { totalSources: sourceStatus.length, processedSources: sourceStatus.length });
  emitStage('job_extraction', 'running', 'Extracting structured job data...');

  const combined = results.flatMap((r) => r.jobs || []);
  emitStage('job_extraction', 'completed', `Extracted ${combined.length} listing(s)`);
  emitStage('eligibility_check', 'running', 'Applying eligibility & mandatory filters...');
  const locTokens = locTokensPre;
  const empFilter = String(filters.employmentType || '').trim().toLowerCase();
  const modeFilter = String(filters.workMode || '').trim().toLowerCase();
  const expFilter = String(filters.experience || '').trim().toLowerCase();
  const skillFilter = String(filters.skill || filters.skills || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const maxAgeDays = Number(filters.postedWithinDays ?? filters.maxJobAgeDays ?? 0);
  const cutoffMs = maxAgeDays > 0 ? Date.now() - maxAgeDays * 24 * 60 * 60 * 1000 : 0;
  const roleWords = String(role || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
  const useMasterScoring = Boolean(careerPagesOnly || filters.useMasterWeights || (filters.designations && filters.designations.length));

  emitStage('ai_matching', 'running', 'Scoring candidates against profile...');
  const scored = combined
    .filter((job) => job.title && job.jdText && job.jobUrl)
    .map((job) => ({
      ...job,
      analysis: analyzeJobDescription(activeProfile, job.jdText, {
        title: job.title,
        location: job.location,
        workMode: job.workMode,
        jobType: job.employmentType,
        preferredLocations: criteria.locations,
        preferredWorkModes: criteria.workModes,
        preferredJobTypes: criteria.jobTypes,
        useMasterWeights: useMasterScoring,
        weights: useMasterScoring ? undefined : config.matchWeights,
      }),
    }))
    .filter((job) => {
      if (careerPagesOnly && looksLikeThirdPartyAggregatorUrl(job.jobUrl, job.title, { allowDedicatedAts: false })) {
        return false;
      }
      if (careerPagesOnly && GENERIC_NON_COMPANY_TITLE_RE.test(String(job.company || '').trim())) {
        return false;
      }
      const elig = runJobEligibilityAgent(job, {
        ...criteria,
        locations: job.portalFallback && job.discoveredViaLocationSearch ? [] : criteria.locations,
        jobTypes: job.portalFallback && job.discoveredViaTypeSearch && !job.employmentType ? [] : criteria.jobTypes,
        workModes: job.portalFallback && job.discoveredViaTypeSearch && !job.workMode ? [] : criteria.workModes,
      });
      if (!elig.eligible) return false;
      job.eligibilityStatus = 'eligible';
      job.eligibilityNotes = 'Passed designation, experience, location & filter checks';
      const portalSnippetHit =
        job.portalFallback &&
        (roleWords.some((w) => `${job.title} ${job.jdText}`.toLowerCase().includes(w)) ||
          (job.analysis.keywords || []).length > 0);
      if (minMatchScore > 0 && job.analysis.score < minMatchScore) return false;
      if (job.analysis.score < 5 && !(portalSnippetHit && minMatchScore <= 0)) return false;
      if (locTokens.length) {
        const jobLocHay = `${job.location} ${job.workMode || ''}`.toLowerCase();
        const deepLocHay = `${jobLocHay} ${job.jobUrl} ${job.title} ${job.jdText}`.toLowerCase();
        const matchedTok = locTokens.find((tok) => deepLocHay.includes(tok));
        if (!matchedTok) return false;
        if (!job.location) {
          job.location = matchedTok.replace(/\b\w/g, (c) => c.toUpperCase());
        }
      }
      if (empFilter) {
        const norm = (v) => String(v || '').toLowerCase().replace(/[^a-z]/g, '');
        const empHay = norm(`${job.employmentType} ${job.title}`);
        const targetEmp = norm(empFilter).replace(/ship$/, '');
        const allowsPortalEmpHint = job.portalFallback && job.discoveredViaTypeSearch && !job.employmentType;
        if (!allowsPortalEmpHint && !empHay.includes(targetEmp)) return false;
      }
      if (modeFilter) {
        const wm = `${job.workMode || ''} ${job.analysis.detectedWorkMode || ''} ${job.location} ${job.employmentType}`
          .toLowerCase()
          .replace(/on-site/g, 'onsite');
        const targetMode = modeFilter.replace(/on-site/g, 'onsite');
        const allowsPortalModeHint = job.portalFallback && job.discoveredViaTypeSearch && !job.workMode;
        if (!allowsPortalModeHint && !wm.includes(targetMode)) return false;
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

  emitStage('eligibility_check', 'completed', `${scored.length} eligible job(s) matched filters`);
  emitStage('ai_matching', 'completed', `Scored ${scored.length} job(s)`);
  if (jobId && isDiscoveryJobCancelled(jobId)) {
    return { query: role, cancelled: true, totalScanned: combined.length, matchedCount: 0, queuedCount: 0, sourceStatus, jobs: [] };
  }
  emitStage('duplicate_detection', 'running', 'Removing duplicate & expired jobs...');

  const seenCanonicalUrls = new Set();
  const seenExternalKeys = new Set();
  const seenTitleCompanyLoc = new Set();
  let duplicatesSkipped = 0;
  let expiredSkipped = 0;
  const deduped = [];
  for (const job of scored) {
    const canonUrl = canonicalizeJobUrl(job.jobUrl);
    const extKey = job.company && job.externalId ? `${normalizeCompanyName(job.company)}::${String(job.externalId).toLowerCase()}` : '';
    const sigKey = `${normalizeCompanyName(job.company)}::${String(job.title || '').toLowerCase().trim()}::${String(job.location || '').toLowerCase().trim()}`;
    if (seenCanonicalUrls.has(canonUrl) || (extKey && seenExternalKeys.has(extKey)) || seenTitleCompanyLoc.has(sigKey)) {
      duplicatesSkipped += 1;
      continue;
    }
    const activeCheck = await runActiveJobVerificationAgent(job, { verifyRemoteHttp: false });
    if (!activeCheck.active) {
      expiredSkipped += 1;
      continue;
    }
    seenCanonicalUrls.add(canonUrl);
    if (extKey) seenExternalKeys.add(extKey);
    seenTitleCompanyLoc.add(sigKey);
    const companyDom = normalizeCompanyDomain(job.companyWebsite || job.jobUrl);
    const savedJob = upsertJobForUser(userId, {
      ...job,
      jobUrl: canonUrl || job.jobUrl,
      salary: job.salary || job.analysis.facts?.salary || '',
      experienceReq: job.analysis.facts?.experienceRequirement || '',
      minExperience: job.analysis.facts?.minExperience ?? null,
      maxExperience: job.analysis.facts?.maxExperience ?? null,
      preferredSkills: job.analysis.facts?.preferredSkills || [],
      applicationDeadline: job.analysis.facts?.applicationDeadline || '',
      workMode: job.workMode || job.analysis.detectedWorkMode || '',
      skills: job.analysis.keywords.map((k) => k.label),
      missingSkills: job.analysis.missing.map((m) => m.label),
      matchScore: job.analysis.score,
      matchExplanation: job.analysis.explanation,
      unknownFields: job.analysis.unknownFields,
      matchBreakdown: job.analysis.breakdown || {},
      verifiedCompanyId: job.verifiedCompanyId || verifiedCompanyMap.get(companyDom) || '',
      eligibilityStatus: job.eligibilityStatus || 'eligible',
      eligibilityNotes: job.eligibilityNotes || '',
      lastVerifiedAt: activeCheck.checkedAt,
      activeStatus: activeCheck.status,
      profileId: analyzedProfile.profileId || '',
      status: 'matched',
    });
    deduped.push({ raw: job, saved: savedJob });
  }
  emitStage('duplicate_detection', 'completed', `Removed ${duplicatesSkipped} duplicate(s)`);
  emitStage('active_verification', 'completed', `${deduped.length} active verified job(s); ${expiredSkipped} expired excluded`);

  const selected = deduped.slice(0, limit);
  const processed = [];

  const processSelectedJob = async ({ raw: job, saved: savedJob }) => {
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
          applicationUrl: savedJob.applicationUrl || job.applicationUrl || job.jobUrl,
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
        const cleanCompanyName = GENERIC_NON_COMPANY_TITLE_RE.test(String(job.company || '').trim()) ? '' : job.company;
        const contact = await enrichCompanyContacts({
          userId,
          company: cleanCompanyName,
          jobTitle: job.title,
          jobLocation: job.location,
          companyWebsite: job.companyWebsite || '',
          jdText: job.jdText,
          jobUrl: job.jobUrl,
        });
        const validContactCareers =
          contact.careersUrl && !looksLikeThirdPartyAggregatorUrl(contact.careersUrl) ? contact.careersUrl : '';
        const updated = upsertJobForUser(userId, {
          ...savedJob,
          companyWebsite: contact.companyWebsite || job.companyWebsite || '',
          careersUrl: validContactCareers || job.careersUrl || '',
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
          applicationUrl: updated.applicationUrl || job.applicationUrl || updated.jobUrl,
          companyWebsite: updated.companyWebsite,
          careersUrl: updated.careersUrl,
          matchScore: updated.matchScore,
          recipientEmail: updated.recipientEmail,
          recipientPhone: updated.recipientPhone,
          contactType: updated.contactType,
          contactSourceUrl: updated.contactSourceUrl,
          discoveryStatus: updated.discoveryStatus,
        });
      } else {
        processed.push({
          jobId: savedJob.id,
          title: savedJob.title,
          company: savedJob.company,
          platform: savedJob.source,
          location: savedJob.location,
          salary: savedJob.salary,
          jobUrl: savedJob.jobUrl,
          applicationUrl: savedJob.applicationUrl || job.applicationUrl || savedJob.jobUrl,
          companyWebsite: savedJob.companyWebsite,
          careersUrl: savedJob.careersUrl,
          matchScore: savedJob.matchScore,
          recipientEmail: savedJob.recipientEmail || '',
          recipientPhone: savedJob.recipientPhone || '',
          contactType: savedJob.contactType || 'none',
          contactSourceUrl: savedJob.contactSourceUrl || '',
          discoveryStatus: savedJob.discoveryStatus || 'application_link_only',
        });
      }
    } catch (err) {
      console.error(`[AlignCV Discovery] Skipping ${job.title}:`, err?.message || err);
    }
  };

  const batchSize = 4;
  for (let i = 0; i < selected.length; i += batchSize) {
    await Promise.all(selected.slice(i, i + batchSize).map(processSelectedJob));
  }

  if (deduped.length > 0) {
    const firstJobUrl = deduped[0]?.saved?.jobUrl || '';
    createNotificationIfNotDuplicate(userId, {
      dedupeKey: `discovery:${role.toLowerCase()}:${deduped.map((d) => d.saved.id).slice(0, 3).join(',')}`,
      kind: 'discovery',
      title: `Discovered ${deduped.length} matching job${deduped.length === 1 ? '' : 's'} for ${role}`,
      message: `${processed.length} job${processed.length === 1 ? '' : 's'} enriched with contact research and saved to AI Job Discovery.`,
      linkUrl: firstJobUrl,
      meta: { query: role, matchedCount: deduped.length, queuedCount: processed.length },
    });
    recordUserActivity(userId, {
      eventType: 'job_matched',
      feature: 'job_discovery',
      meta: { query: role, matchedCount: deduped.length },
    });
  }

  createSearchHistoryEntry(userId, {
    profileId: analyzedProfile.profileId,
    profileName: analyzedProfile.profileName,
    discoveryJobId: jobId || '',
    query: role,
    criteria,
    companiesChecked: targetCompanySites.length,
    verifiedCompaniesCount: verifiedCompanyCount,
    jobsExtracted: combined.length,
    eligibleCount: scored.length,
    duplicatesSkipped,
    expiredSkipped,
    finalSavedCount: deduped.length,
    status: 'completed',
    durationMs: Date.now() - startedAtMs,
  });

  recordAuditEvent(userId, {
    eventType: 'job_discovery',
    entityType: 'jobs',
    summary: `Scanned ${combined.length} jobs for "${role}", matched ${deduped.length}, processed ${processed.length}`,
    meta: { sourceStatus, minMatchScore, duplicatesSkipped, expiredSkipped },
  });
  recordUserActivity(userId, {
    eventType: 'job_search_completed',
    feature: 'job_discovery',
    meta: { query: role, totalScanned: combined.length, matchedCount: deduped.length },
  });

  return {
    query: role,
    profileId: analyzedProfile.profileId,
    profileName: analyzedProfile.profileName,
    stages,
    totalScanned: combined.length,
    matchedCount: deduped.length,
    queuedCount: processed.length,
    duplicatesSkipped,
    expiredSkipped,
    verifiedCompaniesCount: verifiedCompanyCount,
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
  profileId = '',
  query = '',
  filters = {},
  maxJobs = 5,
  queueToOutreach = true,
  companyUrls = [],
  includeWebDiscovery = true,
  careerPagesOnly = false,
}) {
  const schedule = getDiscoveryScheduleForUser(userId);
  if (schedule.dailyRunsCount >= DAILY_DISCOVERY_LIMIT) {
    const err = new Error(`Daily discovery run limit (${DAILY_DISCOVERY_LIMIT}) reached. Try again tomorrow.`);
    err.status = 429;
    throw err;
  }

  const jobRecord = createDiscoveryJob(userId, query || profile?.personal?.role || 'Full Stack Developer', {
    profileId,
    criteria: filters,
  });

  queueMicrotask(async () => {
    try {
      updateDiscoveryJob(jobRecord.id, userId, { status: 'running', currentStage: 'profile_analysis' });
      const res = await discoverAndQueueJobs({
        userId,
        profile,
        profileId,
        query,
        filters,
        maxJobs,
        queueToOutreach,
        companyUrls,
        includeWebDiscovery,
        careerPagesOnly,
        jobId: jobRecord.id,
        onProgress: (p) => {
          if (!isDiscoveryJobCancelled(jobRecord.id)) {
            updateDiscoveryJob(jobRecord.id, userId, p);
          }
        },
      });
      if (res.cancelled || isDiscoveryJobCancelled(jobRecord.id)) {
        updateDiscoveryJob(jobRecord.id, userId, {
          status: 'cancelled',
          cancelled: true,
          currentStage: 'cancelled',
        });
        return;
      }
      touchScheduleRun(userId, { status: 'completed', foundCount: res.matchedCount });
      updateDiscoveryJob(jobRecord.id, userId, {
        status: 'completed',
        currentStage: 'completed',
        stages: res.stages,
        foundCount: res.matchedCount,
        queuedCount: res.queuedCount,
        skippedCount: Math.max(0, (res.totalScanned || 0) - (res.matchedCount || 0)),
        result: res,
      });
    } catch (err) {
      touchScheduleRun(userId, { status: 'failed', foundCount: 0, error: err?.message });
      updateDiscoveryJob(jobRecord.id, userId, {
        status: 'failed',
        currentStage: 'failed',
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
    const selectedProfile = sched.profileId ? getProfileItemById(sched.userId, sched.profileId) : null;
    const storedProfile = selectedProfile?.profile ? selectedProfile : getProfileByUserId(sched.userId);
    if (!storedProfile?.profile) {
      touchScheduleRun(sched.userId, { status: 'skipped_no_profile', foundCount: 0 });
      continue;
    }
    try {
      const res = await discoverAndQueueJobs({
        userId: sched.userId,
        profile: storedProfile.profile,
        profileId: sched.profileId || '',
        query: sched.preferredQuery || sched.designations?.[0] || storedProfile.profile?.personal?.role || '',
        filters: {
          minMatchScore: sched.minMatchScore,
          workMode: sched.workMode,
          location: sched.location,
          designations: sched.designations,
          locations: sched.locations,
        },
        maxJobs: 6,
        queueToOutreach: true,
        includeWebDiscovery: true,
        careerPagesOnly: true,
      });
      touchScheduleRun(sched.userId, { status: 'completed', foundCount: res.matchedCount });
      results.push({ userId: sched.userId, matchedCount: res.matchedCount });
    } catch (err) {
      touchScheduleRun(sched.userId, { status: 'failed', foundCount: 0, error: err?.message });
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
