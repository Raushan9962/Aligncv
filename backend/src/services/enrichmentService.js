import { extractCompanyInfoFromJd, extractPhonesFromText } from './tailorService.js';

const BLOCKED_HOSTS = /(linkedin\.com|naukri\.com|indeed\.|glassdoor\.|foundit\.|monster\.com|localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])/i;
const PRIVATE_IP_RE = /^(10\.|127\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/;

function isSafePublicUrl(urlString) {
  try {
    const parsed = new URL(urlString);
    if (!['http:', 'https:'].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    if (BLOCKED_HOSTS.test(host) || PRIVATE_IP_RE.test(host)) return false;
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

async function fetchPublicPageData(url) {
  if (!isSafePublicUrl(url)) return { text: '', subLinks: [] };
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(2800),
      headers: { 'User-Agent': 'AlignCV-CareerAgent/1.0' },
    });
    if (!res.ok) return { text: '', subLinks: [] };
    const ctype = res.headers.get('content-type') || '';
    if (!ctype.includes('text/html') && !ctype.includes('text/plain')) return { text: '', subLinks: [] };
    const html = (await res.text()).slice(0, 180000);
    const mailtos = Array.from(html.matchAll(/mailto:([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/gi)).map((m) => m[1]);
    const tels = Array.from(html.matchAll(/tel:([+\d().\-\s]{8,20})/gi)).map((m) => `tel:${m[1]}`);
    const ldEmails = Array.from(html.matchAll(/"email"\s*:\s*"([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})"/gi)).map((m) => m[1]);
    const ldPhones = Array.from(html.matchAll(/"telephone"\s*:\s*"([+\d().\-\s]{8,22})"/gi)).map((m) => `tel:${m[1]}`);

    const subLinks = [];
    try {
      const origin = new URL(res.url || url).origin;
      const hrefs = Array.from(html.matchAll(/href=["']([^"']+)["']/gi)).map((m) => m[1]);
      for (const rawHref of hrefs) {
        if (!/(contact|career|job|about|team|reach-us|get-in-touch|support)/i.test(rawHref)) continue;
        if (/^(mailto:|tel:|javascript:|#)/i.test(rawHref)) continue;
        try {
          const abs = new URL(rawHref, origin).href;
          if (isSafePublicUrl(abs) && !subLinks.includes(abs)) subLinks.push(abs);
        } catch {
          /* ignore malformed href */
        }
        if (subLinks.length >= 4) break;
      }
    } catch {
      /* ignore URL parse */
    }

    return {
      text: `${mailtos.join(' ')} ${ldEmails.join(' ')} ${tels.join(' ')} ${ldPhones.join(' ')} ${stripHtml(html)}`,
      subLinks,
    };
  } catch {
    return { text: '', subLinks: [] };
  }
}

function scoreEmailPriority(email) {
  const lower = email.toLowerCase();
  if (/^(hr|careers|jobs|talent|recruit|recruitment|hiring)@/.test(lower)) return 0;
  if (/^(hello|contact|info|team)@/.test(lower)) return 1;
  return 2;
}

export async function enrichCompanyContacts({
  company = '',
  companyWebsite = '',
  jdText = '',
  jobUrl = '',
  existingEmail = '',
  existingPhone = '',
} = {}) {
  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
  if (existingEmail && existingPhone) {
    return {
      enriched: false,
      emails: [existingEmail],
      phones: [existingPhone],
      primaryEmail: existingEmail,
      primaryPhone: existingPhone,
      companyWebsite,
      checkedUrls: [],
      contactType: 'job_specific',
      verificationStatus: 'verified_mailto',
      contactSourceUrl: jobUrl || companyWebsite || '',
      contactDiscoveredAt: nowIso,
    };
  }

  const jdIntel = extractCompanyInfoFromJd(jdText, company, companyWebsite);
  let baseUrl = companyWebsite || jdIntel.website || '';
  if (baseUrl && !/^https?:\/\//i.test(baseUrl)) {
    baseUrl = `https://${baseUrl}`;
  }

  const candidateBases = [];
  if (isSafePublicUrl(jobUrl)) {
    candidateBases.push(jobUrl);
  }
  if (isSafePublicUrl(baseUrl)) {
    const origin = new URL(baseUrl).origin;
    candidateBases.push(baseUrl, `${origin}/careers`, `${origin}/contact`, `${origin}/contact-us`, `${origin}/about`);
  } else if (company) {
    const stripped = String(company)
      .toLowerCase()
      .replace(/\b(pvt|private|ltd|limited|inc|llc|llp|corp|corporation|technologies|technology|solutions|systems|international|global|india)\b/g, ' ')
      .trim();
    const fullSlug = String(company)
      .toLowerCase()
      .replace(/\b(pvt|private|ltd|limited|inc|llc|llp|corp)\b/g, '')
      .replace(/[^a-z0-9]/g, '');
    const coreSlug = stripped.replace(/[^a-z0-9]/g, '');
    const firstWord = stripped.split(/\s+/)[0]?.replace(/[^a-z0-9]/g, '') || '';
    for (const s of new Set([fullSlug, coreSlug, firstWord].filter((v) => v.length >= 3 && v.length <= 28))) {
      candidateBases.push(`https://${s}.com`, `https://${s}.com/contact`, `https://${s}.com/careers`);
    }
  }

  const uniqueUrls = Array.from(new Set(candidateBases)).filter(isSafePublicUrl).slice(0, 6);
  const emails = new Set(existingEmail ? [existingEmail.toLowerCase()] : jdIntel.emails);
  const phones = new Set(existingPhone ? [existingPhone] : jdIntel.phones);
  const checkedUrls = [];
  const emailSources = new Map();
  if (existingEmail) emailSources.set(existingEmail.toLowerCase(), jobUrl || '');
  jdIntel.emails.forEach((e) => {
    if (!emailSources.has(e)) emailSources.set(e, jobUrl || '');
  });

  if (uniqueUrls.length) {
    const initialResults = await Promise.all(uniqueUrls.map((u) => fetchPublicPageData(u)));
    const followUpLinks = [];
    initialResults.forEach((pageData, idx) => {
      if (!pageData?.text) return;
      const sourceUrl = uniqueUrls[idx];
      checkedUrls.push(sourceUrl);
      const parsed = extractCompanyInfoFromJd(pageData.text, company, sourceUrl);
      parsed.emails.forEach((e) => {
        emails.add(e);
        if (!emailSources.has(e)) emailSources.set(e, sourceUrl);
      });
      extractPhonesFromText(pageData.text).forEach((p) => phones.add(p));
      for (const link of pageData.subLinks || []) {
        if (!uniqueUrls.includes(link) && !followUpLinks.includes(link) && followUpLinks.length < 3) {
          followUpLinks.push(link);
        }
      }
    });

    if ((!emails.size || !phones.size) && followUpLinks.length) {
      const subResults = await Promise.all(followUpLinks.map((u) => fetchPublicPageData(u)));
      subResults.forEach((pageData, idx) => {
        if (!pageData?.text) return;
        const sourceUrl = followUpLinks[idx];
        checkedUrls.push(sourceUrl);
        const parsed = extractCompanyInfoFromJd(pageData.text, company, sourceUrl);
        parsed.emails.forEach((e) => {
          emails.add(e);
          if (!emailSources.has(e)) emailSources.set(e, sourceUrl);
        });
        extractPhonesFromText(pageData.text).forEach((p) => phones.add(p));
      });
    }
  }

  const sortedEmails = Array.from(emails).sort((a, b) => scoreEmailPriority(a) - scoreEmailPriority(b));
  const phoneList = Array.from(phones);
  const primaryEmail = existingEmail || sortedEmails[0] || '';
  const primaryPhone = existingPhone || phoneList[0] || '';
  const fromJd = Boolean(existingEmail || (primaryEmail && jdIntel.emails.includes(primaryEmail)));
  const contactSourceUrl = primaryEmail
    ? emailSources.get(primaryEmail.toLowerCase()) || jobUrl || checkedUrls[0] || ''
    : checkedUrls[0] || jobUrl || '';
  const contactType = !primaryEmail && !primaryPhone ? 'not_found' : fromJd ? 'job_specific' : 'general_company';
  const verificationStatus =
    !primaryEmail && !primaryPhone
      ? 'not_found'
      : fromJd
        ? 'verified_mailto'
        : checkedUrls.length
          ? 'public_website'
          : 'unverified';

  return {
    enriched: checkedUrls.length > 0,
    emails: sortedEmails.slice(0, 5),
    phones: phoneList.slice(0, 5),
    primaryEmail,
    primaryPhone,
    companyWebsite: baseUrl || '',
    checkedUrls,
    contactType,
    verificationStatus,
    contactSourceUrl,
    contactDiscoveredAt: primaryEmail || primaryPhone ? nowIso : null,
  };
}
