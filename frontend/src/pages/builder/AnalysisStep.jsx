import { AlertTriangle, ArrowLeft, ArrowRight, Pencil, Target } from 'lucide-react';
import Button from '../../components/common/Button.jsx';

function KeywordCard({ title, description, items, kind }) {
  const good = kind === 'matched';
  return (
    <section className="soft-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className={`mt-1 h-2 w-2 rounded-full ${good ? 'bg-emerald-500' : 'bg-rose-400'}`} />
          <div>
            <h3 className="text-[11px] font-bold text-slate-700">{title}</h3>
            <p className="mt-1 text-[9px] leading-4 text-slate-400">{description}</p>
          </div>
        </div>
        <span className="text-[9px] font-semibold text-slate-400">{items.length}</span>
      </div>
      <div className="mt-4 flex min-h-8 flex-wrap gap-2">
        {items.length ? (
          items.map((item) => (
            <span
              key={item.label}
              className={`rounded-lg border px-2.5 py-1.5 text-[9px] font-medium ${
                good ? 'border-emerald-100 bg-emerald-50 text-emerald-800' : 'border-rose-100 bg-rose-50 text-rose-700'
              }`}
            >
              {item.label}
            </span>
          ))
        ) : (
          <span className="text-[9px] text-slate-400">{good ? 'No recognized matches yet.' : 'No uncovered terms detected.'}</span>
        )}
      </div>
    </section>
  );
}

export default function AnalysisStep({ analysis, draft, onBack, onBuild, building }) {
  const total = analysis?.keywords?.length || 0;
  const matched = analysis?.matched || [];
  const missing = analysis?.missing || [];
  const score = analysis?.score || 0;

  return (
    <div className="mx-auto max-w-[1050px]">
      <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="muted-kicker">
            Step 3 of 4 · {draft.title || 'Target role'}
            {draft.company ? ` at ${draft.company}` : ''}
          </p>
          <h2 className="mt-2 text-[22px] font-bold tracking-[-.035em] text-slate-900">Your fit, at a glance.</h2>
          <p className="mt-1 text-[11px] text-slate-500">We compare job-description terms with evidence in your saved profile.</p>
        </div>
        <Button variant="secondary" size="sm" icon={Pencil} onClick={onBack}>
          Edit job description
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[.84fr_1.16fr]">
        <section className="soft-card flex min-h-[190px] items-center gap-5 p-5 sm:p-6">
          <div className="score-donut" style={{ background: `conic-gradient(#52705c ${score}%, #edf0f6 ${score}% 100%)` }}>
            <div className="score-donut-center">
              <strong>{score}%</strong>
              <span>keyword match</span>
            </div>
          </div>
          <div>
            <p className="muted-kicker">Keyword coverage</p>
            <h3 className="mt-1.5 text-[13px] font-bold text-slate-800">
              {score >= 75 ? 'Strong starting alignment' : score >= 45 ? 'Room to sharpen the fit' : 'A few gaps to review'}
            </h3>
            <p className="mt-2 max-w-xs text-[10px] leading-5 text-slate-500">
              {matched.length} of {total} recognized job keywords appear in your profile. Only include additional terms if they reflect real experience.
            </p>
            <div className="mt-3 inline-flex items-center gap-1.5 text-[9px] text-slate-400">
              <Target size={12} /> Simple keyword coverage estimate
            </div>
          </div>
        </section>

        <section className="soft-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-[12px] font-bold text-slate-700">Analysis summary</h3>
              <p className="mt-1 text-[9px] text-slate-400">No information has been added to your profile.</p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[9px] font-semibold text-slate-500">{total} signals found</span>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
              <p className="text-[9px] font-medium text-emerald-700">In your profile</p>
              <p className="mt-1 text-[21px] font-bold tracking-tight text-emerald-800">{matched.length}</p>
            </div>
            <div className="rounded-xl border border-rose-100 bg-rose-50/60 p-3">
              <p className="text-[9px] font-medium text-rose-700">Not found in profile</p>
              <p className="mt-1 text-[21px] font-bold tracking-tight text-rose-800">{missing.length}</p>
            </div>
          </div>
          <div className="mt-4 rounded-xl bg-slate-50 px-3.5 py-3 text-[9px] leading-5 text-slate-500">
            A missing keyword may be something you know but have not written down. Verify before deciding it is a true gap.
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <KeywordCard title="Matched keywords" description="These terms are already supported by your profile." items={matched} kind="matched" />
        <KeywordCard title="Not found in profile" description="Add only if you genuinely have this experience." items={missing} kind="missing" />
      </div>

      {!total && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-100 bg-amber-50 p-3 text-[10px] leading-5 text-amber-800">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          No recognized keywords were found in the pasted description. You can still build a resume preview, but try including the full requirements section for a more useful comparison.
        </div>
      )}

      <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <p className="hidden text-[9px] text-slate-400 sm:block">The tailoring preview reorders existing content and uses no new facts.</p>
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" icon={ArrowLeft} onClick={onBack}>
            Back
          </Button>
          <Button icon={ArrowRight} disabled={building} onClick={onBuild}>
            {building ? 'Building…' : 'Build tailored preview'}
          </Button>
        </div>
      </div>
    </div>
  );
}
