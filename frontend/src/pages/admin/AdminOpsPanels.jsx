import { useEffect, useState } from 'react';
import { Download, Eye, ShieldCheck, X } from 'lucide-react';
import { api, downloadBlob } from '../../services/api.js';
import { hasAdminPerm, KpiCard, SkeletonRows } from './adminConstants.jsx';

export function JobDiscoveryAdminPanel({ dark, notify }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.admin.jobs().then(setData).catch((e) => notify(e.message, 'error')).finally(() => setLoading(false));
  }, []);
  if (loading) return <SkeletonRows dark={dark} />;
  const st = data?.stats || {};
  return (
    <div className="space-y-5">
      <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Job Discovery Management</h2>
      <div className="grid gap-3 sm:grid-cols-4">
        <KpiCard dark={dark} label="Total Jobs Collected" value={st.totalCollected ?? 0} />
        <KpiCard dark={dark} label="Expired Jobs" value={st.expiredCount ?? 0} />
        <KpiCard dark={dark} label="Shared URLs Across Users" value={st.duplicateAcrossUsers ?? 0} />
        <KpiCard dark={dark} label="Failed Discovery Tasks" value={st.failedTasks ?? 0} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={`rounded-2xl border p-4 ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
          <h3 className="mb-3 text-[13px] font-bold">Company-Wise Job Stats</h3>
          <div className="space-y-2 text-[12px]">
            {(data?.byCompany || []).map((c) => (
              <div key={c.company} className={`flex justify-between rounded-lg px-3 py-2 ${dark ? 'bg-slate-800' : 'bg-slate-50'}`}>
                <span>{c.company}</span><strong>{c.jobCount} jobs (Avg {c.avgMatch || 0}%)</strong>
              </div>
            ))}
          </div>
        </div>
        <div className={`rounded-2xl border p-4 ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
          <h3 className="mb-3 text-[13px] font-bold">Discovery Tasks History</h3>
          <div className="space-y-2 text-[11px]">
            {(data?.discoveryHistory || []).slice(0, 12).map((d) => (
              <div key={d.id} className={`flex justify-between rounded-lg px-3 py-2 ${dark ? 'bg-slate-800' : 'bg-slate-50'}`}>
                <span>{d.userEmail} · {d.query}</span><span className="font-semibold">{d.status} ({d.foundCount})</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ResumesAdminPanel({ currentUser, dark, notify }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [inspectTarget, setInspectTarget] = useState(null);
  const [auditReason, setAuditReason] = useState('');
  const [inspectedResume, setInspectedResume] = useState(null);

  useEffect(() => {
    api.admin.resumes().then(setData).catch((e) => notify(e.message, 'error')).finally(() => setLoading(false));
  }, []);

  if (loading) return <SkeletonRows dark={dark} />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Resume Management ({data?.total || 0})</h2>
          <p className="text-[11px] text-slate-400">Private resume contents are hidden by default and require a logged support audit reason.</p>
        </div>
      </div>
      <div className={`overflow-x-auto rounded-2xl border ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
        <table className="w-full text-left text-[12px]">
          <thead className={dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-50 text-slate-600'}>
            <tr><th className="px-4 py-2.5">Owner</th><th className="px-4 py-2.5">Role / Company</th><th className="px-4 py-2.5">Match / ATS</th><th className="px-4 py-2.5">Template</th><th className="px-4 py-2.5">Support Access</th></tr>
          </thead>
          <tbody>
            {(data?.resumes || []).map((r) => (
              <tr key={r.id} className={`border-t ${dark ? 'border-slate-800' : 'border-slate-100'}`}>
                <td className="px-4 py-2.5">{r.userEmail}</td>
                <td className="px-4 py-2.5"><strong>{r.title}</strong> · {r.company || 'Target'}</td>
                <td className="px-4 py-2.5">{r.matchScore}% · ATS {r.atsScore}/100</td>
                <td className="px-4 py-2.5">{r.template}</td>
                <td className="px-4 py-2.5">
                  {hasAdminPerm(currentUser, 'resumes:inspect') ? (
                    <button
                      onClick={() => { setInspectTarget(r); setInspectedResume(null); setAuditReason(''); }}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold hover:bg-violet-500/10"
                    >
                      <Eye size={12} /> Audited Inspect
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400">Restricted</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {inspectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className={`max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6 ${dark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}`}>
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-[16px] font-bold"><ShieldCheck size={16} className="text-emerald-500" /> Support Audit Access</h3>
              <button onClick={() => setInspectTarget(null)}><X size={18} /></button>
            </div>
            {!inspectedResume ? (
              <div className="mt-4 space-y-3">
                <p className="text-[12px] text-slate-400">Enter a support audit justification for accessing {inspectTarget.userEmail}&apos;s resume:</p>
                <input
                  value={auditReason}
                  onChange={(e) => setAuditReason(e.target.value)}
                  placeholder="e.g. Support ticket #104 investigating formatting bug"
                  className={`w-full rounded-xl border px-3 py-2 text-[12px] ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`}
                />
                <button
                  onClick={async () => {
                    try {
                      const res = await api.admin.inspectResume(inspectTarget.id, auditReason);
                      setInspectedResume(res.resume);
                      notify('Support access logged in Admin Audit Logs.');
                    } catch (err) { notify(err.message, 'error'); }
                  }}
                  className="rounded-xl bg-violet-600 px-4 py-2 text-[12px] font-semibold text-white"
                >
                  Log Audit &amp; View Content
                </button>
              </div>
            ) : (
              <pre className={`mt-4 max-h-96 overflow-auto rounded-xl p-4 text-[11px] ${dark ? 'bg-slate-800' : 'bg-slate-50'}`}>
                {JSON.stringify(inspectedResume.tailored || inspectedResume, null, 2)}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function AiAgentsAdminPanel({ dark, notify }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.admin.agents().then(setData).catch((e) => notify(e.message, 'error')).finally(() => setLoading(false));
  }, []);
  if (loading) return <SkeletonRows dark={dark} />;
  const st = data?.stats || {};
  return (
    <div className="space-y-4">
      <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>AI Agents Monitoring</h2>
      <div className="grid gap-3 sm:grid-cols-4">
        <KpiCard dark={dark} label="Total Agent Executions" value={st.total ?? 0} />
        <KpiCard dark={dark} label="Completed" value={st.completed ?? 0} />
        <KpiCard dark={dark} label="Failed / Cancelled" value={`${st.failed ?? 0} / ${st.cancelled ?? 0}`} />
        <KpiCard dark={dark} label="Avg Duration" value={`${st.avgDurationMs ?? 0} ms`} />
      </div>
      <div className={`overflow-x-auto rounded-2xl border ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
        <table className="w-full text-left text-[12px]">
          <thead className={dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-50 text-slate-600'}>
            <tr><th className="px-4 py-2.5">User</th><th className="px-4 py-2.5">Target Role</th><th className="px-4 py-2.5">Provider</th><th className="px-4 py-2.5">Scores</th><th className="px-4 py-2.5">Status</th></tr>
          </thead>
          <tbody>
            {(data?.runs || []).map((r) => (
              <tr key={r.id} className={`border-t ${dark ? 'border-slate-800' : 'border-slate-100'}`}>
                <td className="px-4 py-2.5">{r.userEmail}</td>
                <td className="px-4 py-2.5">{r.title} ({r.company || r.platform})</td>
                <td className="px-4 py-2.5">{r.providerUsed}</td>
                <td className="px-4 py-2.5">Match {r.matchScore}% · ATS {r.atsScore}</td>
                <td className="px-4 py-2.5 font-semibold">{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AiProvidersAdminPanel({ currentUser, dark, notify }) {
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const load = () => {
    setLoading(true);
    api.admin.providers().then((r) => setProviders(r.providers || [])).catch((e) => notify(e.message, 'error')).finally(() => setLoading(false));
  };
  useEffect(load, []);

  if (loading) return <SkeletonRows dark={dark} />;
  return (
    <div className="space-y-4">
      <div>
        <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>AI Provider Management</h2>
        <p className="text-[12px] text-slate-400">API keys remain masked on the backend; Super Admin can configure priorities, models, fallback providers, and budgets.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {providers.map((p) => (
          <div key={p.provider} className={`rounded-2xl border p-4 ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[15px] font-bold uppercase">{p.provider}</h3>
                <p className="text-[11px] text-slate-400">Key: {p.keyStatus} · {p.available ? 'Available' : 'Unavailable/Disabled'}</p>
              </div>
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${p.available ? 'bg-emerald-500/15 text-emerald-500' : 'bg-slate-500/20 text-slate-400'}`}>
                Priority #{p.priority}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
              <div className={`rounded-lg p-2 ${dark ? 'bg-slate-800' : 'bg-slate-50'}`}>Reqs (Ok/Fail): <strong>{p.totalRequests} ({p.successfulRequests}/{p.failedRequests})</strong></div>
              <div className={`rounded-lg p-2 ${dark ? 'bg-slate-800' : 'bg-slate-50'}`}>Tokens / Avg: <strong>{p.totalTokens} / {p.avgResponseMs}ms</strong></div>
              <div className={`rounded-lg p-2 ${dark ? 'bg-slate-800' : 'bg-slate-50'}`}>Day / Month $: <strong>{p.dailyRequests} / ${p.monthlyCostUsd}</strong></div>
            </div>
            {currentUser.role === 'super_admin' && (
              <div className="mt-3 grid gap-2 sm:grid-cols-3 text-[11px]">
                <input
                  defaultValue={p.modelName}
                  onBlur={(e) => api.admin.updateProvider(p.provider, { modelName: e.target.value }).then(() => notify(`${p.provider} model updated`))}
                  className={`rounded-lg border px-2 py-1 ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`}
                  title="Model Name"
                />
                <input
                  type="number"
                  defaultValue={p.monthlyBudgetUsd}
                  onBlur={(e) => api.admin.updateProvider(p.provider, { monthlyBudgetUsd: Number(e.target.value) }).then(() => notify(`${p.provider} budget updated`))}
                  className={`rounded-lg border px-2 py-1 ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`}
                  title="Monthly Budget USD"
                />
                <button
                  onClick={() => api.admin.updateProvider(p.provider, { enabled: !p.enabled }).then((r) => { setProviders(r.providers); notify('Provider toggled'); })}
                  className={`rounded-lg px-2 py-1 font-semibold ${p.enabled ? 'bg-emerald-600 text-white' : 'bg-slate-600 text-white'}`}
                >
                  {p.enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ApiUsageAdminPanel({ dark, notify }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.admin.apiUsage().then(setData).catch((e) => notify(e.message, 'error')).finally(() => setLoading(false));
  }, []);
  if (loading) return <SkeletonRows dark={dark} />;
  return (
    <div className="space-y-4">
      <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>API Usage Telemetry</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard dark={dark} label="Total Tracked Calls" value={data?.stats?.totalCalls ?? 0} />
        <KpiCard dark={dark} label="5xx Error Calls" value={data?.stats?.errorCalls ?? 0} />
        <KpiCard dark={dark} label="Avg Latency" value={`${data?.stats?.avgDurationMs ?? 0} ms`} />
      </div>
      <div className={`overflow-x-auto rounded-2xl border ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
        <table className="w-full text-left text-[12px]">
          <thead className={dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-50 text-slate-600'}>
            <tr><th className="px-4 py-2.5">Endpoint</th><th className="px-4 py-2.5">Calls</th><th className="px-4 py-2.5">Errors</th><th className="px-4 py-2.5">Avg ms</th></tr>
          </thead>
          <tbody>
            {(data?.topEndpoints || []).map((ep, i) => (
              <tr key={i} className={`border-t ${dark ? 'border-slate-800' : 'border-slate-100'}`}>
                <td className="px-4 py-2.5 font-mono text-[11px]">{ep.method} {ep.path}</td>
                <td className="px-4 py-2.5">{ep.calls}</td>
                <td className="px-4 py-2.5">{ep.errors}</td>
                <td className="px-4 py-2.5">{ep.avgMs} ms</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ExpensesAdminPanel({ dark, notify }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.admin.expenses().then(setData).catch((e) => notify(e.message, 'error')).finally(() => setLoading(false));
  }, []);
  if (loading) return <SkeletonRows dark={dark} />;
  const s = data?.summary || {};
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Expense Analytics</h2>
        <button
          onClick={() => api.admin.downloadCsv('expenses').then((blob) => downloadBlob(blob, 'aligncv_expenses.csv'))}
          className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-[12px] font-semibold text-white"
        >
          <Download size={14} /> Export CSV Report
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <KpiCard dark={dark} label="Daily Expenditure" value={`$${s.dailyCostUsd ?? 0}`} />
        <KpiCard dark={dark} label="Monthly Expenditure" value={`$${s.monthlyCostUsd ?? 0}`} sub={`Budget: $${s.monthlyBudgetUsd ?? 0} (${s.budgetUsedPercent ?? 0}%)`} />
        <KpiCard dark={dark} label="Cost / Resume · Search" value={`$${s.costPerResumeUsd ?? 0} · $${s.costPerSearchUsd ?? 0}`} />
        <KpiCard dark={dark} label="Avg Cost / User" value={`$${s.avgCostPerUserUsd ?? 0}`} sub={s.budgetAlert ? 'BUDGET ALERT ACTIVE' : 'Within budget'} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={`rounded-2xl border p-4 ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
          <h3 className="mb-3 text-[13px] font-bold">Provider Expense Breakdown</h3>
          {(data?.byProvider || []).map((p) => (
            <div key={p.provider} className="flex justify-between border-b border-slate-500/10 py-2 text-[12px]">
              <span className="uppercase">{p.provider} ({p.requests} reqs)</span><strong>${Number(p.costUsd || 0).toFixed(4)}</strong>
            </div>
          ))}
        </div>
        <div className={`rounded-2xl border p-4 ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
          <h3 className="mb-3 text-[13px] font-bold">Highest-Usage Users</h3>
          {(data?.topUsers || []).map((u) => (
            <div key={u.userId} className="flex justify-between border-b border-slate-500/10 py-2 text-[12px]">
              <span>{u.email || u.name} ({u.requests} reqs)</span><strong>${Number(u.costUsd || 0).toFixed(4)}</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function EmailsAppsAdminPanel({ mode = 'emails', dark, notify }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.admin.emails().then(setData).catch((e) => notify(e.message, 'error')).finally(() => setLoading(false));
  }, []);
  if (loading) return <SkeletonRows dark={dark} />;
  const st = data?.stats || {};
  return (
    <div className="space-y-4">
      <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>
        {mode === 'emails' ? 'Email Management (Credentials Hidden)' : 'Job Applications Tracker'}
      </h2>
      <div className="grid gap-3 sm:grid-cols-4">
        <KpiCard dark={dark} label="Emails Generated" value={st.totalGenerated ?? 0} />
        <KpiCard dark={dark} label="Emails Sent" value={st.sentCount ?? 0} />
        <KpiCard dark={dark} label="Delivery Attempts OK / Fail" value={`${st.successfulDeliveries ?? 0} / ${st.failedDeliveries ?? 0}`} />
        <KpiCard dark={dark} label="Pending Review" value={st.pendingCount ?? 0} />
      </div>
      {mode === 'emails' ? (
        <div className={`overflow-x-auto rounded-2xl border ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
          <table className="w-full text-left text-[12px]">
            <thead className={dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-50 text-slate-600'}>
              <tr><th className="px-4 py-2.5">User</th><th className="px-4 py-2.5">Company / Role</th><th className="px-4 py-2.5">Platform</th><th className="px-4 py-2.5">Status</th></tr>
            </thead>
            <tbody>
              {(data?.recentEmails || []).map((e) => (
                <tr key={e.id} className={`border-t ${dark ? 'border-slate-800' : 'border-slate-100'}`}>
                  <td className="px-4 py-2.5">{e.user_email}</td>
                  <td className="px-4 py-2.5">{e.company} — {e.title}</td>
                  <td className="px-4 py-2.5">{e.platform}</td>
                  <td className="px-4 py-2.5 font-semibold">{e.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={`overflow-x-auto rounded-2xl border ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
          <table className="w-full text-left text-[12px]">
            <thead className={dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-50 text-slate-600'}>
              <tr><th className="px-4 py-2.5">User</th><th className="px-4 py-2.5">Total Jobs</th><th className="px-4 py-2.5">Applied</th><th className="px-4 py-2.5">Emails Sent</th></tr>
            </thead>
            <tbody>
              {(data?.userAppCounts || []).map((u) => (
                <tr key={u.userId} className={`border-t ${dark ? 'border-slate-800' : 'border-slate-100'}`}>
                  <td className="px-4 py-2.5">{u.name} ({u.email})</td>
                  <td className="px-4 py-2.5">{u.totalJobs}</td>
                  <td className="px-4 py-2.5 font-semibold">{u.appliedCount}</td>
                  <td className="px-4 py-2.5">{u.emailsSent}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function ExtensionAdminPanel({ dark, notify }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.admin.extension().then(setData).catch((e) => notify(e.message, 'error')).finally(() => setLoading(false));
  }, []);
  if (loading) return <SkeletonRows dark={dark} />;
  const st = data?.stats || {};
  return (
    <div className="space-y-4">
      <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Chrome Extension Monitoring</h2>
      <div className="grid gap-3 sm:grid-cols-4">
        <KpiCard dark={dark} label="Connected Accounts" value={`${st.connectedUsers ?? 0} / ${st.totalUsers ?? 0}`} />
        <KpiCard dark={dark} label="JDs Captured" value={st.totalCaptures ?? 0} />
        <KpiCard dark={dark} label="Match / Resume Requests" value={`${st.totalMatches ?? 0} / ${st.totalResumes ?? 0}`} />
        <KpiCard dark={dark} label="Extension Errors" value={st.totalErrors ?? 0} />
      </div>
      <div className={`overflow-x-auto rounded-2xl border ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
        <table className="w-full text-left text-[12px]">
          <thead className={dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-50 text-slate-600'}>
            <tr><th className="px-4 py-2.5">User</th><th className="px-4 py-2.5">Version</th><th className="px-4 py-2.5">Captures / Resumes</th><th className="px-4 py-2.5">Last Sync</th></tr>
          </thead>
          <tbody>
            {(data?.installations || []).map((inst) => (
              <tr key={inst.user_id} className={`border-t ${dark ? 'border-slate-800' : 'border-slate-100'}`}>
                <td className="px-4 py-2.5">{inst.user_email}</td>
                <td className="px-4 py-2.5">v{inst.extension_version}</td>
                <td className="px-4 py-2.5">{inst.captures_count} / {inst.resume_requests}</td>
                <td className="px-4 py-2.5 text-[11px] text-slate-400">{inst.last_sync_at ? new Date(inst.last_sync_at).toLocaleString() : 'Never'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
