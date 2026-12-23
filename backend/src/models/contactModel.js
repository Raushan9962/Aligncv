import crypto from 'node:crypto';
import { getDb, utcNow } from '../config/database.js';

export function normalizeCompanyKey(company = '') {
  return String(company || '')
    .toLowerCase()
    .replace(/\b(pvt|private|ltd|limited|inc|llc|llp|corp|corporation|co)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function mapContactRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    company: row.company,
    companyNormalized: row.company_normalized,
    jobUrl: row.job_url,
    jobTitle: row.job_title,
    jobLocation: row.job_location,
    companyWebsite: row.company_website,
    careersUrl: row.careers_url,
    contactFormUrl: row.contact_form_url,
    email: row.email,
    phone: row.phone,
    contactPersonName: row.contact_person_name,
    contactDesignation: row.contact_designation,
    contactType: row.contact_type,
    discoveryStatus: row.discovery_status,
    relevanceScore: Number(row.relevance_score || 0),
    sourceUrl: row.source_url,
    verificationStatus: row.verification_status,
    sourceAvailable: Boolean(row.source_available),
    discoveredAt: row.discovered_at,
    lastCheckedAt: row.last_checked_at,
  };
}

export function upsertDiscoveredContact(userId, contact = {}) {
  const company = String(contact.company || '').trim();
  const companyNormalized = normalizeCompanyKey(company);
  const email = String(contact.email || '').trim().toLowerCase();
  const jobUrl = String(contact.jobUrl || '').trim();
  const now = utcNow();

  const existing = email
    ? getDb()
        .prepare('SELECT * FROM discovered_contacts WHERE user_id = ? AND company_normalized = ? AND lower(email) = ? LIMIT 1')
        .get(userId, companyNormalized, email)
    : jobUrl
      ? getDb()
          .prepare('SELECT * FROM discovered_contacts WHERE user_id = ? AND company_normalized = ? AND job_url = ? LIMIT 1')
          .get(userId, companyNormalized, jobUrl)
      : null;

  const id = existing?.id || crypto.randomUUID();
  const discoveredAt = existing?.discovered_at || now;

  getDb()
    .prepare(
      `INSERT INTO discovered_contacts(
        id, user_id, company, company_normalized, job_url, job_title, job_location,
        company_website, careers_url, contact_form_url, email, phone,
        contact_person_name, contact_designation, contact_type, discovery_status,
        relevance_score, source_url, verification_status, source_available, discovered_at, last_checked_at
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        company = excluded.company,
        job_url = COALESCE(NULLIF(excluded.job_url, ''), discovered_contacts.job_url),
        job_title = COALESCE(NULLIF(excluded.job_title, ''), discovered_contacts.job_title),
        job_location = COALESCE(NULLIF(excluded.job_location, ''), discovered_contacts.job_location),
        company_website = COALESCE(NULLIF(excluded.company_website, ''), discovered_contacts.company_website),
        careers_url = COALESCE(NULLIF(excluded.careers_url, ''), discovered_contacts.careers_url),
        contact_form_url = COALESCE(NULLIF(excluded.contact_form_url, ''), discovered_contacts.contact_form_url),
        email = COALESCE(NULLIF(excluded.email, ''), discovered_contacts.email),
        phone = COALESCE(NULLIF(excluded.phone, ''), discovered_contacts.phone),
        contact_person_name = COALESCE(NULLIF(excluded.contact_person_name, ''), discovered_contacts.contact_person_name),
        contact_designation = COALESCE(NULLIF(excluded.contact_designation, ''), discovered_contacts.contact_designation),
        contact_type = excluded.contact_type,
        discovery_status = excluded.discovery_status,
        relevance_score = excluded.relevance_score,
        source_url = COALESCE(NULLIF(excluded.source_url, ''), discovered_contacts.source_url),
        verification_status = excluded.verification_status,
        source_available = excluded.source_available,
        last_checked_at = excluded.last_checked_at`,
    )
    .run(
      id,
      userId,
      company,
      companyNormalized,
      jobUrl,
      String(contact.jobTitle || ''),
      String(contact.jobLocation || ''),
      String(contact.companyWebsite || ''),
      String(contact.careersUrl || ''),
      String(contact.contactFormUrl || ''),
      email,
      String(contact.phone || ''),
      String(contact.contactPersonName || ''),
      String(contact.contactDesignation || ''),
      String(contact.contactType || 'general_company_contact'),
      String(contact.discoveryStatus || 'no_public_contact_found'),
      Number(contact.relevanceScore || 0),
      String(contact.sourceUrl || ''),
      String(contact.verificationStatus || 'not_found'),
      contact.sourceAvailable === false ? 0 : 1,
      discoveredAt,
      now,
    );

  return mapContactRow(getDb().prepare('SELECT * FROM discovered_contacts WHERE id = ?').get(id));
}

export function findCachedCompanyContacts(userId, { company = '', jobLocation = '', maxAgeDays = 7 } = {}) {
  const norm = normalizeCompanyKey(company);
  if (!norm || norm.length < 2) return [];
  const cutoffIso = new Date(Date.now() - maxAgeDays * 24 * 60 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00');
  const rows = getDb()
    .prepare(
      `SELECT * FROM discovered_contacts
       WHERE user_id = ? AND company_normalized = ? AND source_available = 1 AND last_checked_at >= ?
       ORDER BY relevance_score DESC, last_checked_at DESC
       LIMIT 10`,
    )
    .all(userId, norm, cutoffIso)
    .map(mapContactRow);

  const locToken = String(jobLocation || '').trim().toLowerCase().split(',')[0]?.trim();
  if (!locToken || locToken.length < 3) return rows;
  return rows.sort((a, b) => {
    const aLoc = a.jobLocation.toLowerCase().includes(locToken) ? 1 : 0;
    const bLoc = b.jobLocation.toLowerCase().includes(locToken) ? 1 : 0;
    return bLoc - aLoc || b.relevanceScore - a.relevanceScore;
  });
}

export function markCachedContactAvailability(id, userId, available = false) {
  getDb()
    .prepare('UPDATE discovered_contacts SET source_available = ?, last_checked_at = ? WHERE id = ? AND user_id = ?')
    .run(available ? 1 : 0, utcNow(), id, userId);
}

export function listContactsByUserId(userId) {
  return getDb()
    .prepare('SELECT * FROM discovered_contacts WHERE user_id = ? ORDER BY last_checked_at DESC LIMIT 200')
    .all(userId)
    .map(mapContactRow);
}
