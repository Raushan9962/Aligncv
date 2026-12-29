import { useEffect, useState } from 'react';
import { Download, Play, Send } from 'lucide-react';
import { api, downloadBlob } from '../../services/api.js';
import { KpiCard, SkeletonRows } from './adminConstants.jsx';

export function PlansAdminPanel({ dark, notify }) {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.admin.plans().then((r) => setPlans(r.plans || [])).catch((e) => notify(e.message, 'error')).finally(() => setLoading(false));
  }, []);
  if (loading) return <SkeletonRows dark={dark} />;
  return (
    <div className="space-y-4">
      <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Subscription Plans & Quotas</h2>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {plans.map((p) => (
          <div key={p.id} className={`rounded-2xl border p-4 ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-bold">{p.name}</h3>
              <span className="rounded-lg bg-violet-500/15 px-2 py-0.5 text-[12px] font-bold text-violet-500">${p.priceMonthlyUsd}/mo</span>
            </div>
            <div className="mt-3 space-y-2 text-[11px]">
              <label className="flex justify-between">Daily Jobs Limit:
                <input type="number" defaultValue={p.dailyJobLimit} onBlur={(e) => api.admin.savePlan(p.id, { dailyJobLimit: Number(e.target.value) }).then((r) => { setPlans(r.plans); notify('Plan updated'); })} className={`w-20 rounded border px-2 py-0.5 ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`} />
              </label>
              <label className="flex justify-between">Monthly Resumes:
                <input type="number" defaultValue={p.monthlyResumeLimit} onBlur={(e) => api.admin.savePlan(p.id, { monthlyResumeLimit: Number(e.target.value) }).then((r) => { setPlans(r.plans); notify('Plan updated'); })} className={`w-20 rounded border px-2 py-0.5 ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`} />
              </label>
              <label className="flex justify-between">Monthly AI Reqs:
                <input type="number" defaultValue={p.monthlyAiLimit} onBlur={(e) => api.admin.savePlan(p.id, { monthlyAiLimit: Number(e.target.value) }).then((r) => { setPlans(r.plans); notify('Plan updated'); })} className={`w-20 rounded border px-2 py-0.5 ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`} />
              </label>
              <label className="flex justify-between">Trial Days:
                <input type="number" defaultValue={p.trialDays} onBlur={(e) => api.admin.savePlan(p.id, { trialDays: Number(e.target.value) }).then((r) => { setPlans(r.plans); notify('Plan updated'); })} className={`w-20 rounded border px-2 py-0.5 ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`} />
              </label>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PaymentsAdminPanel({ dark, notify }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.admin.payments().then(setData).catch((e) => notify(e.message, 'error')).finally(() => setLoading(false));
  }, []);
  if (loading) return <SkeletonRows dark={dark} />;
  return (
    <div className="space-y-4">
      <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Payments & Revenue</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <KpiCard dark={dark} label="Total Recorded Revenue" value={`$${data?.totalRevenueUsd ?? 0}`} />
        <KpiCard dark={dark} label="Paid Subscriptions" value={data?.activePaidCount ?? 0} />
      </div>
      <div className={`overflow-x-auto rounded-2xl border ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
        <table className="w-full text-left text-[12px]">
          <thead className={dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-50 text-slate-600'}>
            <tr><th className="px-4 py-2.5">User</th><th className="px-4 py-2.5">Plan</th><th className="px-4 py-2.5">Amount Paid</th><th className="px-4 py-2.5">Status</th></tr>
          </thead>
          <tbody>
            {(data?.records || []).map((r) => (
              <tr key={r.user_id} className={`border-t ${dark ? 'border-slate-800' : 'border-slate-100'}`}>
                <td className="px-4 py-2.5">{r.user_name} ({r.user_email})</td>
                <td className="px-4 py-2.5">{r.plan_name || r.plan_id}</td>
                <td className="px-4 py-2.5 font-semibold">${r.amount_paid_usd}</td>
                <td className="px-4 py-2.5">{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SystemHealthAdminPanel({ dark, notify }) {
  const [h, setH] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.admin.systemHealth().then(setH).catch((e) => notify(e.message, 'error')).finally(() => setLoading(false));
  }, []);
  if (loading) return <SkeletonRows dark={dark} />;
  return (
    <div className="space-y-4">
      <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>System Health & Telemetry</h2>
      <div className="grid gap-3 sm:grid-cols-4">
        <KpiCard dark={dark} label="Backend / SQLite" value={`${h?.backendStatus || 'healthy'} / ${h?.databaseConnected ? 'Connected' : 'Down'}`} sub={`Uptime: ${h?.uptimeSec ?? 0}s`} />
        <KpiCard dark={dark} label="Memory RSS / Heap" value={`${h?.memoryRssMb ?? 0} / ${h?.heapUsedMb ?? 0} MB`} sub={`CPUs: ${h?.cpuCount ?? 1}`} />
        <KpiCard dark={dark} label="API Avg Latency" value={`${h?.avgApiResponseMs ?? 0} ms`} sub={`5xx Rate: ${h?.apiErrorRatePct ?? 0}%`} />
        <KpiCard dark={dark} label="Queue / Failed Jobs" value={`${h?.pendingDiscoveryQueue ?? 0} / ${h?.failedDiscoveryJobs ?? 0}`} sub={h?.lastScheduledTaskAt ? `Last run: ${new Date(h.lastScheduledTaskAt).toLocaleString()}` : 'No scheduled run yet'} />
      </div>
      <div className={`rounded-2xl border p-4 ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
        <h3 className="mb-3 text-[13px] font-bold">Recent System Events</h3>
        <div className="space-y-2 text-[11px]">
          {(h?.recentEvents || []).map((ev) => (
            <div key={ev.id} className={`flex justify-between rounded-lg px-3 py-2 ${dark ? 'bg-slate-800' : 'bg-slate-50'}`}>
              <span><strong>[{ev.severity}]</strong> {ev.component}: {ev.message}</span>
              <span className="text-slate-400">{new Date(ev.created_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function BackgroundJobsAdminPanel({ dark, notify }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const load = () => {
    setLoading(true);
    api.admin.backgroundJobs().then(setData).catch((e) => notify(e.message, 'error')).finally(() => setLoading(false));
  };
  useEffect(load, []);
  if (loading) return <SkeletonRows dark={dark} />;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Background Jobs & Discovery Schedules</h2>
        <button
          onClick={() => api.admin.runSchedulerTick().then((r) => { notify(`Scheduler tick ran (${r.processed?.length || 0} users).`); load(); })}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#315844] px-3.5 py-2 text-[12px] font-semibold text-white"
        >
          <Play size={13} /> Run Due Schedules Now
        </button>
      </div>
      <div className={`overflow-x-auto rounded-2xl border ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
        <table className="w-full text-left text-[12px]">
          <thead className={dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-50 text-slate-600'}>
            <tr><th className="px-4 py-2.5">User</th><th className="px-4 py-2.5">Query</th><th className="px-4 py-2.5">Found / Queued</th><th className="px-4 py-2.5">Status</th></tr>
          </thead>
          <tbody>
            {(data?.discoveryJobs || []).map((j) => (
              <tr key={j.id} className={`border-t ${dark ? 'border-slate-800' : 'border-slate-100'}`}>
                <td className="px-4 py-2.5">{j.user_email}</td>
                <td className="px-4 py-2.5">{j.query}</td>
                <td className="px-4 py-2.5">{j.found_count} / {j.queued_count}</td>
                <td className="px-4 py-2.5 font-semibold">{j.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function NotificationsAdminPanel({ dark, notify }) {
  const [data, setData] = useState({ history: [], templates: [] });
  const [form, setForm] = useState({ kind: 'announcement', title: '', message: '' });
  const load = () => api.admin.notifications().then(setData).catch((e) => notify(e.message, 'error'));
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-5">
      <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Notifications & Platform Announcements</h2>
      <div className={`rounded-2xl border p-5 ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
        <div className="mb-3 flex flex-wrap gap-2">
          {(data.templates || []).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setForm({ kind: t.kind, title: t.subject, message: t.body })}
              className="rounded-lg bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-500"
            >
              Use Template: {t.name}
            </button>
          ))}
        </div>
        <div className="grid gap-3">
          <select value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))} className={`rounded-xl border px-3 py-2 text-[12px] ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`}>
            <option value="announcement">Announcement</option><option value="feature">New Feature</option><option value="maintenance">Maintenance</option><option value="subscription">Subscription Reminder</option><option value="usage_limit">Usage Limit</option>
          </select>
          <input placeholder="Title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} className={`rounded-xl border px-3 py-2 text-[12px] ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`} />
          <textarea rows={3} placeholder="Message to all active users..." value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} className={`rounded-xl border px-3 py-2 text-[12px] ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`} />
          <button
            type="button"
            onClick={() => api.admin.broadcastNotification(form).then((r) => { notify(`Broadcast sent to ${r.sentCount} users.`); setForm({ kind: 'announcement', title: '', message: '' }); load(); }).catch((e) => notify(e.message, 'error'))}
            className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-[12px] font-semibold text-white"
          >
            <Send size={14} /> Broadcast to All Users
          </button>
        </div>
      </div>
    </div>
  );
}

export function ReportsAdminPanel({ dark, notify }) {
  const reports = [
    ['expenses', 'AI & API Expense Report CSV', 'ai_usage_logs, providers, costs & latency'],
    ['users', 'Registered Users & Quotas CSV', 'profiles, plans, resume & application counts'],
    ['jobs', 'Discovered Jobs Ledger CSV', 'all jobs, match scores & status'],
    ['emails', 'Outreach & Email Metadata CSV', 'outreach delivery statuses (credentials excluded)'],
    ['audit', 'Admin Audit Trail CSV', 'security & administrative actions log'],
  ];
  return (
    <div className="space-y-4">
      <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Exportable CSV Reports</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {reports.map(([type, title, desc]) => (
          <div key={type} className={`flex flex-col justify-between rounded-2xl border p-4 ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
            <div>
              <h3 className="text-[14px] font-bold">{title}</h3>
              <p className="mt-1 text-[11px] text-slate-400">{desc}</p>
            </div>
            <button
              onClick={() => api.admin.downloadCsv(type).then((b) => downloadBlob(b, `aligncv_${type}_report.csv`)).catch((e) => notify(e.message, 'error'))}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#315844] px-3 py-2 text-[12px] font-semibold text-white"
            >
              <Download size={14} /> Download CSV
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminManagementPanel({ dark, notify }) {
  const [data, setData] = useState({ admins: [], roles: [] });
  const load = () => api.admin.admins().then(setData).catch((e) => notify(e.message, 'error'));
  useEffect(() => { load(); }, []);
  return (
    <div className="space-y-4">
      <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Admin Management & Role Permissions</h2>
      <div className={`overflow-x-auto rounded-2xl border ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
        <table className="w-full text-left text-[12px]">
          <thead className={dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-50 text-slate-600'}>
            <tr><th className="px-4 py-2.5">Admin</th><th className="px-4 py-2.5">Role</th><th className="px-4 py-2.5">Granted By</th><th className="px-4 py-2.5">Change Role</th></tr>
          </thead>
          <tbody>
            {(data.admins || []).map((a) => (
              <tr key={a.id} className={`border-t ${dark ? 'border-slate-800' : 'border-slate-100'}`}>
                <td className="px-4 py-2.5">{a.name} ({a.email})</td>
                <td className="px-4 py-2.5 font-bold uppercase">{a.role}</td>
                <td className="px-4 py-2.5">{a.grantedBy}</td>
                <td className="px-4 py-2.5">
                  <select
                    value={a.role}
                    onChange={(e) => api.admin.assignRole(a.id, e.target.value, 'Super Admin role reassignment').then(() => { notify('Role updated'); load(); }).catch((err) => notify(err.message, 'error'))}
                    className={`rounded-lg border px-2 py-1 text-[11px] ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`}
                  >
                    <option value="super_admin">super_admin</option><option value="admin">admin</option><option value="support_admin">support_admin</option><option value="analytics_admin">analytics_admin</option><option value="user">user (revoke)</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AuditLogsPanel({ dark, notify }) {
  const [logs, setLogs] = useState([]);
  useEffect(() => {
    api.admin.auditLogs({ limit: 80 }).then((r) => setLogs(r.logs || [])).catch((e) => notify(e.message, 'error'));
  }, []);
  return (
    <div className="space-y-4">
      <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Admin Audit Logs</h2>
      <div className={`overflow-x-auto rounded-2xl border ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
        <table className="w-full text-left text-[12px]">
          <thead className={dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-50 text-slate-600'}>
            <tr><th className="px-4 py-2.5">Admin</th><th className="px-4 py-2.5">Action</th><th className="px-4 py-2.5">Target</th><th className="px-4 py-2.5">Reason</th><th className="px-4 py-2.5">Timestamp</th></tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id} className={`border-t ${dark ? 'border-slate-800' : 'border-slate-100'}`}>
                <td className="px-4 py-2.5">{l.admin_email} ({l.admin_role})</td>
                <td className="px-4 py-2.5 font-semibold">{l.action}</td>
                <td className="px-4 py-2.5">{l.target_type}: {l.target_id}</td>
                <td className="px-4 py-2.5">{l.reason || '—'}</td>
                <td className="px-4 py-2.5 text-[11px] text-slate-400">{new Date(l.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PlatformSettingsPanel({ dark, notify }) {
  const [settings, setSettings] = useState(null);
  useEffect(() => {
    api.admin.getSettings().then((r) => setSettings(r.settings)).catch((e) => notify(e.message, 'error'));
  }, []);
  if (!settings) return <SkeletonRows dark={dark} count={3} />;
  return (
    <div className="space-y-4">
      <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Platform Settings</h2>
      <div className={`space-y-4 rounded-2xl border p-5 text-[12px] ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
        <label className="flex items-center justify-between">
          <span><strong>Maintenance Mode</strong> (blocks non-admin workspace endpoints)</span>
          <input type="checkbox" checked={settings.maintenanceMode} onChange={(e) => setSettings((s) => ({ ...s, maintenanceMode: e.target.checked }))} />
        </label>
        <label className="flex items-center justify-between">
          <span><strong>Enforce Plan Limits</strong> (daily job & monthly resume/AI quotas)</span>
          <input type="checkbox" checked={settings.enforcePlanLimits} onChange={(e) => setSettings((s) => ({ ...s, enforcePlanLimits: e.target.checked }))} />
        </label>
        <label className="flex items-center justify-between">
          <span>Global Monthly Budget (USD)</span>
          <input type="number" value={settings.globalMonthlyBudgetUsd} onChange={(e) => setSettings((s) => ({ ...s, globalMonthlyBudgetUsd: Number(e.target.value) }))} className={`w-28 rounded-lg border px-2 py-1 ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`} />
        </label>
        <button
          onClick={() => api.admin.saveSettings(settings).then((r) => { setSettings(r.settings); notify('Platform settings saved.'); }).catch((e) => notify(e.message, 'error'))}
          className="rounded-xl bg-[#315844] px-4 py-2 text-[12px] font-semibold text-white"
        >
          Save Platform Settings
        </button>
      </div>
    </div>
  );
}
