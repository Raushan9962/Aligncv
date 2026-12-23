import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const BACKEND_DIR = path.resolve(__dirname, '..', '..');

let dbInstance = null;
let dbInstancePath = null;

export function utcNow() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
}

export function resolveDbPath() {
  const configured = process.env.ALIGNCV_DB_PATH;
  if (!configured) {
    return path.join(BACKEND_DIR, 'data', 'aligncv.sqlite3');
  }
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(BACKEND_DIR, configured);
}

function ensureColumns(db, table, definitions) {
  const existing = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));
  for (const [colName, colDef] of definitions) {
    if (!existing.has(colName)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${colName} ${colDef}`);
    }
  }
}

export function getDb() {
  const targetPath = resolveDbPath();
  if (dbInstance && dbInstancePath === targetPath) {
    return dbInstance;
  }
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      /* ignore close errors */
    }
  }
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const db = new DatabaseSync(targetPath);
  db.exec('PRAGMA busy_timeout = 10000');
  db.exec('PRAGMA journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_state (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      email_verified INTEGER NOT NULL DEFAULT 0,
      verification_token TEXT NOT NULL DEFAULT '',
      reset_token TEXT NOT NULL DEFAULT '',
      reset_expires_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS profiles (
      user_id TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      profile_is_demo INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS resumes (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      value_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS agent_settings (
      user_id TEXT PRIMARY KEY,
      provider TEXT NOT NULL DEFAULT 'auto',
      gemini_api_key TEXT NOT NULL DEFAULT '',
      openai_api_key TEXT NOT NULL DEFAULT '',
      groq_api_key TEXT NOT NULL DEFAULT '',
      model TEXT NOT NULL DEFAULT '',
      auto_pilot INTEGER NOT NULL DEFAULT 1,
      min_match_score INTEGER NOT NULL DEFAULT 1,
      only_matched_skills INTEGER NOT NULL DEFAULT 1,
      smtp_host TEXT NOT NULL DEFAULT 'smtp.gmail.com',
      smtp_port INTEGER NOT NULL DEFAULT 587,
      smtp_user TEXT NOT NULL DEFAULT '',
      smtp_pass TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS agent_runs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      resume_id TEXT,
      job_url TEXT NOT NULL DEFAULT '',
      recipient_email TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL DEFAULT '',
      company TEXT NOT NULL DEFAULT '',
      platform TEXT NOT NULL DEFAULT '',
      provider_used TEXT NOT NULL DEFAULT 'local-rules',
      status TEXT NOT NULL DEFAULT 'completed',
      cancelled INTEGER NOT NULL DEFAULT 0,
      email_sent INTEGER NOT NULL DEFAULT 0,
      match_score INTEGER NOT NULL DEFAULT 0,
      ats_score INTEGER NOT NULL DEFAULT 0,
      trace_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS user_sources (
      user_id TEXT PRIMARY KEY,
      sources_json TEXT NOT NULL,
      greenhouse_boards_json TEXT NOT NULL DEFAULT '[]',
      lever_sites_json TEXT NOT NULL DEFAULT '[]',
      ashby_boards_json TEXT NOT NULL DEFAULT '[]',
      match_weights_json TEXT NOT NULL DEFAULT '{"skills":70,"role":20,"location":10}',
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      source TEXT NOT NULL,
      external_id TEXT NOT NULL DEFAULT '',
      job_url TEXT NOT NULL,
      application_url TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      company TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      salary TEXT NOT NULL DEFAULT '',
      employment_type TEXT NOT NULL DEFAULT '',
      experience_req TEXT NOT NULL DEFAULT '',
      jd_text TEXT NOT NULL,
      skills_json TEXT NOT NULL DEFAULT '[]',
      match_score INTEGER NOT NULL DEFAULT 0,
      match_explanation TEXT NOT NULL DEFAULT '',
      unknown_fields_json TEXT NOT NULL DEFAULT '[]',
      published_at TEXT,
      discovered_at TEXT NOT NULL,
      is_expired INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'discovered',
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS outreach_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      resume_id TEXT,
      job_url TEXT NOT NULL DEFAULT '',
      platform TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL DEFAULT '',
      company TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      jd_text TEXT NOT NULL DEFAULT '',
      recruiter_name TEXT NOT NULL DEFAULT '',
      recruiter_designation TEXT NOT NULL DEFAULT '',
      application_method TEXT NOT NULL DEFAULT '',
      recipient_email TEXT NOT NULL DEFAULT '',
      recipient_phone TEXT NOT NULL DEFAULT '',
      company_website TEXT NOT NULL DEFAULT '',
      careers_url TEXT NOT NULL DEFAULT '',
      contact_form_url TEXT NOT NULL DEFAULT '',
      contact_type TEXT NOT NULL DEFAULT 'manual',
      discovery_status TEXT NOT NULL DEFAULT 'no_public_contact_found',
      relevance_score INTEGER NOT NULL DEFAULT 0,
      contact_source_url TEXT NOT NULL DEFAULT '',
      contact_discovered_at TEXT,
      verification_status TEXT NOT NULL DEFAULT 'unverified',
      match_score INTEGER NOT NULL DEFAULT 0,
      ats_score INTEGER NOT NULL DEFAULT 0,
      email_subject TEXT NOT NULL DEFAULT '',
      email_body TEXT NOT NULL DEFAULT '',
      whatsapp_message TEXT NOT NULL DEFAULT '',
      sms_message TEXT NOT NULL DEFAULT '',
      follow_up_subject TEXT NOT NULL DEFAULT '',
      follow_up_body TEXT NOT NULL DEFAULT '',
      approved INTEGER NOT NULL DEFAULT 0,
      attachment_format TEXT NOT NULL DEFAULT 'docx',
      custom_resume_id TEXT NOT NULL DEFAULT '',
      whatsapp_consent INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending_review',
      last_error TEXT NOT NULL DEFAULT '',
      sent_at TEXT,
      follow_up_at TEXT,
      responded_at TEXT,
      interview_at TEXT,
      interview_notes TEXT NOT NULL DEFAULT '',
      reply_snippet TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS send_batches (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'running',
      total_count INTEGER NOT NULL DEFAULT 0,
      sent_count INTEGER NOT NULL DEFAULT 0,
      failed_count INTEGER NOT NULL DEFAULT 0,
      uncertain_count INTEGER NOT NULL DEFAULT 0,
      skipped_count INTEGER NOT NULL DEFAULT 0,
      cancelled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS send_attempts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      outreach_id TEXT NOT NULL,
      batch_id TEXT NOT NULL DEFAULT '',
      idempotency_key TEXT NOT NULL UNIQUE,
      recipient_email TEXT NOT NULL,
      attachment_format TEXT NOT NULL DEFAULT 'docx',
      status TEXT NOT NULL,
      provider_message_id TEXT NOT NULL DEFAULT '',
      error_detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS custom_resumes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      label TEXT NOT NULL,
      file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      format TEXT NOT NULL,
      content_blob BLOB NOT NULL,
      extracted_text TEXT NOT NULL DEFAULT '',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS discovered_contacts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      company TEXT NOT NULL,
      company_normalized TEXT NOT NULL,
      job_url TEXT NOT NULL DEFAULT '',
      job_title TEXT NOT NULL DEFAULT '',
      job_location TEXT NOT NULL DEFAULT '',
      company_website TEXT NOT NULL DEFAULT '',
      careers_url TEXT NOT NULL DEFAULT '',
      contact_form_url TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      contact_person_name TEXT NOT NULL DEFAULT '',
      contact_designation TEXT NOT NULL DEFAULT '',
      contact_type TEXT NOT NULL DEFAULT 'general_company_contact',
      discovery_status TEXT NOT NULL DEFAULT 'no_public_contact_found',
      relevance_score INTEGER NOT NULL DEFAULT 0,
      source_url TEXT NOT NULL DEFAULT '',
      verification_status TEXT NOT NULL DEFAULT 'not_found',
      source_available INTEGER NOT NULL DEFAULT 1,
      discovered_at TEXT NOT NULL,
      last_checked_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_events (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      entity_type TEXT NOT NULL DEFAULT '',
      entity_id TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL,
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'discovery',
      title TEXT NOT NULL,
      message TEXT NOT NULL DEFAULT '',
      link_url TEXT NOT NULL DEFAULT '',
      meta_json TEXT NOT NULL DEFAULT '{}',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS discovery_schedules (
      user_id TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 0,
      interval_minutes INTEGER NOT NULL DEFAULT 60,
      min_match_score INTEGER NOT NULL DEFAULT 40,
      preferred_query TEXT NOT NULL DEFAULT '',
      work_mode TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      last_run_at TEXT,
      next_run_at TEXT,
      last_status TEXT NOT NULL DEFAULT 'idle',
      last_found_count INTEGER NOT NULL DEFAULT 0,
      daily_runs_count INTEGER NOT NULL DEFAULT 0,
      daily_runs_date TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS discovery_jobs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      query TEXT NOT NULL DEFAULT '',
      total_sources INTEGER NOT NULL DEFAULT 0,
      processed_sources INTEGER NOT NULL DEFAULT 0,
      found_count INTEGER NOT NULL DEFAULT 0,
      queued_count INTEGER NOT NULL DEFAULT 0,
      skipped_count INTEGER NOT NULL DEFAULT 0,
      errors_json TEXT NOT NULL DEFAULT '[]',
      result_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS search_cache (
      cache_key TEXT PRIMARY KEY,
      query TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'web',
      payload_json TEXT NOT NULL DEFAULT '[]',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  ensureColumns(db, 'users', [
    ['email_verified', 'INTEGER NOT NULL DEFAULT 0'],
    ['verification_token', "TEXT NOT NULL DEFAULT ''"],
    ['reset_token', "TEXT NOT NULL DEFAULT ''"],
    ['reset_expires_at', 'TEXT'],
  ]);
  ensureColumns(db, 'resumes', [['user_id', 'TEXT']]);
  ensureColumns(db, 'agent_settings', [['groq_api_key', "TEXT NOT NULL DEFAULT ''"]]);
  ensureColumns(db, 'agent_runs', [['cancelled', 'INTEGER NOT NULL DEFAULT 0']]);
  ensureColumns(db, 'jobs', [
    ['company_website', "TEXT NOT NULL DEFAULT ''"],
    ['industry', "TEXT NOT NULL DEFAULT ''"],
    ['careers_url', "TEXT NOT NULL DEFAULT ''"],
    ['work_mode', "TEXT NOT NULL DEFAULT ''"],
    ['cover_letter', "TEXT NOT NULL DEFAULT ''"],
    ['saved', 'INTEGER NOT NULL DEFAULT 0'],
    ['applied_at', 'TEXT'],
    ['recipient_email', "TEXT NOT NULL DEFAULT ''"],
    ['recipient_phone', "TEXT NOT NULL DEFAULT ''"],
    ['recruiter_name', "TEXT NOT NULL DEFAULT ''"],
    ['contact_type', "TEXT NOT NULL DEFAULT 'none'"],
    ['contact_source_url', "TEXT NOT NULL DEFAULT ''"],
    ['discovery_status', "TEXT NOT NULL DEFAULT 'no_public_contact_found'"],
    ['relevance_score', 'INTEGER NOT NULL DEFAULT 0'],
    ['missing_skills_json', "TEXT NOT NULL DEFAULT '[]'"],
    ['contact_form_url', "TEXT NOT NULL DEFAULT ''"],
    ['outreach_id', "TEXT NOT NULL DEFAULT ''"],
    ['resume_id', "TEXT NOT NULL DEFAULT ''"],
  ]);
  ensureColumns(db, 'outreach_items', [
    ['location', "TEXT NOT NULL DEFAULT ''"],
    ['jd_text', "TEXT NOT NULL DEFAULT ''"],
    ['recruiter_designation', "TEXT NOT NULL DEFAULT ''"],
    ['application_method', "TEXT NOT NULL DEFAULT ''"],
    ['company_website', "TEXT NOT NULL DEFAULT ''"],
    ['careers_url', "TEXT NOT NULL DEFAULT ''"],
    ['contact_form_url', "TEXT NOT NULL DEFAULT ''"],
    ['contact_type', "TEXT NOT NULL DEFAULT 'manual'"],
    ['discovery_status', "TEXT NOT NULL DEFAULT 'no_public_contact_found'"],
    ['relevance_score', 'INTEGER NOT NULL DEFAULT 0'],
    ['contact_source_url', "TEXT NOT NULL DEFAULT ''"],
    ['contact_discovered_at', 'TEXT'],
    ['verification_status', "TEXT NOT NULL DEFAULT 'unverified'"],
    ['follow_up_subject', "TEXT NOT NULL DEFAULT ''"],
    ['follow_up_body', "TEXT NOT NULL DEFAULT ''"],
    ['approved', 'INTEGER NOT NULL DEFAULT 0'],
    ['attachment_format', "TEXT NOT NULL DEFAULT 'docx'"],
    ['custom_resume_id', "TEXT NOT NULL DEFAULT ''"],
    ['whatsapp_consent', 'INTEGER NOT NULL DEFAULT 0'],
    ['responded_at', 'TEXT'],
    ['interview_at', 'TEXT'],
    ['interview_notes', "TEXT NOT NULL DEFAULT ''"],
    ['reply_snippet', "TEXT NOT NULL DEFAULT ''"],
  ]);
  dbInstance = db;
  dbInstancePath = targetPath;
  return db;
}
