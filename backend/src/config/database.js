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
    CREATE TABLE IF NOT EXISTS roles (
      name TEXT PRIMARY KEY,
      description TEXT NOT NULL DEFAULT '',
      permissions_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS admins (
      user_id TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      granted_by TEXT NOT NULL DEFAULT 'system',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS user_activities (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      session_id TEXT NOT NULL DEFAULT '',
      event_type TEXT NOT NULL,
      feature TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'success',
      duration_ms INTEGER NOT NULL DEFAULT 0,
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ai_usage_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT '',
      provider TEXT NOT NULL,
      model TEXT NOT NULL DEFAULT '',
      operation TEXT NOT NULL DEFAULT 'tailoring',
      status TEXT NOT NULL DEFAULT 'success',
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      completion_tokens INTEGER NOT NULL DEFAULT 0,
      total_tokens INTEGER NOT NULL DEFAULT 0,
      estimated_cost_usd REAL NOT NULL DEFAULT 0,
      latency_ms INTEGER NOT NULL DEFAULT 0,
      error_message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS api_usage_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT '',
      method TEXT NOT NULL,
      path TEXT NOT NULL,
      status_code INTEGER NOT NULL DEFAULT 200,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      client_type TEXT NOT NULL DEFAULT 'web',
      is_error INTEGER NOT NULL DEFAULT 0,
      error_message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS provider_configs (
      provider TEXT PRIMARY KEY,
      priority INTEGER NOT NULL DEFAULT 1,
      model_name TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 1,
      fallback_provider TEXT NOT NULL DEFAULT '',
      daily_limit INTEGER NOT NULL DEFAULT 0,
      monthly_budget_usd REAL NOT NULL DEFAULT 0,
      cost_per_1m_tokens_usd REAL NOT NULL DEFAULT 0,
      cost_per_request_usd REAL NOT NULL DEFAULT 0,
      updated_by TEXT NOT NULL DEFAULT 'system',
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS subscription_plans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      price_monthly_usd REAL NOT NULL DEFAULT 0,
      daily_job_limit INTEGER NOT NULL DEFAULT 50,
      monthly_resume_limit INTEGER NOT NULL DEFAULT 100,
      monthly_ai_limit INTEGER NOT NULL DEFAULT 200,
      monthly_email_limit INTEGER NOT NULL DEFAULT 150,
      monthly_app_limit INTEGER NOT NULL DEFAULT 150,
      trial_days INTEGER NOT NULL DEFAULT 0,
      features_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS user_subscriptions (
      user_id TEXT PRIMARY KEY,
      plan_id TEXT NOT NULL DEFAULT 'free',
      status TEXT NOT NULL DEFAULT 'active',
      trial_ends_at TEXT,
      expires_at TEXT,
      custom_daily_job_limit INTEGER,
      custom_monthly_resume_limit INTEGER,
      custom_monthly_ai_limit INTEGER,
      custom_monthly_email_limit INTEGER,
      custom_monthly_app_limit INTEGER,
      bonus_credits INTEGER NOT NULL DEFAULT 0,
      used_credits INTEGER NOT NULL DEFAULT 0,
      amount_paid_usd REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      admin_user_id TEXT NOT NULL,
      admin_email TEXT NOT NULL DEFAULT '',
      admin_role TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      target_type TEXT NOT NULL DEFAULT '',
      target_id TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS system_events (
      id TEXT PRIMARY KEY,
      severity TEXT NOT NULL DEFAULT 'info',
      component TEXT NOT NULL DEFAULT 'api',
      event_type TEXT NOT NULL,
      message TEXT NOT NULL,
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS notification_templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'announcement',
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      updated_by TEXT NOT NULL DEFAULT 'system',
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL DEFAULT '{}',
      updated_by TEXT NOT NULL DEFAULT 'system',
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS extension_telemetry (
      user_id TEXT PRIMARY KEY,
      extension_version TEXT NOT NULL DEFAULT '',
      connected INTEGER NOT NULL DEFAULT 0,
      last_sync_at TEXT,
      captures_count INTEGER NOT NULL DEFAULT 0,
      match_requests INTEGER NOT NULL DEFAULT 0,
      resume_requests INTEGER NOT NULL DEFAULT 0,
      error_count INTEGER NOT NULL DEFAULT 0,
      last_error TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS user_email_integrations (
      user_id TEXT PRIMARY KEY,
      provider TEXT NOT NULL DEFAULT 'google_gmail',
      google_email TEXT NOT NULL DEFAULT '',
      access_token_enc TEXT NOT NULL DEFAULT '',
      refresh_token_enc TEXT NOT NULL DEFAULT '',
      token_expires_at TEXT,
      scopes TEXT NOT NULL DEFAULT '',
      connected_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS user_profiles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      profile_name TEXT NOT NULL DEFAULT 'Primary Profile',
      preferred_country TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 0,
      value_json TEXT NOT NULL,
      profile_is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS job_preferences (
      user_id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL DEFAULT '',
      designations_json TEXT NOT NULL DEFAULT '[]',
      locations_json TEXT NOT NULL DEFAULT '[]',
      preferred_country TEXT NOT NULL DEFAULT '',
      experience_range TEXT NOT NULL DEFAULT '',
      min_experience_years REAL,
      max_experience_years REAL,
      job_types_json TEXT NOT NULL DEFAULT '["Full-time"]',
      work_modes_json TEXT NOT NULL DEFAULT '[]',
      min_match_score INTEGER NOT NULL DEFAULT 40,
      salary_min TEXT NOT NULL DEFAULT '',
      salary_max TEXT NOT NULL DEFAULT '',
      company_size TEXT NOT NULL DEFAULT '',
      company_stage TEXT NOT NULL DEFAULT '',
      required_skills_json TEXT NOT NULL DEFAULT '[]',
      excluded_companies_json TEXT NOT NULL DEFAULT '[]',
      max_job_age_days INTEGER NOT NULL DEFAULT 30,
      max_results INTEGER NOT NULL DEFAULT 15,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS verified_companies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      normalized_name TEXT NOT NULL,
      domain TEXT NOT NULL UNIQUE,
      official_website TEXT NOT NULL DEFAULT '',
      career_page_url TEXT NOT NULL DEFAULT '',
      ats_provider TEXT NOT NULL DEFAULT '',
      ats_board_url TEXT NOT NULL DEFAULT '',
      industry TEXT NOT NULL DEFAULT '',
      company_size TEXT NOT NULL DEFAULT '',
      company_stage TEXT NOT NULL DEFAULT '',
      headquarters TEXT NOT NULL DEFAULT '',
      locations_json TEXT NOT NULL DEFAULT '[]',
      verification_status TEXT NOT NULL DEFAULT 'pending',
      verification_evidence TEXT NOT NULL DEFAULT '',
      verified_by TEXT NOT NULL DEFAULT 'agent',
      is_blocked INTEGER NOT NULL DEFAULT 0,
      last_verified_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS verification_history (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL,
      check_type TEXT NOT NULL DEFAULT 'career_page',
      status TEXT NOT NULL DEFAULT 'verified',
      evidence TEXT NOT NULL DEFAULT '',
      checked_url TEXT NOT NULL DEFAULT '',
      http_status INTEGER DEFAULT 0,
      checked_by TEXT NOT NULL DEFAULT 'agent',
      checked_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS search_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      profile_id TEXT NOT NULL DEFAULT '',
      profile_name TEXT NOT NULL DEFAULT '',
      discovery_job_id TEXT NOT NULL DEFAULT '',
      query TEXT NOT NULL DEFAULT '',
      criteria_json TEXT NOT NULL DEFAULT '{}',
      companies_checked INTEGER NOT NULL DEFAULT 0,
      verified_companies_count INTEGER NOT NULL DEFAULT 0,
      jobs_extracted INTEGER NOT NULL DEFAULT 0,
      eligible_count INTEGER NOT NULL DEFAULT 0,
      duplicates_skipped INTEGER NOT NULL DEFAULT 0,
      expired_skipped INTEGER NOT NULL DEFAULT 0,
      final_saved_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'completed',
      duration_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);
  ensureColumns(db, 'users', [
    ['email_verified', 'INTEGER NOT NULL DEFAULT 0'],
    ['verification_token', "TEXT NOT NULL DEFAULT ''"],
    ['reset_token', "TEXT NOT NULL DEFAULT ''"],
    ['reset_expires_at', 'TEXT'],
    ['role', "TEXT NOT NULL DEFAULT 'user'"],
    ['status', "TEXT NOT NULL DEFAULT 'active'"],
    ['last_login_at', 'TEXT'],
    ['last_active_at', 'TEXT'],
    ['deletion_requested_at', 'TEXT'],
  ]);
  ensureColumns(db, 'sessions', [
    ['last_seen_at', 'TEXT'],
    ['current_feature', "TEXT NOT NULL DEFAULT ''"],
    ['client_type', "TEXT NOT NULL DEFAULT 'web'"],
    ['extension_version', "TEXT NOT NULL DEFAULT ''"],
    ['ip_hint', "TEXT NOT NULL DEFAULT ''"],
    ['user_agent', "TEXT NOT NULL DEFAULT ''"],
  ]);
  ensureColumns(db, 'resumes', [['user_id', 'TEXT']]);
  ensureColumns(db, 'agent_settings', [['groq_api_key', "TEXT NOT NULL DEFAULT ''"]]);
  ensureColumns(db, 'agent_runs', [
    ['cancelled', 'INTEGER NOT NULL DEFAULT 0'],
    ['duration_ms', 'INTEGER NOT NULL DEFAULT 0'],
    ['error_message', "TEXT NOT NULL DEFAULT ''"],
  ]);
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
    ['is_hidden', 'INTEGER NOT NULL DEFAULT 0'],
    ['reported_reason', "TEXT NOT NULL DEFAULT ''"],
    ['reported_at', 'TEXT'],
    ['verified_company_id', "TEXT NOT NULL DEFAULT ''"],
    ['eligibility_status', "TEXT NOT NULL DEFAULT 'eligible'"],
    ['eligibility_notes', "TEXT NOT NULL DEFAULT ''"],
    ['last_verified_at', 'TEXT'],
    ['active_status', "TEXT NOT NULL DEFAULT 'verified'"],
    ['min_experience', 'REAL'],
    ['max_experience', 'REAL'],
    ['preferred_skills_json', "TEXT NOT NULL DEFAULT '[]'"],
    ['application_deadline', "TEXT NOT NULL DEFAULT ''"],
    ['profile_id', "TEXT NOT NULL DEFAULT ''"],
    ['match_breakdown_json', "TEXT NOT NULL DEFAULT '{}'"],
  ]);
  ensureColumns(db, 'discovery_jobs', [
    ['cancelled', 'INTEGER NOT NULL DEFAULT 0'],
    ['profile_id', "TEXT NOT NULL DEFAULT ''"],
    ['current_stage', "TEXT NOT NULL DEFAULT 'queued'"],
    ['stages_json', "TEXT NOT NULL DEFAULT '[]'"],
    ['criteria_json', "TEXT NOT NULL DEFAULT '{}'"],
  ]);
  ensureColumns(db, 'discovery_schedules', [
    ['profile_id', "TEXT NOT NULL DEFAULT ''"],
    ['designations_json', "TEXT NOT NULL DEFAULT '[]'"],
    ['locations_json', "TEXT NOT NULL DEFAULT '[]'"],
    ['paused', 'INTEGER NOT NULL DEFAULT 0'],
    ['notify_in_app', 'INTEGER NOT NULL DEFAULT 1'],
    ['notify_email', 'INTEGER NOT NULL DEFAULT 0'],
    ['run_history_json', "TEXT NOT NULL DEFAULT '[]'"],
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
  seedPlatformDefaults(db);
  dbInstance = db;
  dbInstancePath = targetPath;
  return db;
}

function seedPlatformDefaults(db) {
  const now = utcNow();
  const roleDefs = [
    ['super_admin', 'Complete platform control, admin management, providers, billing & audited support access', ['*']],
    ['admin', 'User management, job sources, notifications, plans, system health & reports', ['overview:read', 'live:read', 'users:read', 'users:write', 'jobs:manage', 'resumes:meta', 'agents:read', 'emails:read', 'extension:read', 'plans:write', 'payments:read', 'notifications:write', 'reports:read', 'health:read', 'background:write', 'audit:read']],
    ['support_admin', 'Support access: user inspection, credits reset, notifications & audited resume view', ['overview:read', 'live:read', 'users:read', 'users:support', 'resumes:meta', 'resumes:inspect', 'agents:read', 'emails:read', 'extension:read', 'notifications:write', 'audit:read']],
    ['analytics_admin', 'Read-only metrics, AI/API usage, expense analytics, CSV exports & system health', ['overview:read', 'live:read', 'users:read', 'jobs:read', 'agents:read', 'providers:read', 'usage:read', 'expenses:read', 'payments:read', 'reports:read', 'health:read']],
    ['user', 'Standard candidate workspace & job automation permissions', ['workspace:self']],
  ];
  const insertRole = db.prepare('INSERT OR IGNORE INTO roles(name, description, permissions_json, updated_at) VALUES(?, ?, ?, ?)');
  for (const [name, desc, perms] of roleDefs) {
    insertRole.run(name, desc, JSON.stringify(perms), now);
  }

  const plans = [
    ['free', 'Free', 0, 50, 100, 300, 150, 150, 0, ['Job discovery & matching', 'Tailored A4 DOCX/PDF resumes', 'Outreach drafts & manual review']],
    ['basic', 'Basic', 9, 120, 250, 800, 400, 400, 7, ['Everything in Free', 'Extended daily job discovery', 'Scheduled background runs']],
    ['pro', 'Pro', 29, 350, 1000, 3000, 1500, 1500, 14, ['Everything in Basic', 'Priority Groq/Gemini models', 'Bulk Outreach & Follow-ups']],
    ['premium', 'Premium', 79, 1000, 5000, 15000, 5000, 5000, 14, ['Unlimited workflows', 'Dedicated AI budget pool', 'Full Career Agent Automation']],
    ['custom', 'Custom', 0, 500, 2000, 5000, 2000, 2000, 0, ['Custom enterprise quotas & billing']],
  ];
  const insertPlan = db.prepare(
    `INSERT OR IGNORE INTO subscription_plans(
      id, name, price_monthly_usd, daily_job_limit, monthly_resume_limit, monthly_ai_limit,
      monthly_email_limit, monthly_app_limit, trial_days, features_json, is_active, updated_at
    ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
  );
  for (const [id, name, price, dj, mr, ma, me, mapp, trial, feats] of plans) {
    insertPlan.run(id, name, price, dj, mr, ma, me, mapp, trial, JSON.stringify(feats), now);
  }

  const providers = [
    ['groq', 1, process.env.GROQ_MODEL || 'openai/gpt-oss-120b', 1, 'gemini', 2000, 50, 0.25, 0],
    ['gemini', 2, process.env.GEMINI_MODEL || 'gemini-2.5-flash', 1, 'openai', 1500, 50, 0.35, 0],
    ['openai', 3, process.env.OPENAI_MODEL || 'gpt-4o-mini', 1, 'local', 1000, 50, 0.60, 0],
    ['serper', 1, 'google-serper', 1, 'brave', 1000, 30, 0, 0.001],
    ['brave', 2, 'brave-web-search', 1, 'duckduckgo_html', 500, 20, 0, 0.003],
  ];
  const insertProvider = db.prepare(
    `INSERT OR IGNORE INTO provider_configs(
      provider, priority, model_name, enabled, fallback_provider, daily_limit,
      monthly_budget_usd, cost_per_1m_tokens_usd, cost_per_request_usd, updated_by, updated_at
    ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, 'system', ?)`,
  );
  for (const p of providers) {
    insertProvider.run(...p, now);
  }

  const templates = [
    ['tpl-welcome', 'Feature Announcement', 'feature', 'New in AlignCV: Autonomous Career Page Discovery', 'AlignCV now discovers hiring company career pages matched to your profile. Visit AI Job Discovery to try it out.', 'system', now],
    ['tpl-maint', 'Maintenance Notice', 'maintenance', 'Scheduled Maintenance Window', 'AlignCV will undergo brief maintenance. Your saved resumes and outreach drafts remain safe.', 'system', now],
    ['tpl-sub', 'Subscription Reminder', 'subscription', 'Subscription Renewal Reminder', 'Your current AlignCV subscription period is approaching renewal. Review your usage limits in workspace.', 'system', now],
    ['tpl-limit', 'Usage Limit Alert', 'usage_limit', 'Approaching Monthly Quota', 'You have consumed over 80% of your monthly AI/resume quota. Contact support or upgrade your plan.', 'system', now],
  ];
  const insertTpl = db.prepare('INSERT OR IGNORE INTO notification_templates(id, name, kind, subject, body, updated_by, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?)');
  for (const t of templates) insertTpl.run(...t);

  db.prepare('INSERT OR IGNORE INTO platform_settings(key, value_json, updated_by, updated_at) VALUES(?, ?, ?, ?)').run(
    'global',
    JSON.stringify({
      maintenanceMode: false,
      maintenanceBanner: '',
      globalMonthlyBudgetUsd: 100,
      budgetAlertPercent: 80,
      enforcePlanLimits: true,
      enforceBudgetCap: false,
    }),
    'system',
    now,
  );
}
