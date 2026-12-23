import { useRef, useState } from 'react';
import { ArrowLeft, Check, Download, Eye, FileCheck2, Pencil, Printer, ShieldCheck, Upload } from 'lucide-react';
import Button from '../../components/common/Button.jsx';
import { TextareaField } from '../../components/common/Field.jsx';
import ApplicationHandoff from '../../components/resume/ApplicationHandoff.jsx';
import ATSChecklist from '../../components/resume/ATSChecklist.jsx';
import EmailOutreachCard from '../../components/resume/EmailOutreachCard.jsx';
import ResumeSheet from '../../components/resume/ResumeSheet.jsx';
import { api } from '../../services/api.js';
import { buildTailoredContent } from '../../utils/resumeTailor.js';

export default function ReviewStep({
  draft,
  setDraft,
  profile,
  backendStatus,
  notify,
  onBack,
  onSave,
  onDownload,
  onDownloadPdf,
  onPrint,
  onOpenPortal,
  onMarkApplied,
}) {
  const customFileRef = useRef(null);
  const [uploadingCustom, setUploadingCustom] = useState(false);
  const [uploadedLabel, setUploadedLabel] = useState('');
  const currentProfile = draft.profileSnapshot || profile;
  const tailored = draft.tailored || {
    summary: currentProfile.summary,
    skills: currentProfile.skills || [],
    experience: currentProfile.experience || [],
  };
  const setTailored = (patch) =>
    setDraft((current) => ({ ...current, tailored: { ...(current.tailored || tailored), ...patch } }));
  const updateBullets = (index, value) => {
    const experience = [...(tailored.experience || [])];
    experience[index] = { ...experience[index], bullets: value.split('\n') };
    setTailored({ experience });
  };

  return (
    <div className="mx-auto max-w-[1420px]">
      <div className="mb-5 flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
        <div>
          <p className="muted-kicker">
            Step 4 of 4 · {draft.title || 'Tailored resume'}
            {draft.company ? ` at ${draft.company}` : ''}
          </p>
          <h2 className="mt-2 text-[22px] font-bold tracking-[-.035em] text-slate-900">Review every detail before you export.</h2>
          <p className="mt-1 text-[11px] text-slate-500">Edit on the left. The A4 resume preview updates as you type.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon={ArrowLeft} onClick={onBack}>
            Back to match
          </Button>
          <Button variant="secondary" size="sm" icon={onSave.saved ? Check : FileCheck2} onClick={onSave}>
            {onSave.saved ? 'Version saved' : 'Save version'}
          </Button>
          <Button variant="secondary" size="sm" icon={Download} onClick={onDownload}>
            Download DOCX
          </Button>
          {onDownloadPdf && (
            <Button variant="secondary" size="sm" icon={Download} onClick={onDownloadPdf}>
              Download PDF
            </Button>
          )}
          <Button size="sm" icon={Printer} onClick={onPrint}>
            Print / save PDF
          </Button>
        </div>
      </div>

      <ApplicationHandoff draft={draft} onOpenPortal={onOpenPortal} onMarkApplied={onMarkApplied} />

      {backendStatus === 'connected' && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[11px]">
          <div>
            <strong className="text-slate-800">Already have your own pre-built resume?</strong>{' '}
            <span className="text-slate-500">
              {uploadedLabel
                ? `Uploaded "${uploadedLabel}" as your default custom resume for Outreach Hub.`
                : 'If you prefer an existing PDF or DOCX you created elsewhere, upload it to use in Outreach Hub.'}
            </span>
          </div>
          <div>
            <input
              ref={customFileRef}
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setUploadingCustom(true);
                try {
                  const res = await api.uploadCustomResume(file, '', true);
                  setUploadedLabel(res.resume.fileName);
                  notify?.(`Uploaded "${res.resume.fileName}". Select "My Uploaded Resume" in Outreach Hub.`);
                } catch (err) {
                  notify?.(err.message || 'Could not upload custom resume.', 'error');
                } finally {
                  setUploadingCustom(false);
                }
              }}
            />
            <Button size="sm" variant="secondary" icon={Upload} onClick={() => customFileRef.current?.click()} disabled={uploadingCustom}>
              {uploadingCustom ? 'Uploading…' : 'Upload My Own PDF/DOCX'}
            </Button>
          </div>
        </div>
      )}

      {draft.agentTrace?.length > 0 && (
        <section className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-bold text-emerald-900">
              AI Agent Execution Trace {draft.providerUsed ? `(${draft.providerUsed})` : ''}
            </p>
            {draft.atsReview && (
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[9px] font-bold text-emerald-700">
                ATS Quality Score: {draft.atsReview.atsScore}/100
              </span>
            )}
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-5">
            {draft.agentTrace.map((t, idx) => (
              <div key={`${t.step}-${idx}`} className="rounded-lg bg-white px-2.5 py-2 text-[9px] leading-4 text-slate-600">
                <strong className="block text-slate-800">{idx + 1}. {t.step}</strong>
                <span>{t.detail}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(320px,.82fr)_minmax(500px,1.18fr)]">
        <section className="soft-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <p className="text-[11px] font-bold text-slate-700">Content editor</p>
              <p className="mt-1 text-[9px] text-slate-400">Your edits are kept in this draft.</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[8px] font-bold text-amber-700">
              <Pencil size={11} /> Editable
            </span>
          </div>
          <div className="space-y-5 p-5">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-[10px] font-bold text-slate-600">Professional summary</label>
                <span className="rounded-md bg-amber-50 px-2 py-1 text-[8px] font-semibold text-amber-700">Tailored draft</span>
              </div>
              <TextareaField
                value={tailored.summary || ''}
                onChange={(e) => setTailored({ summary: e.target.value })}
                rows={5}
                placeholder="Write a concise summary using only your real experience."
              />
              <p className="mt-1.5 text-[9px] text-slate-400">This draft uses details from your profile. Edit it to sound like you before exporting.</p>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-[10px] font-bold text-slate-600">Skills order</label>
                <span className="text-[8px] text-slate-400">Existing profile skills only</span>
              </div>
              <TextareaField
                value={(tailored.skills || []).join(', ')}
                onChange={(e) => setTailored({ skills: e.target.value.split(/,|\n/).map((item) => item.trim()).filter(Boolean) })}
                rows={3}
                placeholder="Comma-separated skills"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(tailored.skills || []).slice(0, 8).map((skill) => (
                  <span key={skill} className="rounded-md border border-slate-100 bg-slate-50 px-2 py-1 text-[8px] text-slate-500">
                    {skill}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-[10px] font-bold text-slate-600">Experience highlights</label>
                <span className="text-[8px] text-slate-400">Prioritized by job terms</span>
              </div>
              <div className="space-y-3">
                {(tailored.experience || []).map((item, index) => (
                  <div key={`${item.company}-${index}`} className="rounded-xl border border-slate-200 p-3">
                    <p className="text-[9px] font-bold text-slate-700">
                      {item.role || 'Role'} <span className="font-normal text-slate-400">· {item.company}</span>
                    </p>
                    <p className="mb-2 mt-1 text-[8px] text-slate-400">{item.dates}</p>
                    <textarea
                      className="field-control min-h-[96px] resize-y text-[10px] leading-5"
                      value={(item.bullets || []).join('\n')}
                      onChange={(e) => updateBullets(index, e.target.value)}
                      placeholder="One achievement per line"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
              <label className="flex items-center gap-2 text-[9px] font-medium text-slate-600">
                <input
                  type="checkbox"
                  className="accent-violet-600"
                  checked={draft.options?.onlyMatchedSkills ?? true}
                  onChange={(e) => {
                    const nextOptions = { ...draft.options, onlyMatchedSkills: e.target.checked };
                    const nextTailored = buildTailoredContent(currentProfile, { ...draft, options: nextOptions });
                    setDraft((current) => ({ ...current, options: nextOptions, tailored: nextTailored }));
                  }}
                />{' '}
                Only JD-matched skills
              </label>
              <label className="flex items-center gap-2 text-[9px] font-medium text-slate-600">
                <input
                  type="checkbox"
                  className="accent-violet-600"
                  checked={draft.options?.includeSummary ?? true}
                  onChange={(e) => setDraft((current) => ({ ...current, options: { ...current.options, includeSummary: e.target.checked } }))}
                />{' '}
                Include summary
              </label>
              <label className="flex items-center gap-2 text-[9px] font-medium text-slate-600">
                Length target
                <select
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[9px] text-slate-600 outline-none"
                  value={draft.options?.length || '1 page'}
                  onChange={(e) => setDraft((current) => ({ ...current, options: { ...current.options, length: e.target.value } }))}
                >
                  <option>1 page</option>
                  <option>2 pages</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-[9px] font-medium text-slate-600">
                Tone
                <select
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[9px] text-slate-600 outline-none"
                  value={draft.options?.tone || 'Professional'}
                  onChange={(e) => setDraft((current) => ({ ...current, options: { ...current.options, tone: e.target.value } }))}
                >
                  <option>Professional</option>
                  <option>Concise</option>
                </select>
              </label>
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-emerald-100 bg-emerald-50/70 px-3 py-2.5 text-[9px] leading-5 text-emerald-800">
              <ShieldCheck size={14} className="mt-0.5 shrink-0" />
              <span>
                <strong>Check against your source.</strong> This draft only reorders details in your profile. Confirm every role, date, skill, and metric before you export.
              </span>
            </div>
          </div>
          <EmailOutreachCard draft={draft} profile={currentProfile} tailored={tailored} />
        </section>

        <section className="min-w-0">
          <div className="mb-3 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3">
            <div className="flex items-center gap-2 text-[10px] font-bold text-slate-600">
              <Eye size={14} className="text-violet-600" /> Live A4 resume preview
            </div>
            <span className="inline-flex items-center gap-1.5 text-[8px] font-semibold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> A4 · ATS Ready
            </span>
          </div>
          <ATSChecklist profile={currentProfile} analysis={draft.analysis} />
          <div className="overflow-hidden rounded-2xl bg-slate-100/70 p-3 sm:p-5">
            <ResumeSheet profile={currentProfile} tailored={tailored} includeSummary={draft.options?.includeSummary ?? true} />
          </div>
          <p className="mt-3 text-center text-[9px] leading-5 text-slate-400">
            Exports use a clean A4 ATS layout. The exact formatting of your uploaded template is not carried through yet.
          </p>
        </section>
      </div>
    </div>
  );
}
