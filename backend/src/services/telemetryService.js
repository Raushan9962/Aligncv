import crypto from 'node:crypto';
import { getDb, utcNow } from '../config/database.js';

export const ROLE_PERMISSIONS = {
  super_admin: ['*'],
  admin: [
    'overview:read', 'live:read', 'users:read', 'users:write', 'users:support',
    'jobs:read', 'jobs:manage', 'resumes:meta', 'agents:read', 'providers:read',
    'usage:read', 'expenses:read', 'emails:read', 'extension:read', 'plans:write',
    'payments:read', 'notifications:write', 'reports:read', 'health:read',
    'background:write', 'audit:read',
  ],
  support_admin: [
    'overview:read', 'live:read', 'users:read', 'users:support', 'resumes:meta',
    'resumes:inspect', 'agents:read', 'emails:read', 'extension:read',
    'notifications:write', 'audit:read',
  ],
  analytics_admin: [
    'overview:read', 'live:read', 'users:read', 'jobs:read', 'agents:read',
    'providers:read', 'usage:read', 'expenses:read', 'payments:read',
    'reports:read', 'health:read',
  ],
  user: ['workspace:self'],
};

export function getPermissionsForRole(role = 'user') {
  return ROLE_PERMISSIONS[role] || ROLE_PERMISSIONS.user;
}

export function hasPermission(role, permission) {
  const perms = getPermissionsForRole(role);
  return perms.includes('*') || perms.includes(permission);
}

export function getPlatformSettings() {
  try {
    const row = getDb().prepare("SELECT value_json FROM platform_settings WHERE key = 'global'").get();
    return {
      maintenanceMode: false,
      maintenanceBanner: '',
      globalMonthlyBudgetUsd: 100,
      budgetAlertPercent: 80,
      enforcePlanLimits: true,
      enforceBudgetCap: false,
      ...(row ? JSON.parse(row.value_json || '{}') : {}),
    };
  } catch {
    return {
      maintenanceMode: false,
      maintenanceBanner: '',
      globalMonthlyBudgetUsd: 100,
      budgetAlertPercent: 80,
      enforcePlanLimits: true,
      enforceBudgetCap: false,
    };
  }
}

export function recordUserActivity(userId, { sessionId = '', eventType, feature = '', status = 'success', durationMs = 0, meta = {} }) {
  if (!userId || !eventType) return;
  try {
    getDb()
      .prepare(
        `INSERT INTO user_activities(id, user_id, session_id, event_type, feature, status, duration_ms, meta_json, created_at)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        crypto.randomUUID(),
        String(userId),
        String(sessionId || ''),
        String(eventType),
        String(feature || ''),
        String(status || 'success'),
        Number(durationMs || 0),
        JSON.stringify(meta || {}),
        utcNow(),
      );
  } catch {
    /* telemetry must never break requests */
  }
}

export function recordSystemEvent({ severity = 'info', component = 'api', eventType, message, meta = {} }) {
  try {
    getDb()
      .prepare(
        `INSERT INTO system_events(id, severity, component, event_type, message, meta_json, created_at)
         VALUES(?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        crypto.randomUUID(),
        String(severity),
        String(component),
        String(eventType),
        String(message || ''),
        JSON.stringify(meta || {}),
        utcNow(),
      );
  } catch {
    /* ignore telemetry errors */
  }
}

export function recordAiUsage({
  userId = '',
  provider = 'local-rules',
  model = '',
  operation = 'tailoring',
  status = 'success',
  promptTokens = 0,
  completionTokens = 0,
  totalTokens = 0,
  latencyMs = 0,
  errorMessage = '',
}) {
  try {
    const cleanProvider = String(provider || 'local-rules').split(':')[0].toLowerCase();
    const db = getDb();
    const cfg = db.prepare('SELECT cost_per_1m_tokens_usd, cost_per_request_usd FROM provider_configs WHERE provider = ?').get(cleanProvider);
    const total = Number(totalTokens || Number(promptTokens || 0) + Number(completionTokens || 0));
    const tokenRate = Number(cfg?.cost_per_1m_tokens_usd || 0);
    const reqRate = Number(cfg?.cost_per_request_usd || 0);
    const estCost =
      status === 'failed' || cleanProvider === 'local-rules' || cleanProvider === 'local'
        ? 0
        : Number(((total / 1_000_000) * tokenRate + reqRate).toFixed(6));

    db.prepare(
      `INSERT INTO ai_usage_logs(
        id, user_id, provider, model, operation, status, prompt_tokens, completion_tokens,
        total_tokens, estimated_cost_usd, latency_ms, error_message, created_at
      ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      crypto.randomUUID(),
      String(userId || ''),
      cleanProvider,
      String(model || ''),
      String(operation || 'tailoring'),
      String(status || 'success'),
      Number(promptTokens || 0),
      Number(completionTokens || 0),
      total,
      estCost,
      Number(latencyMs || 0),
      String(errorMessage || '').slice(0, 500),
      utcNow(),
    );

    if (status === 'failed') {
      recordSystemEvent({
        severity: 'warning',
        component: 'ai_provider',
        eventType: 'provider_request_failed',
        message: `${cleanProvider} (${model || 'default'}) failed during ${operation}: ${errorMessage}`,
        meta: { provider: cleanProvider, model, operation },
      });
    }
  } catch {
    /* ignore telemetry failures */
  }
}

export function recordApiRequest({ userId = '', method, path: reqPath, statusCode, durationMs = 0, clientType = 'web', errorMessage = '' }) {
  try {
    const isError = Number(statusCode || 200) >= 500 ? 1 : 0;
    getDb()
      .prepare(
        `INSERT INTO api_usage_logs(id, user_id, method, path, status_code, duration_ms, client_type, is_error, error_message, created_at)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        crypto.randomUUID(),
        String(userId || ''),
        String(method || 'GET'),
        String(reqPath || '').slice(0, 220),
        Number(statusCode || 200),
        Number(durationMs || 0),
        String(clientType || 'web'),
        isError,
        String(errorMessage || '').slice(0, 400),
        utcNow(),
      );
  } catch {
    /* ignore telemetry errors */
  }
}

export function recordAdminAudit({ adminUserId, adminEmail = '', adminRole = '', action, targetType = '', targetId = '', reason = '', meta = {} }) {
  try {
    getDb()
      .prepare(
        `INSERT INTO admin_audit_logs(id, admin_user_id, admin_email, admin_role, action, target_type, target_id, reason, meta_json, created_at)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        crypto.randomUUID(),
        String(adminUserId || ''),
        String(adminEmail || ''),
        String(adminRole || ''),
        String(action || ''),
        String(targetType || ''),
        String(targetId || ''),
        String(reason || ''),
        JSON.stringify(meta || {}),
        utcNow(),
      );
  } catch {
    /* ignore */
  }
}

export function recordExtensionTelemetry(userId, patch = {}) {
  if (!userId) return null;
  const db = getDb();
  const now = utcNow();
  const cur = db.prepare('SELECT * FROM extension_telemetry WHERE user_id = ?').get(userId);
  const next = {
    extensionVersion: String(patch.extensionVersion || cur?.extension_version || '0.2.1'),
    connected: patch.connected !== undefined ? (patch.connected ? 1 : 0) : 1,
    lastSyncAt: now,
    capturesCount: Number(cur?.captures_count || 0) + Number(patch.captureInc || 0),
    matchRequests: Number(cur?.match_requests || 0) + Number(patch.matchInc || 0),
    resumeRequests: Number(cur?.resume_requests || 0) + Number(patch.resumeInc || 0),
    errorCount: Number(cur?.error_count || 0) + Number(patch.errorInc || 0),
    lastError: patch.lastError !== undefined ? String(patch.lastError || '') : cur?.last_error || '',
    updatedAt: now,
  };
  db.prepare(
    `INSERT INTO extension_telemetry(
      user_id, extension_version, connected, last_sync_at, captures_count,
      match_requests, resume_requests, error_count, last_error, updated_at
    ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      extension_version = excluded.extension_version,
      connected = excluded.connected,
      last_sync_at = excluded.last_sync_at,
      captures_count = excluded.captures_count,
      match_requests = excluded.match_requests,
      resume_requests = excluded.resume_requests,
      error_count = excluded.error_count,
      last_error = excluded.last_error,
      updated_at = excluded.updated_at`,
  ).run(
    userId,
    next.extensionVersion,
    next.connected,
    next.lastSyncAt,
    next.capturesCount,
    next.matchRequests,
    next.resumeRequests,
    next.errorCount,
    next.lastError,
    next.updatedAt,
  );
  recordUserActivity(userId, {
    eventType: cur ? 'extension_used' : 'extension_connected',
    feature: 'chrome_extension',
    status: patch.errorInc ? 'failed' : 'success',
    meta: { version: next.extensionVersion, captures: next.capturesCount },
  });
  return next;
}

export function getUserSubscriptionSummary(userId) {
  const db = getDb();
  const now = utcNow();
  db.prepare("INSERT OR IGNORE INTO user_subscriptions(user_id, plan_id, status, updated_at) VALUES(?, 'free', 'active', ?)").run(
    userId,
    now,
  );
  const sub = db
    .prepare(
      `SELECT us.*, sp.name AS plan_name, sp.price_monthly_usd,
              sp.daily_job_limit, sp.monthly_resume_limit, sp.monthly_ai_limit,
              sp.monthly_email_limit, sp.monthly_app_limit, sp.features_json
       FROM user_subscriptions us
       LEFT JOIN subscription_plans sp ON sp.id = us.plan_id
       WHERE us.user_id = ?`,
    )
    .get(userId);
  const limits = {
    dailyJobLimit: Number(sub?.custom_daily_job_limit ?? sub?.daily_job_limit ?? 50),
    monthlyResumeLimit: Number(sub?.custom_monthly_resume_limit ?? sub?.monthly_resume_limit ?? 100),
    monthlyAiLimit: Number(sub?.custom_monthly_ai_limit ?? sub?.monthly_ai_limit ?? 300),
    monthlyEmailLimit: Number(sub?.custom_monthly_email_limit ?? sub?.monthly_email_limit ?? 150),
    monthlyAppLimit: Number(sub?.custom_monthly_app_limit ?? sub?.monthly_app_limit ?? 150),
  };
  return {
    planId: sub?.plan_id || 'free',
    planName: sub?.plan_name || 'Free',
    status: sub?.status || 'active',
    priceMonthlyUsd: Number(sub?.price_monthly_usd || 0),
    trialEndsAt: sub?.trial_ends_at || null,
    expiresAt: sub?.expires_at || null,
    bonusCredits: Number(sub?.bonus_credits || 0),
    usedCredits: Number(sub?.used_credits || 0),
    amountPaidUsd: Number(sub?.amount_paid_usd || 0),
    limits,
  };
}

export function checkUserQuota(userId, metric = 'monthly_ai') {
  const settings = getPlatformSettings();
  const sub = getUserSubscriptionSummary(userId);
  if (!settings.enforcePlanLimits || sub.status === 'unlimited') {
    return { allowed: true, used: 0, limit: 999999, remaining: 999999, planId: sub.planId };
  }

  const db = getDb();
  const todayPrefix = utcNow().slice(0, 10);
  const monthPrefix = utcNow().slice(0, 7);
  const bonus = Math.max(0, sub.bonusCredits - sub.usedCredits);

  let used = 0;
  let baseLimit = 100;
  if (metric === 'daily_jobs') {
    used = db.prepare('SELECT COUNT(*) AS c FROM jobs WHERE user_id = ? AND discovered_at LIKE ?').get(userId, `${todayPrefix}%`)?.c || 0;
    baseLimit = sub.limits.dailyJobLimit;
  } else if (metric === 'monthly_resumes') {
    used = db.prepare('SELECT COUNT(*) AS c FROM resumes WHERE user_id = ? AND created_at LIKE ?').get(userId, `${monthPrefix}%`)?.c || 0;
    baseLimit = sub.limits.monthlyResumeLimit;
  } else if (metric === 'monthly_emails') {
    used = db.prepare("SELECT COUNT(*) AS c FROM outreach_items WHERE user_id = ? AND sent_at IS NOT NULL AND sent_at LIKE ?").get(userId, `${monthPrefix}%`)?.c || 0;
    baseLimit = sub.limits.monthlyEmailLimit;
  } else if (metric === 'monthly_apps') {
    used = db.prepare("SELECT COUNT(*) AS c FROM jobs WHERE user_id = ? AND status = 'applied' AND updated_at LIKE ?").get(userId, `${monthPrefix}%`)?.c || 0;
    baseLimit = sub.limits.monthlyAppLimit;
  } else {
    used = db.prepare('SELECT COUNT(*) AS c FROM ai_usage_logs WHERE user_id = ? AND created_at LIKE ?').get(userId, `${monthPrefix}%`)?.c || 0;
    baseLimit = sub.limits.monthlyAiLimit;
  }

  const totalLimit = baseLimit + bonus;
  return {
    allowed: used < totalLimit,
    used,
    limit: totalLimit,
    remaining: Math.max(0, totalLimit - used),
    planId: sub.planId,
    planName: sub.planName,
  };
}
