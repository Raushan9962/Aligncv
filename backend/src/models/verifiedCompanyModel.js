import crypto from 'node:crypto';
import { getDb, utcNow } from '../config/database.js';

export function normalizeCompanyDomain(urlOrDomain = '') {
  const raw = String(urlOrDomain || '').trim();
  if (!raw) return '';
  try {
    const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    return new URL(withProto).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return raw.toLowerCase().replace(/^www\./i, '').split('/')[0];
  }
}

export function normalizeCompanyName(name = '') {
  return String(name || '')
    .toLowerCase()
    .replace(/\b(pvt|private|ltd|limited|inc|incorporated|llc|llp|corp|corporation|technologies|technology|software|solutions|labs|systems|india)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function mapCompanyRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    normalizedName: row.normalized_name,
    domain: row.domain,
    officialWebsite: row.official_website,
    careerPageUrl: row.career_page_url,
    atsProvider: row.ats_provider,
    atsBoardUrl: row.ats_board_url,
    industry: row.industry,
    companySize: row.company_size,
    companyStage: row.company_stage,
    headquarters: row.headquarters,
    locations: JSON.parse(row.locations_json || '[]'),
    verificationStatus: row.verification_status,
    verificationEvidence: row.verification_evidence,
    verifiedBy: row.verified_by,
    isBlocked: Boolean(row.is_blocked),
    lastVerifiedAt: row.last_verified_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getCompanyByDomain(domainOrUrl) {
  const domain = normalizeCompanyDomain(domainOrUrl);
  if (!domain) return null;
  const row = getDb().prepare('SELECT * FROM verified_companies WHERE domain = ? LIMIT 1').get(domain);
  return mapCompanyRow(row);
}

export function getCompanyById(id) {
  const row = getDb().prepare('SELECT * FROM verified_companies WHERE id = ? LIMIT 1').get(id);
  return mapCompanyRow(row);
}

export function upsertVerifiedCompany(payload = {}) {
  const domain = normalizeCompanyDomain(payload.domain || payload.officialWebsite || payload.careerPageUrl);
  if (!domain) return null;
  const existing = getCompanyByDomain(domain);
  const id = existing?.id || payload.id || crypto.randomUUID();
  const now = utcNow();
  const name = String(payload.name || existing?.name || domain).trim().slice(0, 160);
  const normalizedName = normalizeCompanyName(name) || domain.split('.')[0];
  const officialWebsite = String(payload.officialWebsite || existing?.officialWebsite || `https://${domain}`).trim().slice(0, 500);
  const careerPageUrl = String(payload.careerPageUrl || existing?.careerPageUrl || '').trim().slice(0, 500);
  const atsProvider = String(payload.atsProvider ?? existing?.atsProvider ?? '').trim().slice(0, 80);
  const atsBoardUrl = String(payload.atsBoardUrl ?? existing?.atsBoardUrl ?? '').trim().slice(0, 500);
  const industry = String(payload.industry ?? existing?.industry ?? '').trim().slice(0, 120);
  const companySize = String(payload.companySize ?? existing?.companySize ?? '').trim().slice(0, 60);
  const companyStage = String(payload.companyStage ?? existing?.companyStage ?? '').trim().slice(0, 60);
  const headquarters = String(payload.headquarters ?? existing?.headquarters ?? '').trim().slice(0, 160);
  const locations = Array.isArray(payload.locations)
    ? Array.from(new Set(payload.locations.map((x) => String(x || '').trim()).filter(Boolean)))
    : existing?.locations || [];
  const verificationStatus = String(payload.verificationStatus || existing?.verificationStatus || 'pending').slice(0, 40);
  const verificationEvidence = String(payload.verificationEvidence ?? existing?.verificationEvidence ?? '').slice(0, 1000);
  const verifiedBy = String(payload.verifiedBy || existing?.verifiedBy || 'agent').slice(0, 80);
  const isBlocked = payload.isBlocked !== undefined ? (payload.isBlocked ? 1 : 0) : existing?.isBlocked ? 1 : 0;
  const lastVerifiedAt = payload.lastVerifiedAt !== undefined ? payload.lastVerifiedAt : (verificationStatus === 'verified' ? now : existing?.lastVerifiedAt || null);

  getDb()
    .prepare(
      `INSERT INTO verified_companies(
        id, name, normalized_name, domain, official_website, career_page_url, ats_provider, ats_board_url,
        industry, company_size, company_stage, headquarters, locations_json,
        verification_status, verification_evidence, verified_by, is_blocked, last_verified_at, created_at, updated_at
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(domain) DO UPDATE SET
        name = excluded.name,
        normalized_name = excluded.normalized_name,
        official_website = excluded.official_website,
        career_page_url = CASE WHEN excluded.career_page_url != '' THEN excluded.career_page_url ELSE verified_companies.career_page_url END,
        ats_provider = excluded.ats_provider,
        ats_board_url = excluded.ats_board_url,
        industry = excluded.industry,
        company_size = excluded.company_size,
        company_stage = excluded.company_stage,
        headquarters = excluded.headquarters,
        locations_json = excluded.locations_json,
        verification_status = excluded.verification_status,
        verification_evidence = excluded.verification_evidence,
        verified_by = excluded.verified_by,
        is_blocked = excluded.is_blocked,
        last_verified_at = excluded.last_verified_at,
        updated_at = excluded.updated_at`,
    )
    .run(
      id,
      name,
      normalizedName,
      domain,
      officialWebsite,
      careerPageUrl,
      atsProvider,
      atsBoardUrl,
      industry,
      companySize,
      companyStage,
      headquarters,
      JSON.stringify(locations),
      verificationStatus,
      verificationEvidence,
      verifiedBy,
      isBlocked,
      lastVerifiedAt,
      existing?.createdAt || now,
      now,
    );

  return getCompanyByDomain(domain);
}

export function recordVerificationCheck({
  companyId,
  checkType = 'career_page',
  status = 'verified',
  evidence = '',
  checkedUrl = '',
  httpStatus = 0,
  checkedBy = 'agent',
}) {
  if (!companyId) return null;
  const id = crypto.randomUUID();
  const checkedAt = utcNow();
  getDb()
    .prepare(
      `INSERT INTO verification_history(
        id, company_id, check_type, status, evidence, checked_url, http_status, checked_by, checked_at
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      companyId,
      String(checkType).slice(0, 40),
      String(status).slice(0, 40),
      String(evidence || '').slice(0, 1000),
      String(checkedUrl || '').slice(0, 500),
      Number(httpStatus || 0),
      String(checkedBy || 'agent').slice(0, 80),
      checkedAt,
    );
  return { id, companyId, checkType, status, evidence, checkedUrl, httpStatus, checkedBy, checkedAt };
}

export function listVerificationHistoryForCompany(companyId, limit = 30) {
  return getDb()
    .prepare('SELECT * FROM verification_history WHERE company_id = ? ORDER BY checked_at DESC LIMIT ?')
    .all(companyId, Math.max(1, Math.min(100, Number(limit) || 30)))
    .map((r) => ({
      id: r.id,
      companyId: r.company_id,
      checkType: r.check_type,
      status: r.status,
      evidence: r.evidence,
      checkedUrl: r.checked_url,
      httpStatus: r.http_status,
      checkedBy: r.checked_by,
      checkedAt: r.checked_at,
    }));
}

export function listVerifiedCompanies({ status = 'verified', location = '', query = '', limit = 40, offset = 0, includeBlocked = false } = {}) {
  const where = [];
  const params = [];
  if (!includeBlocked) where.push('is_blocked = 0');
  if (status && status !== 'all') {
    where.push('verification_status = ?');
    params.push(status);
  }
  if (query) {
    const q = `%${String(query).trim().toLowerCase()}%`;
    where.push('(LOWER(name) LIKE ? OR LOWER(domain) LIKE ? OR LOWER(industry) LIKE ?)');
    params.push(q, q, q);
  }
  if (location && location.toLowerCase() !== 'remote') {
    const l = `%${String(location).trim().toLowerCase()}%`;
    where.push('(LOWER(headquarters) LIKE ? OR LOWER(locations_json) LIKE ?)');
    params.push(l, l);
  }
  const sqlWhere = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = getDb().prepare(`SELECT COUNT(*) AS cnt FROM verified_companies ${sqlWhere}`).get(...params);
  const rows = getDb()
    .prepare(`SELECT * FROM verified_companies ${sqlWhere} ORDER BY updated_at DESC LIMIT ? OFFSET ?`)
    .all(...params, Math.max(1, Math.min(200, Number(limit) || 40)), Math.max(0, Number(offset) || 0));
  return {
    total: Number(totalRow?.cnt || 0),
    companies: rows.map(mapCompanyRow),
  };
}

export function deleteVerifiedCompany(companyId) {
  const db = getDb();
  db.prepare('DELETE FROM verification_history WHERE company_id = ?').run(companyId);
  const info = db.prepare('DELETE FROM verified_companies WHERE id = ?').run(companyId);
  return info.changes > 0;
}
