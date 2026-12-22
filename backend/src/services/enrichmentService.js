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

async function fetchPublicPageText(url) {
  if (!isSafePublicUrl(url)) return '';
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(3000),
      headers: { 'User-Agent': 'AlignCV-CareerAgent/1.0' },
    });
    if (!res.ok) return '';
    const ctype = res.headers.get('content-type') || '';
    if (!ctype.includes('text/html') && !ctype.includes('text/plain')) return '';
    const html = (await res.text()).slice(0, 150000);
    const mailtos = Array.from(html.matchAll(/mailto:([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/gi)).map((m) => m[1]);
    const tels = Array.from(html.matchAll(/tel:([+\d().\-\s]{8,20})/gi)).map((m) => m[1]);
    return `${mailtos.join(' ')} ${tels.join(' ')} ${stripHtml(html)}`;
  } catch {
    return '';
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
  existingEmail = '',
  existingPhone = '',
} = {}) {
  if (existingEmail && existingPhone) {
    return {
      enriched: false,
      emails: [existingEmail],
      phones: [existingPhone],
      primaryEmail: existingEmail,
      primaryPhone: existingPhone,
      companyWebsite,
      checkedUrls: [],
    };
  }

  const jdIntel = extractCompanyInfoFromJd(jdText, company, companyWebsite);
  let baseUrl = companyWebsite || jdIntel.website || '';
  if (baseUrl && !/^https?:\/\//i.test(baseUrl)) {
    baseUrl = `https://${baseUrl}`;
  }

  const candidateBases = [];
  if (isSafePublicUrl(baseUrl)) {
    const origin = new URL(baseUrl).origin;
    candidateBases.push(baseUrl, `${origin}/careers`, `${origin}/contact`);
  } else if (company) {
    const slug = String(company)
      .toLowerCase()
      .replace(/\b(pvt|private|ltd|limited|inc|llc|llp|corp|technologies|solutions|india)\b/g, '')
      .replace(/[^a-z0-9]/g, '');
    if (slug.length >= 3 && slug.length <= 28) {
      candidateBases.push(`https://${slug}.com`, `https://${slug}.com/contact`);
    }
  }

  const uniqueUrls = Array.from(new Set(candidateBases)).filter(isSafePublicUrl).slice(0, 3);
  const emails = new Set(existingEmail ? [existingEmail.toLowerCase()] : jdIntel.emails);
  const phones = new Set(existingPhone ? [existingPhone] : jdIntel.phones);
  const checkedUrls = [];

  if (uniqueUrls.length) {
    const results = await Promise.all(uniqueUrls.map((u) => fetchPublicPageText(u)));
    results.forEach((text, idx) => {
      if (!text) return;
      checkedUrls.push(uniqueUrls[idx]);
      const parsed = extractCompanyInfoFromJd(text, company, uniqueUrls[idx]);
      parsed.emails.forEach((e) => emails.add(e));
      extractPhonesFromText(text).forEach((p) => phones.add(p));
    });
  }

  const sortedEmails = Array.from(emails).sort((a, b) => scoreEmailPriority(a) - scoreEmailPriority(b));
  const phoneList = Array.from(phones);

  return {
    enriched: checkedUrls.length > 0,
    emails: sortedEmails.slice(0, 5),
    phones: phoneList.slice(0, 5),
    primaryEmail: existingEmail || sortedEmails[0] || '',
    primaryPhone: existingPhone || phoneList[0] || '',
    companyWebsite: baseUrl || '',
    checkedUrls,
  };
}
