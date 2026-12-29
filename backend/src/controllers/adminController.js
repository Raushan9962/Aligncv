import { createSession, findUserByEmail, normalizeEmail, verifyPassword } from '../models/userModel.js';
import {
  assignAdminRoleAdmin,
  broadcastNotificationAdmin,
  buildCsvExport,
  deleteUserAdmin,
  getAdminOverview,
  getApiUsageAdmin,
  getBackgroundJobsAdmin,
  getEmailsAndApplicationsAdmin,
  getExpensesAdmin,
  getExtensionAdmin,
  getJobDiscoveryAdmin,
  getLiveUsersData,
  getPaymentsAdmin,
  getSystemHealthAdmin,
  getUserDetailAdmin,
  inspectResumeWithAudit,
  listAdminAuditLogsAdmin,
  listAdminsAdmin,
  listAgentRunsAdmin,
  listBroadcastHistoryAdmin,
  listNotificationTemplatesAdmin,
  listPlansAdmin,
  listProvidersAdmin,
  listResumesAdmin,
  listUserActivitiesAdmin,
  listUsersAdmin,
  sendAdminNotificationToUser,
  updatePlatformSettingsAdmin,
  updateProviderConfigAdmin,
  updateUserStatusAdmin,
  updateUserSubscriptionAdmin,
  upsertNotificationTemplateAdmin,
  upsertPlanAdmin,
} from '../models/adminModel.js';
import { runDueDiscoverySchedulesTick } from '../services/discoveryService.js';
import {
  getPermissionsForRole,
  getPlatformSettings,
  recordAdminAudit,
  recordExtensionTelemetry,
  recordUserActivity,
} from '../services/telemetryService.js';

export function adminLogin(req, res) {
  const email = normalizeEmail(req.body?.email);
  const password = String(req.body?.password || '');
  if (!email || !password) {
    res.status(422).json({ detail: 'Email and password are required.' });
    return;
  }
  const row = findUserByEmail(email);
  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ detail: 'Invalid admin credentials.' });
    return;
  }
  if (!['super_admin', 'admin', 'support_admin', 'analytics_admin'].includes(row.role || 'user')) {
    res.status(403).json({ detail: 'This account does not have administrator privileges.' });
    return;
  }
  if (row.status && row.status !== 'active') {
    res.status(403).json({ detail: `Admin account is ${row.status}.` });
    return;
  }
  const token = createSession(row.id, {
    currentFeature: 'admin_portal',
    clientType: 'web_admin',
    ipHint: String(req.ip || '').slice(0, 48),
    userAgent: req.headers['user-agent'] || '',
  });
  recordAdminAudit({
    adminUserId: row.id,
    adminEmail: row.email,
    adminRole: row.role,
    action: 'admin_login',
    targetType: 'session',
    targetId: row.id,
  });
  recordUserActivity(row.id, { eventType: 'admin_login', feature: 'admin_portal' });
  res.json({
    token,
    user: {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      status: row.status || 'active',
      permissions: getPermissionsForRole(row.role),
      createdAt: row.created_at,
    },
  });
}

export function overview(req, res) {
  const range = ['day', 'week', 'month', 'year'].includes(req.query?.range) ? req.query.range : 'month';
  res.json(getAdminOverview({ range }));
}

export function liveUsers(_req, res) {
  res.json(getLiveUsersData());
}

export function usersList(req, res) {
  res.json(
    listUsersAdmin({
      q: req.query?.q,
      status: req.query?.status,
      verified: req.query?.verified,
      planId: req.query?.planId,
      role: req.query?.role,
      page: req.query?.page,
      limit: req.query?.limit,
    }),
  );
}

export function userDetail(req, res) {
  const detail = getUserDetailAdmin(req.params.id);
  if (!detail) {
    res.status(404).json({ detail: 'User not found' });
    return;
  }
  res.json(detail);
}

export function changeUserStatus(req, res) {
  const out = updateUserStatusAdmin(req.params.id, String(req.body?.status || ''), req.user, String(req.body?.reason || ''));
  if (!out.ok) {
    const status = out.error === 'User not found' ? 404 : out.error?.includes('Super Admin') ? 403 : 422;
    res.status(status).json({ detail: out.error });
    return;
  }
  res.json({ user: out.user });
}

export function updateUserSubscription(req, res) {
  const out = updateUserSubscriptionAdmin(req.params.id, req.body || {}, req.user);
  if (!out.ok) {
    res.status(404).json({ detail: out.error });
    return;
  }
  res.json({ subscription: out.subscription });
}

export function notifySingleUser(req, res) {
  const title = String(req.body?.title || '').trim();
  const message = String(req.body?.message || '').trim();
  if (!title) {
    res.status(422).json({ detail: 'Notification title is required.' });
    return;
  }
  const out = sendAdminNotificationToUser(req.params.id, { title, message, kind: req.body?.kind || 'admin_notice' }, req.user);
  if (!out.ok) {
    res.status(404).json({ detail: out.error });
    return;
  }
  res.json({ notification: out.notification });
}

export function removeUserAccount(req, res) {
  const out = deleteUserAdmin(req.params.id, req.user, String(req.body?.reason || req.query?.reason || 'Admin deletion'));
  if (!out.ok) {
    res.status(out.error?.includes('not found') ? 404 : 400).json({ detail: out.error });
    return;
  }
  res.json({ deleted: true });
}

export function userActivities(req, res) {
  res.json(
    listUserActivitiesAdmin({
      q: req.query?.q,
      eventType: req.query?.eventType,
      userId: req.query?.userId,
      page: req.query?.page,
      limit: req.query?.limit,
    }),
  );
}

export function jobDiscoveryOverview(req, res) {
  res.json(getJobDiscoveryAdmin({ page: req.query?.page, limit: req.query?.limit, q: req.query?.q }));
}

export function resumesOverview(req, res) {
  res.json(listResumesAdmin({ page: req.query?.page, limit: req.query?.limit, q: req.query?.q }));
}

export function inspectResume(req, res) {
  const out = inspectResumeWithAudit(req.params.id, req.user, String(req.body?.reason || req.query?.reason || ''));
  if (!out.ok) {
    res.status(out.status || 400).json({ detail: out.error });
    return;
  }
  res.json({ resume: out.resume });
}

export function agentRunsOverview(req, res) {
  res.json(listAgentRunsAdmin({ page: req.query?.page, limit: req.query?.limit, status: req.query?.status }));
}

export function providersList(_req, res) {
  res.json(listProvidersAdmin());
}

export function updateProvider(req, res) {
  const out = updateProviderConfigAdmin(req.params.provider, req.body || {}, req.user);
  if (!out.ok) {
    res.status(404).json({ detail: out.error });
    return;
  }
  res.json({ providers: out.providers });
}

export function apiUsageOverview(req, res) {
  res.json(getApiUsageAdmin({ limit: req.query?.limit }));
}

export function expensesOverview(_req, res) {
  res.json(getExpensesAdmin());
}

export function exportCsvReport(req, res) {
  const type = String(req.query?.type || req.params?.type || 'expenses').toLowerCase();
  const csv = buildCsvExport(type);
  recordAdminAudit({
    adminUserId: req.user.id,
    adminEmail: req.user.email,
    adminRole: req.user.role,
    action: 'report_exported_csv',
    targetType: 'report',
    targetId: type,
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="aligncv_${type}_report.csv"`);
  res.send(csv);
}

export function emailsAndApplications(_req, res) {
  res.json(getEmailsAndApplicationsAdmin());
}

export function extensionOverview(_req, res) {
  res.json(getExtensionAdmin());
}

export function captureExtensionHeartbeat(req, res) {
  const out = recordExtensionTelemetry(req.user.id, {
    extensionVersion: String(req.body?.version || req.headers['x-aligncv-ext-version'] || '0.2.1'),
    connected: req.body?.connected !== undefined ? Boolean(req.body.connected) : true,
    captureInc: Number(req.body?.captureInc || 0),
    matchInc: Number(req.body?.matchInc || 0),
    resumeInc: Number(req.body?.resumeInc || 0),
    errorInc: Number(req.body?.errorInc || 0),
    lastError: req.body?.lastError,
  });
  res.json({ ok: true, telemetry: out });
}

export function plansList(_req, res) {
  res.json({ plans: listPlansAdmin() });
}

export function savePlan(req, res) {
  const out = upsertPlanAdmin(req.params.id || req.body?.id, req.body || {}, req.user);
  if (!out.ok) {
    res.status(422).json({ detail: out.error });
    return;
  }
  res.json({ plans: out.plans });
}

export function paymentsOverview(_req, res) {
  res.json(getPaymentsAdmin());
}

export function systemHealth(_req, res) {
  res.json(getSystemHealthAdmin());
}

export function backgroundJobs(_req, res) {
  res.json(getBackgroundJobsAdmin());
}

export async function runSchedulerTickNow(req, res, next) {
  try {
    const out = await runDueDiscoverySchedulesTick();
    recordAdminAudit({
      adminUserId: req.user.id,
      adminEmail: req.user.email,
      adminRole: req.user.role,
      action: 'scheduler_tick_triggered',
      targetType: 'background_jobs',
      targetId: 'discovery_scheduler',
      meta: { processed: out.length },
    });
    res.json({ ok: true, processed: out });
  } catch (err) {
    next(err);
  }
}

export function notificationsOverview(_req, res) {
  res.json({
    history: listBroadcastHistoryAdmin(),
    templates: listNotificationTemplatesAdmin(),
  });
}

export function broadcastNotification(req, res) {
  const title = String(req.body?.title || '').trim();
  const message = String(req.body?.message || '').trim();
  if (!title || !message) {
    res.status(422).json({ detail: 'Notification title and message are required.' });
    return;
  }
  const out = broadcastNotificationAdmin(
    {
      title,
      message,
      kind: String(req.body?.kind || 'announcement'),
      userIds: Array.isArray(req.body?.userIds) ? req.body.userIds : [],
    },
    req.user,
  );
  res.json(out);
}

export function saveNotificationTemplate(req, res) {
  const templates = upsertNotificationTemplateAdmin(req.body || {}, req.user);
  res.json({ templates });
}

export function adminsList(_req, res) {
  res.json(listAdminsAdmin());
}

export function assignAdminRole(req, res) {
  const out = assignAdminRoleAdmin(req.params.userId, String(req.body?.role || ''), req.user, String(req.body?.reason || ''));
  if (!out.ok) {
    res.status(out.error === 'User not found' ? 404 : 422).json({ detail: out.error });
    return;
  }
  res.json({ admins: out.admins });
}

export function auditLogsList(req, res) {
  res.json(listAdminAuditLogsAdmin({ page: req.query?.page, limit: req.query?.limit, q: req.query?.q }));
}

export function platformSettingsGet(_req, res) {
  res.json({ settings: getPlatformSettings() });
}

export function platformSettingsPut(req, res) {
  const settings = updatePlatformSettingsAdmin(req.body || {}, req.user);
  res.json({ settings });
}
