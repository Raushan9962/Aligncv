import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  FileText,
  FileUp,
  Loader2,
  Sparkles,
  UploadCloud,
  UserRound,
  XCircle,
} from 'lucide-react';
import { api } from '../services/api.js';

function ScoreBar({ label, value }) {
  if (value === null || value === undefined) return null;
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const color = pct >= 75 ? 'bg-emerald-600' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500';
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <span className="font-semibold text-slate-700">{label}</span>
        <span className="font-bold text-slate-900">{pct}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function AtsCheckerPage({
  profile,
  history = [],
  backendStatus,
  onStartTailoring,
  notify,
}) {
  const [mode, setMode] = useState('file'); // file | profile | saved | text
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedResumeId, setSelectedResumeId] = useState(history[0]?.id || '');
  const [resumeText, setResumeText] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [jdText, setJdText] = useState('');
  const [checking, setChecking] = useState(false);
  const [report, setReport] = useState(null);
  const fileRef = useRef(null);

  const handleRunCheck = async (e) => {
    e?.preventDefault();
    if (backendStatus !== 'connected') {
      notify('Connect to local backend server first to run ATS Check.', 'error');
      return;
    }
    if (mode === 'file' && !selectedFile) {
      notify('Please select a PDF, DOCX, or TXT resume file.', 'error');
      return;
    }
    if (mode === 'saved' && !selectedResumeId) {
      notify('Please select a saved resume first.', 'error');
      return;
    }
    if (mode === 'text' && resumeText.trim().length < 20) {
      notify('Paste at least 20 characters of resume text.', 'error');
      return;
    }

    setChecking(true);
    try {
      const payload = {
        title: jobTitle.trim(),
        jdText: jdText.trim(),
      };
      if (mode === 'file') payload.file = selectedFile;
      else if (mode === 'profile') payload.profile = profile;
      else if (mode === 'saved') payload.resumeId = selectedResumeId;
      else payload.resumeText = resumeText;

      const res = await api.checkAtsResume(payload);
      setReport(res.report || null);
      if (res.report?.isScannedPdf) {
        notify('Scanned PDF detected: no selectable text found for ATS parsing.', 'error');
      } else {
        notify(`ATS Score: ${res.report?.overallScore ?? 0}/100 (${res.report?.grade || 'Done'})`);
      }
    } catch (err) {
      notify(err.message || 'ATS check failed', 'error');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1320px] space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="muted-kicker">ATS Parseability, Impact &amp; Keyword Audit</p>
          <h1 className="mt-2 flex items-center gap-2.5 text-[26px] font-bold tracking-[-.04em] text-slate-900">
            <FileCheck2 size={24} className="text-violet-600" /> ATS Resume Checker
          </h1>
          <p className="mt-1 text-[12px] text-slate-500">
            Check your PDF/DOCX resume, Master Profile, or tailored CV for ATS readability, section completeness, quantified metrics, and optional Job Description keyword match.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleRunCheck} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div>
            <p className="mb-2 text-[11px] font-bold text-slate-700">1. Choose Resume Source</p>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              {[
                ['file', FileUp, 'Upload PDF / DOCX'],
                ['profile', UserRound, 'Master Profile'],
                ['saved', FileText, `Saved Resume (${history.length})`],
                ['text', Sparkles, 'Paste Resume Text'],
              ].map(([id, Icon, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left font-semibold transition ${
                    mode === id ? 'border-violet-400 bg-violet-50 text-violet-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Icon size={14} /> <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {mode === 'file' && (
            <div className="rounded-xl border border-dashed border-violet-200 bg-violet-50/40 p-4 text-center">
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.docx,.txt"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setSelectedFile(f);
                }}
              />
              <UploadCloud size={22} className="mx-auto text-violet-600" />
              <p className="mt-1.5 text-[12px] font-semibold text-slate-800">
                {selectedFile ? selectedFile.name : 'Select PDF, DOCX, or TXT resume'}
              </p>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="mt-2 rounded-lg bg-white px-3 py-1.5 text-[11px] font-semibold text-violet-700 shadow-sm ring-1 ring-violet-200 hover:bg-violet-50"
              >
                {selectedFile ? 'Change File' : 'Browse Resume'}
              </button>
            </div>
          )}

          {mode === 'profile' && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-[11px] text-slate-600">
              Checking your current Master Profile: <strong>{profile?.personal?.name || 'Unnamed'}</strong> ({profile?.personal?.role || 'No role set'}) · {(profile?.skills || []).length} skill(s).
            </div>
          )}

          {mode === 'saved' && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Select Saved Resume</label>
              <select
                value={selectedResumeId}
                onChange={(e) => setSelectedResumeId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[12px]"
              >
                {history.length === 0 && <option value="">No saved resumes yet</option>}
                {history.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title || 'Tailored Resume'} {item.company ? `— ${item.company}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {mode === 'text' && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Paste Resume Content</label>
              <textarea
                rows={5}
                value={resumeText}
                onChange={(e) => setResumeText(e.target.value)}
                placeholder="Paste your full resume text here..."
                className="w-full rounded-xl border border-slate-200 p-3 text-[12px] outline-none focus:border-violet-400"
              />
            </div>
          )}

          <div className="space-y-2 border-t border-slate-100 pt-3">
            <p className="text-[11px] font-bold text-slate-700">2. Target Job Description (Optional — for Keyword Match)</p>
            <input
              type="text"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="Target Job Title (e.g. MERN Stack Developer)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[12px]"
            />
            <textarea
              rows={4}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="Paste target job description here to check missing ATS keywords (leave blank for standalone resume audit)..."
              className="w-full rounded-xl border border-slate-200 p-3 text-[12px] outline-none focus:border-violet-400"
            />
          </div>

          <button
            type="submit"
            disabled={checking}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#315844] px-4 py-2.5 text-[12px] font-semibold text-white hover:bg-[#264635] disabled:opacity-60"
          >
            {checking ? <Loader2 size={15} className="animate-spin" /> : <FileCheck2 size={15} />}
            {checking ? 'Checking Resume...' : 'Run ATS Resume Check'}
          </button>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          {!report ? (
            <div className="flex h-full min-h-[340px] flex-col items-center justify-center text-center">
              <FileCheck2 size={36} className="text-slate-300" />
              <p className="mt-3 text-[14px] font-bold text-slate-800">Ready to inspect your resume</p>
              <p className="mt-1 max-w-md text-[12px] text-slate-500">
                Upload a PDF/DOCX or check your Master Profile to get your ATS score, formatting diagnostics, and keyword gaps.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Overall ATS Readiness</span>
                  <div className="mt-1 flex items-baseline gap-2.5">
                    <span className="text-[36px] font-extrabold tracking-tight text-slate-900">{report.overallScore}</span>
                    <span className="text-[13px] font-semibold text-slate-400">/ 100</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        report.overallScore >= 70
                          ? 'bg-emerald-50 text-emerald-700'
                          : report.overallScore >= 50
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {report.grade}
                    </span>
                  </div>
                </div>
                <div className="text-right text-[11px] text-slate-500">
                  <p><strong>{report.wordCount}</strong> words extracted</p>
                  <p className="mt-0.5">{report.atsReady ? 'Passes baseline ATS threshold (70+)' : 'Needs fixes before submitting'}</p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <ScoreBar label="Contact Information" value={report.categoryScores?.contactInfo} />
                <ScoreBar label="Sections & Structure" value={report.categoryScores?.sectionStructure} />
                <ScoreBar label="Impact & Metrics" value={report.categoryScores?.contentQuality} />
                <ScoreBar label="Formatting Safety" value={report.categoryScores?.formattingSafety} />
                <ScoreBar label="JD Keyword Match" value={report.categoryScores?.keywordMatch} />
              </div>

              <div>
                <h3 className="mb-2 text-[12px] font-bold text-slate-800">Detailed ATS Checks</h3>
                <div className="space-y-2">
                  {(report.checks || []).map((c) => (
                    <div key={c.key} className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-[11px]">
                      {c.status === 'pass' ? (
                        <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-600" />
                      ) : c.status === 'warn' ? (
                        <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-500" />
                      ) : (
                        <XCircle size={15} className="mt-0.5 shrink-0 text-rose-600" />
                      )}
                      <div>
                        <p className="font-bold text-slate-800">{c.label}</p>
                        <p className="text-slate-600">{c.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {(report.matchedKeywords?.length > 0 || report.missingKeywords?.length > 0) && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-slate-800">Job Description Keywords</p>
                    {onStartTailoring && (
                      <button
                        type="button"
                        onClick={() => onStartTailoring({ title: jobTitle, jdText })}
                        className="rounded-lg bg-violet-600 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-violet-700"
                      >
                        Tailor Resume for this JD
                      </button>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {report.matchedKeywords.map((k) => (
                      <span key={k} className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">✓ {k}</span>
                    ))}
                    {report.missingKeywords.map((k) => (
                      <span key={k} className="rounded-md bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">Missing: {k}</span>
                    ))}
                  </div>
                </div>
              )}

              {report.improvements?.length > 0 && (
                <div>
                  <h3 className="mb-2 text-[12px] font-bold text-slate-800">Recommended Fixes</h3>
                  <ul className="space-y-1.5 text-[11px] text-slate-600">
                    {report.improvements.map((imp, idx) => (
                      <li key={idx} className="rounded-lg border border-amber-100 bg-amber-50/60 px-3 py-2">
                        <strong className="text-amber-900">[{imp.priority.toUpperCase()}] {imp.title}:</strong> {imp.advice}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
