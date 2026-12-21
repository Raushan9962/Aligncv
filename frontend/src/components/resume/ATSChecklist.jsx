import { AlertTriangle, CheckCircle2 } from 'lucide-react';

export default function ATSChecklist({ profile, analysis }) {
  const contactReady = Boolean(profile.personal?.email || profile.personal?.phone);
  const matchedCount = analysis?.matched?.length || 0;
  const checks = [
    { label: 'Single-column, text-based layout', detail: 'No graphics or text boxes', ok: true },
    { label: 'Standard section headings', detail: 'Experience, Skills, Education', ok: true },
    { label: 'Contact information', detail: contactReady ? 'Email or phone included' : 'Add an email or phone', ok: contactReady },
    { label: 'Job-description terms', detail: matchedCount ? `${matchedCount} terms supported by your profile` : 'No recognized terms matched yet', ok: matchedCount > 0 },
  ];
  return (
    <section className="mb-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[10px] font-bold text-slate-700">ATS format checks</h3>
          <p className="mt-1 text-[8px] text-slate-400">Common formatting checks, not a pass guarantee.</p>
        </div>
        <span className="text-[8px] font-medium text-slate-400">
          {checks.filter((item) => item.ok).length}/{checks.length} ready
        </span>
      </div>
      <div className="grid gap-x-3 gap-y-2 sm:grid-cols-2">
        {checks.map((item) => (
          <div key={item.label} className="flex items-start gap-2">
            <span className={`mt-0.5 ${item.ok ? 'text-emerald-600' : 'text-amber-600'}`}>
              {item.ok ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
            </span>
            <div>
              <p className="text-[8px] font-semibold text-slate-600">{item.label}</p>
              <p className="mt-0.5 text-[8px] text-slate-400">{item.detail}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
