import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Link2,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api.js';

const QUICK_LOCATIONS = ['Noida', 'Bengaluru', 'Pune', 'Delhi NCR', 'Mumbai', 'Hyderabad', 'Chennai', 'Remote'];
const PORTAL_SOURCES = new Set(['Remotive', 'Arbeitnow', 'LinkedIn', 'Naukri', 'Indeed', 'Glassdoor', 'Foundit']);
const AGGREGATOR_HOST_RE =
  /(^|\.)(linkedin\.com|indeed\.|naukri\.com|glassdoor\.|ziprecruiter\.com|monster\.|wellfound\.com|foundit\.in|ambitionbox\.com|internshala\.com|instahyre\.com|hirist\.|cutshort\.io|acciojob\.com|shine\.com|timesjobs\.com|apna\.co|freshersworld\.com|metaintro\.com|wearedistributed\.org|weekday\.works|turing\.com|mployee\.me|mycareernet\.co|swe\.org|efinancialcareers\.com|careercreed\.com|remotive\.com|arbeitnow\.com|remoteok\.com|weworkremotely\.com|himalayas\.app|privateequityinternational\.com|mail\.google\.com|accounts\.google\.com|drive\.google\.com|myworkdayjobs\.com|smartrecruiters\.com|greenhouse\.io|lever\.co|ashbyhq\.com|icims\.com|taleo\.net|bamboohr\.com|jobvite\.com)/i;

function isRealCompanyCareerJob(job) {
  if (PORTAL_SOURCES.has(job.source)) return false;
  if (/^(search\s*for|easy\s*apply|sign\s*in)$/i.test(String(job.company || '').trim())) return false;
  if (/^(search\s*for\s*jobs|easy\s*apply)/i.test(String(job.title || '').trim())) return false;
  for (const raw of [job.jobUrl, job.applicationUrl, job.careersUrl]) {
    if (!raw) continue;
    try {
      const u = new URL(raw);
      const pathLower = u.pathname.toLowerCase();
      if (AGGREGATOR_HOST_RE.test(u.hostname.toLowerCase())) return false;
      if (
        /(?:developer|engineer|designer|manager|intern|analyst|architect|full[-_]?stack)-jobs(?:\/|$)|\/jobs\/listings\/|\/refreshfacet|(?:cookiesettings|privacynotice|footer[a-z0-9]+url)|\.(css|js)$/i.test(
          pathLower,
        )
      ) {
        return false;
      }
    } catch {
      /* ignore */
    }
  }
  return true;
}

export default function CareerLinksPage({
  profile,
  backendStatus,
  onOpenResumeById,
  onJobsChanged,
  notify,
}) {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [discoverJob, setDiscoverJob] = useState(null);
  const [searching, setSearching] = useState(false);

  const [roleQuery, setRoleQuery] = useState(profile?.personal?.role || 'Full Stack Developer');
  const [locationQuery, setLocationQuery] = useState(
    profile?.personal?.preferredLocations || profile?.personal?.location || '',
  );
  const [employmentType, setEmploymentType] = useState('');
  const [workMode, setWorkMode] = useState(
    profile?.personal?.workMode && profile.personal.workMode !== 'Any' ? profile.personal.workMode.toLowerCase().replace('on-site', 'onsite') : '',
  );
  const [customCompanyUrl, setCustomCompanyUrl] = useState('');

  const [textFilter, setTextFilter] = useState('');
  const [locFilter, setLocFilter] = useState('');
  const [empFilter, setEmpFilter] = useState('');
  const [modeFilter, setModeFilter] = useState('');
  const [minScoreFilter, setMinScoreFilter] = useState(0);
  const [busyId, setBusyId] = useState('');

  const loadJobs = async () => {
    if (backendStatus !== 'connected') {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.listJobs({ limit: 80 });
      setJobs(res.jobs || []);
    } catch (err) {
      notify(err.message || 'Could not load career page links', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadJobs();
  }, [backendStatus]);

  useEffect(() => {
    if (!discoverJob || !['queued', 'running'].includes(discoverJob.status)) return undefined;
    const timer = window.setInterval(async () => {
      try {
        const res = await api.getBackgroundDiscoveryStatus(discoverJob.id);
        setDiscoverJob(res.job);
        if (!['queued', 'running'].includes(res.job.status)) {
          setSearching(false);
          await loadJobs();
          onJobsChanged?.();
          if (res.job.status === 'completed') {
            notify(`Found ${res.job.foundCount} matching company career page link${res.job.foundCount === 1 ? '' : 's'}!`);
          } else {
            notify(res.job.errors?.[0] || 'Career page search finished with issues.', 'error');
          }
        }
      } catch {
        setSearching(false);
      }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [discoverJob?.id, discoverJob?.status]);

  const startCareerSearch = async (overrideLocation = null, overrideRole = null) => {
    if (searching || backendStatus !== 'connected') return;
    const targetLocation = overrideLocation !== null ? overrideLocation : locationQuery;
    const targetRole = overrideRole !== null ? overrideRole : roleQuery;
    if (overrideLocation !== null) setLocationQuery(overrideLocation);
    if (overrideRole !== null) setRoleQuery(overrideRole);
    setLocFilter(String(targetLocation || '').trim());
    setSearching(true);
    try {
      const companyUrls = customCompanyUrl
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter((s) => /^https?:\/\//i.test(s));
      const res = await api.startBackgroundDiscovery({
        query: targetRole || profile?.personal?.role || 'Full Stack Developer',
        filters: {
          minMatchScore: Number(minScoreFilter || 0),
          location: targetLocation,
          employmentType,
          workMode,
        },
        companyUrls,
        includeWebDiscovery: companyUrls.length === 0,
        careerPagesOnly: true,
        maxJobs: 12,
        queueToOutreach: false,
      });
      setDiscoverJob(res.job);
      notify(`Searching company career pages${employmentType ? ` (${employmentType})` : ''}${targetLocation ? ` in ${targetLocation}` : ''}...`);
    } catch (err) {
      setSearching(false);
      notify(err.message || 'Could not start career page search', 'error');
    }
  };

  const careerJobs = useMemo(() => {
    return jobs
      .filter((job) => {
        if (!isRealCompanyCareerJob(job)) return false;
        if (minScoreFilter > 0 && Number(job.matchScore || 0) < minScoreFilter) return false;
        if (empFilter) {
          const norm = (v) => String(v || '').toLowerCase().replace(/[^a-z]/g, '');
          const hayEmp = norm(`${job.employmentType || ''} ${job.title || ''}`);
          if (!hayEmp.includes(norm(empFilter).replace(/ship$/, ''))) return false;
        }
        if (modeFilter) {
          const hayMode = `${job.workMode || ''} ${job.location || ''}`.toLowerCase().replace(/on-site/g, 'onsite');
          if (!hayMode.includes(modeFilter.toLowerCase())) return false;
        }
        if (locFilter.trim()) {
          const hayLoc = `${job.location || ''} ${job.workMode || ''}`.toLowerCase();
          if (!hayLoc.includes(locFilter.trim().toLowerCase())) return false;
        }
        if (textFilter.trim()) {
          const hay = `${job.company || ''} ${job.title || ''} ${job.location || ''} ${job.employmentType || ''} ${(job.skills || []).join(' ')}`.toLowerCase();
          if (!hay.includes(textFilter.trim().toLowerCase())) return false;
        }
        return true;
      });
  }, [jobs, minScoreFilter, empFilter, modeFilter, locFilter, textFilter]);

  const appliedCount = useMemo(
    () => careerJobs.filter((j) => j.status === 'applied').length,
    [careerJobs],
  );

  const copyLink = async (value, label = 'Apply form link') => {
    if (!value) {
      notify(`No ${label.toLowerCase()} available.`, 'error');
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      notify(`${label} copied!`);
    } catch {
      notify('Could not copy automatically.', 'error');
    }
  };

  const handleAction = async (jobId, fn, successMsg) => {
    setBusyId(jobId);
    try {
      const res = await fn();
      await loadJobs();
      onJobsChanged?.();
      if (successMsg) notify(successMsg);
      return res;
    } catch (err) {
      notify(err.message || 'Action failed', 'error');
      return null;
    } finally {
      setBusyId('');
    }
  };

  const topSkills = (profile?.skills || []).slice(0, 6);
  const profileRoleOptions = useMemo(() => {
    const raw = [profile?.personal?.role, ...(String(profile?.personal?.preferredRoles || '').split(','))]
      .map((s) => String(s || '').trim())
      .filter((s) => s.length >= 2);
    return Array.from(new Set(raw)).slice(0, 5);
  }, [profile?.personal?.role, profile?.personal?.preferredRoles]);

  return (
    <div className="space-y-6">
      {/* Header & Summary */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.14em] text-emerald-700">
            Direct Company Career Portals
          </p>
          <h1 className="mt-1 flex items-center gap-2 text-[20px] font-extrabold tracking-tight text-slate-900">
            <Link2 size={22} className="text-emerald-700" /> Career Page &amp; Apply Form Links
          </h1>
          <p className="mt-1 max-w-2xl text-[12px] text-slate-500">
            Set any location and search companies hiring directly on their own career pages according to your Master Profile — open the application form directly to fill and submit.
          </p>
          {topSkills.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-semibold text-slate-400">Matching profile:</span>
              {topSkills.map((sk) => (
                <span key={sk} className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                  {sk}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5">
            <div className="text-[18px] font-extrabold text-slate-900">{careerJobs.length}</div>
            <div className="text-[10px] font-medium text-slate-500">Career Links</div>
          </div>
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 px-3.5 py-2.5">
            <div className="text-[18px] font-extrabold text-emerald-700">
              {careerJobs.filter((j) => j.applicationUrl || j.jobUrl).length}
            </div>
            <div className="text-[10px] font-medium text-emerald-800">Apply Forms</div>
          </div>
          <div className="rounded-xl border border-violet-100 bg-violet-50/70 px-3.5 py-2.5">
            <div className="text-[18px] font-extrabold text-violet-700">{appliedCount}</div>
            <div className="text-[10px] font-medium text-violet-800">Applied</div>
          </div>
        </div>
      </div>

      {/* Location + Profile Search Card */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          startCareerSearch(null);
        }}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[14px] font-bold text-slate-900">
            <Sparkles size={16} className="text-emerald-700" /> Find Direct Career Page &amp; Form Links by Location
          </h2>
          {discoverJob && (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700">
              Status: {discoverJob.status}
            </span>
          )}
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">Target Job Role (Profile)</label>
            <input
              type="text"
              value={roleQuery}
              onChange={(e) => setRoleQuery(e.target.value)}
              placeholder="e.g. Full Stack Developer"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[12px] outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">Type of Job</label>
            <select
              aria-label="Type of Job"
              value={employmentType}
              onChange={(e) => setEmploymentType(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[12px] outline-none focus:border-emerald-500"
            >
              <option value="">All Job Types</option>
              <option value="Full-time">Full-time</option>
              <option value="Internship">Internship</option>
              <option value="Contract">Contract</option>
              <option value="Part-time">Part-time</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">Work Mode</label>
            <select
              aria-label="Work Mode"
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[12px] outline-none focus:border-emerald-500"
            >
              <option value="">Any Work Mode</option>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On-site</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">Target Location (anywhere)</label>
            <input
              type="text"
              value={locationQuery}
              onChange={(e) => setLocationQuery(e.target.value)}
              placeholder="e.g. Noida, Bengaluru, Pune, Remote"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[12px] outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Company Career URL (optional)
            </label>
            <input
              type="text"
              value={customCompanyUrl}
              onChange={(e) => setCustomCompanyUrl(e.target.value)}
              placeholder="https://company.com/careers"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[12px] outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        {profileRoleOptions.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[10px] font-semibold text-slate-400">Your profile roles:</span>
            {profileRoleOptions.map((pr) => (
              <button
                key={pr}
                type="button"
                disabled={searching || backendStatus !== 'connected'}
                onClick={() => startCareerSearch(null, pr)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  roleQuery.toLowerCase() === pr.toLowerCase()
                    ? 'border-violet-400 bg-violet-50 text-violet-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {pr}
              </button>
            ))}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[10px] font-semibold text-slate-400">Quick locations:</span>
          {QUICK_LOCATIONS.map((city) => (
            <button
              key={city}
              type="button"
              disabled={searching || backendStatus !== 'connected'}
              onClick={() => startCareerSearch(city)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                locationQuery.toLowerCase() === city.toLowerCase()
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {city}
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <p className="text-[11px] text-slate-500">
            Searches official company career pages and direct ATS forms (Greenhouse, Lever, Ashby, Workday) without portal middlemen.
          </p>
          <button
            type="submit"
            disabled={searching || backendStatus !== 'connected'}
            className="inline-flex items-center gap-2 rounded-xl bg-[#315844] px-4 py-2 text-[12px] font-semibold text-white transition hover:bg-[#264635] disabled:opacity-60"
          >
            {searching ? <Loader2 size={14} className="animate-spin" /> : <Building2 size={14} />}
            {searching ? 'Finding Career Links...' : 'Find Career & Form Links'}
          </button>
        </div>
      </form>

      {/* Saved Career Links Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative min-w-[200px] flex-1">
          <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={textFilter}
            onChange={(e) => setTextFilter(e.target.value)}
            placeholder="Filter by company, role, skill..."
            className="w-full rounded-xl border border-slate-200 py-1.5 pl-8 pr-3 text-[12px]"
          />
        </div>
        <input
          type="text"
          value={locFilter}
          onChange={(e) => setLocFilter(e.target.value)}
          placeholder="Filter city / location"
          className="w-40 rounded-xl border border-slate-200 px-3 py-1.5 text-[12px]"
        />
        <select
          value={empFilter}
          onChange={(e) => setEmpFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-1.5 text-[12px]"
        >
          <option value="">All Job Types</option>
          <option value="Full-time">Full-time</option>
          <option value="Internship">Internship</option>
          <option value="Contract">Contract</option>
          <option value="Part-time">Part-time</option>
        </select>
        <select
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-1.5 text-[12px]"
        >
          <option value="">All Work Modes</option>
          <option value="remote">Remote</option>
          <option value="hybrid">Hybrid</option>
          <option value="onsite">On-site</option>
        </select>
        <select
          value={minScoreFilter}
          onChange={(e) => setMinScoreFilter(Number(e.target.value))}
          className="rounded-xl border border-slate-200 px-3 py-1.5 text-[12px]"
        >
          <option value={0}>Any match %</option>
          <option value={25}>25%+ match</option>
          <option value={40}>40%+ match</option>
          <option value={60}>60%+ match</option>
          <option value={75}>75%+ match</option>
        </select>
        <button
          type="button"
          onClick={loadJobs}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {/* Career Links List */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-slate-500">
          <Loader2 size={18} className="mr-2 animate-spin text-emerald-700" /> Loading career page links...
        </div>
      ) : careerJobs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Link2 size={28} className="mx-auto text-slate-400" />
          <p className="mt-3 text-[14px] font-bold text-slate-800">No direct company career links yet</p>
          <p className="mt-1 text-[12px] text-slate-500">
            Enter a location (or click a city chip above) and press &ldquo;Find Career &amp; Form Links&rdquo; to fetch direct company application pages.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {careerJobs.map((job) => {
            const isBusy = busyId === job.id;
            const careerPageUrl = job.careersUrl || job.jobUrl;
            const applyFormUrl = job.applicationUrl || job.jobUrl || job.careersUrl;
            return (
              <div
                key={job.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-200"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[12px] font-bold text-slate-700">{job.company || 'Company'}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {job.source}
                        </span>
                        {job.status === 'applied' && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            Applied
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 text-[15px] font-extrabold text-slate-900">{job.title}</h3>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                      {job.matchScore}% Match
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} /> {job.location || 'Location not listed on snippet'}
                    </span>
                    {job.employmentType && (
                      <span className="rounded-md bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
                        {job.employmentType}
                      </span>
                    )}
                    {job.workMode && (
                      <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-semibold capitalize text-sky-700">
                        {job.workMode}
                      </span>
                    )}
                    {job.companyWebsite && (
                      <a
                        href={job.companyWebsite}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-slate-700 hover:underline"
                      >
                        <Globe size={12} /> {job.companyWebsite.replace(/^https?:\/\//i, '')}
                      </a>
                    )}
                  </div>

                  {(job.skills || []).length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {(job.skills || []).slice(0, 6).map((sk) => (
                        <span key={sk} className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-800">
                          {sk}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Highlighted Direct Links Box */}
                  <div className="mt-3.5 space-y-2 rounded-xl border border-slate-100 bg-slate-50/90 p-3 text-[11px]">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Career Page URL</span>
                      {careerPageUrl ? (
                        <a
                          href={careerPageUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-0.5 block truncate font-medium text-violet-700 hover:underline"
                        >
                          {careerPageUrl}
                        </a>
                      ) : (
                        <span className="mt-0.5 block text-slate-400">Not Found</span>
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                        Direct Apply Form URL
                      </span>
                      {applyFormUrl ? (
                        <a
                          href={applyFormUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-0.5 block truncate font-semibold text-emerald-800 hover:underline"
                        >
                          {applyFormUrl}
                        </a>
                      ) : (
                        <span className="mt-0.5 block text-slate-400">Not Found</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {applyFormUrl && (
                    <a
                      href={applyFormUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#315844] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#264635]"
                    >
                      Open Apply Form <ExternalLink size={11} />
                    </a>
                  )}
                  {careerPageUrl && (
                    <a
                      href={careerPageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Building2 size={12} /> Open Career Page
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => copyLink(applyFormUrl || careerPageUrl, 'Apply form link')}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Copy size={12} /> Copy Link
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={async () => {
                      const res = await handleAction(
                        job.id,
                        () => api.tailorResumeForJob(job.id),
                        'Tailored A4 resume generated for this job!',
                      );
                      if (res?.record?.id) onOpenResumeById?.(res.record.id);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-violet-50 px-2.5 py-1.5 text-[11px] font-semibold text-violet-700 hover:bg-violet-100 disabled:opacity-50"
                  >
                    {isBusy ? <RefreshCw size={12} className="animate-spin" /> : <FileText size={12} />}
                    Tailor Resume
                  </button>
                  {job.status !== 'applied' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleAction(
                          job.id,
                          () => api.updateJobStatus(job.id, 'applied'),
                          'Marked as applied!',
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                    >
                      <CheckCircle2 size={12} /> Mark Applied
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={async () => {
                      const ok = await handleAction(
                        job.id,
                        () => api.deleteJob(job.id),
                        'Career link deleted.',
                      );
                      if (ok) {
                        setJobs((cur) => cur.filter((x) => x.id !== job.id));
                      }
                    }}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                  >
                    <Trash2 size={12} /> Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
