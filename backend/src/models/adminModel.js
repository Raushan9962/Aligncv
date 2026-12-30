import crypto from 'node:crypto';
import os from 'node:os';
import { getDb, utcNow } from '../config/database.js';
import { createNotification } from './discoveryModel.js';
import { deleteUserAccountCascade, findUserById } from './userModel.js';
import {
  getPermissionsForRole,
  getPlatformSettings,
  getUserSubscriptionSummary,
  recordAdminAudit,
  recordSystemEvent,
} from '../services/telemetryService.js';

function csvEscape(v) {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(headers, rows) {
  return [headers.map(csvEscape).join(','), ...rows.map((r) => headers.map((h) => csvEscape(r[h])).join(','))].join('\n');
}

function maskKey(k = '') {
  const clean = String(k || '').trim();
  if (!clean) return 'Not configured';
  if (clean.length <= 8) return 'Configured (****)';
  return `${clean.slice(0, 4)}...${clean.slice(-4)}`;
}

function computeProfileCompletion(profileJsonStr = '') {
  if (!profileJsonStr) return { pct: 0, preferences: {} };
  try {
    const p = JSON.parse(profileJsonStr);
    const personal = p.personal || {};
    const checks = [
      Boolean(personal.name),
      Boolean(personal.email),
      Boolean(personal.phone),
      Boolean(personal.role),
      Boolean(personal.location),
      Boolean(personal.totalExperience || (p.experience || []).length),
      Boolean(Array.isArray(p.skills) && p.skills.length > 0),
      Boolean(Array.isArray(p.experience) && p.experience.length > 0),
      Boolean(Array.isArray(p.education) && p.education.length > 0),
      Boolean(Array.isArray(p.projects) && p.projects.length > 0),
    ];
    const pct = Math.round((checks.filter(Boolean).length / checks.length) * 100);
    return {
      pct,
      preferences: {
        role: personal.role || '',
        preferredLocations: personal.preferredLocations || personal.location || '',
        workMode: personal.workMode || '',
        expectedSalary: personal.expectedSalary || '',
        noticePeriod: personal.noticePeriod || '',
      },
    };
  } catch {
    return { pct: 0, preferences: {} };
  }
}

export function getAdminOverview({ range = 'month' } = {}) {
  const db = getDb();
  const nowMs = Date.now();
  const isoDay = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00');
  const isoWeek = new Date(nowMs - 7 * 24 * 60 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00');
  const isoMonth = new Date(nowMs - 30 * 24 * 60 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00');
  const iso15m = new Date(nowMs - 15 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00');

  const sinceIso =
    range === 'day'
      ? isoDay
      : range === 'week'
        ? isoWeek
        : range === 'year'
          ? new Date(nowMs - 365 * 24 * 60 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00')
          : isoMonth;

  const totalUsers = db.prepare('SELECT COUNT(*) AS c FROM users').get()?.c || 0;
  const verifiedUsers = db.prepare('SELECT COUNT(*) AS c FROM users WHERE email_verified = 1').get()?.c || 0;
  const activeUsers = db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'active'").get()?.c || 0;
  const suspendedUsers = db.prepare("SELECT COUNT(*) AS c FROM users WHERE status != 'active'").get()?.c || 0;
  const onlineUsers = db
    .prepare(
      `SELECT COUNT(DISTINCT user_id) AS c FROM sessions
       WHERE expires_at >= ? AND COALESCE(last_seen_at, created_at) >= ?`,
    )
    .get(utcNow(), iso15m)?.c || 0;

  const idleRegisteredUsers = db
    .prepare(
      `SELECT COUNT(*) AS c FROM users u
       WHERE u.role = 'user'
         AND NOT EXISTS (SELECT 1 FROM resumes r WHERE r.user_id = u.id)
         AND NOT EXISTS (SELECT 1 FROM jobs j WHERE j.user_id = u.id)
         AND NOT EXISTS (SELECT 1 FROM agent_runs ar WHERE ar.user_id = u.id)
         AND NOT EXISTS (SELECT 1 FROM outreach_items o WHERE o.user_id = u.id)`,
    )
    .get()?.c || 0;

  const newUsersToday = db.prepare('SELECT COUNT(*) AS c FROM users WHERE created_at >= ?').get(isoDay)?.c || 0;
  const newUsersWeek = db.prepare('SELECT COUNT(*) AS c FROM users WHERE created_at >= ?').get(isoWeek)?.c || 0;
  const newUsersMonth = db.prepare('SELECT COUNT(*) AS c FROM users WHERE created_at >= ?').get(isoMonth)?.c || 0;

  const totalResumes = db.prepare('SELECT COUNT(*) AS c FROM resumes').get()?.c || 0;
  const totalProfiles = db.prepare('SELECT COUNT(*) AS c FROM user_profiles').get()?.c || 0;
  const totalCompanies = db.prepare('SELECT COUNT(*) AS c FROM verified_companies').get()?.c || 0;
  const verifiedCompanies = db.prepare("SELECT COUNT(*) AS c FROM verified_companies WHERE verification_status = 'verified' AND is_blocked = 0").get()?.c || 0;
  const reportedJobs = db.prepare("SELECT COUNT(*) AS c FROM jobs WHERE reported_reason != ''").get()?.c || 0;
  const totalJobsDiscovered = db.prepare('SELECT COUNT(*) AS c FROM jobs').get()?.c || 0;
  const totalJobMatches = db.prepare('SELECT COUNT(*) AS c FROM jobs WHERE match_score >= 40').get()?.c || 0;
  const totalApplications = db
    .prepare("SELECT COUNT(*) AS c FROM jobs WHERE status = 'applied'")
    .get()?.c || 0;
  const totalEmailsGenerated = db
    .prepare("SELECT COUNT(*) AS c FROM outreach_items WHERE email_body != ''")
    .get()?.c || 0;
  const totalEmailsSent = db
    .prepare("SELECT COUNT(*) AS c FROM outreach_items WHERE sent_at IS NOT NULL")
    .get()?.c || 0;
  const totalExtensionInstallations = db.prepare('SELECT COUNT(*) AS c FROM extension_telemetry').get()?.c || 0;

  const aiAgg = db
    .prepare(
      `SELECT COUNT(*) AS totalRequests,
              SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failedAi,
              COALESCE(SUM(estimated_cost_usd), 0) AS totalCostUsd
       FROM ai_usage_logs WHERE created_at >= ?`,
    )
    .get(sinceIso);
  const apiErrors = db
    .prepare('SELECT COUNT(*) AS c FROM api_usage_logs WHERE is_error = 1 AND created_at >= ?')
    .get(sinceIso)?.c || 0;
  const totalRevenueUsd = db
    .prepare('SELECT COALESCE(SUM(amount_paid_usd), 0) AS rev FROM user_subscriptions')
    .get()?.rev || 0;

  const bucketExpr = range === 'year' ? 'substr(created_at, 1, 7)' : range === 'day' ? 'substr(created_at, 1, 13)' : 'substr(created_at, 1, 10)';
  const userBuckets = db.prepare(`SELECT ${bucketExpr} AS b, COUNT(*) AS c FROM users WHERE created_at >= ? GROUP BY b ORDER BY b ASC`).all(sinceIso);
  const resumeBuckets = db.prepare(`SELECT ${bucketExpr} AS b, COUNT(*) AS c FROM resumes WHERE created_at >= ? GROUP BY b ORDER BY b ASC`).all(sinceIso);
  const jobBuckets = db
    .prepare(`SELECT ${bucketExpr.replace(/created_at/g, 'discovered_at')} AS b, COUNT(*) AS c FROM jobs WHERE discovered_at >= ? GROUP BY b ORDER BY b ASC`)
    .all(sinceIso);
  const aiBuckets = db
    .prepare(`SELECT ${bucketExpr} AS b, COUNT(*) AS c, COALESCE(SUM(estimated_cost_usd), 0) AS cost FROM ai_usage_logs WHERE created_at >= ? GROUP BY b ORDER BY b ASC`)
    .all(sinceIso);

  const bucketKeys = new Set([
    ...userBuckets.map((x) => x.b),
    ...resumeBuckets.map((x) => x.b),
    ...jobBuckets.map((x) => x.b),
    ...aiBuckets.map((x) => x.b),
  ]);
  const toMap = (arr, field = 'c') => new Map(arr.map((x) => [x.b, Number(x[field] || 0)]));
  const uMap = toMap(userBuckets);
  const rMap = toMap(resumeBuckets);
  const jMap = toMap(jobBuckets);
  const aMap = toMap(aiBuckets);
  const cMap = toMap(aiBuckets, 'cost');

  const series = Array.from(bucketKeys)
    .sort()
    .map((bucket) => ({
      bucket,
      users: uMap.get(bucket) || 0,
      resumes: rMap.get(bucket) || 0,
      jobs: jMap.get(bucket) || 0,
      aiRequests: aMap.get(bucket) || 0,
      costUsd: Number((cMap.get(bucket) || 0).toFixed(4)),
    }));

  return {
    range,
    stats: {
      totalUsers,
      verifiedUsers,
      activeUsers,
      suspendedUsers,
      onlineUsers,
      idleRegisteredUsers,
      newUsersToday,
      newUsersWeek,
      newUsersMonth,
      totalProfiles,
      totalCompanies,
      verifiedCompanies,
      reportedJobs,
      totalResumes,
      totalJobsDiscovered,
      totalJobMatches,
      totalApplications,
      totalEmailsGenerated,
      totalEmailsSent,
      totalExtensionInstallations,
      totalAiRequests: Number(aiAgg?.totalRequests || 0),
      totalApiCostUsd: Number(Number(aiAgg?.totalCostUsd || 0).toFixed(4)),
      failedRequests: Number(aiAgg?.failedAi || 0) + Number(apiErrors || 0),
      totalRevenueUsd: Number(Number(totalRevenueUsd || 0).toFixed(2)),
    },
    series,
  };
}

export function getLiveUsersData() {
  const db = getDb();
  const now = utcNow();
  const nowMs = Date.now();
  const iso15m = new Date(nowMs - 15 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00');

  const activeSessions = db
    .prepare(
      `SELECT s.user_id, s.created_at, s.last_seen_at, s.current_feature, s.client_type, s.extension_version,
              u.name, u.email, u.role
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.expires_at >= ? AND COALESCE(s.last_seen_at, s.created_at) >= ?
       ORDER BY COALESCE(s.last_seen_at, s.created_at) DESC
       LIMIT 100`,
    )
    .all(now, iso15m)
    .map((r) => ({
      userId: r.user_id,
      name: r.name,
      email: r.email,
      role: r.role || 'user',
      currentFeature: r.current_feature || 'workspace',
      clientType: r.client_type || 'web',
      extensionVersion: r.extension_version || '',
      lastActiveAt: r.last_seen_at || r.created_at,
      sessionDurationSec: Math.max(0, Math.round((nowMs - Date.parse(r.created_at)) / 1000)),
    }));

  const runningDiscovery = db
    .prepare(
      `SELECT dj.*, u.name AS user_name, u.email AS user_email
       FROM discovery_jobs dj JOIN users u ON u.id = dj.user_id
       ORDER BY dj.updated_at DESC LIMIT 20`,
    )
    .all()
    .map((r) => ({
      id: r.id,
      userId: r.user_id,
      userName: r.user_name,
      userEmail: r.user_email,
      status: r.status,
      query: r.query,
      foundCount: r.found_count,
      queuedCount: r.queued_count,
      updatedAt: r.updated_at,
    }));

  const recentAgents = db
    .prepare(
      `SELECT ar.id, ar.user_id, ar.title, ar.company, ar.status, ar.provider_used, ar.match_score, ar.ats_score, ar.duration_ms, ar.created_at,
              u.name AS user_name, u.email AS user_email
       FROM agent_runs ar JOIN users u ON u.id = ar.user_id
       ORDER BY ar.created_at DESC LIMIT 20`,
    )
    .all();

  const authEvents = db
    .prepare(
      `SELECT ua.*, u.name AS user_name, u.email AS user_email
       FROM user_activities ua JOIN users u ON u.id = ua.user_id
       WHERE ua.event_type IN ('auth_login', 'auth_logout', 'auth_register')
       ORDER BY ua.created_at DESC LIMIT 30`,
    )
    .all();

  return {
    onlineCount: new Set(activeSessions.map((s) => s.userId)).size,
    activeSessions,
    runningDiscovery,
    recentAgents,
    authEvents,
  };
}

export function listUsersAdmin({ q = '', status = '', verified = '', planId = '', role = '', page = 1, limit = 20 } = {}) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.email_verified, u.role, u.status, u.last_login_at, u.last_active_at, u.deletion_requested_at, u.created_at,
              p.value_json AS profile_json,
              us.plan_id, us.status AS sub_status, us.bonus_credits, us.used_credits,
              (SELECT COUNT(*) FROM resumes r WHERE r.user_id = u.id) AS resume_count,
              (SELECT COUNT(*) FROM jobs j WHERE j.user_id = u.id) AS job_count,
              (SELECT COUNT(*) FROM jobs j WHERE j.user_id = u.id AND j.status = 'applied') AS app_count,
              (SELECT COUNT(*) FROM ai_usage_logs a WHERE a.user_id = u.id) AS ai_count,
              (SELECT COALESCE(SUM(a.estimated_cost_usd), 0) FROM ai_usage_logs a WHERE a.user_id = u.id) AS ai_cost
       FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id
       LEFT JOIN user_subscriptions us ON us.user_id = u.id
       ORDER BY u.created_at DESC`,
    )
    .all();

  const cleanQ = String(q || '').trim().toLowerCase();
  const filtered = rows.filter((r) => {
    if (status && (r.status || 'active') !== status) return false;
    if (verified === 'true' && !r.email_verified) return false;
    if (verified === 'false' && r.email_verified) return false;
    if (planId && (r.plan_id || 'free') !== planId) return false;
    if (role && (r.role || 'user') !== role) return false;
    if (cleanQ && !`${r.name} ${r.email}`.toLowerCase().includes(cleanQ)) return false;
    return true;
  });

  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 20));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.max(1, Math.min(totalPages, Number(page) || 1));
  const start = (safePage - 1) * safeLimit;

  const users = filtered.slice(start, start + safeLimit).map((r) => {
    const { pct } = computeProfileCompletion(r.profile_json);
    return {
      id: r.id,
      name: r.name,
      email: r.email,
      emailVerified: Boolean(r.email_verified),
      role: r.role || 'user',
      status: r.status || 'active',
      planId: r.plan_id || 'free',
      subscriptionStatus: r.sub_status || 'active',
      bonusCredits: Number(r.bonus_credits || 0),
      usedCredits: Number(r.used_credits || 0),
      profileCompletion: pct,
      resumeCount: Number(r.resume_count || 0),
      jobCount: Number(r.job_count || 0),
      applicationCount: Number(r.app_count || 0),
      aiRequestsCount: Number(r.ai_count || 0),
      aiCostUsd: Number(Number(r.ai_cost || 0).toFixed(4)),
      lastLoginAt: r.last_login_at,
      lastActiveAt: r.last_active_at,
      deletionRequestedAt: r.deletion_requested_at,
      createdAt: r.created_at,
    };
  });

  return { users, total, page: safePage, limit: safeLimit, totalPages };
}

export function getUserDetailAdmin(userId) {
  const db = getDb();
  const user = findUserById(userId);
  if (!user) return null;

  const profRow = db.prepare('SELECT value_json, updated_at FROM profiles WHERE user_id = ?').get(userId);
  const { pct, preferences } = computeProfileCompletion(profRow?.value_json || '');
  const subscription = getUserSubscriptionSummary(userId);

  const resumesCount = db.prepare('SELECT COUNT(*) AS c FROM resumes WHERE user_id = ?').get(userId)?.c || 0;
  const jobsCount = db.prepare('SELECT COUNT(*) AS c FROM jobs WHERE user_id = ?').get(userId)?.c || 0;
  const appsCount = db.prepare("SELECT COUNT(*) AS c FROM jobs WHERE user_id = ? AND status = 'applied'").get(userId)?.c || 0;
  const emailsSentCount = db.prepare('SELECT COUNT(*) AS c FROM outreach_items WHERE user_id = ? AND sent_at IS NOT NULL').get(userId)?.c || 0;
  const aiSummary = db
    .prepare('SELECT COUNT(*) AS reqs, COALESCE(SUM(total_tokens), 0) AS tokens, COALESCE(SUM(estimated_cost_usd), 0) AS cost FROM ai_usage_logs WHERE user_id = ?')
    .get(userId);
  const activities = db
    .prepare('SELECT * FROM user_activities WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
    .all(userId)
    .map((a) => ({
      id: a.id,
      eventType: a.event_type,
      feature: a.feature,
      status: a.status,
      durationMs: a.duration_ms,
      meta: JSON.parse(a.meta_json || '{}'),
      createdAt: a.created_at,
    }));

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: Boolean(user.email_verified),
      role: user.role || 'user',
      status: user.status || 'active',
      lastLoginAt: user.last_login_at,
      lastActiveAt: user.last_active_at,
      deletionRequestedAt: user.deletion_requested_at,
      createdAt: user.created_at,
    },
    profileCompletion: pct,
    preferences,
    subscription,
    usage: {
      resumesGenerated: resumesCount,
      jobsDiscovered: jobsCount,
      applicationsSubmitted: appsCount,
      emailsSent: emailsSentCount,
      aiRequests: Number(aiSummary?.reqs || 0),
      totalTokens: Number(aiSummary?.tokens || 0),
      estimatedCostUsd: Number(Number(aiSummary?.cost || 0).toFixed(4)),
    },
    activities,
  };
}

export function updateUserStatusAdmin(userId, status, adminUser, reason = '') {
  if (!['active', 'suspended', 'deactivated'].includes(status)) return { ok: false, error: 'Invalid status' };
  const target = findUserById(userId);
  if (!target) return { ok: false, error: 'User not found' };
  if (target.role === 'super_admin' && adminUser.role !== 'super_admin') {
    return { ok: false, error: 'Only a Super Admin can change another Super Admin account status.' };
  }
  if (userId === adminUser.id && status !== 'active') {
    return { ok: false, error: 'Cannot suspend or deactivate your own active admin account.' };
  }
  const db = getDb();
  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, userId);
  if (status !== 'active') {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  }
  recordAdminAudit({
    adminUserId: adminUser.id,
    adminEmail: adminUser.email,
    adminRole: adminUser.role,
    action: `user_status_${status}`,
    targetType: 'user',
    targetId: userId,
    reason,
    meta: { email: target.email, previousStatus: target.status || 'active', nextStatus: status },
  });
  return { ok: true, user: findUserById(userId) };
}

export function updateUserSubscriptionAdmin(userId, patch = {}, adminUser) {
  const target = findUserById(userId);
  if (!target) return { ok: false, error: 'User not found' };
  const db = getDb();
  const cur = getUserSubscriptionSummary(userId);
  const now = utcNow();

  const planId = String(patch.planId ?? cur.planId ?? 'free');
  const status = String(patch.status ?? cur.status ?? 'active');
  const nextBonus = patch.resetCredits
    ? 0
    : patch.bonusCredits !== undefined
      ? Math.max(0, Number(patch.bonusCredits))
      : patch.adjustCreditsDelta !== undefined
        ? Math.max(0, cur.bonusCredits + Number(patch.adjustCreditsDelta))
        : cur.bonusCredits;
  const nextUsed = patch.resetCredits ? 0 : cur.usedCredits;
  const amountPaidUsd = patch.amountPaidUsd !== undefined ? Math.max(0, Number(patch.amountPaidUsd)) : cur.amountPaidUsd;

  const parseOptInt = (v, existingVal) => (v === null ? null : v !== undefined ? Math.max(0, Number(v)) : existingVal);
  const rowCur = db.prepare('SELECT * FROM user_subscriptions WHERE user_id = ?').get(userId);

  db.prepare(
    `INSERT INTO user_subscriptions(
      user_id, plan_id, status, trial_ends_at, expires_at,
      custom_daily_job_limit, custom_monthly_resume_limit, custom_monthly_ai_limit,
      custom_monthly_email_limit, custom_monthly_app_limit, bonus_credits, used_credits, amount_paid_usd, updated_at
    ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      plan_id = excluded.plan_id,
      status = excluded.status,
      trial_ends_at = excluded.trial_ends_at,
      expires_at = excluded.expires_at,
      custom_daily_job_limit = excluded.custom_daily_job_limit,
      custom_monthly_resume_limit = excluded.custom_monthly_resume_limit,
      custom_monthly_ai_limit = excluded.custom_monthly_ai_limit,
      custom_monthly_email_limit = excluded.custom_monthly_email_limit,
      custom_monthly_app_limit = excluded.custom_monthly_app_limit,
      bonus_credits = excluded.bonus_credits,
      used_credits = excluded.used_credits,
      amount_paid_usd = excluded.amount_paid_usd,
      updated_at = excluded.updated_at`,
  ).run(
    userId,
    planId,
    status,
    patch.trialEndsAt !== undefined ? patch.trialEndsAt : rowCur?.trial_ends_at || null,
    patch.expiresAt !== undefined ? patch.expiresAt : rowCur?.expires_at || null,
    parseOptInt(patch.customDailyJobLimit, rowCur?.custom_daily_job_limit ?? null),
    parseOptInt(patch.customMonthlyResumeLimit, rowCur?.custom_monthly_resume_limit ?? null),
    parseOptInt(patch.customMonthlyAiLimit, rowCur?.custom_monthly_ai_limit ?? null),
    parseOptInt(patch.customMonthlyEmailLimit, rowCur?.custom_monthly_email_limit ?? null),
    parseOptInt(patch.customMonthlyAppLimit, rowCur?.custom_monthly_app_limit ?? null),
    nextBonus,
    nextUsed,
    amountPaidUsd,
    now,
  );

  recordAdminAudit({
    adminUserId: adminUser.id,
    adminEmail: adminUser.email,
    adminRole: adminUser.role,
    action: patch.resetCredits ? 'credits_reset' : 'subscription_updated',
    targetType: 'user',
    targetId: userId,
    reason: String(patch.reason || ''),
    meta: { planId, status, bonusCredits: nextBonus, amountPaidUsd },
  });

  return { ok: true, subscription: getUserSubscriptionSummary(userId) };
}

export function deleteUserAdmin(userId, adminUser, reason = '') {
  const target = findUserById(userId);
  if (!target) return { ok: false, error: 'User not found' };
  if (userId === adminUser.id) return { ok: false, error: 'Cannot delete your own logged-in admin account.' };
  const ok = deleteUserAccountCascade(userId);
  recordAdminAudit({
    adminUserId: adminUser.id,
    adminEmail: adminUser.email,
    adminRole: adminUser.role,
    action: 'user_account_deleted',
    targetType: 'user',
    targetId: userId,
    reason,
    meta: { deletedEmail: target.email },
  });
  return { ok };
}

export function sendAdminNotificationToUser(userId, { title, message, kind = 'admin_notice' }, adminUser) {
  const target = findUserById(userId);
  if (!target) return { ok: false, error: 'User not found' };
  const notif = createNotification(userId, { kind, title, message });
  recordAdminAudit({
    adminUserId: adminUser.id,
    adminEmail: adminUser.email,
    adminRole: adminUser.role,
    action: 'user_notified',
    targetType: 'user',
    targetId: userId,
    meta: { title, kind },
  });
  return { ok: true, notification: notif };
}

export function listUserActivitiesAdmin({ q = '', eventType = '', userId = '', page = 1, limit = 30 } = {}) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT ua.*, u.name AS user_name, u.email AS user_email
       FROM user_activities ua
       LEFT JOIN users u ON u.id = ua.user_id
       ORDER BY ua.created_at DESC LIMIT 500`,
    )
    .all();
  const cleanQ = String(q || '').trim().toLowerCase();
  const filtered = rows.filter((r) => {
    if (userId && r.user_id !== userId) return false;
    if (eventType && r.event_type !== eventType) return false;
    if (cleanQ && !`${r.user_name || ''} ${r.user_email || ''} ${r.event_type} ${r.feature}`.toLowerCase().includes(cleanQ)) {
      return false;
    }
    return true;
  });
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 30));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.max(1, Math.min(totalPages, Number(page) || 1));
  const items = filtered.slice((safePage - 1) * safeLimit, safePage * safeLimit).map((r) => ({
    id: r.id,
    userId: r.user_id,
    userName: r.user_name || 'Unknown',
    userEmail: r.user_email || '',
    eventType: r.event_type,
    feature: r.feature,
    status: r.status,
    durationMs: r.duration_ms,
    meta: JSON.parse(r.meta_json || '{}'),
    createdAt: r.created_at,
  }));
  return { activities: items, total, page: safePage, totalPages };
}

export function getJobDiscoveryAdmin({ page = 1, limit = 20, q = '' } = {}) {
  const db = getDb();
  const totalCollected = db.prepare('SELECT COUNT(*) AS c FROM jobs').get()?.c || 0;
  const expiredCount = db.prepare('SELECT COUNT(*) AS c FROM jobs WHERE is_expired = 1').get()?.c || 0;
  const dupUrls = db.prepare('SELECT COUNT(*) - COUNT(DISTINCT job_url) AS dups FROM jobs').get()?.dups || 0;
  const totalCompaniesDiscovered = db.prepare('SELECT COUNT(*) AS c FROM verified_companies').get()?.c || 0;
  const verifiedCompanyWebsites = db.prepare("SELECT COUNT(*) AS c FROM verified_companies WHERE verification_status = 'verified' AND is_blocked = 0").get()?.c || 0;
  const discoveredCareerPages = db.prepare("SELECT COUNT(*) AS c FROM verified_companies WHERE career_page_url != ''").get()?.c || 0;
  const scheduledJobsCount = db.prepare('SELECT COUNT(*) AS c FROM discovery_schedules WHERE enabled = 1 AND paused = 0').get()?.c || 0;
  const duplicatesSkippedTotal = db.prepare('SELECT COALESCE(SUM(duplicates_skipped), 0) AS c FROM search_history').get()?.c || 0;
  const avgMatchScore = db.prepare('SELECT ROUND(AVG(match_score), 1) AS a FROM jobs WHERE match_score > 0').get()?.a || 0;
  const searchHistory = db
    .prepare(
      `SELECT sh.*, u.email AS user_email
       FROM search_history sh LEFT JOIN users u ON u.id = sh.user_id
       ORDER BY sh.created_at DESC LIMIT 30`,
    )
    .all()
    .map((r) => ({
      id: r.id,
      userEmail: r.user_email || '',
      profileName: r.profile_name,
      query: r.query,
      companiesChecked: r.companies_checked,
      verifiedCompaniesCount: r.verified_companies_count,
      jobsExtracted: r.jobs_extracted,
      duplicatesSkipped: r.duplicates_skipped,
      expiredSkipped: r.expired_skipped,
      finalSavedCount: r.final_saved_count,
      status: r.status,
      createdAt: r.created_at,
    }));
  const byCompany = db
    .prepare(
      `SELECT COALESCE(NULLIF(company, ''), 'Unknown') AS company, COUNT(*) AS jobCount,
              ROUND(AVG(match_score), 1) AS avgMatch
       FROM jobs GROUP BY company ORDER BY jobCount DESC LIMIT 25`,
    )
    .all();
  const bySource = db.prepare('SELECT source, COUNT(*) AS count FROM jobs GROUP BY source ORDER BY count DESC').all();
  const discoveryHistory = db
    .prepare(
      `SELECT dj.*, u.name AS user_name, u.email AS user_email
       FROM discovery_jobs dj LEFT JOIN users u ON u.id = dj.user_id
       ORDER BY dj.created_at DESC LIMIT 30`,
    )
    .all()
    .map((r) => ({
      id: r.id,
      userName: r.user_name || '',
      userEmail: r.user_email || '',
      status: r.status,
      query: r.query,
      foundCount: r.found_count,
      queuedCount: r.queued_count,
      errors: JSON.parse(r.errors_json || '[]'),
      createdAt: r.created_at,
    }));

  const jobsAll = db
    .prepare(
      `SELECT j.id, j.user_id, j.title, j.company, j.source, j.location, j.job_url, j.application_url,
              j.match_score, j.status, j.is_expired, j.active_status, j.reported_reason, j.last_verified_at,
              j.discovered_at, u.email AS user_email
       FROM jobs j LEFT JOIN users u ON u.id = j.user_id
       ORDER BY j.discovered_at DESC LIMIT 400`,
    )
    .all();
  const cleanQ = String(q || '').trim().toLowerCase();
  const filtered = cleanQ
    ? jobsAll.filter((j) => `${j.title} ${j.company} ${j.source} ${j.user_email}`.toLowerCase().includes(cleanQ))
    : jobsAll;
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 20));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.max(1, Math.min(totalPages, Number(page) || 1));

  return {
    stats: {
      totalCollected,
      activeJobs: Math.max(0, totalCollected - expiredCount),
      expiredCount,
      duplicateAcrossUsers: Math.max(0, Number(dupUrls || 0)),
      duplicatesSkippedTotal: Number(duplicatesSkippedTotal || 0),
      totalCompaniesDiscovered,
      verifiedCompanyWebsites,
      discoveredCareerPages,
      scheduledJobsCount,
      avgMatchScore: Number(avgMatchScore || 0),
      failedTasks: discoveryHistory.filter((d) => d.status === 'failed').length,
    },
    byCompany,
    bySource,
    discoveryHistory,
    searchHistory,
    jobs: filtered.slice((safePage - 1) * safeLimit, safePage * safeLimit),
    total,
    page: safePage,
    totalPages,
  };
}

export function listResumesAdmin({ page = 1, limit = 20, q = '' } = {}) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT r.id, r.user_id, r.value_json, r.created_at, r.updated_at, u.name AS user_name, u.email AS user_email
       FROM resumes r LEFT JOIN users u ON u.id = r.user_id
       ORDER BY r.created_at DESC`,
    )
    .all();
  const cleanQ = String(q || '').trim().toLowerCase();
  const mapped = rows
    .map((r) => {
      let parsed = {};
      try { parsed = JSON.parse(r.value_json || '{}'); } catch { /* ignore */ }
      return {
        id: r.id,
        userId: r.user_id,
        userName: r.user_name || '',
        userEmail: r.user_email || '',
        title: parsed.title || 'Tailored Resume',
        company: parsed.company || '',
        matchScore: Number(parsed.matchScore || 0),
        atsScore: Number(parsed.atsScore || 0),
        applicationStatus: parsed.applicationStatus || 'Not applied',
        template: 'AlignCV A4 ATS',
        createdAt: r.created_at,
      };
    })
    .filter((item) => !cleanQ || `${item.title} ${item.company} ${item.userEmail} ${item.userName}`.toLowerCase().includes(cleanQ));

  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 20));
  const total = mapped.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.max(1, Math.min(totalPages, Number(page) || 1));
  return {
    resumes: mapped.slice((safePage - 1) * safeLimit, safePage * safeLimit),
    total,
    page: safePage,
    totalPages,
  };
}

export function inspectResumeWithAudit(resumeId, adminUser, reason = '') {
  if (!String(reason || '').trim() || String(reason).trim().length < 5) {
    return { ok: false, status: 422, error: 'A support audit reason (at least 5 characters) is required to inspect private resume contents.' };
  }
  const db = getDb();
  const row = db.prepare('SELECT r.*, u.email AS user_email FROM resumes r LEFT JOIN users u ON u.id = r.user_id WHERE r.id = ?').get(resumeId);
  if (!row) return { ok: false, status: 404, error: 'Resume not found' };

  recordAdminAudit({
    adminUserId: adminUser.id,
    adminEmail: adminUser.email,
    adminRole: adminUser.role,
    action: 'resume_support_inspected',
    targetType: 'resume',
    targetId: resumeId,
    reason: String(reason).trim(),
    meta: { ownerUserId: row.user_id, ownerEmail: row.user_email },
  });

  return { ok: true, resume: { id: row.id, userId: row.user_id, userEmail: row.user_email, ...JSON.parse(row.value_json || '{}') } };
}

export function listAgentRunsAdmin({ page = 1, limit = 25, status = '' } = {}) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT ar.*, u.name AS user_name, u.email AS user_email
       FROM agent_runs ar LEFT JOIN users u ON u.id = ar.user_id
       ORDER BY ar.created_at DESC LIMIT 400`,
    )
    .all();
  const filtered = status ? rows.filter((r) => r.status === status) : rows;
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 25));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.max(1, Math.min(totalPages, Number(page) || 1));

  return {
    stats: {
      total: rows.length,
      completed: rows.filter((r) => ['ready', 'auto_applied', 'completed'].includes(r.status)).length,
      failed: rows.filter((r) => r.status === 'failed').length,
      cancelled: rows.filter((r) => r.cancelled).length,
      avgDurationMs: rows.length ? Math.round(rows.reduce((s, r) => s + Number(r.duration_ms || 0), 0) / rows.length) : 0,
    },
    runs: filtered.slice((safePage - 1) * safeLimit, safePage * safeLimit).map((r) => ({
      id: r.id,
      userName: r.user_name || '',
      userEmail: r.user_email || '',
      title: r.title,
      company: r.company,
      platform: r.platform,
      providerUsed: r.provider_used,
      status: r.status,
      cancelled: Boolean(r.cancelled),
      matchScore: r.match_score,
      atsScore: r.ats_score,
      durationMs: r.duration_ms,
      errorMessage: r.error_message,
      createdAt: r.created_at,
    })),
    total,
    page: safePage,
    totalPages,
  };
}

export function listProvidersAdmin() {
  const db = getDb();
  const configs = db.prepare('SELECT * FROM provider_configs ORDER BY priority ASC').all();
  const dayPrefix = utcNow().slice(0, 10);
  const monthPrefix = utcNow().slice(0, 7);

  const envMap = {
    groq: process.env.GROQ_API_KEY || '',
    gemini: process.env.GEMINI_API_KEY || '',
    openai: process.env.OPENAI_API_KEY || '',
    serper: process.env.SERPER_API_KEY || '',
    brave: process.env.BRAVE_SEARCH_API_KEY || '',
  };

  const providers = configs.map((cfg) => {
    const aggAll = db
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) AS okCount,
                SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failCount,
                COALESCE(SUM(total_tokens), 0) AS tokens,
                COALESCE(SUM(estimated_cost_usd), 0) AS costUsd,
                COALESCE(AVG(latency_ms), 0) AS avgLatencyMs
         FROM ai_usage_logs WHERE provider = ?`,
      )
      .get(cfg.provider);
    const dayReq = db
      .prepare('SELECT COUNT(*) AS c FROM ai_usage_logs WHERE provider = ? AND created_at LIKE ?')
      .get(cfg.provider, `${dayPrefix}%`)?.c || 0;
    const monthCost = db
      .prepare('SELECT COALESCE(SUM(estimated_cost_usd), 0) AS c FROM ai_usage_logs WHERE provider = ? AND created_at LIKE ?')
      .get(cfg.provider, `${monthPrefix}%`)?.c || 0;

    return {
      provider: cfg.provider,
      modelName: cfg.model_name,
      priority: cfg.priority,
      enabled: Boolean(cfg.enabled),
      fallbackProvider: cfg.fallback_provider,
      dailyLimit: cfg.daily_limit,
      monthlyBudgetUsd: cfg.monthly_budget_usd,
      costPer1mTokensUsd: cfg.cost_per_1m_tokens_usd,
      costPerRequestUsd: cfg.cost_per_request_usd,
      keyStatus: maskKey(envMap[cfg.provider] || ''),
      available: Boolean(envMap[cfg.provider]) && Boolean(cfg.enabled),
      totalRequests: Number(aggAll?.total || 0),
      successfulRequests: Number(aggAll?.okCount || 0),
      failedRequests: Number(aggAll?.failCount || 0),
      totalTokens: Number(aggAll?.tokens || 0),
      estimatedCostUsd: Number(Number(aggAll?.costUsd || 0).toFixed(4)),
      avgResponseMs: Math.round(Number(aggAll?.avgLatencyMs || 0)),
      dailyRequests: Number(dayReq),
      monthlyCostUsd: Number(Number(monthCost).toFixed(4)),
      updatedAt: cfg.updated_at,
    };
  });

  return { providers };
}

export function updateProviderConfigAdmin(provider, patch = {}, adminUser) {
  const db = getDb();
  const clean = String(provider || '').toLowerCase();
  const existing = db.prepare('SELECT * FROM provider_configs WHERE provider = ?').get(clean);
  if (!existing) return { ok: false, error: 'Provider not found' };
  const now = utcNow();

  db.prepare(
    `UPDATE provider_configs SET
       priority = ?, model_name = ?, enabled = ?, fallback_provider = ?,
       daily_limit = ?, monthly_budget_usd = ?, updated_by = ?, updated_at = ?
     WHERE provider = ?`,
  ).run(
    Number(patch.priority ?? existing.priority),
    String(patch.modelName ?? existing.model_name),
    patch.enabled !== undefined ? (patch.enabled ? 1 : 0) : existing.enabled,
    String(patch.fallbackProvider ?? existing.fallback_provider),
    Number(patch.dailyLimit ?? existing.daily_limit),
    Number(patch.monthlyBudgetUsd ?? existing.monthly_budget_usd),
    adminUser.email,
    now,
    clean,
  );

  recordAdminAudit({
    adminUserId: adminUser.id,
    adminEmail: adminUser.email,
    adminRole: adminUser.role,
    action: 'provider_config_updated',
    targetType: 'provider',
    targetId: clean,
    meta: patch,
  });

  return { ok: true, providers: listProvidersAdmin().providers };
}

export function getApiUsageAdmin({ limit = 50 } = {}) {
  const db = getDb();
  const totalCalls = db.prepare('SELECT COUNT(*) AS c FROM api_usage_logs').get()?.c || 0;
  const errorCalls = db.prepare('SELECT COUNT(*) AS c FROM api_usage_logs WHERE is_error = 1').get()?.c || 0;
  const avgDurationMs = Math.round(db.prepare('SELECT COALESCE(AVG(duration_ms), 0) AS a FROM api_usage_logs').get()?.a || 0);
  const topEndpoints = db
    .prepare(
      `SELECT method, path, COUNT(*) AS calls,
              SUM(is_error) AS errors,
              ROUND(AVG(duration_ms), 1) AS avgMs
       FROM api_usage_logs
       GROUP BY method, path ORDER BY calls DESC LIMIT 20`,
    )
    .all();
  const recentLogs = db
    .prepare('SELECT * FROM api_usage_logs ORDER BY created_at DESC LIMIT ?')
    .all(Math.max(1, Math.min(200, Number(limit) || 50)));

  return {
    stats: { totalCalls, errorCalls, avgDurationMs },
    topEndpoints,
    recentLogs,
  };
}

export function getExpensesAdmin() {
  const db = getDb();
  const dayPrefix = utcNow().slice(0, 10);
  const monthPrefix = utcNow().slice(0, 7);
  const settings = getPlatformSettings();

  const dailyCost = db.prepare('SELECT COALESCE(SUM(estimated_cost_usd), 0) AS c FROM ai_usage_logs WHERE created_at LIKE ?').get(`${dayPrefix}%`)?.c || 0;
  const monthlyCost = db.prepare('SELECT COALESCE(SUM(estimated_cost_usd), 0) AS c FROM ai_usage_logs WHERE created_at LIKE ?').get(`${monthPrefix}%`)?.c || 0;
  const totalResumes = db.prepare('SELECT COUNT(*) AS c FROM resumes').get()?.c || 0;
  const totalSearches = db.prepare("SELECT COUNT(*) AS c FROM ai_usage_logs WHERE operation = 'company_web_search'").get()?.c || 0;
  const totalAgentRuns = db.prepare('SELECT COUNT(*) AS c FROM agent_runs').get()?.c || 0;
  const totalUsers = db.prepare('SELECT COUNT(*) AS c FROM users').get()?.c || 0;

  const searchCost = db.prepare("SELECT COALESCE(SUM(estimated_cost_usd), 0) AS c FROM ai_usage_logs WHERE operation = 'company_web_search'").get()?.c || 0;
  const agentCost = db.prepare("SELECT COALESCE(SUM(estimated_cost_usd), 0) AS c FROM ai_usage_logs WHERE operation = 'agent_tailoring'").get()?.c || 0;

  const byProvider = db
    .prepare(
      `SELECT provider, COUNT(*) AS requests, COALESCE(SUM(total_tokens), 0) AS tokens,
              COALESCE(SUM(estimated_cost_usd), 0) AS costUsd
       FROM ai_usage_logs GROUP BY provider ORDER BY costUsd DESC`,
    )
    .all();

  const topUsers = db
    .prepare(
      `SELECT a.user_id AS userId, COALESCE(u.name, 'System') AS name, COALESCE(u.email, '') AS email,
              COUNT(*) AS requests, COALESCE(SUM(a.total_tokens), 0) AS tokens,
              COALESCE(SUM(a.estimated_cost_usd), 0) AS costUsd
       FROM ai_usage_logs a LEFT JOIN users u ON u.id = a.user_id
       WHERE a.user_id != ''
       GROUP BY a.user_id ORDER BY costUsd DESC, requests DESC LIMIT 15`,
    )
    .all();

  const monthlyBudget = Number(settings.globalMonthlyBudgetUsd || 100);
  const pct = monthlyBudget > 0 ? Math.round((Number(monthlyCost) / monthlyBudget) * 100) : 0;

  return {
    summary: {
      dailyCostUsd: Number(Number(dailyCost).toFixed(4)),
      monthlyCostUsd: Number(Number(monthlyCost).toFixed(4)),
      monthlyBudgetUsd: monthlyBudget,
      budgetUsedPercent: pct,
      budgetAlert: pct >= Number(settings.budgetAlertPercent || 80),
      costPerResumeUsd: totalResumes ? Number((Number(agentCost) / totalResumes).toFixed(5)) : 0,
      costPerSearchUsd: totalSearches ? Number((Number(searchCost) / totalSearches).toFixed(5)) : 0,
      costPerAgentRunUsd: totalAgentRuns ? Number((Number(agentCost) / totalAgentRuns).toFixed(5)) : 0,
      avgCostPerUserUsd: totalUsers ? Number((Number(monthlyCost) / totalUsers).toFixed(5)) : 0,
    },
    byProvider,
    topUsers,
  };
}

export function buildCsvExport(type = 'expenses') {
  const db = getDb();
  if (type === 'users') {
    const rows = listUsersAdmin({ page: 1, limit: 1000 }).users;
    return toCsv(
      ['id', 'name', 'email', 'role', 'status', 'emailVerified', 'planId', 'profileCompletion', 'resumeCount', 'jobCount', 'applicationCount', 'aiRequestsCount', 'aiCostUsd', 'createdAt'],
      rows,
    );
  }
  if (type === 'jobs') {
    const rows = db.prepare('SELECT id, company, title, source, location, match_score, status, is_expired, discovered_at FROM jobs ORDER BY discovered_at DESC LIMIT 2000').all();
    return toCsv(['id', 'company', 'title', 'source', 'location', 'match_score', 'status', 'is_expired', 'discovered_at'], rows);
  }
  if (type === 'emails') {
    const rows = db
      .prepare('SELECT id, company, title, platform, status, attachment_format, sent_at, created_at FROM outreach_items ORDER BY created_at DESC LIMIT 2000')
      .all();
    return toCsv(['id', 'company', 'title', 'platform', 'status', 'attachment_format', 'sent_at', 'created_at'], rows);
  }
  if (type === 'audit') {
    const rows = db.prepare('SELECT id, admin_email, admin_role, action, target_type, target_id, reason, created_at FROM admin_audit_logs ORDER BY created_at DESC LIMIT 2000').all();
    return toCsv(['id', 'admin_email', 'admin_role', 'action', 'target_type', 'target_id', 'reason', 'created_at'], rows);
  }
  const rows = db
    .prepare('SELECT id, user_id, provider, model, operation, status, total_tokens, estimated_cost_usd, latency_ms, created_at FROM ai_usage_logs ORDER BY created_at DESC LIMIT 2000')
    .all();
  return toCsv(['id', 'user_id', 'provider', 'model', 'operation', 'status', 'total_tokens', 'estimated_cost_usd', 'latency_ms', 'created_at'], rows);
}

export function getEmailsAndApplicationsAdmin() {
  const db = getDb();
  const totalGenerated = db.prepare("SELECT COUNT(*) AS c FROM outreach_items WHERE email_body != ''").get()?.c || 0;
  const sentCount = db.prepare('SELECT COUNT(*) AS c FROM outreach_items WHERE sent_at IS NOT NULL').get()?.c || 0;
  const pendingCount = db.prepare("SELECT COUNT(*) AS c FROM outreach_items WHERE status = 'pending_review'").get()?.c || 0;
  const failedAttempts = db.prepare("SELECT COUNT(*) AS c FROM send_attempts WHERE status = 'failed'").get()?.c || 0;
  const okAttempts = db.prepare("SELECT COUNT(*) AS c FROM send_attempts WHERE status = 'sent'").get()?.c || 0;

  // Never expose private SMTP passwords or email bodies; expose metadata only
  const recentEmails = db
    .prepare(
      `SELECT o.id, o.company, o.title, o.platform, o.status, o.attachment_format, o.sent_at, o.created_at,
              u.email AS user_email
       FROM outreach_items o LEFT JOIN users u ON u.id = o.user_id
       ORDER BY o.created_at DESC LIMIT 40`,
    )
    .all();

  const userAppCounts = db
    .prepare(
      `SELECT u.id AS userId, u.name, u.email,
              COUNT(j.id) AS totalJobs,
              SUM(CASE WHEN j.status = 'applied' THEN 1 ELSE 0 END) AS appliedCount,
              (SELECT COUNT(*) FROM outreach_items o WHERE o.user_id = u.id AND o.sent_at IS NOT NULL) AS emailsSent
       FROM users u LEFT JOIN jobs j ON j.user_id = u.id
       GROUP BY u.id ORDER BY appliedCount DESC, emailsSent DESC LIMIT 40`,
    )
    .all();

  return {
    stats: {
      totalGenerated,
      sentCount,
      pendingCount,
      successfulDeliveries: okAttempts,
      failedDeliveries: failedAttempts,
    },
    recentEmails,
    userAppCounts,
  };
}

export function getExtensionAdmin() {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT et.*, u.name AS user_name, u.email AS user_email
       FROM extension_telemetry et LEFT JOIN users u ON u.id = et.user_id
       ORDER BY et.updated_at DESC`,
    )
    .all();
  return {
    stats: {
      totalUsers: rows.length,
      connectedUsers: rows.filter((r) => r.connected).length,
      totalCaptures: rows.reduce((s, r) => s + Number(r.captures_count || 0), 0),
      totalMatches: rows.reduce((s, r) => s + Number(r.match_requests || 0), 0),
      totalResumes: rows.reduce((s, r) => s + Number(r.resume_requests || 0), 0),
      totalErrors: rows.reduce((s, r) => s + Number(r.error_count || 0), 0),
    },
    installations: rows,
  };
}

export function listPlansAdmin() {
  const db = getDb();
  return db
    .prepare('SELECT * FROM subscription_plans ORDER BY price_monthly_usd ASC')
    .all()
    .map((p) => ({
      id: p.id,
      name: p.name,
      priceMonthlyUsd: p.price_monthly_usd,
      dailyJobLimit: p.daily_job_limit,
      monthlyResumeLimit: p.monthly_resume_limit,
      monthlyAiLimit: p.monthly_ai_limit,
      monthlyEmailLimit: p.monthly_email_limit,
      monthlyAppLimit: p.monthly_app_limit,
      trialDays: p.trial_days,
      features: JSON.parse(p.features_json || '[]'),
      isActive: Boolean(p.is_active),
      updatedAt: p.updated_at,
    }));
}

export function upsertPlanAdmin(planId, patch = {}, adminUser) {
  const db = getDb();
  const cleanId = String(planId || patch.id || '').trim().toLowerCase();
  if (!cleanId) return { ok: false, error: 'Plan ID required' };
  const existing = db.prepare('SELECT * FROM subscription_plans WHERE id = ?').get(cleanId);
  const now = utcNow();

  db.prepare(
    `INSERT INTO subscription_plans(
      id, name, price_monthly_usd, daily_job_limit, monthly_resume_limit, monthly_ai_limit,
      monthly_email_limit, monthly_app_limit, trial_days, features_json, is_active, updated_at
    ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      price_monthly_usd = excluded.price_monthly_usd,
      daily_job_limit = excluded.daily_job_limit,
      monthly_resume_limit = excluded.monthly_resume_limit,
      monthly_ai_limit = excluded.monthly_ai_limit,
      monthly_email_limit = excluded.monthly_email_limit,
      monthly_app_limit = excluded.monthly_app_limit,
      trial_days = excluded.trial_days,
      features_json = excluded.features_json,
      is_active = excluded.is_active,
      updated_at = excluded.updated_at`,
  ).run(
    cleanId,
    String(patch.name ?? existing?.name ?? cleanId),
    Number(patch.priceMonthlyUsd ?? existing?.price_monthly_usd ?? 0),
    Number(patch.dailyJobLimit ?? existing?.daily_job_limit ?? 50),
    Number(patch.monthlyResumeLimit ?? existing?.monthly_resume_limit ?? 100),
    Number(patch.monthlyAiLimit ?? existing?.monthly_ai_limit ?? 300),
    Number(patch.monthlyEmailLimit ?? existing?.monthly_email_limit ?? 150),
    Number(patch.monthlyAppLimit ?? existing?.monthly_app_limit ?? 150),
    Number(patch.trialDays ?? existing?.trial_days ?? 0),
    JSON.stringify(Array.isArray(patch.features) ? patch.features : JSON.parse(existing?.features_json || '[]')),
    patch.isActive !== undefined ? (patch.isActive ? 1 : 0) : existing?.is_active ?? 1,
    now,
  );

  recordAdminAudit({
    adminUserId: adminUser.id,
    adminEmail: adminUser.email,
    adminRole: adminUser.role,
    action: 'plan_updated',
    targetType: 'subscription_plan',
    targetId: cleanId,
    meta: patch,
  });

  return { ok: true, plans: listPlansAdmin() };
}

export function getPaymentsAdmin() {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT us.*, u.name AS user_name, u.email AS user_email, sp.name AS plan_name, sp.price_monthly_usd
       FROM user_subscriptions us
       JOIN users u ON u.id = us.user_id
       LEFT JOIN subscription_plans sp ON sp.id = us.plan_id
       ORDER BY us.amount_paid_usd DESC, us.updated_at DESC`,
    )
    .all();
  const totalRevenueUsd = rows.reduce((s, r) => s + Number(r.amount_paid_usd || 0), 0);
  const activePaid = rows.filter((r) => Number(r.amount_paid_usd || 0) > 0).length;
  return { totalRevenueUsd: Number(totalRevenueUsd.toFixed(2)), activePaidCount: activePaid, records: rows };
}

export function getSystemHealthAdmin() {
  const db = getDb();
  let dbConnected = false;
  try {
    db.prepare('SELECT 1 AS ok').get();
    dbConnected = true;
  } catch {
    dbConnected = false;
  }

  const mem = process.memoryUsage();
  const avgApiMs = Math.round(db.prepare('SELECT COALESCE(AVG(duration_ms), 0) AS a FROM api_usage_logs').get()?.a || 0);
  const totalApi = db.prepare('SELECT COUNT(*) AS c FROM api_usage_logs').get()?.c || 0;
  const errApi = db.prepare('SELECT COUNT(*) AS c FROM api_usage_logs WHERE is_error = 1').get()?.c || 0;
  const pendingDiscovery = db.prepare("SELECT COUNT(*) AS c FROM discovery_jobs WHERE status IN ('queued', 'running')").get()?.c || 0;
  const failedDiscovery = db.prepare("SELECT COUNT(*) AS c FROM discovery_jobs WHERE status = 'failed'").get()?.c || 0;
  const lastSchedRun = db.prepare("SELECT MAX(last_run_at) AS t FROM discovery_schedules WHERE last_status = 'completed'").get()?.t || null;
  const events = db.prepare('SELECT * FROM system_events ORDER BY created_at DESC LIMIT 30').all();

  return {
    backendStatus: 'healthy',
    databaseConnected: dbConnected,
    uptimeSec: Math.round(process.uptime()),
    memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
    heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
    cpuCount: os.cpus().length,
    avgApiResponseMs: avgApiMs,
    apiErrorRatePct: totalApi ? Number(((errApi / totalApi) * 100).toFixed(2)) : 0,
    pendingDiscoveryQueue: pendingDiscovery,
    failedDiscoveryJobs: failedDiscovery,
    lastScheduledTaskAt: lastSchedRun,
    recentEvents: events,
  };
}

export function getBackgroundJobsAdmin() {
  const db = getDb();
  const discoveryJobs = db
    .prepare(
      `SELECT dj.*, u.email AS user_email
       FROM discovery_jobs dj LEFT JOIN users u ON u.id = dj.user_id
       ORDER BY dj.created_at DESC LIMIT 40`,
    )
    .all();
  const schedules = db
    .prepare(
      `SELECT ds.*, u.email AS user_email
       FROM discovery_schedules ds LEFT JOIN users u ON u.id = ds.user_id
       ORDER BY ds.updated_at DESC LIMIT 40`,
    )
    .all();
  return { discoveryJobs, schedules };
}

export function broadcastNotificationAdmin({ title, message, kind = 'announcement', userIds = [] }, adminUser) {
  const db = getDb();
  const targets = Array.isArray(userIds) && userIds.length
    ? userIds
    : db.prepare("SELECT id FROM users WHERE status = 'active'").all().map((r) => r.id);

  let sentCount = 0;
  for (const uid of targets) {
    createNotification(uid, { kind, title, message, meta: { fromAdmin: adminUser.email } });
    sentCount += 1;
  }

  recordAdminAudit({
    adminUserId: adminUser.id,
    adminEmail: adminUser.email,
    adminRole: adminUser.role,
    action: 'notification_broadcast',
    targetType: 'notification',
    targetId: kind,
    meta: { title, sentCount },
  });

  return { sentCount };
}

export function listBroadcastHistoryAdmin() {
  return getDb()
    .prepare(
      `SELECT n.id, n.kind, n.title, n.message, n.is_read, n.created_at, u.email AS user_email
       FROM notifications n LEFT JOIN users u ON u.id = n.user_id
       ORDER BY n.created_at DESC LIMIT 60`,
    )
    .all();
}

export function listNotificationTemplatesAdmin() {
  return getDb().prepare('SELECT * FROM notification_templates ORDER BY name ASC').all();
}

export function upsertNotificationTemplateAdmin(patch = {}, adminUser) {
  const db = getDb();
  const id = String(patch.id || crypto.randomUUID());
  const now = utcNow();
  db.prepare(
    `INSERT INTO notification_templates(id, name, kind, subject, body, updated_by, updated_at)
     VALUES(?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name, kind = excluded.kind, subject = excluded.subject, body = excluded.body,
       updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
  ).run(id, String(patch.name || 'Template'), String(patch.kind || 'announcement'), String(patch.subject || ''), String(patch.body || ''), adminUser.email, now);
  return listNotificationTemplatesAdmin();
}

export function listAdminsAdmin() {
  const db = getDb();
  const admins = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.status, u.last_login_at, u.created_at,
              a.granted_by, a.is_active
       FROM users u LEFT JOIN admins a ON a.user_id = u.id
       WHERE u.role != 'user' OR a.user_id IS NOT NULL
       ORDER BY u.created_at DESC`,
    )
    .all()
    .map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      role: r.role || 'user',
      status: r.status || 'active',
      permissions: getPermissionsForRole(r.role || 'user'),
      grantedBy: r.granted_by || 'system',
      lastLoginAt: r.last_login_at,
      createdAt: r.created_at,
    }));
  const roles = db.prepare('SELECT * FROM roles').all().map((r) => ({
    name: r.name,
    description: r.description,
    permissions: JSON.parse(r.permissions_json || '[]'),
  }));
  return { admins, roles };
}

export function assignAdminRoleAdmin(userId, role, adminUser, reason = '') {
  if (!['super_admin', 'admin', 'support_admin', 'analytics_admin', 'user'].includes(role)) {
    return { ok: false, error: 'Invalid role' };
  }
  const target = findUserById(userId);
  if (!target) return { ok: false, error: 'User not found' };
  if (userId === adminUser.id && role !== 'super_admin') {
    return { ok: false, error: 'Super Admin cannot demote their own active account.' };
  }
  const db = getDb();
  const now = utcNow();
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, userId);
  if (role === 'user') {
    db.prepare('DELETE FROM admins WHERE user_id = ?').run(userId);
  } else {
    db.prepare(
      `INSERT INTO admins(user_id, role, granted_by, is_active, created_at, updated_at)
       VALUES(?, ?, ?, 1, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET role = excluded.role, granted_by = excluded.granted_by, is_active = 1, updated_at = excluded.updated_at`,
    ).run(userId, role, adminUser.email, now, now);
  }
  recordAdminAudit({
    adminUserId: adminUser.id,
    adminEmail: adminUser.email,
    adminRole: adminUser.role,
    action: 'admin_role_changed',
    targetType: 'user',
    targetId: userId,
    reason,
    meta: { email: target.email, nextRole: role },
  });
  return { ok: true, admins: listAdminsAdmin().admins };
}

export function listAdminAuditLogsAdmin({ page = 1, limit = 30, q = '' } = {}) {
  const rows = getDb().prepare('SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 500').all();
  const cleanQ = String(q || '').trim().toLowerCase();
  const filtered = cleanQ
    ? rows.filter((r) => `${r.admin_email} ${r.action} ${r.target_type} ${r.reason}`.toLowerCase().includes(cleanQ))
    : rows;
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 30));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.max(1, Math.min(totalPages, Number(page) || 1));
  return {
    logs: filtered.slice((safePage - 1) * safeLimit, safePage * safeLimit).map((r) => ({
      ...r,
      meta: JSON.parse(r.meta_json || '{}'),
    })),
    total,
    page: safePage,
    totalPages,
  };
}

export function updatePlatformSettingsAdmin(patch = {}, adminUser) {
  const cur = getPlatformSettings();
  const next = { ...cur, ...patch };
  const now = utcNow();
  getDb()
    .prepare(
      `INSERT INTO platform_settings(key, value_json, updated_by, updated_at)
       VALUES('global', ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
    )
    .run(JSON.stringify(next), adminUser.email, now);
  recordAdminAudit({
    adminUserId: adminUser.id,
    adminEmail: adminUser.email,
    adminRole: adminUser.role,
    action: 'platform_settings_updated',
    targetType: 'platform_settings',
    targetId: 'global',
    meta: next,
  });
  recordSystemEvent({
    severity: next.maintenanceMode ? 'warning' : 'info',
    component: 'platform',
    eventType: 'settings_updated',
    message: `Platform settings updated by ${adminUser.email}`,
  });
  return next;
}

export function listCompaniesAdmin({ q = '', status = 'all', page = 1, limit = 25 } = {}) {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM verified_companies ORDER BY updated_at DESC').all();
  const cleanQ = String(q || '').trim().toLowerCase();
  const filtered = rows.filter((r) => {
    if (status === 'blocked' && !r.is_blocked) return false;
    if (status && !['all', 'blocked'].includes(status) && r.verification_status !== status) return false;
    if (cleanQ && !`${r.name} ${r.domain} ${r.industry} ${r.headquarters}`.toLowerCase().includes(cleanQ)) return false;
    return true;
  });
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 25));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.max(1, Math.min(totalPages, Number(page) || 1));
  const companies = filtered.slice((safePage - 1) * safeLimit, safePage * safeLimit).map((r) => ({
    id: r.id,
    name: r.name,
    domain: r.domain,
    officialWebsite: r.official_website,
    careerPageUrl: r.career_page_url,
    atsProvider: r.ats_provider,
    atsBoardUrl: r.ats_board_url,
    industry: r.industry,
    companySize: r.company_size,
    companyStage: r.company_stage,
    headquarters: r.headquarters,
    locations: JSON.parse(r.locations_json || '[]'),
    verificationStatus: r.verification_status,
    verificationEvidence: r.verification_evidence,
    verifiedBy: r.verified_by,
    isBlocked: Boolean(r.is_blocked),
    lastVerifiedAt: r.last_verified_at,
    updatedAt: r.updated_at,
  }));
  return { companies, total, page: safePage, totalPages };
}

export function getAdminJobById(jobId) {
  return getDb().prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);
}

export function deleteAdminJobById(jobId, adminUser) {
  const row = getAdminJobById(jobId);
  if (!row) return false;
  getDb().prepare('DELETE FROM jobs WHERE id = ?').run(jobId);
  recordAdminAudit({
    adminUserId: adminUser.id,
    adminEmail: adminUser.email,
    adminRole: adminUser.role,
    action: 'admin_job_deleted',
    targetType: 'job',
    targetId: jobId,
    meta: { title: row.title, company: row.company },
  });
  return true;
}

export function updateAdminJobVerification(jobId, { isExpired, activeStatus, checkedAt }, adminUser) {
  const row = getAdminJobById(jobId);
  if (!row) return null;
  getDb()
    .prepare('UPDATE jobs SET is_expired = ?, active_status = ?, last_verified_at = ?, updated_at = ? WHERE id = ?')
    .run(isExpired ? 1 : 0, String(activeStatus || 'verified'), checkedAt || utcNow(), utcNow(), jobId);
  recordAdminAudit({
    adminUserId: adminUser.id,
    adminEmail: adminUser.email,
    adminRole: adminUser.role,
    action: 'admin_job_revalidated',
    targetType: 'job',
    targetId: jobId,
    meta: { isExpired: Boolean(isExpired), activeStatus },
  });
  return getAdminJobById(jobId);
}

export function getAdminDiscoveryJobRow(jobId) {
  return getDb().prepare('SELECT * FROM discovery_jobs WHERE id = ?').get(jobId);
}

export function cancelDiscoveryJobAdmin(jobId, adminUser) {
  const row = getDb().prepare('SELECT * FROM discovery_jobs WHERE id = ?').get(jobId);
  if (!row) return null;
  const now = utcNow();
  getDb()
    .prepare("UPDATE discovery_jobs SET status = 'cancelled', cancelled = 1, current_stage = 'cancelled', updated_at = ? WHERE id = ?")
    .run(now, jobId);
  recordAdminAudit({
    adminUserId: adminUser.id,
    adminEmail: adminUser.email,
    adminRole: adminUser.role,
    action: 'admin_background_job_cancelled',
    targetType: 'discovery_job',
    targetId: jobId,
  });
  return getDb().prepare('SELECT * FROM discovery_jobs WHERE id = ?').get(jobId);
}
