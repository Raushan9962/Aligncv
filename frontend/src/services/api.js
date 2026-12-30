const API_BASE = '/api';
const TOKEN_KEY = 'aligncv-auth-token';

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore storage errors in restricted contexts */
  }
}

async function request(path, options = {}) {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const contentType = response.headers.get('content-type') || '';
  const body = contentType.includes('application/json') ? await response.json() : await response.blob();
  if (!response.ok) {
    const message = typeof body === 'object' && body?.detail ? body.detail : `Request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return body;
}

export const api = {
  health: () => request('/health'),
  register: (payload) => request('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  login: (payload) => request('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  me: () => request('/auth/me'),
  logout: () => request('/auth/logout', { method: 'POST' }),
  verifyEmail: (token) => request('/auth/verify-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  }),
  resendVerification: () => request('/auth/resend-verification', { method: 'POST' }),
  forgotPassword: (email) => request('/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  }),
  resetPassword: (token, newPassword) => request('/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, newPassword }),
  }),
  listSessions: () => request('/auth/sessions'),
  revokeSession: (prefix) => request(`/auth/sessions/${encodeURIComponent(prefix)}`, { method: 'DELETE' }),
  deleteAccount: (password) => request('/auth/account', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  }),
  getProfile: () => request('/profile'),
  saveProfile: (profile, profileIsDemo = false) => request('/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile, profileIsDemo }),
  }),
  listProfiles: () => request('/profiles'),
  createProfile: (payload) => request('/profiles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  updateProfileItem: (id, payload) => request(`/profiles/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  activateProfile: (id) => request(`/profiles/${encodeURIComponent(id)}/activate`, { method: 'POST' }),
  deleteProfileItem: (id) => request(`/profiles/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  parseFile: (file) => {
    const form = new FormData();
    form.append('file', file);
    return request('/resume/parse', { method: 'POST', body: form });
  },
  checkAtsResume: (payload = {}) => {
    if (payload.file) {
      const form = new FormData();
      form.append('file', payload.file);
      if (payload.jdText) form.append('jdText', payload.jdText);
      if (payload.title) form.append('title', payload.title);
      return request('/resume/ats-check', { method: 'POST', body: form });
    }
    return request('/resume/ats-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },
  analyzeJob: (payload) => request('/jd/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  tailorResume: (payload) => request('/resume/tailor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  listResumes: async () => (await request('/resumes')).resumes || [],
  saveResume: (record) => request('/resumes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(record),
  }),
  deleteResume: (id) => request(`/resumes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  updateApplicationStatus: (id, applicationStatus) => request(`/resumes/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ applicationStatus }),
  }),
  downloadDocx: (id) => request(`/resumes/${encodeURIComponent(id)}/export.docx`),
  downloadPdf: (id) => request(`/resumes/${encodeURIComponent(id)}/export.pdf`),
  listCustomResumes: () => request('/custom-resumes'),
  uploadCustomResume: (file, label = '', makeDefault = true) => {
    const body = new FormData();
    body.append('file', file);
    if (label) body.append('label', label);
    body.append('makeDefault', String(makeDefault));
    return request('/custom-resumes', { method: 'POST', body });
  },
  setDefaultCustomResume: (id) => request(`/custom-resumes/${encodeURIComponent(id)}/default`, { method: 'PATCH' }),
  downloadCustomResume: (id) => requestBlob(`/custom-resumes/${encodeURIComponent(id)}/download`),
  deleteCustomResume: (id) => request(`/custom-resumes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  draftEmail: (payload) => request('/email/draft', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  sendEmail: (payload) => request('/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  getAgentSettings: () => request('/agent/settings'),
  saveAgentSettings: (payload) => request('/agent/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  getAgentRuns: () => request('/agent/runs'),
  cancelAgentRun: (id) => request(`/agent/runs/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
  getSources: () => request('/sources'),
  saveSources: (payload) => request('/sources', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  listJobs: (params = {}) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== false) sp.set(k, String(v));
    });
    const qs = sp.toString();
    return request(`/jobs${qs ? `?${qs}` : ''}`);
  },
  markJobExpired: (id, isExpired = true) => request(`/jobs/${encodeURIComponent(id)}/expire`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isExpired }),
  }),
  deleteJob: (id) => request(`/jobs/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  queueJob: (id) => request(`/jobs/${encodeURIComponent(id)}/queue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  }),
  listAuditEvents: (limit = 50) => request(`/audit/events?limit=${encodeURIComponent(limit)}`),
  discoverAgentJobs: (payload) => request('/agent/discover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  }),
  runAgent: (payload) => request('/agent/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  listOutreach: () => request('/outreach'),
  createOutreach: (payload) => request('/outreach', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  approveOutreachBatch: (ids, approved = true) => request('/outreach/approve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, approved }),
  }),
  cancelOutreachBatch: (batchId) => request(`/outreach/batches/${encodeURIComponent(batchId)}/cancel`, { method: 'POST' }),
  getSendAttempts: () => request('/outreach/attempts'),
  updateOutreach: (id, payload) => request(`/outreach/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  deleteOutreach: (id) => request(`/outreach/${id}`, {
    method: 'DELETE',
  }),
  sendOutreach: (id, payload) => request(`/outreach/${id}/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  }),
  sendAllOutreach: (payload) => request('/outreach/send-all', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  }),
  sendOutreachFollowUp: (id, payload) => request(`/outreach/${id}/followup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  }),
  discoverOutreachContact: (id, payload = {}) => request(`/outreach/${encodeURIComponent(id)}/discover-contact`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  refreshOutreachContact: (id, payload = {}) => request(`/outreach/${encodeURIComponent(id)}/refresh-contact`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  generateOutreachEmail: (id) => request(`/outreach/${encodeURIComponent(id)}/generate-email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  }),
  startBatchContactDiscovery: (payload = {}) => request('/outreach/discover-contacts-batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  getContactDiscoveryJob: (jobId) => request(`/outreach/contact-jobs/${encodeURIComponent(jobId)}`),
  listDiscoveredContacts: () => request('/outreach/contacts'),
  toggleSaveJob: (id, saved) => request(`/jobs/${encodeURIComponent(id)}/save`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(saved !== undefined ? { saved } : {}),
  }),
  updateJobStatus: (id, status) => request(`/jobs/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  }),
  hideJob: (id, hidden = true) => request(`/jobs/${encodeURIComponent(id)}/hide`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hidden }),
  }),
  reportJob: (id, reason = 'Incorrect or expired listing') => request(`/jobs/${encodeURIComponent(id)}/report`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  }),
  revalidateJob: (id) => request(`/jobs/${encodeURIComponent(id)}/revalidate`, { method: 'POST' }),
  getJobPreferences: () => request('/jobs/preferences'),
  saveJobPreferences: (payload = {}) => request('/jobs/preferences', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  getSearchHistory: (limit = 20) => request(`/jobs/search-history?limit=${limit}`),
  listCompanies: (params = {}) => {
    const sp = new URLSearchParams(params);
    return request(`/companies?${sp.toString()}`);
  },
  generateJobCoverLetter: (id, payload = {}) => request(`/jobs/${encodeURIComponent(id)}/cover-letter`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  tailorResumeForJob: (id, payload = { forceCreate: true }) => request(`/jobs/${encodeURIComponent(id)}/tailor-resume`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  startBackgroundDiscovery: (payload = {}) => request('/jobs/discover-background', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  getBackgroundDiscoveryStatus: (jobId) => request(`/jobs/discover-jobs/${encodeURIComponent(jobId)}`),
  cancelBackgroundDiscovery: (jobId) => request(`/jobs/discover-jobs/${encodeURIComponent(jobId)}/cancel`, {
    method: 'POST',
  }),
  getDiscoverySchedule: () => request('/jobs/schedule'),
  saveDiscoverySchedule: (payload = {}) => request('/jobs/schedule', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
  listNotifications: (limit = 30) => request(`/notifications?limit=${limit}`),
  markNotificationRead: (id = 'all') => request(`/notifications/${encodeURIComponent(id)}/read`, {
    method: 'PATCH',
  }),
  admin: {
    login: (email, password) => request('/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }),
    overview: (range = 'month') => request(`/admin/overview?range=${encodeURIComponent(range)}`),
    live: () => request('/admin/live'),
    users: (params = {}) => {
      const sp = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
      });
      return request(`/admin/users?${sp.toString()}`);
    },
    userDetail: (id) => request(`/admin/users/${encodeURIComponent(id)}`),
    setUserStatus: (id, status, reason = '') => request(`/admin/users/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, reason }),
    }),
    updateUserSubscription: (id, payload) => request(`/admin/users/${encodeURIComponent(id)}/subscription`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
    notifyUser: (id, payload) => request(`/admin/users/${encodeURIComponent(id)}/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
    deleteUser: (id, reason = '') => request(`/admin/users/${encodeURIComponent(id)}?reason=${encodeURIComponent(reason)}`, {
      method: 'DELETE',
    }),
    activities: (params = {}) => {
      const sp = new URLSearchParams(params);
      return request(`/admin/activities?${sp.toString()}`);
    },
    jobs: (params = {}) => {
      const sp = new URLSearchParams(params);
      return request(`/admin/jobs?${sp.toString()}`);
    },
    deleteJob: (id) => request(`/admin/jobs/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    revalidateJob: (id) => request(`/admin/jobs/${encodeURIComponent(id)}/revalidate`, { method: 'POST' }),
    companies: (params = {}) => {
      const sp = new URLSearchParams(params);
      return request(`/admin/companies?${sp.toString()}`);
    },
    saveCompany: (payload = {}) => request(
      payload.id ? `/admin/companies/${encodeURIComponent(payload.id)}` : '/admin/companies',
      {
        method: payload.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    ),
    deleteCompany: (id) => request(`/admin/companies/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    recheckCompany: (id) => request(`/admin/companies/${encodeURIComponent(id)}/recheck`, { method: 'POST' }),
    companyHistory: (id) => request(`/admin/companies/${encodeURIComponent(id)}/history`),
    cancelBackgroundJob: (jobId) => request(`/admin/background-jobs/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' }),
    retryBackgroundJob: (jobId) => request(`/admin/background-jobs/${encodeURIComponent(jobId)}/retry`, { method: 'POST' }),
    resumes: (params = {}) => {
      const sp = new URLSearchParams(params);
      return request(`/admin/resumes?${sp.toString()}`);
    },
    inspectResume: (id, reason) => request(`/admin/resumes/${encodeURIComponent(id)}/inspect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    }),
    agents: (params = {}) => {
      const sp = new URLSearchParams(params);
      return request(`/admin/agents?${sp.toString()}`);
    },
    providers: () => request('/admin/providers'),
    updateProvider: (provider, payload) => request(`/admin/providers/${encodeURIComponent(provider)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
    apiUsage: (limit = 50) => request(`/admin/api-usage?limit=${limit}`),
    expenses: () => request('/admin/expenses'),
    downloadCsv: (type = 'expenses') => requestBlob(`/admin/reports/export.csv?type=${encodeURIComponent(type)}`),
    emails: () => request('/admin/emails'),
    applications: () => request('/admin/applications'),
    extension: () => request('/admin/extension'),
    plans: () => request('/admin/plans'),
    savePlan: (id, payload) => request(`/admin/plans/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
    payments: () => request('/admin/payments'),
    systemHealth: () => request('/admin/system-health'),
    backgroundJobs: () => request('/admin/background-jobs'),
    runSchedulerTick: () => request('/admin/background-jobs/tick', { method: 'POST' }),
    notifications: () => request('/admin/notifications'),
    broadcastNotification: (payload) => request('/admin/notifications/broadcast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
    saveNotificationTemplate: (payload) => request('/admin/notification-templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
    admins: () => request('/admin/admins'),
    assignRole: (userId, role, reason = '') => request(`/admin/admins/${encodeURIComponent(userId)}/role`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, reason }),
    }),
    auditLogs: (params = {}) => {
      const sp = new URLSearchParams(params);
      return request(`/admin/audit-logs?${sp.toString()}`);
    },
    getSettings: () => request('/admin/settings'),
    saveSettings: (payload) => request('/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  },
  gmail: {
    config: () => request('/integrations/gmail/config'),
    loginUrl: () => request('/integrations/gmail/login-url'),
    connectUrl: (returnPage = 'outreach') => request(`/integrations/gmail/connect-url?returnPage=${encodeURIComponent(returnPage)}`),
    status: () => request('/integrations/gmail/status'),
    disconnect: () => request('/integrations/gmail', { method: 'DELETE' }),
  },
};

export function downloadBlob(blob, filename) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 1200);
}
