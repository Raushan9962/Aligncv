import { ChevronRight, CircleHelp, Menu } from 'lucide-react';
import { initials } from '../../utils/helpers.js';

export default function Topbar({ pageTitle, page, step, stepNames, backendStatus, profile, onOpenMobile, onHelp }) {
  return (
    <header className="sticky top-0 z-20 flex h-[65px] items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-xl sm:px-7">
      <div className="flex items-center gap-2">
        <button
          className="grid h-9 w-9 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 lg:hidden"
          onClick={onOpenMobile}
          aria-label="Open navigation"
        >
          <Menu size={18} />
        </button>
        <div className="flex items-center gap-2 text-[10px] text-slate-400">
          <span className="hidden sm:inline">Workspace</span>
          <ChevronRight className="hidden sm:block" size={13} />
          <span className="font-semibold text-slate-600">
            {pageTitle}
            {page === 'create' && step > 1 ? ` · ${stepNames[step - 1]}` : ''}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="hidden items-center gap-1.5 text-[9px] text-slate-400 md:inline-flex">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              backendStatus === 'connected' ? 'bg-emerald-500' : backendStatus === 'connecting' ? 'bg-amber-400' : 'bg-slate-300'
            }`}
          />
          {backendStatus === 'connected' ? 'Local backend connected' : backendStatus === 'connecting' ? 'Connecting…' : 'Browser-only mode'}
        </span>
        <button
          onClick={onHelp}
          className="hidden items-center gap-1.5 text-[10px] font-medium text-slate-400 transition hover:text-slate-700 sm:inline-flex"
        >
          <CircleHelp size={15} /> Help
        </button>
        <span className="grid h-8 w-8 place-items-center rounded-full bg-[#e8eee8] text-[10px] font-bold text-[#45664e]">
          {initials(profile.personal?.name)}
        </span>
      </div>
    </header>
  );
}
