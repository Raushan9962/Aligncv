import { Router } from 'express';
import {
  adminLogin,
  adminsList,
  agentRunsOverview,
  apiUsageOverview,
  assignAdminRole,
  auditLogsList,
  backgroundJobs,
  broadcastNotification,
  cancelBackgroundDiscoveryAdmin,
  changeUserStatus,
  companiesList,
  companyHistory,
  emailsAndApplications,
  expensesOverview,
  exportCsvReport,
  extensionOverview,
  inspectResume,
  jobDiscoveryOverview,
  liveUsers,
  notificationsOverview,
  notifySingleUser,
  overview,
  paymentsOverview,
  plansList,
  platformSettingsGet,
  platformSettingsPut,
  providersList,
  recheckCompany,
  removeAdminJob,
  removeCompany,
  removeUserAccount,
  resumesOverview,
  retryBackgroundDiscoveryAdmin,
  revalidateAdminJob,
  runSchedulerTickNow,
  saveCompany,
  saveNotificationTemplate,
  savePlan,
  systemHealth,
  updateProvider,
  updateUserSubscription,
  userActivities,
  userDetail,
  usersList,
} from '../controllers/adminController.js';
import { requireAdmin, requireAuth, requirePermission, requireSuperAdmin } from '../middleware/auth.js';

const router = Router();

router.post('/auth/login', adminLogin);

router.use(requireAuth, requireAdmin);

router.get('/overview', requirePermission('overview:read'), overview);
router.get('/live', requirePermission('live:read'), liveUsers);

router.get('/users', requirePermission('users:read'), usersList);
router.get('/users/:id', requirePermission('users:read'), userDetail);
router.patch('/users/:id/status', requirePermission('users:write'), changeUserStatus);
router.patch('/users/:id/subscription', requirePermission('users:support'), updateUserSubscription);
router.post('/users/:id/notify', requirePermission('notifications:write'), notifySingleUser);
router.delete('/users/:id', requireSuperAdmin, removeUserAccount);

router.get('/activities', requirePermission('overview:read'), userActivities);
router.get('/jobs', requirePermission('jobs:read'), jobDiscoveryOverview);
router.delete('/jobs/:id', requirePermission('jobs:manage'), removeAdminJob);
router.post('/jobs/:id/revalidate', requirePermission('jobs:manage'), revalidateAdminJob);
router.get('/companies', requirePermission('jobs:read'), companiesList);
router.post('/companies', requirePermission('jobs:manage'), saveCompany);
router.put('/companies/:id', requirePermission('jobs:manage'), saveCompany);
router.delete('/companies/:id', requirePermission('jobs:manage'), removeCompany);
router.post('/companies/:id/recheck', requirePermission('jobs:manage'), recheckCompany);
router.get('/companies/:id/history', requirePermission('jobs:read'), companyHistory);

router.get('/resumes', requirePermission('resumes:meta'), resumesOverview);
router.post('/resumes/:id/inspect', requirePermission('resumes:inspect'), inspectResume);

router.get('/agents', requirePermission('agents:read'), agentRunsOverview);
router.get('/providers', requirePermission('providers:read'), providersList);
router.put('/providers/:provider', requireSuperAdmin, updateProvider);

router.get('/api-usage', requirePermission('usage:read'), apiUsageOverview);
router.get('/expenses', requirePermission('expenses:read'), expensesOverview);
router.get('/expenses/export.csv', requirePermission('reports:read'), exportCsvReport);
router.get('/reports/export.csv', requirePermission('reports:read'), exportCsvReport);

router.get('/emails', requirePermission('emails:read'), emailsAndApplications);
router.get('/applications', requirePermission('emails:read'), emailsAndApplications);
router.get('/extension', requirePermission('extension:read'), extensionOverview);

router.get('/plans', requirePermission('overview:read'), plansList);
router.post('/plans', requirePermission('plans:write'), savePlan);
router.put('/plans/:id', requirePermission('plans:write'), savePlan);
router.get('/payments', requirePermission('payments:read'), paymentsOverview);

router.get('/system-health', requirePermission('health:read'), systemHealth);
router.get('/background-jobs', requirePermission('overview:read'), backgroundJobs);
router.post('/background-jobs/tick', requirePermission('background:write'), runSchedulerTickNow);
router.post('/background-jobs/:jobId/cancel', requirePermission('background:write'), cancelBackgroundDiscoveryAdmin);
router.post('/background-jobs/:jobId/retry', requirePermission('background:write'), retryBackgroundDiscoveryAdmin);

router.get('/notifications', requirePermission('overview:read'), notificationsOverview);
router.post('/notifications/broadcast', requirePermission('notifications:write'), broadcastNotification);
router.post('/notification-templates', requirePermission('notifications:write'), saveNotificationTemplate);

router.get('/admins', requireSuperAdmin, adminsList);
router.put('/admins/:userId/role', requireSuperAdmin, assignAdminRole);

router.get('/audit-logs', requirePermission('audit:read'), auditLogsList);

router.get('/settings', requireSuperAdmin, platformSettingsGet);
router.put('/settings', requireSuperAdmin, platformSettingsPut);

export default router;
