import { useEffect, useState } from 'react';
import {
  Bell,
  Bookmark,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  ExternalLink,
  FileText,
  Filter,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../services/api.js';

function companyMonogram(name = '') {
  const words = String(name || 'CO')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return String(words[0] || 'CO').slice(0, 2).toUpperCase();
}

function contactTypeLabel(type = 'none') {
  const labels = {
    job_specific_recruiter: 'Job-Specific Recruiter',
    recruitment_team: 'Recruitment Team',
    hr_department: 'HR Department',
    careers_department: 'Careers Department',
    general_company_contact: 'General Company Contact',
    none: 'No Public Email Found',
  };
  return labels[type] || 'Public Contact';
}

export default function DiscoveryPage({
  profile,
  backendStatus,
  onNavigateOutreach,
  onOpenResumeById,
  onJobsChanged,
  notify,
}) {
  const [jobs, setJobs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState({ totalAll: 0, saved: 0, applied: 0, withContact: 0, highMatch: 0 });
  const [loading, setLoading] = useState(true);

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [schedule, setSchedule] = useState({
    enabled: false,
    intervalMinutes: 60,
    minMatchScore: 40,
    preferredQuery: '',
    workMode: '',
    location: '',
    lastRunAt: null,
    nextRunAt: null,
    lastStatus: 'idle',
  });
  const [savingSchedule, setSavingSchedule] = useState(false);

  const [discoverQuery, setDiscoverQuery] = useState(profile?.personal?.role || 'Full Stack Developer');
  const [discoverLocation, setDiscoverLocation] = useState(profile?.personal?.preferredLocations || profile?.personal?.location || '');
  const [companyUrlsInput, setCompanyUrlsInput] = useState('');
  const [careerPagesOnly, setCareerPagesOnly] = useState(false);
  const [discoverJob, setDiscoverJob] = useState(null);
  const [discovering, setDiscovering] = useState(false);

  const [filters, setFilters] = useState({
    q: '',
    location: '',
    experience: '',
    skill: '',
    minScore: 0,
    workMode: '',
    savedOnly: false,
  });

  const [busyId, setBusyId] = useState('');
  const [detailJob, setDetailJob] = useState(null);
  const [coverModalJob, setCoverModalJob] = useState(null);

  const loadJobs = async (targetPage = page, nextFilters = filters) => {
    if (backendStatus !== 'connected') {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.listJobs({
        ...nextFilters,
        page: targetPage,
        limit: 12,
      });
      setJobs(res.jobs || []);
      setTotal(res.total || 0);
      setPage(res.page || 1);
      setTotalPages(res.totalPages || 1);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      notify(err.message || 'Could not load discovered jobs', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadMeta = async () => {
    if (backendStatus !== 'connected') return;
    try {
      const [notifRes, schedRes] = await Promise.all([api.listNotifications(15), api.getDiscoverySchedule()]);
      setNotifications(notifRes.notifications || []);
      setUnreadCount(notifRes.unreadCount || 0);
      if (schedRes.schedule) setSchedule(schedRes.schedule);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    loadJobs(1, filters);
    loadMeta();
  }, [backendStatus]);

  useEffect(() => {
    if (!discoverJob || !['queued', 'running'].includes(discoverJob.status)) return undefined;
    const timer = setInterval(async () => {
      try {
        const res = await api.getBackgroundDiscoveryStatus(discoverJob.id);
        setDiscoverJob(res.job);
        if (res.job && !['queued', 'running'].includes(res.job.status)) {
          setDiscovering(false);
          clearInterval(timer);
          await loadJobs(1, filters);
          await loadMeta();
          onJobsChanged?.();
          if (res.job.status === 'completed') {
            notify(`Discovery finished: matched ${res.job.foundCount} jobs, queued ${res.job.queuedCount}.`);
          } else {
            notify(res.job.errors?.[0] || 'Discovery job finished with issues.', 'error');
          }
        }
      } catch {
        setDiscovering(false);
        clearInterval(timer);
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [discoverJob?.id, discoverJob?.status]);

  const launchDiscovery = async (forceCareerPagesOnly = careerPagesOnly) => {
    if (discovering) return;
    setDiscovering(true);
    try {
      const companyUrls = companyUrlsInput
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter((s) => /^https?:\/\//i.test(s));
      const res = await api.startBackgroundDiscovery({
        query: discoverQuery || profile?.personal?.role || 'Full Stack Developer',
        filters: {
          minMatchScore: Number(filters.minScore || 0),
          location: discoverLocation || filters.location,
          workMode: filters.workMode,
          skill: filters.skill,
        },
        companyUrls,
        includeWebDiscovery: companyUrls.length === 0,
        careerPagesOnly: Boolean(forceCareerPagesOnly),
        maxJobs: 8,
        queueToOutreach: !forceCareerPagesOnly,
      });
      setDiscoverJob(res.job);
      notify(
        forceCareerPagesOnly
          ? 'Searching official company career pages & direct apply forms for your profile and location...'
          : 'AI Job Discovery started in background.',
      );
    } catch (err) {
      setDiscovering(false);
      notify(err.message || 'Could not start job discovery', 'error');
    }
  };

  const handleStartDiscovery = async (e) => {
    e.preventDefault();
    await launchDiscovery(careerPagesOnly);
  };

  const handleSaveSchedule = async () => {
    setSavingSchedule(true);
    try {
      const res = await api.saveDiscoverySchedule(schedule);
      setSchedule(res.schedule);
      notify(`Auto-discovery ${res.schedule.enabled ? 'enabled' : 'updated'}.`);
    } catch (err) {
      notify(err.message || 'Failed to save schedule', 'error');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleAction = async (jobId, actionFn, successMsg) => {
    setBusyId(jobId);
    try {
      const res = await actionFn();
      if (successMsg) notify(successMsg);
      await loadJobs(page, filters);
      onJobsChanged?.();
      return res;
    } catch (err) {
      notify(err.message || 'Action failed', 'error');
      return null;
    } finally {
      setBusyId('');
    }
  };

  const copyText = async (text, label) => {
    if (!text) {
      notify(`No ${label} available for this job yet.`, 'error');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      notify(`${label} copied to clipboard.`);
    } catch {
      notify(`Could not copy ${label}.`, 'error');
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="muted-kicker">Autonomous AI Job Discovery & Application Agent</p>
          <h1 className="mt-2 flex items-center gap-2.5 text-[26px] font-bold tracking-[-.04em] text-slate-900">
            <Compass size={24} className="text-violet-600" /> AI Job Discovery
          </h1>
          <p className="mt-1 text-[12px] text-slate-500">
            Discovers companies & career pages dynamically from your Master Profile, computes transparent match scores, finds public recruitment contacts, and prepares resumes & cover letters for your review.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[11px]">
            <span className="text-slate-400">Discovered</span>{' '}
            <strong className="ml-1 text-slate-900">{stats.totalAll}</strong>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-[11px]">
            <span className="text-emerald-700">70%+ Match</span>{' '}
            <strong className="ml-1 text-emerald-900">{stats.highMatch}</strong>
          </div>
          <div className="rounded-xl border border-violet-200 bg-violet-50/70 px-3.5 py-2 text-[11px]">
            <span className="text-violet-700">Public Contacts</span>{' '}
            <strong className="ml-1 text-violet-900">{stats.withContact}</strong>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[11px]">
            <span className="text-slate-400">Saved / Applied</span>{' '}
            <strong className="ml-1 text-slate-900">{stats.saved} / {stats.applied}</strong>
          </div>
        </div>
      </div>

      {unreadCount > 0 && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-violet-200 bg-violet-50/80 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <Bell size={18} className="mt-0.5 text-violet-600" />
            <div>
              <p className="text-[12px] font-bold text-violet-950">
                {unreadCount} new discovery notification{unreadCount === 1 ? '' : 's'}
              </p>
              <p className="text-[11px] text-violet-800">{notifications[0]?.title} — {notifications[0]?.message}</p>
            </div>
          </div>
          <button
            onClick={async () => {
              await api.markNotificationRead('all');
              loadMeta();
            }}
            className="self-start rounded-lg bg-white px-3 py-1.5 text-[11px] font-semibold text-violet-700 shadow-sm hover:bg-violet-100 sm:self-auto"
          >
            Mark all read
          </button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <form onSubmit={handleStartDiscovery} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[14px] font-bold text-slate-900">
              <Sparkles size={16} className="text-violet-600" /> Launch Profile-Based Job & Career Page Discovery
            </h2>
            {discoverJob && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700">
                Status: {discoverJob.status}
              </span>
            )}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Target Role / Search Query</label>
              <input
                type="text"
                value={discoverQuery}
                onChange={(e) => setDiscoverQuery(e.target.value)}
                placeholder="e.g. Full Stack Developer React Node.js"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[12px] outline-none focus:border-violet-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Target Location</label>
              <input
                type="text"
                value={discoverLocation}
                onChange={(e) => setDiscoverLocation(e.target.value)}
                placeholder="e.g. Bengaluru, Noida, Remote"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[12px] outline-none focus:border-violet-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Direct Company Websites / Career URLs (optional)
              </label>
              <input
                type="text"
                value={companyUrlsInput}
                onChange={(e) => setCompanyUrlsInput(e.target.value)}
                placeholder="https://company.com, https://boards.greenhouse.io/..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[12px] outline-none focus:border-violet-400"
              />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={careerPagesOnly}
                onChange={(e) => setCareerPagesOnly(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700"
              />
              Only Official Company Career Pages &amp; Direct Apply Forms (skip job portals)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={discovering || backendStatus !== 'connected'}
                onClick={() => {
                  setCareerPagesOnly(true);
                  launchDiscovery(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-[12px] font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-60"
              >
                <Building2 size={14} /> Find Career Page Links
              </button>
              <button
                type="submit"
                disabled={discovering || backendStatus !== 'connected'}
                className="inline-flex items-center gap-2 rounded-xl bg-[#315844] px-4 py-2 text-[12px] font-semibold text-white transition hover:bg-[#264635] disabled:opacity-60"
              >
                {discovering ? <Loader2 size={14} className="animate-spin" /> : <Compass size={14} />}
                {discovering ? 'Discovering...' : 'Discover Matching Jobs'}
              </button>
            </div>
          </div>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-[14px] font-bold text-slate-900">
              <Clock size={16} className="text-emerald-700" /> Auto-Discovery Schedule & Match Threshold
            </h2>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={schedule.enabled}
                onChange={(e) => setSchedule((s) => ({ ...s, enabled: e.target.checked }))}
                className="rounded border-slate-300 text-violet-600"
              />
              Auto-run
            </label>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[10px] font-semibold text-slate-500">Interval</label>
              <select
                value={schedule.intervalMinutes}
                onChange={(e) => setSchedule((s) => ({ ...s, intervalMinutes: Number(e.target.value) }))}
                className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-[11px]"
              >
                <option value={30}>Every 30 min</option>
                <option value={60}>Every 1 hour</option>
                <option value={180}>Every 3 hours</option>
                <option value={360}>Every 6 hours</option>
                <option value={1440}>Daily</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-semibold text-slate-500">Min Match (%)</label>
              <input
                type="number"
                min={0}
                max={95}
                value={schedule.minMatchScore}
                onChange={(e) => setSchedule((s) => ({ ...s, minMatchScore: Number(e.target.value) }))}
                className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-[11px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-semibold text-slate-500">Work Mode</label>
              <select
                value={schedule.workMode}
                onChange={(e) => setSchedule((s) => ({ ...s, workMode: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-[11px]"
              >
                <option value="">Any</option>
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="onsite">Onsite</option>
              </select>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400">
              {schedule.lastRunAt ? `Last run: ${new Date(schedule.lastRunAt).toLocaleString()}` : 'Not scheduled yet'}
            </span>
            <button
              type="button"
              onClick={handleSaveSchedule}
              disabled={savingSchedule || backendStatus !== 'connected'}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              {savingSchedule ? 'Saving...' : 'Save Schedule'}
            </button>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-7">
          <input
            type="text"
            placeholder="Filter role or company..."
            value={filters.q}
            onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2 text-[12px]"
          />
          <input
            type="text"
            placeholder="Location (e.g. Bengaluru)"
            value={filters.location}
            onChange={(e) => setFilters((f) => ({ ...f, location: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2 text-[12px]"
          />
          <input
            type="text"
            placeholder="Skills (e.g. React, Node)"
            value={filters.skill}
            onChange={(e) => setFilters((f) => ({ ...f, skill: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2 text-[12px]"
          />
          <input
            type="text"
            placeholder="Experience (e.g. 2+)"
            value={filters.experience}
            onChange={(e) => setFilters((f) => ({ ...f, experience: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2 text-[12px]"
          />
          <select
            value={filters.workMode}
            onChange={(e) => setFilters((f) => ({ ...f, workMode: e.target.value }))}
            className="rounded-xl border border-slate-200 px-3 py-2 text-[12px]"
          >
            <option value="">All Work Types</option>
            <option value="remote">Remote</option>
            <option value="hybrid">Hybrid</option>
            <option value="onsite">Onsite</option>
          </select>
          <select
            value={filters.minScore}
            onChange={(e) => setFilters((f) => ({ ...f, minScore: Number(e.target.value) }))}
            className="rounded-xl border border-slate-200 px-3 py-2 text-[12px]"
          >
            <option value={0}>Any Match %</option>
            <option value={40}>40%+ Match</option>
            <option value={60}>60%+ Match</option>
            <option value={75}>75%+ Match</option>
          </select>
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-600">
              <input
                type="checkbox"
                checked={filters.savedOnly}
                onChange={(e) => setFilters((f) => ({ ...f, savedOnly: e.target.checked }))}
              />
              Saved
            </label>
            <button
              type="button"
              onClick={() => loadJobs(1, filters)}
              className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-[11px] font-semibold text-white hover:bg-violet-700"
            >
              <Filter size={13} /> Apply
            </button>
          </div>
        </div>
      </div>

      {/* Jobs Grid */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-[12px] text-slate-500">
          <Loader2 size={18} className="mr-2 animate-spin text-violet-600" /> Loading discovered jobs...
        </div>
      ) : jobs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Compass size={32} className="mx-auto text-slate-300" />
          <p className="mt-3 text-[14px] font-bold text-slate-800">No matching discovered jobs yet</p>
          <p className="mt-1 text-[12px] text-slate-500">
            Click &ldquo;Discover Matching Jobs&rdquo; above or capture a posting via the AlignCV Chrome extension.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {jobs.map((job) => {
            const isBusy = busyId === job.id;
            const applyUrl = job.applicationUrl || job.jobUrl;
            return (
              <article key={job.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#e8eee8] text-[13px] font-bold text-[#315844]">
                        {companyMonogram(job.company || job.title)}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[12px] font-bold text-slate-700">{job.company || 'Company'}</span>
                          {job.industry && (
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                              {job.industry}
                            </span>
                          )}
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                            {job.source}
                          </span>
                        </div>
                        <h3 className="mt-0.5 text-[16px] font-bold text-slate-900">{job.title}</h3>
                      </div>
                    </div>
                    <div className="text-right">
                      <span
                        className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          job.matchScore >= 70
                            ? 'bg-emerald-50 text-emerald-800'
                            : job.matchScore >= 40
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {job.matchScore}% Match
                      </span>
                      <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        {job.status}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-600">
                    {job.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={13} className="text-slate-400" /> {job.location}
                      </span>
                    )}
                    {(job.workMode || job.employmentType) && (
                      <span className="inline-flex items-center gap-1">
                        <Briefcase size={13} className="text-slate-400" /> {[job.workMode, job.employmentType].filter(Boolean).join(' · ')}
                      </span>
                    )}
                    {job.experienceReq && <span>Exp: {job.experienceReq}</span>}
                    {job.salary && <span className="font-semibold text-emerald-700">{job.salary}</span>}
                  </div>

                  <p className="mt-3 line-clamp-3 text-[12px] leading-5 text-slate-600">{job.jdText}</p>

                  {job.skills?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {job.skills.slice(0, 7).map((s) => (
                        <span key={s} className="rounded-md bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
                          {s}
                        </span>
                      ))}
                      {(job.missingSkills || []).slice(0, 3).map((m) => (
                        <span key={m} className="rounded-md bg-rose-50 px-2 py-0.5 text-[10px] text-rose-700">
                          Gap: {m}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Provenance & Contact */}
                  <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-semibold text-slate-700">
                          <Mail size={12} className="mr-1 inline text-slate-500" />
                          {job.recipientEmail || (job.contactFormUrl ? 'Not Found (Contact form available)' : 'Not Found')}
                        </span>
                        {job.recipientPhone && (
                          <span className="font-semibold text-slate-700">
                            <Phone size={12} className="mr-1 inline text-slate-500" />
                            {job.recipientPhone}
                          </span>
                        )}
                        {job.recruiterName && (
                          <span className="text-slate-600">Contact: {job.recruiterName}</span>
                        )}
                      </div>
                      <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 shadow-sm">
                        {contactTypeLabel(job.contactType)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-3 text-[10px] text-violet-700">
                      {job.companyWebsite ? (
                        <a href={job.companyWebsite} target="_blank" rel="noreferrer" className="hover:underline">
                          Official Website <ExternalLink size={10} className="inline" />
                        </a>
                      ) : (
                        <span className="text-slate-400">Official Website: Not Found</span>
                      )}
                      {job.careersUrl && (
                        <a href={job.careersUrl} target="_blank" rel="noreferrer" className="hover:underline">
                          Career Page <ExternalLink size={10} className="inline" />
                        </a>
                      )}
                      {job.contactFormUrl && (
                        <a href={job.contactFormUrl} target="_blank" rel="noreferrer" className="hover:underline">
                          Contact Page <ExternalLink size={10} className="inline" />
                        </a>
                      )}
                      {job.contactSourceUrl ? (
                        <a href={job.contactSourceUrl} target="_blank" rel="noreferrer" className="hover:underline">
                          Email / Contact Source <ExternalLink size={10} className="inline" />
                        </a>
                      ) : (
                        <span className="text-slate-400">Source: Not Found</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Section 8 All Actions */}
                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setDetailJob(job)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    View Job Details
                  </button>
                  {job.companyWebsite && (
                    <a
                      href={job.companyWebsite}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Globe size={12} /> Visit Company Website
                    </a>
                  )}
                  {(job.careersUrl || job.jobUrl) && (
                    <a
                      href={job.careersUrl || job.jobUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Building2 size={12} /> Open Career Page
                    </a>
                  )}
                  {applyUrl && (
                    <>
                      <a
                        href={applyUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        Open Apply Form <ExternalLink size={11} />
                      </a>
                      <button
                        type="button"
                        onClick={() => copyText(applyUrl, 'Apply form link')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Copy size={12} /> Copy Form Link
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => copyText(job.recipientEmail, 'Recruitment email')}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Copy size={12} /> Copy Recruitment Email
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={async () => {
                      const res = await handleAction(
                        job.id,
                        () => api.tailorResumeForJob(job.id),
                        'Tailored A4 resume & interview request draft created.',
                      );
                      if (res?.record?.id) onOpenResumeById?.(res.record.id);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-violet-50 px-2.5 py-1.5 text-[11px] font-semibold text-violet-700 hover:bg-violet-100 disabled:opacity-50"
                  >
                    {isBusy ? <RefreshCw size={12} className="animate-spin" /> : <FileText size={12} />}
                    Generate Tailored Resume
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={async () => {
                      const res = await handleAction(
                        job.id,
                        () => api.generateJobCoverLetter(job.id),
                        'Cover letter generated.',
                      );
                      if (res?.job) setCoverModalJob(res.job);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Generate Cover Letter
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleAction(
                        job.id,
                        () => api.tailorResumeForJob(job.id),
                        'Interview request email prepared in Outreach Hub for your review.',
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Generate Interview Request Email
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={async () => {
                      if (!job.outreachId) {
                        await handleAction(job.id, () => api.tailorResumeForJob(job.id), 'Outreach draft prepared.');
                      }
                      onNavigateOutreach?.();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#315844] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#264635]"
                  >
                    <Send size={12} /> Review and Send Email
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleAction(job.id, () => api.toggleSaveJob(job.id), job.saved ? 'Removed from Saved' : 'Job saved')
                    }
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                      job.saved ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Bookmark size={12} /> {job.saved ? 'Saved' : 'Save Job'}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || job.status === 'applied'}
                    onClick={() => handleAction(job.id, () => api.updateJobStatus(job.id, 'applied'), 'Marked as Applied')}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-60"
                  >
                    <CheckCircle2 size={12} /> {job.status === 'applied' ? 'Applied' : 'Mark as Applied'}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleAction(job.id, () => api.deleteJob(job.id), 'Job removed from list')}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                  >
                    <Trash2 size={12} /> Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[12px]">
          <span className="text-slate-500">
            Showing page <strong>{page}</strong> of <strong>{totalPages}</strong> ({total} matched jobs)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => loadJobs(page - 1, filters)}
              className="rounded-lg border border-slate-200 px-3 py-1 font-semibold text-slate-700 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => loadJobs(page + 1, filters)}
              className="rounded-lg border border-slate-200 px-3 py-1 font-semibold text-slate-700 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {detailJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase text-violet-600">{detailJob.company}</p>
                <h2 className="text-[18px] font-bold text-slate-900">{detailJob.title}</h2>
              </div>
              <button onClick={() => setDetailJob(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X size={18} />
              </button>
            </div>
            <p className="mt-3 rounded-xl bg-slate-50 p-3 text-[12px] text-slate-700">{detailJob.matchExplanation}</p>
            <div className="mt-4 whitespace-pre-wrap text-[12px] leading-6 text-slate-700">{detailJob.jdText}</div>
          </div>
        </div>
      )}

      {/* Cover Letter Modal */}
      {coverModalJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase text-emerald-700">Tailored Cover Letter</p>
                <h2 className="text-[18px] font-bold text-slate-900">
                  {coverModalJob.title} — {coverModalJob.company}
                </h2>
              </div>
              <button onClick={() => setCoverModalJob(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X size={18} />
              </button>
            </div>
            <textarea
              readOnly
              rows={14}
              value={coverModalJob.coverLetter || ''}
              className="mt-4 w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-[12px] leading-6 text-slate-800"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => copyText(coverModalJob.coverLetter, 'Cover letter')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-[12px] font-semibold text-white hover:bg-violet-700"
              >
                <Copy size={14} /> Copy Cover Letter
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
