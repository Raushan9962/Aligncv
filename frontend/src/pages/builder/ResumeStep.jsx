import { useRef, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, FileCheck2, FileUp, LockKeyhole, Pencil, ShieldCheck, UploadCloud, X } from 'lucide-react';
import Button from '../../components/common/Button.jsx';
import SectionHeading from '../../components/common/SectionHeading.jsx';
import { initials } from '../../utils/helpers.js';

function MiniStep({ n, title, text }) {
  return (
    <div className="flex gap-3">
      <span className="text-[9px] font-bold tracking-wider text-violet-400">{n}</span>
      <div>
        <p className="text-[10px] font-semibold text-slate-600">{title}</p>
        <p className="mt-1 text-[9px] leading-4 text-slate-400">{text}</p>
      </div>
    </div>
  );
}

export default function ResumeStep({
  profile,
  profileIsDemo,
  draft,
  setDraft,
  onFile,
  onImportDetected,
  fileLoading,
  backendStatus,
  onNext,
  onGoProfile,
  onResetDemo,
}) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const handleFile = (file) => {
    if (file) onFile(file);
  };

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_275px]">
      <section className="soft-card p-5 sm:p-7">
        <SectionHeading
          icon={UploadCloud}
          eyebrow="Step 1 of 4"
          title="Start with your real experience"
          description="Upload a current resume for text extraction, or use the profile you already have saved."
        />
        <input ref={inputRef} type="file" accept=".docx,.pdf" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFile(e.dataTransfer.files?.[0]);
          }}
          className={`flex flex-col items-start gap-4 rounded-2xl border border-dashed p-5 transition sm:flex-row sm:items-center sm:p-6 ${
            dragging ? 'border-violet-400 bg-violet-50' : 'border-slate-300 bg-slate-50/70 hover:border-violet-300 hover:bg-violet-50/40'
          }`}
        >
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-violet-100 text-violet-600">
            <FileUp size={23} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[12px] font-bold text-slate-700">Drop your resume here</h3>
            <p className="mt-1 text-[10px] leading-5 text-slate-400">
              Word (.docx) or PDF · up to 12 MB.{' '}
              {backendStatus === 'connected'
                ? 'Parsed by the local backend; the original file is not retained.'
                : 'Parsed in this browser while the backend is offline.'}
            </p>
          </div>
          <Button variant="secondary" size="sm" icon={UploadCloud} onClick={() => inputRef.current?.click()} disabled={fileLoading}>
            {fileLoading ? 'Reading…' : 'Choose file'}
          </Button>
        </div>

        {draft.templateName && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
                <FileCheck2 size={17} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-semibold text-slate-700">{draft.templateName}</p>
                <p className="mt-1 text-[9px] text-slate-400">
                  {draft.resumeText ? `${draft.resumeText.length.toLocaleString()} characters extracted` : 'File attached · no selectable text detected'}
                </p>
              </div>
            </div>
            <button
              aria-label="Remove uploaded resume"
              onClick={() => setDraft((current) => ({ ...current, templateName: '', resumeText: '', detected: null }))}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-rose-600"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {draft.resumeText && (
          <div className="mt-3 rounded-xl border border-violet-100 bg-violet-50/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-2 text-[10px] font-bold text-violet-800">
                <CheckCircle2 size={14} /> Resume text extracted
              </p>
            </div>
            <p className="mt-1.5 text-[9px] leading-5 text-violet-700/75">
              Review the extracted text and confirm any detected contact details. Exports use a clean A4 ATS layout.
            </p>
            {draft.detected && Object.values(draft.detected).some(Boolean) && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {draft.detected.name && <span className="rounded-full bg-white px-2.5 py-1 text-[9px] text-slate-600">{draft.detected.name}</span>}
                {draft.detected.email && <span className="rounded-full bg-white px-2.5 py-1 text-[9px] text-slate-600">{draft.detected.email}</span>}
                <button
                  onClick={() => onImportDetected(draft.profileDraft || draft.detected)}
                  className="text-[9px] font-bold text-violet-700 hover:text-violet-900"
                >
                  Auto-fill full profile from this resume
                </button>
              </div>
            )}
            <details className="mt-3">
              <summary className="cursor-pointer text-[9px] font-semibold text-violet-700">Show extracted text</summary>
              <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-white/70 p-3 text-[9px] leading-5 text-slate-600">
                {draft.resumeText.slice(0, 5000)}
                {draft.resumeText.length > 5000 ? '\n…' : ''}
              </pre>
            </details>
          </div>
        )}

        <div className="my-5 flex items-center gap-3 text-[9px] font-medium text-slate-400">
          <span className="h-px flex-1 bg-slate-100" />
          OR CONTINUE WITH YOUR PROFILE
          <span className="h-px flex-1 bg-slate-100" />
        </div>

        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[#e8eee8] text-[11px] font-bold text-[#45664e]">
              {initials(profile.personal?.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-bold text-slate-700">{profile.personal?.name || 'Add your name'}</p>
              <p className="mt-1 truncate text-[9px] text-slate-400">
                {profile.personal?.role || 'Add your professional title'} · {profile.experience?.length || 0} experience roles ·{' '}
                {profile.skills?.length || 0} skills
              </p>
            </div>
            <span className="ml-1 hidden h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-600 sm:grid">
              <Check size={13} />
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onGoProfile} className="inline-flex items-center gap-1 text-[9px] font-semibold text-violet-600 hover:text-violet-800">
              <Pencil size={12} /> Edit profile
            </button>
            {profileIsDemo && (
              <button onClick={onResetDemo} className="rounded-lg px-2 py-1 text-[9px] font-semibold text-slate-400 hover:bg-slate-100">
                Reset sample
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-3 text-[9px] leading-5 text-amber-800">
          <LockKeyhole size={14} className="mt-0.5 shrink-0" />
          <span>Never add a skill or achievement just because a job asks for it. Only use information you can stand behind.</span>
        </div>

        <div className="mt-6 flex justify-end">
          <Button icon={ArrowRight} onClick={onNext}>
            Continue to job details
          </Button>
        </div>
      </section>

      <aside className="space-y-4">
        <div className="soft-card p-5">
          <h3 className="text-[11px] font-bold text-slate-700">What happens next</h3>
          <div className="mt-4 space-y-4">
            <MiniStep n="01" title="Review your source" text="Extracted details stay editable." />
            <MiniStep n="02" title="Add the job" text="Paste the job description you want to target." />
            <MiniStep n="03" title="Review every change" text="Nothing is exported until you approve it." />
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
          <div className="flex items-center gap-2 text-emerald-800">
            <ShieldCheck size={16} />
            <p className="text-[10px] font-bold">Private by default</p>
          </div>
          <p className="mt-2 text-[9px] leading-5 text-emerald-800/75">
            {backendStatus === 'connected'
              ? 'Files are parsed by the local backend and discarded after parsing. Profile and saved versions use local SQLite.'
              : 'The backend is offline; file text is parsed in your browser and changes stay in browser storage.'}
          </p>
        </div>
      </aside>
    </div>
  );
}
