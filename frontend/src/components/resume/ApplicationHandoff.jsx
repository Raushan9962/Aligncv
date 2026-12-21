import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { formatDate, getPortalLabel } from '../../utils/helpers.js';
import Button from '../common/Button.jsx';

export default function ApplicationHandoff({ draft, onOpenPortal, onMarkApplied }) {
  const status = draft.applicationStatus || 'Not applied';
  const statusText =
    status === 'Applied'
      ? `Marked applied${draft.appliedAt ? ` · ${formatDate(draft.appliedAt)}` : ''}`
      : status === 'Portal opened'
        ? 'Portal opened · waiting for your confirmation'
        : 'Not submitted yet';
  const statusColor =
    status === 'Applied' ? 'text-emerald-700 bg-emerald-50' : status === 'Portal opened' ? 'text-amber-700 bg-amber-50' : 'text-slate-500 bg-slate-100';
  return (
    <section className="mb-4 flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-[#f0f3ef] p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-violet-700">
          <ArrowUpRight size={17} />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[11px] font-bold text-slate-800">
              {draft.jdUrl ? `Continue to ${getPortalLabel(draft.jdUrl)}` : 'Apply on the job portal'}
            </h3>
            <span className={`rounded-md px-2 py-1 text-[8px] font-semibold ${statusColor}`}>{statusText}</span>
          </div>
          <p className="mt-1 max-w-2xl text-[9px] leading-5 text-slate-500">
            Open the original listing and submit there. This app prepares the resume but does not sign in or submit applications for you.
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Button variant="secondary" size="sm" icon={ArrowUpRight} disabled={!draft.jdUrl} onClick={onOpenPortal}>
          Open job page
        </Button>
        <Button variant="primary" size="sm" icon={CheckCircle2} disabled={!draft.jdUrl || status === 'Applied'} onClick={onMarkApplied}>
          {status === 'Applied' ? 'Applied' : 'I submitted it'}
        </Button>
      </div>
    </section>
  );
}
