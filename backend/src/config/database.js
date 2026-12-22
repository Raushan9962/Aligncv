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
      email_sent INTEGER NOT NULL DEFAULT 0,
      match_score INTEGER NOT NULL DEFAULT 0,
      ats_score INTEGER NOT NULL DEFAULT 0,
      trace_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS outreach_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      resume_id TEXT,
      job_url TEXT NOT NULL DEFAULT '',
      platform TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL DEFAULT '',
      company TEXT NOT NULL DEFAULT '',
      recruiter_name TEXT NOT NULL DEFAULT '',
      recipient_email TEXT NOT NULL DEFAULT '',
      recipient_phone TEXT NOT NULL DEFAULT '',
      company_website TEXT NOT NULL DEFAULT '',
      match_score INTEGER NOT NULL DEFAULT 0,
      ats_score INTEGER NOT NULL DEFAULT 0,
      email_subject TEXT NOT NULL DEFAULT '',
      email_body TEXT NOT NULL DEFAULT '',
      whatsapp_message TEXT NOT NULL DEFAULT '',
      sms_message TEXT NOT NULL DEFAULT '',
      follow_up_subject TEXT NOT NULL DEFAULT '',
      follow_up_body TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending_review',
      last_error TEXT NOT NULL DEFAULT '',
      sent_at TEXT,
      follow_up_at TEXT,
      responded_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  const cols = db.prepare('PRAGMA table_info(resumes)').all();
  if (!cols.some((col) => col.name === 'user_id')) {
    db.exec('ALTER TABLE resumes ADD COLUMN user_id TEXT');
  }
  const agentCols = db.prepare('PRAGMA table_info(agent_settings)').all();
  if (!agentCols.some((col) => col.name === 'groq_api_key')) {
    db.exec("ALTER TABLE agent_settings ADD COLUMN groq_api_key TEXT NOT NULL DEFAULT ''");
  }
  dbInstance = db;
  dbInstancePath = targetPath;
  return db;
}
