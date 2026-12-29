import { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  ExternalLink,
  Filter,
  Globe,
  Mail,
  Play,
  Radar,
  Save,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import Button from '../components/common/Button.jsx';
import { Field, TextareaField } from '../components/common/Field.jsx';
import SectionHeading from '../components/common/SectionHeading.jsx';
import { api } from '../services/api.js';
import { formatDate } from '../utils/helpers.js';

export default function AgentPage({ profile, backendStatus, onOpenResume, onNavigateOutreach, onRunsSynced, notify }) {
  const [settings, setSettings] = useState({
    autoPilot: true,
    minMatchScore: 1,
    onlyMatchedSkills: true,
    smtpHost: 'smtp.gmail.com',
    smtpPort: 587,
    smtpUser: '',
    hasSmtpPass: false,
  });
  const [activeProvider, setActiveProvider] = useState('local');
  const [activeModel, setActiveModel] = useState(null);
  const [gmailIntegration, setGmailIntegration] = useState({ configuredOnServer: false, connected: false, googleEmail: '' });
  const [smtpPass, setSmtpPass] = useState('');
  const [saving, setSaving] = useState(false);

  const [sourceConfig, setSourceConfig] = useState({
    sources: ['remotive', 'arbeitnow', 'greenhouse', 'lever', 'ashby', 'extension_capture'],
    greenhouseBoards: [],
    leverSites: [],
    ashbyBoards: [],
    matchWeights: { skills: 70, role: 20, location: 10 },
  });
  const [capabilities, setCapabilities] = useState([]);
  const [boardsText, setBoardsText] = useState({ greenhouse: '', lever: '', ashby: '' });
  const [jobs, setJobs] = useState([]);
  const [auditEvents, setAuditEvents] = useState([]);
  const [runs, setRuns] = useState([]);

  const [filters, setFilters] = useState({
    location: '',
    employmentType: '',
    skill: '',
    postedWithinDays: '',
    salaryDisclosedOnly: false,
  });

  const [jdText, setJdText] = useState('');
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [jobUrl, setJobUrl] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [running, setRunning] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [discoverQuery, setDiscoverQuery] = useState('');
  const [discoverMaxJobs, setDiscoverMaxJobs] = useState(20);
  const [discoveryResult, setDiscoveryResult] = useState(null);
  const [lastResult, setLastResult] = useState(null);

  const loadAgentState = async () => {
    if (backendStatus !== 'connected') return;
    try {
      const [sRes, rRes, srcRes, jRes, aRes] = await Promise.all([
        api.getAgentSettings(),
        api.getAgentRuns(),
        api.getSources().catch(() => null),
        api.listJobs({ hideExpired: false }).catch(() => null),
        api.listAuditEvents(30).catch(() => null),
      ]);
      if (sRes?.settings) setSettings(sRes.settings);
      setActiveProvider(sRes?.activeProvider || 'local');
      setActiveModel(sRes?.activeModel || null);
      if (sRes?.gmailIntegration) setGmailIntegration(sRes.gmailIntegration);
      setRuns(rRes?.runs || []);
      if (srcRes?.config) {
        setSourceConfig(srcRes.config);
        setBoardsText({
          greenhouse: (srcRes.config.greenhouseBoards || []).join(', '),
          lever: (srcRes.config.leverSites || []).join(', '),
          ashby: (srcRes.config.ashbyBoards || []).join(', '),
        });
      }
      if (srcRes?.capabilities) setCapabilities(srcRes.capabilities);
      if (jRes?.jobs) setJobs(jRes.jobs);
      if (aRes?.events) setAuditEvents(aRes.events);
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
        autoPilot: settings.autoPilot,
        minMatchScore: settings.minMatchScore,
        onlyMatchedSkills: settings.onlyMatchedSkills,
        smtpHost: settings.smtpHost,
        smtpPort: settings.smtpPort,
        smtpUser: settings.smtpUser,
        ...(smtpPass.trim() ? { smtpPass: smtpPass.trim() } : {}),
      });
      setSettings(res.settings);
      setActiveProvider(res.activeProvider);
      setActiveModel(res.activeModel || null);
      setSmtpPass('');
      notify('Auto-Pilot & outreach settings saved securely.');
    } catch (error) {
      notify(error.message || 'Could not save agent settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSources = async () => {
    try {
      const res = await api.saveSources({
        sources: sourceConfig.sources,
        greenhouseBoards: boardsText.greenhouse.split(',').map((s) => s.trim()).filter(Boolean),
        leverSites: boardsText.lever.split(',').map((s) => s.trim()).filter(Boolean),
        ashbyBoards: boardsText.ashby.split(',').map((s) => s.trim()).filter(Boolean),
        matchWeights: sourceConfig.matchWeights,
      });
      setSourceConfig(res.config);
      notify('Job sources & matching weights saved.');
    } catch (error) {
      notify(error.message || 'Could not save sources.', 'error');
    }
  };

  const toggleSource = (id) => {
    setSourceConfig((cur) => {
      const has = cur.sources.includes(id);
      return {
        ...cur,
        sources: has ? cur.sources.filter((s) => s !== id) : [...cur.sources, id],
      };
    });
  };

  const effectiveQuery = (discoverQuery || profile?.personal?.role || (profile?.skills || []).slice(0, 3).join(' ') || 'Full Stack Developer').trim();

  const portalLinks = [
    { label: 'LinkedIn Jobs', url: `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(effectiveQuery)}` },
    { label: 'Naukri.com', url: `https://www.naukri.com/${effectiveQuery.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-jobs` },
    { label: 'Indeed India', url: `https://in.indeed.com/jobs?q=${encodeURIComponent(effectiveQuery)}` },
    { label: 'Foundit', url: `https://www.foundit.in/srp/results?query=${encodeURIComponent(effectiveQuery)}` },
    { label: 'Wellfound', url: 'https://wellfound.com/jobs' },
    { label: 'Glassdoor', url: `https://www.glassdoor.co.in/Job/jobs.htm?sc.keyword=${encodeURIComponent(effectiveQuery)}` },
    { label: 'Instahyre', url: 'https://www.instahyre.com/candidate/opportunities/' },
    { label: 'Internshala', url: `https://internshala.com/jobs/${effectiveQuery.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-jobs/` },
  ];

  const handleDiscoverJobs = async () => {
    setDiscovering(true);
    try {
      const res = await api.discoverAgentJobs({
        profile,
        query: effectiveQuery,
        filters: {
          ...filters,
          postedWithinDays: filters.postedWithinDays ? Number(filters.postedWithinDays) : 0,
        },
        maxJobs: discoverMaxJobs,
        queueToOutreach: true,
      });
      setDiscoveryResult(res);
      await loadAgentState();
      if (onRunsSynced) await onRunsSynced();
      notify(
        res.queuedCount > 0
          ? `Discovered ${res.matchedCount} matches and queued ${res.queuedCount} tailored resumes + outreach emails!`
          : 'No matching jobs found for those filters. Try widening filters or browsing portals via extension.',
        res.queuedCount > 0 ? 'success' : 'error',
      );
    } catch (error) {
      notify(error.message || 'Auto-discovery failed.', 'error');
    } finally {
      setDiscovering(false);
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
    <div className="mx-auto max-w-[1360px] space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="muted-kicker">Autonomous multi-step pipeline</p>
          <h1 className="mt-2 flex items-center gap-2.5 text-[28px] font-bold tracking-[-.04em] text-slate-900">
            <Bot className="text-violet-600" size={28} /> AlignCV Career Agent
          </h1>
          <p className="mt-2 max-w-2xl text-[12px] leading-6 text-slate-500">
            Discover jobs from permitted public APIs + extension captures, compute weighted profile matches, enrich public company contacts, tailor ATS resumes, and queue drafts for your approval.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-[10px] font-bold text-emerald-800">
          <Sparkles size={13} />
          Active Engine: {activeProvider === 'local' ? 'Local ATS Rules' : `${activeProvider.toUpperCase()}${activeModel ? ` (${activeModel})` : ''}`}
        </span>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[1.08fr_0.92fr]">
        <section className="soft-card p-5 sm:p-6">
          <SectionHeading
            icon={Radar}
            eyebrow="Autonomous Job Discovery & Portal Hub"
            title="Discover & Queue Matching Jobs"
            description="Filter official public feeds (Remotive, Arbeitnow, Greenhouse, Lever, Ashby) or open portals with your auto-synced Chrome Extension."
          />

          <div className="space-y-4">
            <div className="rounded-2xl border border-violet-100 bg-violet-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold text-slate-800">
                    Target Profile: {profile?.personal?.role || 'Full Stack Developer'}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    Skills: {(profile?.skills || []).slice(0, 7).join(', ') || 'Add skills in Master Profile'}
                  </p>
                </div>
                {onNavigateOutreach && (
                  <Button size="sm" variant="secondary" icon={Send} onClick={onNavigateOutreach}>
                    Outreach Hub (Review &amp; Approve)
                  </Button>
                )}
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-4">
                <input
                  className="field-control bg-white text-[11px] sm:col-span-2"
                  value={discoverQuery}
                  onChange={(e) => setDiscoverQuery(e.target.value)}
                  placeholder={`Role query (default: ${profile?.personal?.role || 'Full Stack Developer'})`}
                />
                <input
                  className="field-control bg-white text-[11px]"
                  value={filters.location}
                  onChange={(e) => setFilters((f) => ({ ...f, location: e.target.value }))}
                  placeholder="Location / Remote"
                />
                <select
                  className="field-control bg-white text-[11px]"
                  value={filters.employmentType}
                  onChange={(e) => setFilters((f) => ({ ...f, employmentType: e.target.value }))}
                >
                  <option value="">Any type</option>
                  <option value="remote">Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="full-time">Full-time</option>
                  <option value="intern">Internship</option>
                </select>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[10px] text-slate-600">
                <Filter size={12} className="text-violet-600" />
                <input
                  className="field-control w-36 bg-white py-1 text-[10px]"
                  value={filters.skill}
                  onChange={(e) => setFilters((f) => ({ ...f, skill: e.target.value }))}
                  placeholder="Filter skill (e.g. React)"
                />
                <select
                  className="field-control w-36 bg-white py-1 text-[10px]"
                  value={filters.postedWithinDays}
                  onChange={(e) => setFilters((f) => ({ ...f, postedWithinDays: e.target.value }))}
                >
                  <option value="">Any date</option>
                  <option value="1">Today (24h)</option>
                  <option value="3">Last 3 days</option>
                  <option value="7">Last 7 days</option>
                  <option value="30">Last 30 days</option>
                </select>
                <select
                  className="field-control w-28 bg-white py-1 text-[10px]"
                  value={discoverMaxJobs}
                  onChange={(e) => setDiscoverMaxJobs(Number(e.target.value))}
                >
                  <option value={10}>Top 10</option>
                  <option value={20}>Top 20</option>
                  <option value={25}>Up to 25</option>
                </select>
                <label className="flex items-center gap-1.5 font-medium">
                  <input
                    type="checkbox"
                    className="accent-violet-600"
                    checked={filters.salaryDisclosedOnly}
                    onChange={(e) => setFilters((f) => ({ ...f, salaryDisclosedOnly: e.target.checked }))}
                  />
                  Salary disclosed only
                </label>
                <Button className="ml-auto" icon={Sparkles} onClick={handleDiscoverJobs} disabled={discovering || backendStatus !== 'connected'}>
                  {discovering ? 'Discovering & Building…' : 'Auto-Discover & Queue'}
                </Button>
              </div>
            </div>

            {discoveryResult && (
              <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-emerald-900">
                    Scanned {discoveryResult.totalScanned} public jobs · {discoveryResult.matchedCount} matched · {discoveryResult.queuedCount} queued
                  </span>
                  {onNavigateOutreach && discoveryResult.queuedCount > 0 && (
                    <Button size="sm" icon={Send} onClick={onNavigateOutreach}>
                      Approve &amp; Send in Outreach Hub
                    </Button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(discoveryResult.sourceStatus || []).map((s, idx) => (
                    <span
                      key={`${s.source}-${idx}`}
                      className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${
                        s.ok ? 'bg-white text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {s.source}: {s.ok ? `${s.count} fetched` : `unavailable (${s.error})`}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                <Globe size={13} className="text-violet-600" /> Source Selection, ATS Boards &amp; Match Weights
              </p>
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                {capabilities.map((cap) => {
                  const isPublic = cap.mode === 'public_api';
                  return (
                    <label key={cap.id} className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[10px]">
                      <input
                        type="checkbox"
                        className="mt-0.5 accent-violet-600"
                        checked={isPublic ? sourceConfig.sources.includes(cap.id) : sourceConfig.sources.includes('extension_capture')}
                        disabled={!isPublic}
                        onChange={() => isPublic && toggleSource(cap.id)}
                      />
                      <div>
                        <strong className="text-slate-700">{cap.label}</strong>
                        <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[8px] font-semibold text-slate-500">
                          {isPublic ? 'Public API' : 'Extension Tab'}
                        </span>
                        <p className="text-[9px] text-slate-400">{cap.note}</p>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                <Field
                  label="Greenhouse board slugs"
                  value={boardsText.greenhouse}
                  onChange={(e) => setBoardsText((b) => ({ ...b, greenhouse: e.target.value }))}
                  placeholder="e.g. stripe, figma"
                />
                <Field
                  label="Lever company slugs"
                  value={boardsText.lever}
                  onChange={(e) => setBoardsText((b) => ({ ...b, lever: e.target.value }))}
                  placeholder="e.g. netflix, palantir"
                />
                <Field
                  label="Ashby board slugs"
                  value={boardsText.ashby}
                  onChange={(e) => setBoardsText((b) => ({ ...b, ashby: e.target.value }))}
                  placeholder="e.g. linear, vercel"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-600">Match Weights:</span>
                  <label className="flex items-center gap-1">
                    Skills
                    <input
                      type="number"
                      className="field-control w-14 py-1 text-[10px]"
                      value={sourceConfig.matchWeights?.skills ?? 70}
                      onChange={(e) =>
                        setSourceConfig((c) => ({ ...c, matchWeights: { ...c.matchWeights, skills: Number(e.target.value) } }))
                      }
                    />
                  </label>
                  <label className="flex items-center gap-1">
                    Role
                    <input
                      type="number"
                      className="field-control w-14 py-1 text-[10px]"
                      value={sourceConfig.matchWeights?.role ?? 20}
                      onChange={(e) =>
                        setSourceConfig((c) => ({ ...c, matchWeights: { ...c.matchWeights, role: Number(e.target.value) } }))
                      }
                    />
                  </label>
                  <label className="flex items-center gap-1">
                    Location
                    <input
                      type="number"
                      className="field-control w-14 py-1 text-[10px]"
                      value={sourceConfig.matchWeights?.location ?? 10}
                      onChange={(e) =>
                        setSourceConfig((c) => ({ ...c, matchWeights: { ...c.matchWeights, location: Number(e.target.value) } }))
                      }
                    />
                  </label>
                </div>
                <Button size="sm" variant="secondary" icon={Save} onClick={handleSaveSources}>
                  Save Sources &amp; Weights
                </Button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                One-Click Portal Launchers (Extension Auto-Captures Jobs You View)
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {portalLinks.map((portal) => (
                  <a
                    key={portal.label}
                    href={portal.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-violet-300 hover:text-violet-700"
                  >
                    {portal.label} <ExternalLink size={11} />
                  </a>
                ))}
              </div>
            </div>

            <details className="rounded-2xl border border-slate-200 bg-white p-4">
              <summary className="flex cursor-pointer items-center gap-2 text-[11px] font-bold text-slate-700">
                <Play size={13} className="text-violet-600" /> Optional: Manual JD Test (Paste JD manually)
              </summary>
              <div className="mt-4 space-y-3.5">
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
                  rows={5}
                  placeholder="Paste the full job description here..."
                />
                <Button icon={Sparkles} onClick={handleRunAgent} disabled={running || backendStatus !== 'connected'}>
                  {running ? 'Agent Running…' : 'Run 5-Step AI Agent'}
                </Button>
              </div>
            </details>

            {lastResult?.record && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 text-[10px]">
                <div className="flex items-center justify-between gap-2">
                  <strong>Latest Run: {lastResult.providerUsed} · ATS {lastResult.atsReview?.atsScore}/100</strong>
                  <Button size="sm" onClick={() => onOpenResume(lastResult.record)}>Open Resume</Button>
                </div>
              </div>
            )}
          </div>
        </section>

        <form onSubmit={handleSaveSettings} autoComplete="off" className="soft-card p-5 sm:p-6">
          <SectionHeading
            icon={Settings2}
            eyebrow="Preferences"
            title="Auto-Pilot & Outreach Email Settings"
            description="Configure your matching preferences and sender Gmail / SMTP details for Outreach Hub delivery. AI models are managed automatically by AlignCV."
          />
          <div className="space-y-4">
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                <input
                  type="checkbox"
                  className="accent-violet-600"
                  checked={settings.autoPilot}
                  onChange={(e) => setSettings((s) => ({ ...s, autoPilot: e.target.checked }))}
                />
                Auto-Send immediately (uncheck to queue in Outreach Hub for "Send All Emails")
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

            <div className="space-y-2 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold text-slate-800">1-Click Google Gmail OAuth2 (Recommended)</p>
                  <p className="text-[10px] text-slate-600">
                    {gmailIntegration.connected
                      ? `Verified & connected: ${gmailIntegration.googleEmail}`
                      : gmailIntegration.configuredOnServer
                        ? 'Send tailored resumes directly from your verified Gmail address without creating an App Password.'
                        : 'Set GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in backend/.env to enable Connect with Gmail.'}
                  </p>
                </div>
                {gmailIntegration.connected ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      const next = await api.gmail.disconnect();
                      setGmailIntegration(next);
                      notify('Gmail disconnected.');
                    }}
                  >
                    Disconnect
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    icon={Mail}
                    disabled={!gmailIntegration.configuredOnServer || backendStatus !== 'connected'}
                    onClick={async () => {
                      try {
                        const res = await api.gmail.connectUrl('agent');
                        if (res?.authUrl) window.location.href = res.authUrl;
                      } catch (err) { notify(err.message || 'OAuth unavailable', 'error'); }
                    }}
                  >
                    Connect with Gmail
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <Mail size={13} /> Auto-Pilot SMTP (for automatic .docx / .pdf email sending)
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="SMTP Email (Gmail)"
                  type="email"
                  autoComplete="off"
                  value={settings.smtpUser}
                  onChange={(e) => setSettings((s) => ({ ...s, smtpUser: e.target.value }))}
                  placeholder="you@gmail.com"
                />
                <Field
                  label={`App Password ${settings.hasSmtpPass ? '(Saved ✓)' : ''}`}
                  type="password"
                  autoComplete="new-password"
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  placeholder={settings.hasSmtpPass ? '••••••••' : '16-char Gmail App Password'}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-[9px] text-slate-400">
                <ShieldCheck size={13} className="text-emerald-600" /> AI keys are server-managed. Your SMTP credentials stay private and are never echoed back.
              </span>
              <Button type="submit" icon={Save} disabled={saving || backendStatus !== 'connected'}>
                {saving ? 'Saving…' : 'Save Preferences'}
              </Button>
            </div>
          </div>
        </form>
      </div>

      {jobs.length > 0 && (
        <section className="soft-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="text-[13px] font-bold text-slate-800">Discovered Jobs Store ({jobs.length})</h3>
              <p className="mt-0.5 text-[10px] text-slate-400">Deduplicated by URL with explainable match scores and disclosed/unknown fields.</p>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {jobs.slice(0, 12).map((job) => (
              <div key={job.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[11px]">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-slate-800">{job.title}</strong>
                    <span className="text-slate-500">· {job.company || 'Company N/A'}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-semibold text-slate-600">{job.source}</span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">{job.matchScore}% match</span>
                    {job.isExpired && <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[9px] font-bold text-rose-700">Expired</span>}
                  </div>
                  <p className="mt-1 text-[10px] text-slate-500">{job.matchExplanation}</p>
                  <p className="mt-0.5 text-[9px] text-slate-400">
                    {job.location || 'Location undisclosed'} · Salary: {job.salary || 'Undisclosed'} · Unknown: {(job.unknownFields || []).join(', ') || 'none'} · Discovered {formatDate(job.discoveredAt)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <a href={job.applicationUrl || job.jobUrl} target="_blank" rel="noreferrer" className="secondary-button min-h-8 px-2.5 text-[10px]">
                    Listing <ExternalLink size={11} />
                  </a>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      await api.markJobExpired(job.id, !job.isExpired);
                      await loadAgentState();
                    }}
                  >
                    {job.isExpired ? 'Reopen' : 'Mark Expired'}
                  </Button>
                  <Button
                    size="sm"
                    onClick={async () => {
                      await api.queueJob(job.id);
                      await loadAgentState();
                      notify('Job queued with tailored A4 resume into Outreach Hub!');
                    }}
                  >
                    Queue Outreach
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="soft-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="text-[13px] font-bold text-slate-800">Autonomous Agent Runs ({runs.length})</h3>
              <p className="mt-0.5 text-[10px] text-slate-400">Step traces, provider tracking &amp; run cancellation.</p>
            </div>
          </div>
          {runs.length ? (
            <div className="divide-y divide-slate-100">
              {runs.slice(0, 10).map((run) => (
                <div key={run.id} className="space-y-2 px-5 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <strong className="text-[12px] text-slate-800">{run.title || 'Target Role'}</strong>
                      {run.company && <span className="text-[11px] text-slate-500"> · {run.company}</span>}
                      <span className="ml-2 rounded-full bg-violet-50 px-2 py-0.5 text-[9px] font-semibold text-violet-700">
                        {run.providerUsed}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[9px]">
                      <span className="rounded-md bg-emerald-50 px-2 py-1 font-bold text-emerald-700">Match {run.matchScore}%</span>
                      <span className="rounded-md bg-slate-100 px-2 py-1 font-bold text-slate-700">ATS {run.atsScore}/100</span>
                      {run.status === 'running' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={XCircle}
                          onClick={async () => {
                            await api.cancelAgentRun(run.id);
                            await loadAgentState();
                          }}
                        >
                          Cancel
                        </Button>
                      )}
                      <span className="text-slate-400">{formatDate(run.createdAt)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-6 py-8 text-center text-[11px] text-slate-400">
              No AI Agent runs yet.
            </div>
          )}
        </section>

        <section className="soft-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <Activity size={15} className="text-violet-600" />
              <div>
                <h3 className="text-[13px] font-bold text-slate-800">Audit Events Trail ({auditEvents.length})</h3>
                <p className="mt-0.5 text-[10px] text-slate-400">Immutable record of agent discoveries, approvals, and sends.</p>
              </div>
            </div>
          </div>
          {auditEvents.length ? (
            <div className="divide-y divide-slate-100">
              {auditEvents.slice(0, 12).map((ev) => (
                <div key={ev.id} className="flex items-start justify-between gap-2 px-5 py-2.5 text-[10px]">
                  <div>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[8px] font-bold uppercase text-slate-600">{ev.eventType}</span>{' '}
                    <span className="text-slate-700">{ev.summary}</span>
                  </div>
                  <span className="shrink-0 text-[9px] text-slate-400">{formatDate(ev.createdAt)}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-6 py-8 text-center text-[11px] text-slate-400">No audit events recorded yet.</div>
          )}
        </section>
      </div>
    </div>
  );
}
