import {
  ArrowRight,
  Bot,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  FileCheck2,
  Files,
  FileText,
  FileUp,
  Globe,
  Lightbulb,
  ListChecks,
  MailCheck,
  Pencil,
  Plus,
  Target,
} from 'lucide-react';
import Button from '../components/common/Button.jsx';
import StatCard from '../components/common/StatCard.jsx';
import { formatDate, initials } from '../utils/helpers.js';
import { profileCompleteness } from '../utils/resumeTailor.js';

function HowItWorks({ icon: Icon, title, text }) {
  return (
    <div className="flex items-start gap-3 px-1 py-1">
      <span className="mt-0.5 text-violet-500">
        <Icon size={16} />
      </span>
      <div>
        <p className="text-[10px] font-semibold text-slate-600">{title}</p>
        <p className="mt-1 text-[9px] leading-4 text-slate-400">{text}</p>
      </div>
    </div>
  );
}

export default function OverviewPage({
  profile,
  history,
  profileIsDemo,
  dashboardMeta = {},
  onCreate,
  onTrySample,
  onNavigate,
  onOpenResume,
}) {
  const completeness = profileCompleteness(profile);
  const average = history.length
    ? Math.round(history.reduce((total, item) => total + (item.analysis?.score || 0), 0) / history.length)
    : null;
  const name = profile.personal?.name?.split(' ')[0] || 'there';
  const dateLabel = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  const sources = dashboardMeta.sources || [];
  const jobs = dashboardMeta.jobs || [];
  const outreachItems = dashboardMeta.outreachItems || [];
  const stats = dashboardMeta.outreachStats || {};
  const agentRuns = dashboardMeta.agentRuns || [];
  const interviews = outreachItems.filter((i) => i.status === 'interview_scheduled' || i.interviewAt);
  const followUpsDue = outreachItems.filter((i) => i.isFollowUpDue);

  return (
    <div className="mx-auto max-w-[1450px] space-y-6">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="muted-kicker">Your workspace · {dateLabel}</p>
          <h1 className="mt-2 text-[28px] font-bold tracking-[-.045em] text-slate-900 sm:text-[32px]">
            Good to see you, {name}.
          </h1>
          <p className="mt-2 max-w-xl text-[13px] leading-6 text-slate-500">
            Make your experience easier to find in every application, without changing the facts that make it yours.
          </p>
        </div>
        <Button icon={Plus} size="lg" onClick={onCreate}>
          Create tailored resume
        </Button>
      </div>

      {profileIsDemo && (
        <div className="-mt-2 flex items-start gap-2.5 rounded-xl border border-violet-100 bg-violet-50/70 px-4 py-3 text-[10px] leading-5 text-violet-800">
          <Lightbulb size={15} className="mt-0.5 shrink-0" />
          <span>
            <strong>Sample data is loaded.</strong> Replace the fictional profile details before exporting a resume.{' '}
            <button onClick={() => onNavigate('profile')} className="font-bold underline underline-offset-2">
              Edit master profile
            </button>
          </span>
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-[#eef1ec] px-6 py-6 sm:px-8 sm:py-8">
        <div className="grid items-center gap-7 lg:grid-cols-[minmax(0,1fr)_350px]">
          <div className="max-w-2xl">
            <p className="text-[10px] font-bold uppercase tracking-[.13em] text-violet-700">For your next application</p>
            <h2 className="mt-3 max-w-[620px] text-[27px] font-bold leading-[1.15] tracking-[-.035em] text-slate-900 sm:text-[34px]">
              Make your experience clear for each role.
            </h2>
            <p className="mt-3 max-w-[510px] text-[12px] leading-6 text-slate-600">
              Start with your profile, compare it with a job description, then decide what belongs in the final version.
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Button icon={ArrowRight} onClick={onCreate}>
                Create a resume
              </Button>
              <Button variant="secondary" icon={FileText} onClick={onTrySample}>
                Try the sample job
              </Button>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <p className="text-[10px] font-bold uppercase tracking-[.1em] text-slate-500">Application checklist</p>
              <span className="text-[9px] text-slate-400">3 steps</span>
            </div>
            <div className="mt-1 divide-y divide-slate-100">
              <div className="flex items-center gap-3 py-3">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#edf2ed] text-[9px] font-bold text-violet-700">
                  01
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold text-slate-700">Profile</p>
                  <p className="mt-0.5 truncate text-[9px] text-slate-400">{profile.personal?.name || 'Add your details'}</p>
                </div>
                <CheckCircle2 size={15} className="text-emerald-600" />
              </div>
              <div className="flex items-center gap-3 py-3">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-slate-100 text-[9px] font-bold text-slate-500">
                  02
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold text-slate-700">Job description</p>
                  <p className="mt-0.5 truncate text-[9px] text-slate-400">Add the role you are applying for</p>
                </div>
                <span className="text-[9px] text-slate-400">Next</span>
              </div>
              <div className="flex items-center gap-3 pt-3">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-slate-100 text-[9px] font-bold text-slate-500">
                  03
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold text-slate-700">Review & export</p>
                  <p className="mt-0.5 truncate text-[9px] text-slate-400">You approve the final copy</p>
                </div>
                <span className="text-[9px] text-slate-400">Later</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          icon={Files}
          label="Tailored resumes"
          value={history.length}
          foot={history.length ? 'Saved in this workspace' : 'Your next version starts here'}
          tint="violet"
        />
        <StatCard
          icon={Target}
          label="Average keyword match"
          value={average === null ? '—' : `${average}%`}
          foot={average === null ? 'Appears after your first analysis' : 'Across saved versions'}
          tint="mint"
        />
        <StatCard
          icon={ListChecks}
          label="Profile completeness"
          value={`${completeness}%`}
          foot="More detail helps you tailor with confidence"
          tint="amber"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <button
          onClick={() => onNavigate('agent')}
          className="soft-card flex items-center justify-between gap-3 p-4 text-left transition hover:border-violet-200 hover:bg-violet-50/30"
        >
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Selected sources</p>
            <p className="mt-1 text-[20px] font-bold text-slate-900">{sources.length}</p>
            <p className="mt-0.5 truncate text-[10px] text-slate-500">
              {sources.length ? sources.join(', ') : 'Configure feeds in AI Agent'}
            </p>
          </div>
          <Globe size={18} className="shrink-0 text-violet-600" />
        </button>

        <button
          onClick={() => onNavigate('agent')}
          className="soft-card flex items-center justify-between gap-3 p-4 text-left transition hover:border-violet-200 hover:bg-violet-50/30"
        >
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Discovered jobs</p>
            <p className="mt-1 text-[20px] font-bold text-slate-900">{jobs.length}</p>
            <p className="mt-0.5 text-[10px] text-slate-500">
              {jobs.filter((j) => (j.matchScore || 0) >= 65 && !j.isExpired).length} high-match active
            </p>
          </div>
          <Briefcase size={18} className="shrink-0 text-emerald-600" />
        </button>

        <button
          onClick={() => onNavigate('outreach')}
          className="soft-card flex items-center justify-between gap-3 p-4 text-left transition hover:border-violet-200 hover:bg-violet-50/30"
        >
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Outreach & approval</p>
            <p className="mt-1 text-[20px] font-bold text-slate-900">
              {stats.approved || 0} <span className="text-[12px] font-normal text-slate-400">/ {stats.total || 0}</span>
            </p>
            <p className="mt-0.5 text-[10px] text-slate-500">
              {stats.pendingReview || 0} queued · {stats.sent || 0} sent
            </p>
          </div>
          <MailCheck size={18} className="shrink-0 text-sky-600" />
        </button>

        <button
          onClick={() => onNavigate('outreach')}
          className="soft-card flex items-center justify-between gap-3 p-4 text-left transition hover:border-violet-200 hover:bg-violet-50/30"
        >
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Interviews & follow-ups</p>
            <p className="mt-1 text-[20px] font-bold text-slate-900">{interviews.length}</p>
            <p className="mt-0.5 text-[10px] text-slate-500">
              {followUpsDue.length} follow-up{followUpsDue.length === 1 ? '' : 's'} due · {agentRuns.length} agent runs
            </p>
          </div>
          <CalendarClock size={18} className="shrink-0 text-amber-600" />
        </button>
      </div>

      {(interviews.length > 0 || followUpsDue.length > 0 || agentRuns.length > 0 || outreachItems.length > 0) && (
        <div className="grid gap-5 xl:grid-cols-2">
          <section className="soft-card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CalendarClock size={16} className="text-amber-600" />
                <h3 className="text-[14px] font-bold text-slate-800">Interview reminders & outreach drafts</h3>
              </div>
              <button
                onClick={() => onNavigate('outreach')}
                className="text-[11px] font-semibold text-violet-600 hover:text-violet-700"
              >
                Open Outreach Hub
              </button>
            </div>
            {interviews.length > 0 || followUpsDue.length > 0 ? (
              <div className="mt-4 divide-y divide-slate-100">
                {interviews.slice(0, 3).map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-[11px]">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-800">
                        {item.title} · {item.company || 'Company'}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-slate-500">
                        {item.interviewAt ? `Interview: ${item.interviewAt}` : 'Interview scheduled'}
                        {item.interviewNotes ? ` — ${item.interviewNotes}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">
                      Interview
                    </span>
                  </div>
                ))}
                {followUpsDue.slice(0, 2).map((item) => (
                  <div key={`fu-${item.id}`} className="flex items-center justify-between gap-3 py-2.5 text-[11px]">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-800">
                        Follow-up due: {item.title} · {item.company || 'Company'}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-slate-500">{item.recipientEmail || 'Official link'}</p>
                    </div>
                    <span className="shrink-0 rounded-md bg-amber-50 px-2 py-0.5 text-[9px] font-bold text-amber-700">
                      Follow-up
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {outreachItems.slice(0, 3).map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-[11px]">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-800">
                        {item.title} · {item.company || 'Company'}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-slate-500">
                        {item.recipientEmail || 'No email'} ({item.contactType || 'manual'}) · {item.emailSubject}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[9px] font-semibold text-slate-600">
                      {item.approved ? 'Approved' : item.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="soft-card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bot size={16} className="text-violet-600" />
                <h3 className="text-[14px] font-bold text-slate-800">Recent AI agent activity</h3>
              </div>
              <button
                onClick={() => onNavigate('agent')}
                className="text-[11px] font-semibold text-violet-600 hover:text-violet-700"
              >
                Open AI Agent
              </button>
            </div>
            {agentRuns.length ? (
              <div className="mt-4 divide-y divide-slate-100">
                {agentRuns.slice(0, 3).map((run) => (
                  <div key={run.id} className="flex items-center justify-between gap-3 py-2.5 text-[11px]">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-800">
                        {run.title || 'Target role'} · {run.company || 'Company'}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-slate-500">
                        {run.providerUsed || 'local'} · Match {run.matchScore ?? 0}% · ATS est. {run.atsScore ?? 0}%
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-violet-50 px-2 py-0.5 text-[9px] font-bold text-violet-700">
                      {run.status}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-[11px] text-slate-500">No agent runs recorded yet. Discover jobs or run a target role from AI Agent.</p>
            )}
          </section>
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(290px,.8fr)]">
        <section className="soft-card overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-5 pb-4 pt-5 sm:px-6">
            <div>
              <h3 className="text-[14px] font-bold text-slate-800">Recent resumes</h3>
              <p className="mt-1 text-[11px] text-slate-400">Your role-specific versions, all in one place.</p>
            </div>
            <button
              onClick={() => onNavigate('resumes')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-600 hover:text-violet-700"
            >
              View all <ChevronRight size={14} />
            </button>
          </div>
          {history.length ? (
            <div className="divide-y divide-slate-100">
              {history.slice(0, 4).map((item) => (
                <button
                  key={item.id}
                  onClick={() => onOpenResume(item)}
                  className="group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-4 text-left transition hover:bg-slate-50/80 sm:grid-cols-[minmax(0,1fr)_130px_75px_90px] sm:px-6"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-600">
                      <FileText size={17} />
                    </span>
                    <span className="min-w-0">
                      <strong className="block truncate text-[12px] font-semibold text-slate-700">
                        {item.title || 'Tailored resume'}
                      </strong>
                      <span className="mt-1 block truncate text-[10px] text-slate-400">
                        {item.company || 'Company not specified'}
                      </span>
                    </span>
                  </div>
                  <span className="hidden text-[11px] text-slate-500 sm:block">{item.company || '—'}</span>
                  <span className="rounded-lg bg-emerald-50 px-2 py-1 text-center text-[10px] font-bold text-emerald-700">
                    {item.analysis?.score ?? 0}%
                  </span>
                  <span className="hidden text-right text-[10px] text-slate-400 sm:block">{formatDate(item.createdAt)}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="mx-5 mb-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-8 text-center sm:mx-6">
              <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-white text-violet-500 shadow-sm">
                <FileText size={21} />
              </span>
              <h4 className="mt-3 text-[12px] font-semibold text-slate-700">No tailored resumes yet</h4>
              <p className="mx-auto mt-1 max-w-xs text-[10px] leading-5 text-slate-400">
                Create your first role-specific version. Your master profile is ready to use.
              </p>
              <button onClick={onCreate} className="mt-3 text-[10px] font-semibold text-violet-600 hover:text-violet-700">
                Create a resume <ArrowRight className="ml-1 inline" size={12} />
              </button>
            </div>
          )}
        </section>

        <section className="soft-card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#e8eee8] text-[13px] font-bold text-[#45664e]">
                {initials(profile.personal?.name)}
              </span>
              <div>
                <h3 className="text-[12px] font-bold text-slate-800">{profile.personal?.name || 'Your profile'}</h3>
                <p className="mt-1 max-w-[180px] truncate text-[10px] text-slate-400">
                  {profile.personal?.role || 'Add your role title'}
                </p>
              </div>
            </div>
            <button
              onClick={() => onNavigate('profile')}
              aria-label="Edit profile"
              className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <Pencil size={14} />
            </button>
          </div>
          <div className="mt-6 flex items-center justify-between text-[10px]">
            <span className="font-medium text-slate-500">Profile completeness</span>
            <span className="font-bold text-slate-700">{completeness}%</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${completeness}%` }} />
          </div>
          <p className="mt-4 text-[10px] leading-5 text-slate-400">
            Add real skills, achievements, and project details so the right evidence is easier to surface for each job.
          </p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {(profile.skills || []).slice(0, 5).map((skill) => (
              <span key={skill} className="rounded-lg border border-slate-100 bg-slate-50 px-2 py-1 text-[9px] font-medium text-slate-500">
                {skill}
              </span>
            ))}
            {profile.skills?.length > 5 && (
              <span className="rounded-lg bg-slate-50 px-2 py-1 text-[9px] text-slate-400">+{profile.skills.length - 5}</span>
            )}
          </div>
        </section>
      </div>

      <div className="grid gap-3 rounded-2xl border border-slate-200/80 bg-white/70 px-5 py-4 sm:grid-cols-3">
        <HowItWorks icon={FileUp} title="Add your starting point" text="Upload a resume or use your saved profile." />
        <HowItWorks icon={Target} title="Understand the role" text="See which keywords are already evidenced." />
        <HowItWorks icon={FileCheck2} title="Review before export" text="Edit the content, then download or print." />
      </div>
    </div>
  );
}
