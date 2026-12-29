import crypto from 'node:crypto';
import {
  findCachedCompanyContacts,
  markCachedContactAvailability,
  normalizeCompanyKey,
  upsertDiscoveredContact,
} from '../models/contactModel.js';
import { findOutreachByIdForUser, updateOutreachById } from '../models/outreachModel.js';
import { getProfileByUserId } from '../models/profileModel.js';
import { recordAuditEvent } from '../models/sourceJobModel.js';
import { recordAiUsage } from './telemetryService.js';
import { buildApplicationEmail, extractCompanyInfoFromJd, extractPhonesFromText } from './tailorService.js';

const PORTAL_HOST_RE =
  /(linkedin\.com|naukri\.com|naukriengineering\.com|indeed\.|glassdoor\.|foundit\.|monster\.com|monsterindia\.|wellfound\.com|angel\.co|instahyre\.com|hirist\.|cutshort\.io|internshala\.com|remotive\.com|arbeitnow\.com|shine\.com|timesjobs\.com|apna\.co|workindia\.in|snaphunt\.com|hirect\.|ziprecruiter\.com|simplyhired\.com|dice\.com|careerbuilder\.com|ambitionbox\.com|getjobme\.|jobsora\.|careerjet\.|jooble\.|talent\.com|freshersworld\.|placementindia\.|justdial\.|indiamart\.|sulekha\.|crunchbase\.|tracxn\.|zaubacorp\.|tofler\.|greenhouse\.io|lever\.co|ashbyhq\.com|workday\.com|myworkdayjobs\.com|smartrecruiters\.com|icims\.com|taleo\.net|bamboohr\.com|jobvite\.com|zohorecruit\.|keka\.com|freshteam\.com|darwinbox\.|facebook\.com|instagram\.com|twitter\.com|x\.com|youtube\.com|wikipedia\.org|reddit\.com|quora\.com|medium\.com|github\.com)/i;
const AGENCY_OR_CONFIDENTIAL_RE =
  /\b(confidential|undisclosed\s+(?:client|company|employer)|hiring\s+for\s+(?:one\s+of\s+)?(?:our|a\s+leading)\s+client|placement\s+consultanc|manpower\s+consultanc|staffing\s+agency|recruitment\s+agency|talent\s+consultancy)\b/i;

export function isPortalOrAtsHost(urlString = '') {
  try {
    return PORTAL_HOST_RE.test(new URL(urlString).hostname.toLowerCase());
  } catch {
    return PORTAL_HOST_RE.test(String(urlString || '').toLowerCase());
  }
}

export function detectRecruitmentAgency(company = '', jdText = '') {
  const cleanCompany = String(company || '').trim();
  const sample = `${cleanCompany} ${String(jdText || '').slice(0, 1800)}`;
  const isConfidential = /^confidential$/i.test(cleanCompany) || /\b(?:undisclosed|confidential)\s+(?:company|client|employer)\b/i.test(sample);
  const isAgency = isConfidential || AGENCY_OR_CONFIDENTIAL_RE.test(sample);
  return {
    isAgency,
    isConfidential,
    warning: isConfidential
      ? 'Actual hiring company is marked Confidential / Undisclosed on this posting.'
      : isAgency
        ? 'Posting appears to be via a recruitment/staffing agency; confirm the actual end hiring company before emailing.'
        : '',
  };
}

function getRootDomain(hostname = '') {
  const host = String(hostname || '').toLowerCase().replace(/^www\./, '');
  const parts = host.split('.').filter(Boolean);
  if (parts.length <= 2) return host;
  const sld = parts[parts.length - 2];
  if (['co', 'com', 'org', 'net', 'in', 'ac'].includes(sld) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return parts.slice(-2).join('.');
}

async function discoverOfficialCompanyWebsite(company = '', jobLocation = '') {
  const cleanCompany = String(company || '').trim();
  const empty = { origins: [], directUrls: [], snippetEntries: [] };
  if (!cleanCompany || cleanCompany.length < 2) return empty;
  if (process.env.ALIGNCV_DISABLE_WEB_COMPANY_SEARCH === '1') return empty;
  const agency = detectRecruitmentAgency(cleanCompany, '');
  if (agency.isConfidential) return empty;

  const qParts = [`"${cleanCompany}"`, String(jobLocation || '').split(/[,/|]/)[0]?.trim() || '', 'careers OR contact'].filter(Boolean);
  const query = qParts.join(' ').trim();
  const scoredOrigins = [];
  const rawUrls = [];
  const snippetEntries = [];
  const seenOrigins = new Set();
  const seenUrls = new Set();
  const companySlug = normalizeCompanyKey(cleanCompany).replace(/\s+/g, '');
  const companyTokens = normalizeCompanyKey(cleanCompany)
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  const addCandidate = (rawUrl, title = '', snippet = '') => {
    if (!isSafePublicUrl(rawUrl)) return;
    try {
      const parsed = new URL(rawUrl);
      const origin = parsed.origin;
      const rootDomain = getRootDomain(parsed.hostname);
      const domainStem = (rootDomain.split('.')[0] || '').toLowerCase();
      const hay = `${parsed.hostname} ${title} ${snippet}`.toLowerCase();
      if (companyTokens.length && !companyTokens.some((t) => hay.includes(t))) return;
      const exactStemMatch = companySlug && domainStem === companySlug;
      const partialHostMatch = companyTokens.some((t) => parsed.hostname.toLowerCase().includes(t));
      const hostScore = exactStemMatch ? 100 : partialHostMatch ? 50 : 10;
      if (!seenOrigins.has(origin)) {
        seenOrigins.add(origin);
        scoredOrigins.push({ origin, hostScore });
      }
      if (!seenUrls.has(rawUrl)) {
        seenUrls.add(rawUrl);
        rawUrls.push({ url: rawUrl, origin, hostScore });
      }
      if (title || snippet) {
        snippetEntries.push({ url: rawUrl, origin, hostScore, title, snippet });
      }
    } catch {
      /* ignore */
    }
  };

  let provider = '';
  const startMs = Date.now();
  try {
    if (process.env.SERPER_API_KEY) {
      provider = 'serper';
      const res = await fetch('https://google.serper.dev/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-KEY': process.env.SERPER_API_KEY },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({ q: query, num: 8 }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        for (const item of data?.organic || []) addCandidate(item.link, item.title || '', item.snippet || '');
      }
    } else if (process.env.BRAVE_SEARCH_API_KEY) {
      provider = 'brave';
      const res = await fetch(
        `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=8`,
        {
          headers: { 'X-Subscription-Token': process.env.BRAVE_SEARCH_API_KEY },
          signal: AbortSignal.timeout(5000),
        },
      );
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        for (const item of data?.web?.results || []) addCandidate(item.url, item.title || '', item.description || '');
      }
    }
  } catch {
    /* keep deterministic fallback when offline/timeout */
  }
  scoredOrigins.sort((a, b) => b.hostScore - a.hostScore);
  const topScore = scoredOrigins[0]?.hostScore || 0;
  const filteredOrigins = (topScore >= 50 ? scoredOrigins.filter((o) => o.hostScore >= 50) : scoredOrigins).map((o) => o.origin);
  rawUrls.sort((a, b) => b.hostScore - a.hostScore);
  const filteredUrls = (topScore >= 50 ? rawUrls.filter((u) => u.hostScore >= 50) : rawUrls).map((u) => u.url);
  if (provider) {
    recordAiUsage({
      provider,
      model: provider === 'serper' ? 'google-serper' : provider,
      operation: 'company_website_lookup',
      status: filteredOrigins.length ? 'success' : 'failed',
      latencyMs: Date.now() - startMs,
    });
  }
  return {
    origins: filteredOrigins.slice(0, 3),
    directUrls: filteredUrls.slice(0, 6),
    snippetEntries: snippetEntries.filter((s) => (topScore >= 50 ? s.hostScore >= 50 : true)).slice(0, 6),
  };
}

async function searchDomainContactsViaWeb(websiteUrl = '', company = '') {
  if (!websiteUrl || process.env.ALIGNCV_DISABLE_WEB_COMPANY_SEARCH === '1') return { urls: [], snippetEntries: [] };
  if (!process.env.SERPER_API_KEY) return { urls: [], snippetEntries: [] };
  let rootDomain = '';
  try {
    rootDomain = getRootDomain(new URL(websiteUrl).hostname);
  } catch {
    return { urls: [], snippetEntries: [] };
  }
  if (!rootDomain || isPortalOrAtsHost(websiteUrl)) return { urls: [], snippetEntries: [] };

  const q = `site:${rootDomain} (contact OR hr OR careers OR recruitment OR hiring) (email OR "@" OR phone OR "+91" OR tel)`;
  const urls = [];
  const snippetEntries = [];
  const startMs = Date.now();
  try {
    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-KEY': process.env.SERPER_API_KEY },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({ q, num: 6 }),
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      for (const item of data?.organic || []) {
        if (!isSafePublicUrl(item.link)) continue;
        urls.push(item.link);
        snippetEntries.push({
          url: item.link,
          title: item.title || '',
          snippet: item.snippet || '',
          company,
        });
      }
    }
    recordAiUsage({
      provider: 'serper',
      model: 'google-serper',
      operation: 'company_domain_contact_search',
      status: urls.length ? 'success' : 'failed',
      latencyMs: Date.now() - startMs,
    });
  } catch {
    /* ignore */
  }
  return { urls: urls.slice(0, 5), snippetEntries: snippetEntries.slice(0, 6) };
}
const BLOCKED_PRIVATE_HOSTS = /(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])/i;
const PRIVATE_IP_RE = /^(10\.|127\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/;

function isSafePublicUrl(urlString, { allowPortal = false } = {}) {
  try {
    const parsed = new URL(urlString);
    if (!['http:', 'https:'].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    if (!allowPortal && PORTAL_HOST_RE.test(host)) return false;
    if (process.env.ALIGNCV_ALLOW_LOCALHOST_FETCH === '1' && BLOCKED_PRIVATE_HOSTS.test(host)) {
      return true;
    }
    if (BLOCKED_PRIVATE_HOSTS.test(host) || PRIVATE_IP_RE.test(host)) return false;
    return host.includes('.');
  } catch {
    return false;
  }
}

function stripHtml(html = '') {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

const hostLastRequestMs = new Map();
async function paceOrigin(urlString) {
  try {
    const host = new URL(urlString).hostname.toLowerCase();
    const last = hostLastRequestMs.get(host) || 0;
    const elapsed = Date.now() - last;
    if (elapsed < 220) {
      await new Promise((r) => setTimeout(r, 220 - elapsed));
    }
    hostLastRequestMs.set(host, Date.now());
  } catch {
    /* ignore */
  }
}

async function fetchWithRetry(url, opts = {}, retries = 1) {
  await paceOrigin(url);
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetch(url, {
        method: opts.method || 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(opts.timeoutMs || 5000),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) AlignCV/1.0 Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
        },
      });
      if (res.status >= 500 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  return null;
}

export async function checkUrlReachable(url) {
  if (!isSafePublicUrl(url)) return false;
  try {
    const res = await fetchWithRetry(url, { method: 'GET', timeoutMs: 3000 }, 0);
    return Boolean(res && res.ok);
  } catch {
    return false;
  }
}

async function fetchPublicPageData(url, { expectedCompany = '', requireCompanyMatch = false } = {}) {
  if (!isSafePublicUrl(url)) return { ok: false, text: '', footerText: '', htmlTitle: '', subLinks: [], contactFormUrl: '', careersUrl: '' };
  try {
    const res = await fetchWithRetry(url, { timeoutMs: 5000 }, 1);
    if (!res || !res.ok) return { ok: false, text: '', footerText: '', htmlTitle: '', subLinks: [], contactFormUrl: '', careersUrl: '' };
    const ctype = res.headers.get('content-type') || '';
    if (!ctype.includes('text/html') && !ctype.includes('text/plain')) {
      return { ok: false, text: '', footerText: '', htmlTitle: '', subLinks: [], contactFormUrl: '', careersUrl: '' };
    }
    const html = (await res.text()).slice(0, 220000);
    if (/captcha|verify you are human|cloudflare/i.test(html.slice(0, 6000))) {
      return { ok: false, text: '', footerText: '', htmlTitle: '', subLinks: [], contactFormUrl: '', careersUrl: '' };
    }

    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const htmlTitle = stripHtml(titleMatch?.[1] || '');
    const footerMatch = html.match(/<footer[\s\S]*?<\/footer>/i);
    const footerText = stripHtml(footerMatch?.[0] || '');
    const bodyText = stripHtml(html);

    if (requireCompanyMatch && expectedCompany) {
      const tokens = normalizeCompanyKey(expectedCompany)
        .split(/\s+/)
        .filter((t) => t.length >= 3);
      const hay = `${htmlTitle} ${bodyText.slice(0, 4000)}`.toLowerCase();
      if (tokens.length && !tokens.some((t) => hay.includes(t))) {
        return { ok: false, text: '', footerText: '', htmlTitle, subLinks: [], contactFormUrl: '', careersUrl: '' };
      }
    }

    const mailtos = Array.from(html.matchAll(/mailto:([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/gi)).map((m) => m[1]);
    const tels = Array.from(html.matchAll(/tel:([+\d().\-\s]{8,20})/gi)).map((m) => `tel:${m[1]}`);
    const ldEmails = Array.from(html.matchAll(/"email"\s*:\s*"([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})"/gi)).map((m) => m[1]);
    const ldPhones = Array.from(html.matchAll(/"telephone"\s*:\s*"([+\d().\-\s]{8,22})"/gi)).map((m) => `tel:${m[1]}`);

    let contactFormUrl = '';
    let careersUrl = '';
    const hasContactForm = /<form[\s\S]*?(?:email|message|contact|inquiry|reach)/i.test(html);
    const finalUrl = res.url || url;
    if (hasContactForm && /contact|reach|inquiry|get-in-touch|support/i.test(finalUrl)) {
      contactFormUrl = finalUrl;
    }

    const subLinks = [];
    try {
      const origin = new URL(finalUrl).origin;
      const hrefs = Array.from(html.matchAll(/href=["']([^"']+)["']/gi)).map((m) => m[1]);
      for (const rawHref of hrefs) {
        if (!/(contact|career|jobs|recruit|talent|about|team|reach-us|get-in-touch|office)/i.test(rawHref)) continue;
        if (/^(mailto:|tel:|javascript:|#)/i.test(rawHref)) continue;
        try {
          const abs = new URL(rawHref, origin).href;
          if (!isSafePublicUrl(abs)) continue;
          if (!contactFormUrl && /contact|reach-us|get-in-touch/i.test(abs)) contactFormUrl = abs;
          if (!careersUrl && /career|jobs|recruit/i.test(abs)) careersUrl = abs;
          if (!subLinks.includes(abs)) subLinks.push(abs);
        } catch {
          /* ignore */
        }
        if (subLinks.length >= 6) break;
      }
    } catch {
      /* ignore */
    }

    return {
      ok: true,
      text: `${mailtos.join(' ')} ${ldEmails.join(' ')} ${tels.join(' ')} ${ldPhones.join(' ')} ${bodyText}`,
      footerText,
      htmlTitle,
      subLinks,
      contactFormUrl,
      careersUrl,
    };
  } catch {
    return { ok: false, text: '', footerText: '', htmlTitle: '', subLinks: [], contactFormUrl: '', careersUrl: '' };
  }
}

export function classifyContactEmail(email = '', { fromJobPosting = false, sourceText = '', jobLocation = '', jobTitle = '' } = {}) {
  const lower = String(email || '').toLowerCase().trim();
  const local = lower.split('@')[0] || '';

  let contactType = 'general_company_contact';
  let baseScore = 58;
  let maxCap = 66;

  if (/^(info|contact|hello|support|team|office|admin|enquiries|inquiry|sales|marketing|press|media|billing|business|partners|help|feedback)/.test(local)) {
    contactType = 'general_company_contact';
    baseScore = fromJobPosting ? 62 : 58;
    maxCap = 68;
  } else if (fromJobPosting && /(?:^|[-._])(hr|talent|recruit|recruitment|hiring|jobs|careers)/.test(local)) {
    contactType = 'job_specific_recruiter';
    baseScore = 98;
    maxCap = 100;
  } else if (fromJobPosting) {
    contactType = 'job_specific_recruiter';
    baseScore = 95;
    maxCap = 100;
  } else if (/(?:^|[-._])(talent|recruit|recruitment|hiring|staffing|ta)(?:$|[-._])/.test(local)) {
    contactType = 'recruitment_team';
    baseScore = 84;
    maxCap = 92;
  } else if (/(?:^|[-._])(hr|people|humanresources|hrd)(?:$|[-._])/.test(local)) {
    contactType = 'hr_department';
    baseScore = 80;
    maxCap = 88;
  } else if (/(?:^|[-._])(careers|jobs|apply|opportunities|internships)(?:$|[-._])/.test(local)) {
    contactType = 'careers_department';
    baseScore = 74;
    maxCap = 82;
  } else {
    contactType = 'general_company_contact';
    baseScore = 60;
    maxCap = 68;
  }

  let locationMatched = false;
  const locTokens = String(jobLocation || '')
    .toLowerCase()
    .split(/[,/|]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !/^(india|remote|hybrid|onsite|usa|united states)$/i.test(t));

  const idx = sourceText.toLowerCase().indexOf(lower);
  const windowText =
    idx >= 0 ? sourceText.slice(Math.max(0, idx - 140), Math.min(sourceText.length, idx + lower.length + 140)).toLowerCase() : '';

  if (locTokens.length && (locTokens.some((tok) => lower.includes(tok) || windowText.includes(tok)))) {
    locationMatched = true;
    baseScore += 8;
  }

  const roleWords = String(jobTitle || '')
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !/^(developer|engineer|senior|junior|manager)$/.test(w));
  if (roleWords.length && windowText && roleWords.some((rw) => windowText.includes(rw))) {
    baseScore += 3;
  }

  return {
    contactType,
    relevanceScore: Math.min(maxCap, baseScore),
    locationMatched,
  };
}

function buildDiscoveryStatus({ primaryEmail, contactType, contactFormUrl, careersUrl, companyWebsite, jobUrl }) {
  if (primaryEmail) {
    if (contactType === 'job_specific_recruiter') return 'job_specific_contact_found';
    if (contactType === 'recruitment_team' || contactType === 'hr_department' || contactType === 'careers_department') {
      return 'recruitment_email_found';
    }
    return 'general_company_email_found';
  }
  if (contactFormUrl) return 'contact_form_available';
  if (careersUrl || (companyWebsite && isSafePublicUrl(companyWebsite)) || jobUrl) return 'application_link_only';
  return 'no_public_contact_found';
}

export async function enrichCompanyContacts({
  userId = '',
  company = '',
  jobTitle = '',
  jobLocation = '',
  companyWebsite = '',
  jdText = '',
  jobUrl = '',
  existingEmail = '',
  existingPhone = '',
  recruiterName = '',
  recruiterDesignation = '',
  forceRefresh = false,
} = {}) {
  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
  const cleanExistingEmail = String(existingEmail || '').trim().toLowerCase();

  // Reuse fresh cached company contacts when not forcing refresh, while verifying source availability
  if (!forceRefresh && userId && company && !cleanExistingEmail) {
    const cachedList = findCachedCompanyContacts(userId, { company, jobLocation, maxAgeDays: 7 });
    if (cachedList.length) {
      const best = cachedList[0];
      const reachable = best.sourceUrl ? await checkUrlReachable(best.sourceUrl) : true;
      if (reachable) {
        return {
          enriched: true,
          fromCache: true,
          emails: best.email ? [best.email] : [],
          phones: best.phone ? [best.phone] : [],
          primaryEmail: best.email || '',
          primaryPhone: best.phone || '',
          recruiterName: recruiterName || best.contactPersonName || '',
          recruiterDesignation: recruiterDesignation || best.contactDesignation || '',
          companyWebsite: companyWebsite || best.companyWebsite || '',
          careersUrl: best.careersUrl || '',
          contactFormUrl: best.contactFormUrl || '',
          checkedUrls: best.sourceUrl ? [best.sourceUrl] : [],
          contactType: best.contactType || 'general_company_contact',
          discoveryStatus: best.discoveryStatus || buildDiscoveryStatus({
            primaryEmail: best.email,
            contactType: best.contactType,
            contactFormUrl: best.contactFormUrl,
            careersUrl: best.careersUrl,
            companyWebsite: best.companyWebsite,
            jobUrl,
          }),
          relevanceScore: best.relevanceScore || 65,
          verificationStatus: best.verificationStatus || (best.email ? 'publicly_listed_on_website' : 'not_found'),
          contactSourceUrl: best.sourceUrl || '',
          contactDiscoveredAt: best.discoveredAt || nowIso,
        };
      }
      markCachedContactAvailability(best.id, userId, false);
    }
  }

  const jdIntel = extractCompanyInfoFromJd(jdText, company, jobUrl);
  const agencyCheck = detectRecruitmentAgency(company, jdText);
  let baseUrl = companyWebsite || jdIntel.website || '';
  if (baseUrl && !/^https?:\/\//i.test(baseUrl)) {
    baseUrl = `https://${baseUrl}`;
  }
  if (baseUrl && isPortalOrAtsHost(baseUrl)) {
    baseUrl = '';
  }

  const explicitWebsite = isSafePublicUrl(baseUrl);
  const candidateUrls = [];
  const candidateRequiresCompanyCheck = new Set();

  if (isSafePublicUrl(jobUrl)) {
    candidateUrls.push(jobUrl);
  }
  let webSearchSnippets = [];
  let webDiscoveredOrigins = [];
  if (explicitWebsite) {
    const origin = new URL(baseUrl).origin;
    candidateUrls.push(
      baseUrl,
      `${origin}/contact-us`,
      `${origin}/contact`,
      `${origin}/contactus.html`,
      `${origin}/careers`,
      `${origin}/jobs`,
      `${origin}/recruitment`,
      `${origin}/about-us`,
      `${origin}/about`,
      `${origin}/team`,
    );
  } else if (company && !agencyCheck.isConfidential) {
    const webRes = await discoverOfficialCompanyWebsite(company, jobLocation);
    webDiscoveredOrigins = webRes.origins || [];
    webSearchSnippets = webRes.snippetEntries || [];
    for (const directUrl of webRes.directUrls || []) {
      candidateUrls.push(directUrl);
      candidateRequiresCompanyCheck.add(directUrl);
    }
    for (const origin of webDiscoveredOrigins) {
      for (const target of [origin, `${origin}/contact-us`, `${origin}/contact`, `${origin}/careers`, `${origin}/about-us`]) {
        candidateUrls.push(target);
        candidateRequiresCompanyCheck.add(target);
      }
    }
    if (!webDiscoveredOrigins.length) {
      const cleanedWords = normalizeCompanyKey(company)
        .replace(/\b(technologies|technology|solutions|systems|international|global|india|services|labs|software|digital|infotech)\b/g, ' ')
        .trim();
      const fullSlug = normalizeCompanyKey(company).replace(/\s+/g, '');
      const coreSlug = cleanedWords.replace(/\s+/g, '');
      const firstWord = cleanedWords.split(/\s+/)[0] || '';
      for (const slug of new Set([fullSlug, coreSlug, firstWord].filter((v) => v.length >= 3 && v.length <= 28))) {
        for (const target of [`https://${slug}.com`, `https://${slug}.com/contact`, `https://${slug}.com/careers`]) {
          candidateUrls.push(target);
          candidateRequiresCompanyCheck.add(target);
        }
      }
    }
  }

  const candidates = []; // { email, phone, contactType, relevanceScore, sourceUrl, verificationStatus }
  const emailsSeen = new Set();
  const phonesSeen = new Set();
  const addEmailCandidate = (email, opts = {}) => {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || emailsSeen.has(cleanEmail)) return;
    emailsSeen.add(cleanEmail);
    const ranked = classifyContactEmail(cleanEmail, opts);
    candidates.push({
      email: cleanEmail,
      ...ranked,
      sourceUrl: opts.sourceUrl || '',
      verificationStatus: opts.fromJobPosting ? 'publicly_listed_in_jd' : 'publicly_listed_on_website',
    });
  };

  if (cleanExistingEmail) {
    addEmailCandidate(cleanExistingEmail, {
      fromJobPosting: true,
      sourceText: jdText,
      jobLocation,
      jobTitle,
      sourceUrl: jobUrl || baseUrl || '',
    });
  }
  for (const e of jdIntel.emails) {
    addEmailCandidate(e, {
      fromJobPosting: true,
      sourceText: jdText,
      jobLocation,
      jobTitle,
      sourceUrl: jobUrl || baseUrl || '',
    });
  }
  if (existingPhone) phonesSeen.add(existingPhone);
  for (const p of jdIntel.phones) phonesSeen.add(p);

  const checkedUrls = [];
  let discoveredContactFormUrl = '';
  let discoveredCareersUrl = '';
  let confirmedWebsite = explicitWebsite ? baseUrl : '';

  const initialBatch = Array.from(new Set(candidateUrls)).filter(isSafePublicUrl).slice(0, 12);
  if (initialBatch.length) {
    const pageResults = await Promise.all(
      initialBatch.map((u) =>
        fetchPublicPageData(u, {
          expectedCompany: company,
          requireCompanyMatch: candidateRequiresCompanyCheck.has(u),
        }),
      ),
    );
    const extraLinks = [];
    pageResults.forEach((pageData, idx) => {
      if (!pageData?.ok) return;
      const src = initialBatch[idx];
      checkedUrls.push(src);
      if (!confirmedWebsite && !candidateRequiresCompanyCheck.size) confirmedWebsite = new URL(src).origin;
      if (!confirmedWebsite && candidateRequiresCompanyCheck.has(src)) confirmedWebsite = new URL(src).origin;
      if (!discoveredContactFormUrl && pageData.contactFormUrl) discoveredContactFormUrl = pageData.contactFormUrl;
      if (!discoveredCareersUrl && pageData.careersUrl) discoveredCareersUrl = pageData.careersUrl;

      const parsed = extractCompanyInfoFromJd(pageData.text, company, src);
      for (const e of parsed.emails) {
        addEmailCandidate(e, {
          fromJobPosting: false,
          sourceText: `${pageData.footerText} ${pageData.text}`,
          jobLocation,
          jobTitle,
          sourceUrl: src,
        });
      }
      for (const p of extractPhonesFromText(pageData.text)) {
        phonesSeen.add(p);
      }
      for (const link of pageData.subLinks || []) {
        if (!initialBatch.includes(link) && !extraLinks.includes(link) && extraLinks.length < 4) {
          extraLinks.push(link);
        }
      }
    });

    if ((!candidates.length || !phonesSeen.size || !discoveredContactFormUrl) && extraLinks.length) {
      const subResults = await Promise.all(extraLinks.map((u) => fetchPublicPageData(u)));
      subResults.forEach((pageData, idx) => {
        if (!pageData?.ok) return;
        const src = extraLinks[idx];
        checkedUrls.push(src);
        if (!discoveredContactFormUrl && pageData.contactFormUrl) discoveredContactFormUrl = pageData.contactFormUrl;
        if (!discoveredCareersUrl && pageData.careersUrl) discoveredCareersUrl = pageData.careersUrl;
        const parsed = extractCompanyInfoFromJd(pageData.text, company, src);
        for (const e of parsed.emails) {
          addEmailCandidate(e, {
            fromJobPosting: false,
            sourceText: `${pageData.footerText} ${pageData.text}`,
            jobLocation,
            jobTitle,
            sourceUrl: src,
          });
        }
        for (const p of extractPhonesFromText(pageData.text)) {
          phonesSeen.add(p);
        }
      });
    }
  }

  // Fallback Step 2B: Targeted official-domain Serper search if email or phone is still missing
  const lookupOrigin = confirmedWebsite || webDiscoveredOrigins[0] || '';
  if (lookupOrigin && (!candidates.length || !phonesSeen.size) && !agencyCheck.isConfidential) {
    const domainSearch = await searchDomainContactsViaWeb(lookupOrigin, company);
    const domainFetchUrls = (domainSearch.urls || []).filter((u) => !checkedUrls.includes(u) && isSafePublicUrl(u)).slice(0, 4);
    if (domainFetchUrls.length) {
      const domainPages = await Promise.all(domainFetchUrls.map((u) => fetchPublicPageData(u)));
      domainPages.forEach((pageData, idx) => {
        if (!pageData?.ok) return;
        const src = domainFetchUrls[idx];
        checkedUrls.push(src);
        if (!confirmedWebsite) confirmedWebsite = new URL(src).origin;
        if (!discoveredContactFormUrl && pageData.contactFormUrl) discoveredContactFormUrl = pageData.contactFormUrl;
        if (!discoveredCareersUrl && pageData.careersUrl) discoveredCareersUrl = pageData.careersUrl;
        const parsed = extractCompanyInfoFromJd(pageData.text, company, src);
        for (const e of parsed.emails) {
          addEmailCandidate(e, {
            fromJobPosting: false,
            sourceText: `${pageData.footerText} ${pageData.text}`,
            jobLocation,
            jobTitle,
            sourceUrl: src,
          });
        }
        for (const p of extractPhonesFromText(pageData.text)) {
          phonesSeen.add(p);
        }
      });
    }

    // Extract verified domain-matching contacts published directly in official search snippets (e.g., when site blocks bots 403)
    let expectedRoot = '';
    try {
      expectedRoot = getRootDomain(new URL(lookupOrigin).hostname);
    } catch {
      /* ignore */
    }
    for (const entry of [...webSearchSnippets, ...(domainSearch.snippetEntries || [])]) {
      const snippetText = `${entry.title || ''} ${entry.snippet || ''}`;
      const parsed = extractCompanyInfoFromJd(snippetText, company, entry.url);
      for (const e of parsed.emails) {
        const eDomain = getRootDomain(e.split('@')[1] || '');
        if (expectedRoot && eDomain === expectedRoot) {
          addEmailCandidate(e, {
            fromJobPosting: false,
            sourceText: snippetText,
            jobLocation,
            jobTitle,
            sourceUrl: entry.url,
          });
        }
      }
      for (const p of extractPhonesFromText(snippetText)) {
        phonesSeen.add(p);
      }
    }
    if (!confirmedWebsite && webDiscoveredOrigins[0]) {
      confirmedWebsite = webDiscoveredOrigins[0];
    }
  }

  candidates.sort((a, b) => b.relevanceScore - a.relevanceScore);
  const best = candidates[0] || null;
  const hrCandidate =
    candidates.find((c) =>
      ['job_specific_recruiter', 'recruitment_team', 'hr_department', 'careers_department'].includes(c.contactType),
    ) || null;
  const officialGeneralCandidate =
    candidates.find((c) => c.contactType === 'general_company_contact') || null;
  const phoneList = Array.from(phonesSeen);
  const primaryEmail = best?.email || '';
  const primaryPhone = existingPhone || phoneList[0] || '';
  const rawResolvedWebsite = confirmedWebsite || baseUrl || '';
  const resolvedWebsite = rawResolvedWebsite && !isPortalOrAtsHost(rawResolvedWebsite) ? rawResolvedWebsite : '';
  const contactType = best ? best.contactType : 'none';
  const discoveryStatus = buildDiscoveryStatus({
    primaryEmail,
    contactType,
    contactFormUrl: discoveredContactFormUrl,
    careersUrl: discoveredCareersUrl,
    companyWebsite: resolvedWebsite,
    jobUrl,
  });
  const relevanceScore = best
    ? best.relevanceScore
    : discoveryStatus === 'contact_form_available'
      ? 40
      : discoveryStatus === 'application_link_only'
        ? 25
        : 0;
  const verificationStatus = best
    ? best.verificationStatus
    : primaryPhone
      ? 'publicly_listed_on_website'
      : 'not_found';
  const contactSourceUrl =
    best?.sourceUrl ||
    (primaryPhone ? checkedUrls[0] || jobUrl || '' : discoveredContactFormUrl || discoveredCareersUrl || checkedUrls[0] || jobUrl || '');
  const resolvedCompanyName = String(company || jdIntel.company || '').trim();
  const resolvedLocation = String(jobLocation || '').trim();

  if (userId && company) {
    upsertDiscoveredContact(userId, {
      company,
      jobUrl,
      jobTitle,
      jobLocation,
      companyWebsite: resolvedWebsite,
      careersUrl: discoveredCareersUrl,
      contactFormUrl: discoveredContactFormUrl,
      email: primaryEmail,
      phone: primaryPhone,
      contactPersonName: recruiterName || jdIntel.recruiterName || '',
      contactDesignation: recruiterDesignation || '',
      contactType,
      discoveryStatus,
      relevanceScore,
      sourceUrl: contactSourceUrl,
      verificationStatus,
      sourceAvailable: true,
    });
  }

  return {
    enriched: checkedUrls.length > 0,
    fromCache: false,
    emails: candidates.map((c) => c.email).slice(0, 5),
    phones: phoneList.slice(0, 5),
    primaryEmail,
    primaryPhone,
    hrEmail: hrCandidate?.email || '',
    hrEmailSource: hrCandidate?.sourceUrl || '',
    officialCompanyEmail: officialGeneralCandidate?.email || '',
    officialCompanyEmailSource: officialGeneralCandidate?.sourceUrl || '',
    recruiterName: recruiterName || jdIntel.recruiterName || '',
    recruiterDesignation: recruiterDesignation || '',
    companyWebsite: resolvedWebsite,
    careersUrl: discoveredCareersUrl,
    contactFormUrl: discoveredContactFormUrl,
    checkedUrls,
    contactType,
    discoveryStatus,
    relevanceScore,
    verificationStatus,
    contactSourceUrl,
    contactDiscoveredAt: primaryEmail || primaryPhone || discoveredContactFormUrl ? nowIso : null,
    isRecruitmentAgency: agencyCheck.isAgency,
    agencyWarning: agencyCheck.warning,
    contactDetails: {
      actualCompanyName: resolvedCompanyName || 'Not Found',
      officialCompanyWebsite: resolvedWebsite || 'Not Found',
      officialCompanyEmail: officialGeneralCandidate?.email || 'Not Found',
      hrOrRecruitmentEmail: hrCandidate?.email || 'Not Found',
      companyLocation: resolvedLocation || 'Not Found',
      jobPostingUrl: jobUrl || 'Not Found',
      emailSourceUrl: best?.sourceUrl || 'Not Found',
      isRecruitmentAgency: agencyCheck.isAgency,
      agencyWarning: agencyCheck.warning,
    },
  };
}

// Background contact discovery job queue for non-blocking batch enrichment
const contactJobs = new Map();

export function getContactDiscoveryJobStatus(jobId, userId) {
  const job = contactJobs.get(jobId);
  if (!job || job.userId !== userId) return null;
  return { ...job };
}

export function startContactDiscoveryBatchJob({ userId, outreachIds = [], forceRefresh = false }) {
  const jobId = crypto.randomUUID();
  const state = {
    id: jobId,
    userId,
    status: 'running',
    total: outreachIds.length,
    processed: 0,
    contactsFound: 0,
    errors: 0,
    startedAt: new Date().toISOString(),
    completedAt: null,
  };
  contactJobs.set(jobId, state);

  setImmediate(async () => {
    const profileRow = getProfileByUserId(userId);
    const profile = profileRow?.profile || {};
    for (const id of outreachIds) {
      const item = findOutreachByIdForUser(id, userId);
      if (!item) {
        state.processed += 1;
        continue;
      }
      try {
        const res = await enrichCompanyContacts({
          userId,
          company: item.company,
          jobTitle: item.title,
          jobLocation: item.location,
          companyWebsite: item.companyWebsite,
          jdText: item.jdText || item.emailBody,
          jobUrl: item.jobUrl,
          existingEmail: forceRefresh ? '' : item.recipientEmail,
          existingPhone: forceRefresh ? '' : item.recipientPhone,
          recruiterName: item.recruiterName,
          recruiterDesignation: item.recruiterDesignation,
          forceRefresh,
        });
        const draft = buildApplicationEmail({
          profile,
          title: item.title,
          company: item.company,
          location: item.location,
          jdText: item.jdText || '',
          recipientEmail: res.primaryEmail || item.recipientEmail,
          recipientPhone: res.primaryPhone || item.recipientPhone,
          recruiterName: res.recruiterName || item.recruiterName,
          contactType: res.contactType,
          jobUrl: item.jobUrl,
        });
        updateOutreachById(item.id, userId, {
          recipientEmail: res.primaryEmail || item.recipientEmail,
          recipientPhone: res.primaryPhone || item.recipientPhone,
          companyWebsite: res.companyWebsite || item.companyWebsite,
          careersUrl: res.careersUrl || item.careersUrl,
          contactFormUrl: res.contactFormUrl || item.contactFormUrl,
          contactType: res.contactType,
          discoveryStatus: res.discoveryStatus,
          relevanceScore: res.relevanceScore,
          verificationStatus: res.verificationStatus,
          contactSourceUrl: res.contactSourceUrl,
          contactDiscoveredAt: res.contactDiscoveredAt || item.contactDiscoveredAt,
          emailSubject: draft.subject,
          emailBody: draft.body,
          whatsappMessage: draft.whatsappMessage,
          smsMessage: draft.smsMessage,
        });
        if (res.primaryEmail || res.primaryPhone) state.contactsFound += 1;
      } catch {
        state.errors += 1;
      }
      state.processed += 1;
    }
    state.status = 'completed';
    state.completedAt = new Date().toISOString();
    recordAuditEvent(userId, {
      eventType: 'contact_discovery_batch',
      entityType: 'contact_job',
      entityId: jobId,
      summary: `Background contact discovery finished: ${state.contactsFound}/${state.total} jobs found public contact details.`,
    });
  });

  return { ...state };
}
