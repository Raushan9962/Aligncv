import { useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  KeyRound,
  Mail,
  Play,
  Save,
  Settings2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import Button from '../components/common/Button.jsx';
import { Field, TextareaField } from '../components/common/Field.jsx';
import SectionHeading from '../components/common/SectionHeading.jsx';
import { api } from '../services/api.js';
import { formatDate } from '../utils/helpers.js';

export default function AgentPage({ profile, backendStatus, onOpenResume, onRunsSynced, notify }) {
  const [settings, setSettings] = useState({
    provider: 'auto',
    model: '',
    autoPilot: true,
    minMatchScore: 1,
    onlyMatchedSkills: true,
    smtpHost: 'smtp.gmail.com',
    smtpPort: 587,
    smtpUser: '',
    hasGeminiKey: false,
    hasGroqKey: false,
    hasOpenaiKey: false,
    hasSmtpPass: false,
  });
  const [activeProvider, setActiveProvider] = useState('local');
  const [activeModel, setActiveModel] = useState(null);
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [groqApiKey, setGroqApiKey] = useState('');
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [saving, setSaving] = useState(false);

  const [runs, setRuns] = useState([]);
  const [jdText, setJdText] = useState('');
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [jobUrl, setJobUrl] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [running, setRunning] = useState(false);
  const [lastResult, setLastResult] = useState(null);

  const loadAgentState = async () => {
    if (backendStatus !== 'connected') return;
    try {
      const [sRes, rRes] = await Promise.all([api.getAgentSettings(), api.getAgentRuns()]);
      if (sRes?.settings) setSettings(sRes.settings);
      setActiveProvider(sRes?.activeProvider || 'local');
      setActiveModel(sRes?.activeModel || null);
      setRuns(rRes?.runs || []);
    } catch (error) {
      console.warn('Could not load agent settings:', error);
    }
  };

  useEffect(() => {
    void loadAgentState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendStatus]);

  const handleSaveSettings = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const res = await api.saveAgentSettings({
        provider: settings.provider,
        model: settings.model,
        autoPilot: settings.autoPilot,
        minMatchScore: settings.minMatchScore,
        onlyMatchedSkills: settings.onlyMatchedSkills,
        smtpHost: settings.smtpHost,
        smtpPort: settings.smtpPort,
        smtpUser: settings.smtpUser,
        ...(geminiApiKey.trim() ? { geminiApiKey: geminiApiKey.trim() } : {}),
        ...(groqApiKey.trim() ? { groqApiKey: groqApiKey.trim() } : {}),
        ...(openaiApiKey.trim() ? { openaiApiKey: openaiApiKey.trim() } : {}),
        ...(smtpPass.trim() ? { smtpPass: smtpPass.trim() } : {}),
      });
      setSettings(res.settings);
      setActiveProvider(res.activeProvider);
      setActiveModel(res.activeModel);
      setGeminiApiKey('');
      setGroqApiKey('');
      setOpenaiApiKey('');
      setSmtpPass('');
      notify('AI Agent settings saved securely.');
    } catch (error) {
      notify(error.message || 'Could not save agent settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRunAgent = async () => {
    if (jdText.trim().length < 20) {
      notify('Paste a job description (at least 20 characters) to run the AI Agent.', 'error');
      return;
    }
    setRunning(true);
    try {
      const res = await api.runAgent({
        profile,
        jdText,
        title,
        company,
        jobUrl,
        recipientEmail,
        platform: 'Web Agent',
        forceCreate: true,
      });
      setLastResult(res);
      await loadAgentState();
      if (onRunsSynced) await onRunsSynced();
      notify(
        res.autoSent
          ? `AI Agent built A4 resume & auto-sent email to ${res.emailDraft?.to}!`
          : `AI Agent completed (${res.providerUsed}, ATS score: ${res.atsReview?.atsScore ?? 0}/100).`,
      );
    } catch (error) {
      notify(error.message || 'Agent run failed.', 'error');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1320px] space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="muted-kicker">Autonomous multi-step pipeline</p>
          <h1 className="mt-2 flex items-center gap-2.5 text-[28px] font-bold tracking-[-.04em] text-slate-900">
            <Bot className="text-violet-600" size={28} /> AlignCV Career Agent
          </h1>
          <p className="mt-2 max-w-2xl text-[12px] leading-6 text-slate-500">
            5-step autonomous AI agent: Job & Company Intel → Profile Fit Check → Fact-Safe AI Tailoring → ATS Critic Review → Outreach Email & Auto-Pilot Send.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-[10px] font-bold text-emerald-800">
          <Sparkles size={13} />
          Active Engine: {activeProvider === 'local' ? 'Local ATS Rules' : `${activeProvider.toUpperCase()} (${activeModel})`}
        </span>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="soft-card p-5 sm:p-6">
          <SectionHeading
            icon={Play}
            eyebrow="Run Agent Now"
            title="Test or run the 5-step AI Agent"
            description="Paste any job description (and optional company email). The agent extracts intel, evaluates fit, tailors your A4 resume, audits ATS quality, and prepares/sends outreach."
          />
          <div className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Job title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Auto-detected from JD" />
              <Field label="Company (optional)" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Northstar" />
              <Field label="HR / Company Email (optional)" type="email" value={recipientEmail} onChange={(e) => setRecipientEmail(e.target.value)} placeholder="Auto-detected if in JD" />
              <Field label="Job link / URL (optional)" type="url" value={jobUrl} onChange={(e) => setJobUrl(e.target.value)} placeholder="https://..." />
            </div>
            <TextareaField
              label="Job description"
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              rows={7}
              placeholder="Paste the full job description here..."
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[10px] text-slate-400">
                Fact-safe guardrail: only skills & roles in your Master Profile are used.
              </span>
              <Button icon={Sparkles} onClick={handleRunAgent} disabled={running || backendStatus !== 'connected'}>
                {running ? 'Agent Running (5 steps)…' : 'Run 5-Step AI Agent'}
              </Button>
            </div>
          </div>

          {lastResult && (
            <div className="mt-5 space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-800">
                  Latest Agent Trace ({lastResult.providerUsed})
                </span>
                <div className="flex gap-2">
                  <span className="rounded-full bg-white px-2.5 py-1 text-[9px] font-bold text-emerald-700">
                    JD Match: {lastResult.analysis?.score ?? 0}%
                  </span>
                  {lastResult.atsReview && (
                    <span className="rounded-full bg-white px-2.5 py-1 text-[9px] font-bold text-violet-700">
                      ATS Score: {lastResult.atsReview.atsScore}/100
                    </span>
                  )}
                </div>
              </div>
              <div className="space-y-2">
                {(lastResult.trace || []).map((item, idx) => (
                  <div key={`${item.step}-${idx}`} className="flex items-start gap-2.5 rounded-xl bg-white px-3 py-2 text-[10px]">
                    <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                    <div>
                      <strong className="text-slate-700">{idx + 1}. {item.step}:</strong>{' '}
                      <span className="text-slate-500">{item.detail}</span>
                    </div>
                  </div>
                ))}
              </div>
              {lastResult.record && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="sm" onClick={() => onOpenResume(lastResult.record)}>
                    Open Tailored A4 Resume & Email
                  </Button>
                </div>
              )}
            </div>
          )}
        </section>

        <form onSubmit={handleSaveSettings} className="soft-card p-5 sm:p-6">
          <SectionHeading
            icon={Settings2}
            eyebrow="Configuration"
            title="AI Provider & Auto-Pilot Settings"
            description="Add a Gemini or OpenAI API key and optional SMTP credentials for full auto-pilot on LinkedIn, Naukri, and Indeed."
          />
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">LLM Provider</span>
                <select
                  className="field-control"
                  value={settings.provider}
                  onChange={(e) => setSettings((s) => ({ ...s, provider: e.target.value }))}
                >
                  <option value="auto">Auto (Gemini → Groq → OpenAI → Local)</option>
                  <option value="gemini">Google Gemini</option>
                  <option value="groq">Groq (Fast LLM)</option>
                  <option value="openai">OpenAI</option>
                  <option value="local">Local ATS Rules (No API key)</option>
                </select>
              </label>
              <Field
                label="Model override (optional)"
                value={settings.model}
                onChange={(e) => setSettings((s) => ({ ...s, model: e.target.value }))}
                placeholder="e.g. openai/gpt-oss-120b or gemini-2.5-flash"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <Field
                label={`Google Gemini API Key ${settings.hasGeminiKey ? '(Saved ✓)' : ''}`}
                type="password"
                icon={KeyRound}
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                placeholder={settings.hasGeminiKey ? '•••••••• (enter to replace)' : 'AIza...'}
              />
              <Field
                label={`Groq API Key ${settings.hasGroqKey ? '(Saved ✓)' : ''}`}
                type="password"
                icon={KeyRound}
                value={groqApiKey}
                onChange={(e) => setGroqApiKey(e.target.value)}
                placeholder={settings.hasGroqKey ? '•••••••• (enter to replace)' : 'gsk_...'}
              />
              <Field
                label={`OpenAI API Key ${settings.hasOpenaiKey ? '(Saved ✓)' : ''}`}
                type="password"
                icon={KeyRound}
                value={openaiApiKey}
                onChange={(e) => setOpenaiApiKey(e.target.value)}
                placeholder={settings.hasOpenaiKey ? '•••••••• (enter to replace)' : 'sk-...'}
              />
            </div>

            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                <input
                  type="checkbox"
                  className="accent-violet-600"
                  checked={settings.autoPilot}
                  onChange={(e) => setSettings((s) => ({ ...s, autoPilot: e.target.checked }))}
                />
                Full Auto-Pilot (auto-build & auto-send)
              </label>
              <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                <input
                  type="checkbox"
                  className="accent-violet-600"
                  checked={settings.onlyMatchedSkills}
                  onChange={(e) => setSettings((s) => ({ ...s, onlyMatchedSkills: e.target.checked }))}
                />
                Only JD-matched skills in resume
              </label>
              <Field
                label="Min JD match % to auto-run"
                type="number"
                min={0}
                max={100}
                value={settings.minMatchScore}
                onChange={(e) => setSettings((s) => ({ ...s, minMatchScore: Number(e.target.value) }))}
              />
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <Mail size={13} /> Auto-Pilot SMTP (for automatic .docx email sending)
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="SMTP Email (Gmail)"
                  type="email"
                  value={settings.smtpUser}
                  onChange={(e) => setSettings((s) => ({ ...s, smtpUser: e.target.value }))}
                  placeholder="you@gmail.com"
                />
                <Field
                  label={`App Password ${settings.hasSmtpPass ? '(Saved ✓)' : ''}`}
                  type="password"
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  placeholder={settings.hasSmtpPass ? '•••••••• (enter to replace)' : '16-char Gmail App Password'}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-[9px] text-slate-400">
                <ShieldCheck size={13} className="text-emerald-600" /> Keys are stored locally in SQLite and never echoed back.
              </span>
              <Button type="submit" icon={Save} disabled={saving || backendStatus !== 'connected'}>
                {saving ? 'Saving…' : 'Save Agent Settings'}
              </Button>
            </div>
          </div>
        </form>
      </div>

      <section className="soft-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-[13px] font-bold text-slate-800">Autonomous Agent Activity Log</h3>
            <p className="mt-0.5 text-[10px] text-slate-400">Runs triggered from LinkedIn, Naukri, Indeed, and the web app.</p>
          </div>
          <span className="text-[10px] font-semibold text-slate-400">{runs.length} runs</span>
        </div>
        {runs.length ? (
          <div className="divide-y divide-slate-100">
            {runs.map((run) => (
              <div key={run.id} className="space-y-2 px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="text-[12px] text-slate-800">{run.title || 'Target Role'}</strong>
                    {run.company && <span className="text-[11px] text-slate-500"> · {run.company}</span>}
                    <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-semibold text-slate-600">
                      {run.platform || 'Web'}
                    </span>
                    <span className="ml-1.5 rounded-full bg-violet-50 px-2 py-0.5 text-[9px] font-semibold text-violet-700">
                      {run.providerUsed}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[9px]">
                    <span className="rounded-md bg-emerald-50 px-2 py-1 font-bold text-emerald-700">Match {run.matchScore}%</span>
                    <span className="rounded-md bg-slate-100 px-2 py-1 font-bold text-slate-700">ATS {run.atsScore}/100</span>
                    {run.emailSent && (
                      <span className="rounded-md bg-emerald-600 px-2 py-1 font-bold text-white">Auto-Emailed ✓</span>
                    )}
                    <span className="text-slate-400">{formatDate(run.createdAt)}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(run.trace || []).map((step, idx) => (
                    <span key={`${run.id}-${idx}`} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[9px] text-slate-600">
                      <strong>{step.step}:</strong> {step.detail}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="px-6 py-10 text-center text-[11px] text-slate-400">
            No AI Agent runs yet. Run the agent above or open a job on LinkedIn, Naukri, or Indeed with the extension.
          </div>
        )}
      </section>
    </div>
  );
}
