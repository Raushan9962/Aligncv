import { useState } from 'react';
import { ArrowLeft, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { ADMIN_NAV_ITEMS, hasAdminPerm } from './adminConstants.jsx';
import {
  LiveUsersPanel,
  OverviewPanel,
  UserActivityPanel,
  UsersManagementPanel,
} from './AdminOverviewUsersPanels.jsx';
import {
  AiAgentsAdminPanel,
  AiProvidersAdminPanel,
  ApiUsageAdminPanel,
  EmailsAppsAdminPanel,
  ExpensesAdminPanel,
  ExtensionAdminPanel,
  JobDiscoveryAdminPanel,
  ResumesAdminPanel,
} from './AdminOpsPanels.jsx';
import {
  AdminManagementPanel,
  AuditLogsPanel,
  BackgroundJobsAdminPanel,
  NotificationsAdminPanel,
  PaymentsAdminPanel,
  PlansAdminPanel,
  PlatformSettingsPanel,
  ReportsAdminPanel,
  SystemHealthAdminPanel,
} from './AdminPlatformPanels.jsx';

export default function AdminPortal({ currentUser, onExitAdmin, onLogout, notify }) {
  const [section, setSection] = useState('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem('aligncv_admin_dark') === '1'; } catch { return false; }
  });

  const toggleDark = () => {
    setDark((prev) => {
      const next = !prev;
      try { localStorage.setItem('aligncv_admin_dark', next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  };

  const visibleItems = ADMIN_NAV_ITEMS.filter((item) => {
    if (item.superOnly) return currentUser?.role === 'super_admin';
    return hasAdminPerm(currentUser, item.perm);
  });

  return (
    <div className={`min-h-screen ${dark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'}`}>
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[256px] flex-col border-r px-3 py-5 transition-transform lg:translate-x-0 ${
          dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
        } ${mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'}`}
      >
        <div className="mb-4 flex items-center justify-between px-2">
          <div>
            <span className="text-[17px] font-extrabold tracking-tight">align<span className="text-violet-500">cv</span></span>
            <span className="ml-1.5 rounded bg-violet-600 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
              {currentUser?.role}
            </span>
          </div>
          <button onClick={() => setMobileOpen(false)} className="lg:hidden"><X size={18} /></button>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto pr-1" aria-label="Admin navigation">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => { setSection(item.id); setMobileOpen(false); }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[11px] font-medium transition ${
                  active
                    ? 'bg-violet-600 font-semibold text-white'
                    : dark
                      ? 'text-slate-300 hover:bg-slate-800'
                      : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon size={14} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-3 space-y-2 border-t border-slate-500/20 pt-3 text-[11px]">
          <button
            onClick={onExitAdmin}
            className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 font-semibold ${
              dark ? 'border-slate-700 text-slate-200 hover:bg-slate-800' : 'border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <ArrowLeft size={14} /> User Workspace
          </button>
        </div>
      </aside>

      <div className="min-h-screen lg:pl-[256px]">
        <header className={`sticky top-0 z-20 flex items-center justify-between border-b px-5 py-3.5 ${dark ? 'border-slate-800 bg-slate-900/95' : 'border-slate-200 bg-white/95'} backdrop-blur`}>
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileOpen(true)} className="rounded-lg p-1.5 lg:hidden" aria-label="Open admin navigation"><Menu size={18} /></button>
            <span className="text-[13px] font-bold">
              {visibleItems.find((i) => i.id === section)?.label || 'Admin Portal'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-[11px] text-slate-400 sm:inline">{currentUser?.email}</span>
            <button
              type="button"
              onClick={toggleDark}
              aria-label="Toggle dark mode"
              className={`rounded-xl border p-2 ${dark ? 'border-slate-700 text-amber-300' : 'border-slate-200 text-slate-600'}`}
            >
              {dark ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 px-3 py-1.5 text-[11px] font-semibold text-rose-500 hover:bg-rose-500/10"
            >
              <LogOut size={13} /> Logout
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] p-5 sm:p-7">
          {section === 'overview' && <OverviewPanel dark={dark} notify={notify} />}
          {section === 'live-users' && <LiveUsersPanel dark={dark} notify={notify} />}
          {section === 'users' && <UsersManagementPanel currentUser={currentUser} dark={dark} notify={notify} />}
          {section === 'user-activity' && <UserActivityPanel dark={dark} notify={notify} />}
          {section === 'job-discovery' && <JobDiscoveryAdminPanel dark={dark} notify={notify} />}
          {section === 'resumes' && <ResumesAdminPanel currentUser={currentUser} dark={dark} notify={notify} />}
          {section === 'ai-agents' && <AiAgentsAdminPanel dark={dark} notify={notify} />}
          {section === 'ai-providers' && <AiProvidersAdminPanel currentUser={currentUser} dark={dark} notify={notify} />}
          {section === 'api-usage' && <ApiUsageAdminPanel dark={dark} notify={notify} />}
          {section === 'expenses' && <ExpensesAdminPanel dark={dark} notify={notify} />}
          {section === 'emails' && <EmailsAppsAdminPanel mode="emails" dark={dark} notify={notify} />}
          {section === 'applications' && <EmailsAppsAdminPanel mode="applications" dark={dark} notify={notify} />}
          {section === 'extension' && <ExtensionAdminPanel dark={dark} notify={notify} />}
          {section === 'plans' && <PlansAdminPanel dark={dark} notify={notify} />}
          {section === 'payments' && <PaymentsAdminPanel dark={dark} notify={notify} />}
          {section === 'system-health' && <SystemHealthAdminPanel dark={dark} notify={notify} />}
          {section === 'background-jobs' && <BackgroundJobsAdminPanel dark={dark} notify={notify} />}
          {section === 'notifications' && <NotificationsAdminPanel dark={dark} notify={notify} />}
          {section === 'reports' && <ReportsAdminPanel dark={dark} notify={notify} />}
          {section === 'admins' && <AdminManagementPanel dark={dark} notify={notify} />}
          {section === 'audit-logs' && <AuditLogsPanel dark={dark} notify={notify} />}
          {section === 'settings' && <PlatformSettingsPanel dark={dark} notify={notify} />}
        </main>
      </div>
    </div>
  );
}
