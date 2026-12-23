import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Eye, Files, FileText, LockKeyhole, Plus, Search, Star, Trash2, Upload } from 'lucide-react';
import Button from '../components/common/Button.jsx';
import { api, downloadBlob } from '../services/api.js';
import { formatDate } from '../utils/helpers.js';

export default function HistoryPage({ history, backendStatus, onOpen, onDownload, onDelete, onCreate, notify }) {
  const [query, setQuery] = useState('');
  const [customResumes, setCustomResumes] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const fileRef = useRef(null);

  const loadCustomResumes = async () => {
    if (backendStatus !== 'connected') return;
    try {
      const res = await api.listCustomResumes();
      setCustomResumes(res?.resumes || []);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    void loadCustomResumes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendStatus]);

  const handleUploadCustom = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const res = await api.uploadCustomResume(file, customLabel.trim(), true);
      setCustomLabel('');
      await loadCustomResumes();
      notify?.(`Uploaded "${res.resume.label}" (${res.resume.fileName}). Ready to attach in Outreach Hub!`);
    } catch (err) {
      notify?.(err.message || 'Could not upload custom resume.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const filtered = useMemo(
    () => history.filter((item) => `${item.title} ${item.company}`.toLowerCase().includes(query.toLowerCase())),
    [history, query],
  );

  return (
    <div className="mx-auto max-w-[1250px] space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="muted-kicker">Your application workspace</p>
          <h1 className="mt-2 text-[28px] font-bold tracking-[-.04em] text-slate-900">My resumes</h1>
          <p className="mt-2 text-[12px] text-slate-500">AI-tailored A4 versions plus your own pre-built PDF/DOCX resumes.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {backendStatus === 'connected' && (
            <>
              <input ref={fileRef} type="file" accept=".pdf,.docx" className="hidden" onChange={handleUploadCustom} />
              <Button variant="secondary" icon={Upload} onClick={() => fileRef.current?.click()} disabled={uploading}>
                {uploading ? 'Uploading…' : 'Upload My Own Resume'}
              </Button>
            </>
          )}
          <Button icon={Plus} onClick={onCreate}>
            Create a resume
          </Button>
        </div>
      </div>

      {backendStatus === 'connected' && (
        <section className="soft-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[13px] font-bold text-slate-800">My Own Uploaded Resumes (Pre-Built PDF / DOCX)</h2>
              <p className="mt-0.5 text-[10px] text-slate-500">
                If you prefer a resume you already designed externally, upload it here and pick &ldquo;My Uploaded Resume&rdquo; in Outreach Hub.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                className="field-control w-48 py-1.5 text-[11px]"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="Label (optional)"
              />
              <Button size="sm" variant="secondary" icon={Upload} onClick={() => fileRef.current?.click()} disabled={uploading}>
                {uploading ? 'Uploading…' : 'Add PDF / DOCX'}
              </Button>
            </div>
          </div>

          {customResumes.length ? (
            <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50">
              {customResumes.map((cr) => (
                <div key={cr.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[11px]">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-slate-800">{cr.label}</strong>
                      <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-600">{cr.format}</span>
                      {cr.isDefault && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">Default custom resume</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      {cr.fileName} · {Math.max(1, Math.round(cr.fileSize / 1024))} KB · Uploaded {formatDate(cr.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!cr.isDefault && (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={Star}
                        onClick={async () => {
                          await api.setDefaultCustomResume(cr.id);
                          await loadCustomResumes();
                          notify?.('Set as default custom resume.');
                        }}
                      >
                        Set Default
                      </Button>
                    )}
                    <button
                      onClick={async () => {
                        const blob = await api.downloadCustomResume(cr.id);
                        downloadBlob(blob, cr.fileName);
                      }}
                      className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-white hover:text-violet-600"
                      aria-label="Download custom resume"
                    >
                      <Download size={14} />
                    </button>
                    <button
                      onClick={async () => {
                        await api.deleteCustomResume(cr.id);
                        await loadCustomResumes();
                        notify?.('Custom resume removed.');
                      }}
                      className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                      aria-label="Delete custom resume"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-[10px] text-slate-400">No external PDF/DOCX uploaded yet. You can always upload one here or directly inside Outreach Hub.</p>
          )}
        </section>
      )}

      <div>
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
          <input className="field-control pl-10" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by role or company" />
        </div>
        <p className="text-[10px] text-slate-400">
          {filtered.length} {filtered.length === 1 ? 'version' : 'versions'}
        </p>
      </div>

      {filtered.length ? (
        <div className="soft-card overflow-hidden">
          <div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(120px,.7fr)_90px_125px_100px] gap-3 bg-slate-50 px-5 py-3 text-[9px] font-bold uppercase tracking-[.1em] text-slate-400 md:grid">
            <span>Target role</span>
            <span>Company</span>
            <span>Match</span>
            <span>Last updated</span>
            <span className="text-right">Actions</span>
          </div>
          <div className="divide-y divide-slate-100">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-4 sm:px-5 md:grid-cols-[minmax(0,1.5fr)_minmax(120px,.7fr)_90px_125px_100px]"
              >
                <button onClick={() => onOpen(item)} className="flex min-w-0 items-center gap-3 text-left">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-600">
                    <FileText size={17} />
                  </span>
                  <span className="min-w-0">
                    <strong className="block truncate text-[11px] font-bold text-slate-700">{item.title || 'Tailored resume'}</strong>
                    <span className="mt-1 block truncate text-[9px] text-slate-400">{item.company || 'Company not specified'}</span>
                    <span className="mt-1 inline-flex items-center gap-1.5 text-[8px] text-slate-500">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          item.applicationStatus === 'Applied'
                            ? 'bg-emerald-500'
                            : item.applicationStatus === 'Portal opened'
                              ? 'bg-amber-500'
                              : 'bg-slate-300'
                        }`}
                      />
                      {item.applicationStatus || 'Not applied'}
                    </span>
                  </span>
                </button>
                <span className="hidden truncate text-[10px] text-slate-500 md:block">{item.company || '—'}</span>
                <span className="justify-self-start rounded-lg bg-emerald-50 px-2.5 py-1 text-[9px] font-bold text-emerald-700">
                  {item.analysis?.score ?? 0}%
                </span>
                <span className="hidden text-[10px] text-slate-400 md:block">{formatDate(item.createdAt)}</span>
                <div className="col-span-2 flex items-center gap-1 md:col-span-1 md:justify-end">
                  <button
                    onClick={() => onOpen(item)}
                    className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-violet-600"
                    aria-label="Open resume"
                  >
                    <Eye size={14} />
                  </button>
                  <button
                    onClick={() => onDownload(item)}
                    className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-violet-600"
                    aria-label="Download DOCX"
                  >
                    <Download size={14} />
                  </button>
                  <button
                    onClick={() => onDelete(item)}
                    className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label="Delete resume"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="soft-card px-6 py-16 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-violet-50 text-violet-600">
            <Files size={22} />
          </span>
          <h3 className="mt-4 text-[13px] font-bold text-slate-700">
            {history.length ? 'No matching versions' : 'Your saved versions will appear here'}
          </h3>
          <p className="mx-auto mt-2 max-w-sm text-[10px] leading-5 text-slate-400">
            {history.length
              ? 'Try a different role or company name.'
              : 'Tailor your master profile to a job description, review it, and save a version.'}
          </p>
          {!history.length && (
            <Button className="mt-4" icon={Plus} onClick={onCreate}>
              Create your first resume
            </Button>
          )}
        </div>
      )}

      <div className="mt-4 flex items-start gap-2 rounded-xl bg-slate-100/80 px-4 py-3 text-[9px] leading-5 text-slate-500">
        <LockKeyhole size={13} className="mt-0.5 shrink-0 text-slate-400" />
        {backendStatus === 'connected'
          ? 'Saved versions are stored in the local SQLite database on this workspace.'
          : 'The backend is offline; saved versions are stored in browser local storage.'}
      </div>
      </div>
    </div>
  );
}
