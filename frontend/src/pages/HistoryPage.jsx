import { useMemo, useState } from 'react';
import { Download, Eye, Files, FileText, LockKeyhole, Plus, Search, Trash2 } from 'lucide-react';
import Button from '../components/common/Button.jsx';
import { formatDate } from '../utils/helpers.js';

export default function HistoryPage({ history, backendStatus, onOpen, onDownload, onDelete, onCreate }) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(
    () => history.filter((item) => `${item.title} ${item.company}`.toLowerCase().includes(query.toLowerCase())),
    [history, query],
  );

  return (
    <div className="mx-auto max-w-[1250px]">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="muted-kicker">Your application workspace</p>
          <h1 className="mt-2 text-[28px] font-bold tracking-[-.04em] text-slate-900">My resumes</h1>
          <p className="mt-2 text-[12px] text-slate-500">Saved, role-specific versions from your master profile.</p>
        </div>
        <Button icon={Plus} onClick={onCreate}>
          Create a resume
        </Button>
      </div>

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
  );
}
