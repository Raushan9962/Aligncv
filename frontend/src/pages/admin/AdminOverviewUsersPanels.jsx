import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Eye, RefreshCw, Search, ShieldAlert, Trash2, X } from 'lucide-react';
import { api } from '../../services/api.js';
import { EmptyBox, hasAdminPerm, InteractiveBarChart, KpiCard, SkeletonRows } from './adminConstants.jsx';

export function OverviewPanel({ dark, notify }) {
  const [range, setRange] = useState('month');
  const [metric, setMetric] = useState('aiRequests');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async (r = range) => {
    setLoading(true);
    try {
      const res = await api.admin.overview(r);
      setData(res);
    } catch (err) {
      notify(err.message || 'Failed to load admin overview', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(range);
  }, [range]);

  if (loading && !data) return <SkeletonRows dark={dark} count={6} />;
  const s = data?.stats || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Platform Overview</h2>
          <p className={`text-[12px] ${dark ? 'text-slate-400' : 'text-slate-500'}`}>Real-time SQLite platform metrics and activity series.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {['day', 'week', 'month', 'year'].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-xl px-3 py-1.5 text-[11px] font-semibold capitalize ${
                range === r
                  ? 'bg-violet-600 text-white'
                  : dark
                    ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {r}
            </button>
          ))}
          <button
            type="button"
            onClick={() => load(range)}
            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-semibold ${
              dark ? 'border-slate-700 text-slate-200 hover:bg-slate-800' : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard dark={dark} label="Total Users" value={s.totalUsers ?? 0} sub={`Verified: ${s.verifiedUsers ?? 0} · Active: ${s.activeUsers ?? 0}`} />
        <KpiCard dark={dark} label="Online Users (15m)" value={s.onlineUsers ?? 0} sub={`Idle accounts: ${s.idleRegisteredUsers ?? 0}`} />
        <KpiCard dark={dark} label="New Users (D / W / M)" value={`${s.newUsersToday ?? 0} / ${s.newUsersWeek ?? 0} / ${s.newUsersMonth ?? 0}`} sub="Registrations in window" />
        <KpiCard dark={dark} label="Resumes Generated" value={s.totalResumes ?? 0} sub={`Extension installs: ${s.totalExtensionInstallations ?? 0}`} />
        <KpiCard dark={dark} label="Jobs Discovered / Matched" value={`${s.totalJobsDiscovered ?? 0} / ${s.totalJobMatches ?? 0}`} sub={`Applications: ${s.totalApplications ?? 0}`} />
        <KpiCard dark={dark} label="Emails Drafted / Sent" value={`${s.totalEmailsGenerated ?? 0} / ${s.totalEmailsSent ?? 0}`} sub="Explicit approval gate" />
        <KpiCard dark={dark} label="AI Requests & Cost" value={`${s.totalAiRequests ?? 0} · $${s.totalApiCostUsd ?? 0}`} sub={`Failed API/AI: ${s.failedRequests ?? 0}`} />
        <KpiCard dark={dark} label="Subscription Revenue" value={`$${s.totalRevenueUsd ?? 0}`} sub={`Suspended: ${s.suspendedUsers ?? 0}`} />
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          ['aiRequests', 'AI Requests'],
          ['jobs', 'Jobs Discovered'],
          ['resumes', 'Resumes'],
          ['users', 'New Users'],
          ['costUsd', 'API Cost ($)'],
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setMetric(k)}
            className={`rounded-lg px-3 py-1 text-[11px] font-semibold ${
              metric === k
                ? 'bg-[#315844] text-white'
                : dark
                  ? 'bg-slate-800 text-slate-300'
                  : 'bg-slate-100 text-slate-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <InteractiveBarChart dark={dark} series={data?.series || []} metric={metric} title={`Activity Trend (${range.toUpperCase()})`} />
    </div>
  );
}

export function LiveUsersPanel({ dark, notify }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setData(await api.admin.live());
    } catch (err) {
      notify(err.message || 'Failed to load live users', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading && !data) return <SkeletonRows dark={dark} count={5} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Live Users & Active Workflows</h2>
          <p className={`text-[12px] ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
            {data?.onlineCount || 0} active user(s) in the last 15 minutes
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-semibold ${
            dark ? 'border-slate-700 text-slate-200' : 'border-slate-200 bg-white text-slate-700'
          }`}
        >
          <RefreshCw size={13} /> Refresh Live
        </button>
      </div>

      <div className={`overflow-x-auto rounded-2xl border ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
        <table className="w-full text-left text-[12px]">
          <thead className={dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-50 text-slate-600'}>
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Current Feature</th>
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Session Duration</th>
              <th className="px-4 py-3">Last Active</th>
            </tr>
          </thead>
          <tbody>
            {(data?.activeSessions || []).length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">No active sessions in the last 15 minutes.</td>
              </tr>
            ) : (
              (data?.activeSessions || []).map((s, idx) => (
                <tr key={idx} className={`border-t ${dark ? 'border-slate-800 text-slate-200' : 'border-slate-100 text-slate-700'}`}>
                  <td className="px-4 py-3 font-semibold">{s.name} <span className="block text-[10px] font-normal text-slate-400">{s.email}</span></td>
                  <td className="px-4 py-3"><span className="rounded-md bg-violet-500/15 px-2 py-0.5 text-[11px] font-semibold text-violet-500">{s.currentFeature}</span></td>
                  <td className="px-4 py-3">{s.clientType}{s.extensionVersion ? ` v${s.extensionVersion}` : ''}</td>
                  <td className="px-4 py-3">{Math.floor(s.sessionDurationSec / 60)}m {s.sessionDurationSec % 60}s</td>
                  <td className="px-4 py-3 text-[11px] text-slate-400">{new Date(s.lastActiveAt).toLocaleString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={`rounded-2xl border p-4 ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
          <h3 className={`mb-3 text-[13px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Discovery & Agent Execution Feed</h3>
          <div className="space-y-2 text-[11px]">
            {(data?.runningDiscovery || []).slice(0, 6).map((d) => (
              <div key={d.id} className={`flex items-center justify-between rounded-xl px-3 py-2 ${dark ? 'bg-slate-800' : 'bg-slate-50'}`}>
                <span><strong>{d.userEmail}</strong> · {d.query}</span>
                <span className="font-semibold text-emerald-500">{d.status} ({d.foundCount})</span>
              </div>
            ))}
            {(data?.recentAgents || []).slice(0, 6).map((a) => (
              <div key={a.id} className={`flex items-center justify-between rounded-xl px-3 py-2 ${dark ? 'bg-slate-800' : 'bg-slate-50'}`}>
                <span><strong>{a.user_email}</strong> · {a.title || a.company}</span>
                <span className="font-semibold text-violet-500">{a.status} ({a.ats_score}/100)</span>
              </div>
            ))}
          </div>
        </div>
        <div className={`rounded-2xl border p-4 ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
          <h3 className={`mb-3 text-[13px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>Recent Login & Logout Events</h3>
          <div className="space-y-2 text-[11px]">
            {(data?.authEvents || []).slice(0, 10).map((ev) => (
              <div key={ev.id} className={`flex items-center justify-between rounded-xl px-3 py-2 ${dark ? 'bg-slate-800' : 'bg-slate-50'}`}>
                <span><strong>{ev.user_email}</strong> · {ev.event_type}</span>
                <span className="text-slate-400">{new Date(ev.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function UsersManagementPanel({ currentUser, dark, notify }) {
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [notifForm, setNotifForm] = useState({ title: '', message: '' });
  const [subForm, setSubForm] = useState({ planId: 'free', bonusCredits: 0, customDailyJobLimit: '' });

  const load = async (targetPage = page) => {
    setLoading(true);
    try {
      const res = await api.admin.users({ q, status: statusFilter, planId: planFilter, page: targetPage, limit: 15 });
      setUsers(res.users || []);
      setTotal(res.total || 0);
      setPage(res.page || 1);
      setTotalPages(res.totalPages || 1);
    } catch (err) {
      notify(err.message || 'Could not load users', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(1);
  }, []);

  const openDetail = async (uid) => {
    try {
      const detail = await api.admin.userDetail(uid);
      setSelectedDetail(detail);
      setSubForm({
        planId: detail.subscription?.planId || 'free',
        bonusCredits: detail.subscription?.bonusCredits || 0,
        customDailyJobLimit: detail.subscription?.limits?.dailyJobLimit || '',
      });
    } catch (err) {
      notify(err.message || 'Could not load user details', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>User Management ({total})</h2>
          <p className={`text-[12px] ${dark ? 'text-slate-400' : 'text-slate-500'}`}>Search, inspect profile completion & limits, assign plans, credits, status, and notifications.</p>
        </div>
      </div>

      <div className={`grid gap-2.5 rounded-2xl border p-4 sm:grid-cols-4 ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
        <div className="relative sm:col-span-2">
          <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search by user name or email..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className={`w-full rounded-xl border py-2 pl-8 pr-3 text-[12px] ${dark ? 'border-slate-700 bg-slate-800 text-white' : 'border-slate-200 bg-white'}`}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={`rounded-xl border px-3 py-2 text-[12px] ${dark ? 'border-slate-700 bg-slate-800 text-white' : 'border-slate-200 bg-white'}`}
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="deactivated">Deactivated</option>
        </select>
        <div className="flex gap-2">
          <select
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            className={`flex-1 rounded-xl border px-3 py-2 text-[12px] ${dark ? 'border-slate-700 bg-slate-800 text-white' : 'border-slate-200 bg-white'}`}
          >
            <option value="">All Plans</option>
            <option value="free">Free</option>
            <option value="basic">Basic</option>
            <option value="pro">Pro</option>
            <option value="premium">Premium</option>
            <option value="custom">Custom</option>
          </select>
          <button type="button" onClick={() => load(1)} className="rounded-xl bg-violet-600 px-3 py-2 text-[12px] font-semibold text-white">Filter</button>
        </div>
      </div>

      {loading ? (
        <SkeletonRows dark={dark} count={6} />
      ) : users.length === 0 ? (
        <EmptyBox dark={dark} title="No users match your filters" detail="Try clearing search criteria." />
      ) : (
        <div className={`overflow-x-auto rounded-2xl border ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
          <table className="w-full text-left text-[12px]">
            <thead className={dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-50 text-slate-600'}>
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role / Status</th>
                <th className="px-4 py-3">Plan / Profile</th>
                <th className="px-4 py-3">Resumes / Jobs / Apps</th>
                <th className="px-4 py-3">AI Cost</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={`border-t ${dark ? 'border-slate-800 text-slate-200' : 'border-slate-100 text-slate-700'}`}>
                  <td className="px-4 py-3">
                    <strong>{u.name}</strong>
                    <span className="block text-[10px] text-slate-400">{u.email}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-slate-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase">{u.role}</span>{' '}
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${u.status === 'active' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'}`}>
                      {u.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">{u.planId.toUpperCase()} · {u.profileCompletion}%</td>
                  <td className="px-4 py-3">{u.resumeCount} / {u.jobCount} / {u.applicationCount}</td>
                  <td className="px-4 py-3">${u.aiCostUsd}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openDetail(u.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-700"
                    >
                      <Eye size={12} /> Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-[12px]">
          <span className="text-slate-400">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => load(page - 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Prev</button>
            <button disabled={page >= totalPages} onClick={() => load(page + 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Next</button>
          </div>
        </div>
      )}

      {selectedDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className={`max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl p-6 shadow-2xl ${dark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}`}>
            <div className="flex items-start justify-between border-b border-slate-200/20 pb-3">
              <div>
                <h3 className="text-[18px] font-bold">{selectedDetail.user.name}</h3>
                <p className="text-[12px] text-slate-400">{selectedDetail.user.email} · {selectedDetail.user.role} · Status: {selectedDetail.user.status}</p>
              </div>
              <button onClick={() => setSelectedDetail(null)} className="rounded-lg p-1 hover:bg-slate-500/20"><X size={18} /></button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-4 text-[11px]">
              <div className={`rounded-xl p-3 ${dark ? 'bg-slate-800' : 'bg-slate-50'}`}>Profile: <strong>{selectedDetail.profileCompletion}%</strong></div>
              <div className={`rounded-xl p-3 ${dark ? 'bg-slate-800' : 'bg-slate-50'}`}>Resumes: <strong>{selectedDetail.usage.resumesGenerated}</strong></div>
              <div className={`rounded-xl p-3 ${dark ? 'bg-slate-800' : 'bg-slate-50'}`}>Jobs / Apps: <strong>{selectedDetail.usage.jobsDiscovered} / {selectedDetail.usage.applicationsSubmitted}</strong></div>
              <div className={`rounded-xl p-3 ${dark ? 'bg-slate-800' : 'bg-slate-50'}`}>AI Cost: <strong>${selectedDetail.usage.estimatedCostUsd}</strong></div>
            </div>

            {hasAdminPerm(currentUser, 'users:write') && (
              <div className="mt-4 flex flex-wrap gap-2">
                {['active', 'suspended', 'deactivated'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={async () => {
                      try {
                        await api.admin.setUserStatus(selectedDetail.user.id, st, 'Admin console status update');
                        notify(`User set to ${st}`);
                        await openDetail(selectedDetail.user.id);
                        await load(page);
                      } catch (err) { notify(err.message, 'error'); }
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-500/30 px-3 py-1.5 text-[11px] font-semibold capitalize hover:bg-violet-500/10"
                  >
                    {st === 'active' ? <CheckCircle2 size={12} /> : <ShieldAlert size={12} />} Set {st}
                  </button>
                ))}
                {currentUser.role === 'super_admin' && selectedDetail.user.id !== currentUser.id && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api.admin.deleteUser(selectedDetail.user.id, 'Super Admin deletion');
                        notify('User deleted permanently');
                        setSelectedDetail(null);
                        await load(page);
                      } catch (err) { notify(err.message, 'error'); }
                    }}
                    className="ml-auto inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-[11px] font-semibold text-white"
                  >
                    <Trash2 size={12} /> Delete Account
                  </button>
                )}
              </div>
            )}

            {hasAdminPerm(currentUser, 'users:support') && (
              <div className={`mt-4 rounded-xl border p-4 ${dark ? 'border-slate-700' : 'border-slate-200'}`}>
                <h4 className="text-[12px] font-bold">Subscription Plan & Credits Override</h4>
                <div className="mt-2 grid gap-2 sm:grid-cols-3 text-[11px]">
                  <select
                    value={subForm.planId}
                    onChange={(e) => setSubForm((f) => ({ ...f, planId: e.target.value }))}
                    className={`rounded-lg border px-2 py-1.5 ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`}
                  >
                    <option value="free">Free</option><option value="basic">Basic</option><option value="pro">Pro</option><option value="premium">Premium</option><option value="custom">Custom</option>
                  </select>
                  <input
                    type="number"
                    placeholder="Bonus credits"
                    value={subForm.bonusCredits}
                    onChange={(e) => setSubForm((f) => ({ ...f, bonusCredits: Number(e.target.value) }))}
                    className={`rounded-lg border px-2 py-1.5 ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`}
                  />
                  <input
                    type="number"
                    placeholder="Daily job limit"
                    value={subForm.customDailyJobLimit}
                    onChange={(e) => setSubForm((f) => ({ ...f, customDailyJobLimit: e.target.value }))}
                    className={`rounded-lg border px-2 py-1.5 ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`}
                  />
                </div>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await api.admin.updateUserSubscription(selectedDetail.user.id, {
                        planId: subForm.planId,
                        bonusCredits: subForm.bonusCredits,
                        customDailyJobLimit: subForm.customDailyJobLimit ? Number(subForm.customDailyJobLimit) : null,
                      });
                      notify('Plan & credits updated');
                      await openDetail(selectedDetail.user.id);
                      await load(page);
                    }}
                    className="rounded-lg bg-[#315844] px-3 py-1.5 text-[11px] font-semibold text-white"
                  >
                    Save Subscription & Limits
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.admin.updateUserSubscription(selectedDetail.user.id, { resetCredits: true });
                      notify('Usage credits reset');
                      await openDetail(selectedDetail.user.id);
                    }}
                    className="rounded-lg border border-slate-500/30 px-3 py-1.5 text-[11px] font-semibold"
                  >
                    Reset Credits
                  </button>
                </div>
              </div>
            )}

            <div className={`mt-4 rounded-xl border p-4 ${dark ? 'border-slate-700' : 'border-slate-200'}`}>
              <h4 className="flex items-center gap-1.5 text-[12px] font-bold"><Bell size={13} /> Send Direct Notification</h4>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 text-[11px]">
                <input
                  placeholder="Title"
                  value={notifForm.title}
                  onChange={(e) => setNotifForm((n) => ({ ...n, title: e.target.value }))}
                  className={`rounded-lg border px-2 py-1.5 ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`}
                />
                <input
                  placeholder="Message"
                  value={notifForm.message}
                  onChange={(e) => setNotifForm((n) => ({ ...n, message: e.target.value }))}
                  className={`rounded-lg border px-2 py-1.5 ${dark ? 'border-slate-700 bg-slate-800' : 'border-slate-200'}`}
                />
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await api.admin.notifyUser(selectedDetail.user.id, notifForm);
                    notify('Notification sent to user');
                    setNotifForm({ title: '', message: '' });
                  } catch (err) { notify(err.message, 'error'); }
                }}
                className="mt-2 rounded-lg bg-violet-600 px-3 py-1.5 text-[11px] font-semibold text-white"
              >
                Send Notification
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function UserActivityPanel({ dark, notify }) {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.admin.activities({ q, limit: 50 });
      setItems(res.activities || []);
    } catch (err) {
      notify(err.message || 'Could not load activity feed', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={`text-[20px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>User Activity Stream</h2>
        <div className="flex gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter activity..."
            className={`rounded-xl border px-3 py-1.5 text-[12px] ${dark ? 'border-slate-700 bg-slate-800 text-white' : 'border-slate-200 bg-white'}`}
          />
          <button onClick={load} className="rounded-xl bg-violet-600 px-3 py-1.5 text-[12px] font-semibold text-white">Filter</button>
        </div>
      </div>
      {loading ? <SkeletonRows dark={dark} /> : (
        <div className={`overflow-x-auto rounded-2xl border ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
          <table className="w-full text-left text-[12px]">
            <thead className={dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-50 text-slate-600'}>
              <tr><th className="px-4 py-2.5">User</th><th className="px-4 py-2.5">Event</th><th className="px-4 py-2.5">Feature</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5">Time</th></tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id} className={`border-t ${dark ? 'border-slate-800' : 'border-slate-100'}`}>
                  <td className="px-4 py-2.5">{a.userEmail || a.userName}</td>
                  <td className="px-4 py-2.5 font-semibold">{a.eventType}</td>
                  <td className="px-4 py-2.5">{a.feature}</td>
                  <td className="px-4 py-2.5">{a.status}</td>
                  <td className="px-4 py-2.5 text-[11px] text-slate-400">{new Date(a.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
