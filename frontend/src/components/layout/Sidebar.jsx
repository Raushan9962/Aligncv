import { Bot, Compass, FileCheck2, Files, LayoutDashboard, Link2, LogOut, Plus, Send, Shield, ShieldCheck, UserRound } from 'lucide-react';
import { initials } from '../../utils/helpers.js';

function NavItem({ active, icon: Icon, label, count, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[11px] transition ${
        active ? 'bg-violet-50 font-semibold text-violet-700' : 'font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-700'
      }`}
    >
      <Icon size={16} strokeWidth={active ? 2.1 : 1.8} />
      <span className="flex-1">{label}</span>
      {count > 0 && (
        <span className={`rounded-md px-1.5 py-0.5 text-[8px] font-bold ${active ? 'bg-white text-violet-600' : 'bg-slate-100 text-slate-400'}`}>
          {count}
        </span>
      )}
    </button>
  );
}

export default function Sidebar({
  page,
  historyCount,
  pendingOutreachCount = 0,
  backendStatus,
  profile,
  currentUser,
  mobileOpen,
  onNavigate,
  onOpenAdmin,
  onStartNew,
  onLogout,
  onCloseMobile,
}) {
  const canOpenAdmin = ['super_admin', 'admin', 'support_admin', 'analytics_admin'].includes(currentUser?.role);
  return (
    <>
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r border-slate-200/80 bg-white px-4 pb-4 pt-6 transition-transform duration-200 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        <button onClick={() => onNavigate('overview')} className="mb-10 flex items-center gap-2.5 px-2 text-left">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#315844] text-white">
            <span className="text-[17px] font-bold leading-none">a</span>
          </span>
          <span className="text-[18px] font-extrabold tracking-[-.07em] text-slate-900">
            align<span className="text-violet-500">cv</span>
          </span>
        </button>

        <p className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[.15em] text-slate-400">Workspace</p>
        <nav className="space-y-1" aria-label="Main navigation">
          <NavItem active={page === 'overview'} icon={LayoutDashboard} label="Overview" onClick={() => onNavigate('overview')} />
          <NavItem active={page === 'discovery'} icon={Compass} label="AI Job Discovery" onClick={() => onNavigate('discovery')} />
          <NavItem active={page === 'career-links'} icon={Link2} label="Career Page Links" onClick={() => onNavigate('career-links')} />
          <NavItem active={page === 'agent'} icon={Bot} label="AI Agent" onClick={() => onNavigate('agent')} />
          <NavItem
            active={page === 'outreach'}
            icon={Send}
            label="Outreach Hub"
            count={pendingOutreachCount || undefined}
            onClick={() => onNavigate('outreach')}
          />
          <NavItem active={page === 'resumes'} icon={Files} label="My resumes" count={historyCount} onClick={() => onNavigate('resumes')} />
          <NavItem active={page === 'ats-checker'} icon={FileCheck2} label="ATS Resume Check" onClick={() => onNavigate('ats-checker')} />
          <NavItem active={page === 'profile'} icon={UserRound} label="Master profile" onClick={() => onNavigate('profile')} />
        </nav>

        <div className="mt-7 px-3">
          <p className="mb-2 text-[9px] font-bold uppercase tracking-[.15em] text-slate-400">Create</p>
          <button
            onClick={onStartNew}
            className="flex w-full items-center gap-2.5 rounded-xl border border-violet-100 bg-violet-50/70 px-3 py-2.5 text-left text-[10px] font-semibold text-violet-700 transition hover:bg-violet-100"
          >
            <span className="grid h-6 w-6 place-items-center rounded-lg bg-white">
              <Plus size={14} />
            </span>
            New tailored resume
          </button>
        </div>

        <div className="mt-auto">
          {canOpenAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2.5 text-[11px] font-bold text-white transition hover:bg-slate-800"
            >
              <Shield size={14} className="text-violet-400" />
              Super Admin Portal
            </button>
          )}
          <div className="mb-4 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3.5">
            <div className="flex items-center gap-2 text-emerald-800">
              <ShieldCheck size={15} />
              <p className="text-[10px] font-bold">Private workspace</p>
            </div>
            <p className="mt-1.5 text-[9px] leading-4 text-emerald-800/70">
              {backendStatus === 'connected' ? 'Saved in the local SQLite backend. No cloud sync.' : 'Saved in this browser while the backend is offline.'}
            </p>
          </div>
          <div className="flex items-center gap-2.5 border-t border-slate-100 px-1 pt-4">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#e8eee8] text-[10px] font-bold text-[#45664e]">
              {initials(profile.personal?.name || currentUser.name)}
            </span>
            <span className="min-w-0 flex-1">
              <strong className="block truncate text-[10px] font-bold text-slate-700">
                {currentUser.name || profile.personal?.name || 'Your account'}
              </strong>
              <span className="mt-0.5 block truncate text-[9px] text-slate-400">{currentUser.email}</span>
            </span>
            <button
              onClick={onLogout}
              title="Log out"
              className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              aria-label="Log out"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>
      {mobileOpen && (
        <button aria-label="Close navigation" onClick={onCloseMobile} className="fixed inset-0 z-30 bg-slate-900/20 lg:hidden" />
      )}
    </>
  );
}
