import { useRef } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  FileText,
  Link2,
  ShieldCheck,
  Sparkles,
  Target,
  UploadCloud,
} from 'lucide-react';
import Button from '../../components/common/Button.jsx';
import { Field, TextareaField } from '../../components/common/Field.jsx';
import SectionHeading from '../../components/common/SectionHeading.jsx';
import { SAMPLE_JD } from '../../constants/demoProfile.js';
import { cleanText, getPortalLabel } from '../../utils/helpers.js';

export default function JobStep({
  draft,
  setDraft,
  onAnalyze,
  onRunAgent,
  onFile,
  onOpenJobLink,
  fileLoading,
  analyzing,
  agentRunning,
  backendStatus,
}) {
  const fileRef = useRef(null);
  const canAnalyze = cleanText(draft.jdText).length >= 30;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_275px]">
      <section className="soft-card p-5 sm:p-7">
        <SectionHeading
          icon={BriefcaseBusiness}
          eyebrow="Step 2 of 4"
          title="Add the job you want to target"
          description="Paste the full description when possible. The more context you give, the more useful the comparison."
          right={
            <button
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  title: 'Senior Frontend Engineer',
                  company: 'Northstar Commerce',
                  jdText: SAMPLE_JD,
                  analysis: null,
                  tailored: null,
                  jdTab: 'paste',
                }))
              }
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-[10px] font-semibold text-violet-600 transition hover:bg-violet-50"
            >
              <FileText size={13} /> Load sample job
            </button>
          }
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Job title (auto-detected from JD if blank)"
            value={draft.title}
            onChange={(e) => setDraft((current) => ({ ...current, title: e.target.value, analysis: null, tailored: null }))}
            placeholder="e.g. Full Stack Developer"
            icon={BriefcaseBusiness}
          />
          <Field
            label="Company (optional)"
            value={draft.company}
            onChange={(e) => setDraft((current) => ({ ...current, company: e.target.value }))}
            placeholder="Optional — leave blank if not needed"
            icon={Building2}
          />
        </div>

        <div className="mt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-semibold text-slate-600">Job description</p>
            <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              {[
                ['paste', 'Paste text'],
                ['url', 'Job link'],
                ['upload', 'Upload file'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setDraft((current) => ({ ...current, jdTab: id }))}
                  className={`rounded-lg px-3 py-1.5 text-[9px] font-semibold transition ${
                    draft.jdTab === id ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-400 hover:text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {draft.jdTab === 'paste' && (
            <TextareaField
              value={draft.jdText}
              onChange={(e) => setDraft((current) => ({ ...current, jdText: e.target.value, analysis: null, tailored: null }))}
              rows={12}
              placeholder="Paste the role overview, responsibilities, and requirements…"
              hint={`${draft.jdText.length.toLocaleString()} characters · Include requirements and responsibilities for a more useful keyword comparison.`}
            />
          )}

          {draft.jdTab === 'url' && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
              <div className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-violet-700">
                  <Link2 size={17} />
                </span>
                <div>
                  <p className="text-[11px] font-bold text-slate-700">Open the listing, then paste its description</p>
                  <p className="mt-1 max-w-xl text-[9px] leading-5 text-slate-500">
                    Enter a LinkedIn, Naukri, or company careers link. The app will open it for you; it will not scrape the portal or access your login.
                  </p>
                </div>
              </div>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <input
                  className="field-control"
                  type="url"
                  value={draft.jdUrl || ''}
                  onChange={(e) => setDraft((current) => ({ ...current, jdUrl: e.target.value }))}
                  placeholder="https://www.linkedin.com/jobs/view/…"
                />
                <Button variant="secondary" size="sm" icon={ArrowUpRight} disabled={!cleanText(draft.jdUrl)} onClick={() => onOpenJobLink(draft.jdUrl)}>
                  Open job page
                </Button>
              </div>
              {draft.jdUrl && (
                <p className="mt-2 text-[9px] text-slate-500">
                  Portal detected: <strong className="text-slate-700">{getPortalLabel(draft.jdUrl)}</strong>
                </p>
              )}
              <ol className="mt-4 grid gap-2 border-t border-slate-200 pt-3 text-[9px] leading-5 text-slate-500 sm:grid-cols-2">
                <li>
                  <span className="mr-1 font-bold text-violet-700">1.</span>Copy the job description from the listing.
                </li>
                <li>
                  <span className="mr-1 font-bold text-violet-700">2.</span>Return to <strong>Paste text</strong>, then analyze it against your profile.
                </li>
              </ol>
            </div>
          )}

          {draft.jdTab === 'upload' && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-7 text-center">
              <input ref={fileRef} type="file" accept=".txt,.docx,.pdf" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
              <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-white text-violet-600 shadow-sm">
                <UploadCloud size={20} />
              </span>
              <p className="mt-3 text-[11px] font-bold text-slate-700">Upload the job description</p>
              <p className="mt-1 text-[9px] text-slate-400">TXT, DOCX, or text-based PDF</p>
              <Button className="mt-4" variant="secondary" size="sm" icon={UploadCloud} disabled={fileLoading} onClick={() => fileRef.current?.click()}>
                {fileLoading ? 'Reading…' : 'Choose file'}
              </Button>
              {draft.jdUploadName && (
                <p className="mt-3 text-[9px] font-medium text-emerald-700">
                  <CheckCircle2 className="mr-1 inline" size={13} />
                  {draft.jdUploadName} loaded
                </p>
              )}
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="hidden text-[9px] text-slate-400 sm:block">Use the step-by-step analyzer or run the 5-step AI Agent directly.</p>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="secondary" icon={Target} disabled={!canAnalyze || fileLoading || analyzing || agentRunning} onClick={onAnalyze}>
              {analyzing ? 'Analyzing…' : 'Analyze job description'}
            </Button>
            {onRunAgent && (
              <Button icon={Sparkles} disabled={!canAnalyze || fileLoading || analyzing || agentRunning || backendStatus !== 'connected'} onClick={onRunAgent}>
                {agentRunning ? 'AI Agent Running…' : 'Run AI Agent (Auto-Tailor)'}
              </Button>
            )}
          </div>
        </div>
      </section>

      <aside className="space-y-4">
        <div className="soft-card p-5">
          <h3 className="text-[11px] font-bold text-slate-700">For a better analysis</h3>
          <div className="mt-4 space-y-3 text-[9px] leading-5 text-slate-500">
            <p className="flex gap-2">
              <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-500" />
              Include both the responsibilities and requirements.
            </p>
            <p className="flex gap-2">
              <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-500" />
              Keep the job title and company name if available.
            </p>
            <p className="flex gap-2">
              <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-500" />
              Never treat an unlisted keyword as a skill gap until you verify it.
            </p>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex gap-2 text-slate-700">
            <ShieldCheck size={15} />
            <p className="text-[10px] font-bold">Private workspace</p>
          </div>
          <p className="mt-2 text-[9px] leading-5 text-slate-500">
            {backendStatus === 'connected'
              ? 'Processed by the local backend. Saved versions use local SQLite; no cloud sync.'
              : 'Compared in the browser while the backend is offline.'}
          </p>
        </div>
      </aside>
    </div>
  );
}
