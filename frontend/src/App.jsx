import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import Toast from './components/common/Toast.jsx';
import Sidebar from './components/layout/Sidebar.jsx';
import Topbar from './components/layout/Topbar.jsx';
import WizardStepper from './components/resume/WizardStepper.jsx';
import { DEMO_PROFILE, SAMPLE_JD, STORAGE_KEY } from './constants/demoProfile.js';
import AuthPage from './pages/AuthPage.jsx';
import AgentPage from './pages/AgentPage.jsx';
import AtsCheckerPage from './pages/AtsCheckerPage.jsx';
import CareerLinksPage from './pages/CareerLinksPage.jsx';
import DiscoveryPage from './pages/DiscoveryPage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import OutreachPage from './pages/OutreachPage.jsx';
import OverviewPage from './pages/OverviewPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import AdminPortal from './pages/admin/AdminPortal.jsx';
import { isAdminRole } from './pages/admin/adminConstants.jsx';
import AnalysisStep from './pages/builder/AnalysisStep.jsx';
import JobStep from './pages/builder/JobStep.jsx';
import ResumeStep from './pages/builder/ResumeStep.jsx';
import ReviewStep from './pages/builder/ReviewStep.jsx';
import { api, downloadBlob, getAuthToken, setAuthToken } from './services/api.js';
import { downloadDocx } from './utils/docxExport.js';
import { detectResumeDetails, extractFileText } from './utils/fileParser.js';
import {
  cleanText,
  clone,
  createBlankProfile,
  getPortalLabel,
  newDraft,
  normalizeHttpUrl,
  readSavedState,
  safeFilename,
} from './utils/helpers.js';
import { analyzeJobDescription, buildTailoredContent, inferJobTitle } from './utils/resumeTailor.js';

export default function App() {
  const saved = useMemo(readSavedState, []);
  const [currentUser, setCurrentUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [profile, setProfile] = useState(saved.profile);
  const [history, setHistory] = useState(saved.history);
  const [profileIsDemo, setProfileIsDemo] = useState(saved.profileIsDemo);
  const [page, setPage] = useState('overview');
  const [portalMode, setPortalMode] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('portal') === 'admin' ? 'admin' : 'workspace';
    } catch {
      return 'workspace';
    }
  });
  const [profileReturn, setProfileReturn] = useState(false);
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState(newDraft);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [resumeLoading, setResumeLoading] = useState(false);
  const [jdLoading, setJdLoading] = useState(false);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [buildLoading, setBuildLoading] = useState(false);
  const [backendStatus, setBackendStatus] = useState('connecting');
  const [backendReady, setBackendReady] = useState(false);
  const [pendingOutreachCount, setPendingOutreachCount] = useState(0);
  const [dashboardMeta, setDashboardMeta] = useState({
    sources: [],
    jobs: [],
    outreachItems: [],
    outreachStats: {},
    agentRuns: [],
  });
  const toastTimer = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ profile, history, profileIsDemo }));
    } catch {
      /* storage may be unavailable in private mode */
    }
  }, [profile, history, profileIsDemo]);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const notify = (message, type = 'success') => {
    clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  };

  const refreshDashboardMeta = async () => {
    try {
      const [remoteSources, remoteJobs, remoteOutreach, remoteRuns] = await Promise.all([
        api.getSources().catch(() => null),
        api.listJobs().catch(() => null),
        api.listOutreach().catch(() => null),
        api.getAgentRuns().catch(() => null),
      ]);
      if (remoteOutreach?.stats) {
        setPendingOutreachCount(remoteOutreach.stats.pendingReview ?? 0);
      }
      setDashboardMeta({
        sources: remoteSources?.config?.sources || [],
        jobs: remoteJobs?.jobs || [],
        outreachItems: remoteOutreach?.items || [],
        outreachStats: remoteOutreach?.stats || {},
        agentRuns: remoteRuns?.runs || [],
      });
    } catch {
      /* optional dashboard summary */
    }
  };

  const loadWorkspaceForUser = async (user, isNewAccount = false) => {
    setBackendStatus('connecting');
    setBackendReady(false);
    try {
      const [remoteProfile, remoteHistory, remoteOutreach, remoteSources, remoteJobs, remoteRuns] = await Promise.all([
        api.getProfile(),
        api.listResumes(),
        api.listOutreach().catch(() => null),
        api.getSources().catch(() => null),
        api.listJobs().catch(() => null),
        api.getAgentRuns().catch(() => null),
      ]);
      if (remoteOutreach?.stats) {
        setPendingOutreachCount(remoteOutreach.stats.pendingReview ?? 0);
      }
      setDashboardMeta({
        sources: remoteSources?.config?.sources || [],
        jobs: remoteJobs?.jobs || [],
        outreachItems: remoteOutreach?.items || [],
        outreachStats: remoteOutreach?.stats || {},
        agentRuns: remoteRuns?.runs || [],
      });
      if (remoteProfile.initialized) {
        setProfile(remoteProfile.profile);
        setProfileIsDemo(!!remoteProfile.profileIsDemo);
        setHistory(remoteHistory);
        const params = new URLSearchParams(window.location.search);
        const requestedId = params.get('resumeId');
        const requestedPage = params.get('page');
        const match = requestedId && remoteHistory.find((item) => item.id === requestedId);
        if (match) {
          setDraft({
            ...newDraft(),
            title: match.title,
            company: match.company,
            jdText: match.jdText,
            jdUrl: match.jdUrl || '',
            applicationStatus: match.applicationStatus || 'Not applied',
            appliedAt: match.appliedAt || null,
            analysis: match.analysis,
            tailored: clone(match.tailored),
            profileSnapshot: clone(match.profileSnapshot),
            options: clone(match.options || { length: '1 page', tone: 'Professional', includeSummary: true, onlyMatchedSkills: true }),
            templateName: match.templateName || '',
            savedId: match.id,
          });
          setStep(4);
          setPage('create');
        } else if (requestedPage === 'outreach') {
          setPage('outreach');
        } else if (requestedPage === 'agent') {
          setPage('agent');
        } else if (requestedPage === 'ats-checker') {
          setPage('ats-checker');
        }
      } else {
        const initialProfile = createBlankProfile(user);
        await api.saveProfile(initialProfile, false);
        setProfile(initialProfile);
        setProfileIsDemo(false);
        setHistory(remoteHistory);
        setPage('profile');
        if (isNewAccount) {
          notify('Account created! Upload your resume or fill your profile details below.');
        }
      }
      setBackendStatus('connected');
    } catch (error) {
      if (error?.status === 401) {
        setAuthToken('');
        setCurrentUser(null);
        return;
      }
      console.warn('AlignCV backend unavailable; keeping browser storage active.', error);
      setBackendStatus('offline');
    } finally {
      setBackendReady(true);
    }
  };

  useEffect(() => {
    let active = true;
    const bootstrapAuth = async () => {
      const params = new URLSearchParams(window.location.search);
      const googleToken = params.get('googleToken');
      const gmailConnected = params.get('gmailConnected');
      const gmailEmail = params.get('gmailEmail');
      const gmailError = params.get('gmailError');
      const targetPage = params.get('page');

      if (googleToken) {
        setAuthToken(googleToken);
      }
      if (googleToken || gmailConnected || gmailError) {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('googleToken');
        cleanUrl.searchParams.delete('gmailConnected');
        cleanUrl.searchParams.delete('gmailEmail');
        cleanUrl.searchParams.delete('gmailError');
        window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}`);
      }
      if (targetPage && ['overview', 'discovery', 'career-links', 'agent', 'outreach', 'resumes', 'profile', 'create'].includes(targetPage)) {
        setPage(targetPage);
      }
      if (gmailError) {
        notify(`Gmail connection error: ${gmailError}`, 'error');
      } else if (gmailConnected === '1') {
        notify(`Gmail connected & verified${gmailEmail ? `: ${gmailEmail}` : ''}! Outreach emails will send from your Gmail.`);
      }

      const token = googleToken || getAuthToken();
      if (!token) {
        if (active) setAuthChecked(true);
        return;
      }
      try {
        const { user } = await api.me();
        if (!active) return;
        setCurrentUser(user);
        await loadWorkspaceForUser(user, false);
      } catch (error) {
        if (error?.status === 401) setAuthToken('');
        if (active) setCurrentUser(null);
      } finally {
        if (active) setAuthChecked(true);
      }
    };
    bootstrapAuth();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!currentUser || !backendReady || backendStatus !== 'connected') return undefined;
    const timer = window.setTimeout(() => {
      api.saveProfile(profile, profileIsDemo).catch((error) => {
        if (error?.status === 401) {
          setAuthToken('');
          setCurrentUser(null);
          return;
        }
        console.warn('Profile sync failed; switching to browser-only mode.', error);
        setBackendStatus('offline');
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [currentUser, profile, profileIsDemo, backendReady, backendStatus]);

  const handleAuthSuccess = async (user, isNewAccount, preferAdmin = false) => {
    setCurrentUser(user);
    setAuthChecked(true);
    if (preferAdmin && isAdminRole(user?.role)) {
      setPortalMode('admin');
    } else if (!isAdminRole(user?.role)) {
      setPortalMode('workspace');
    }
    await loadWorkspaceForUser(user, isNewAccount);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      /* ignore logout network errors */
    }
    setAuthToken('');
    setCurrentUser(null);
    setPortalMode('workspace');
    setBackendReady(false);
    setHistory([]);
    setDraft(newDraft());
    setPage('overview');
  };

  const navigate = (nextPage, push = true) => {
    if (nextPage !== 'profile' && nextPage !== 'create') setProfileReturn(false);
    setPage(nextPage);
    setMobileOpen(false);
    if (push && typeof window !== 'undefined' && window.history?.pushState) {
      const url = new URL(window.location.href);
      if (nextPage === 'overview') url.searchParams.delete('page');
      else url.searchParams.set('page', nextPage);
      url.searchParams.delete('resumeId');
      window.history.pushState({ page: nextPage }, '', `${url.pathname}${url.search}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onPopState = (event) => {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = params.get('page');
      const allowed = new Set(['overview', 'discovery', 'career-links', 'agent', 'outreach', 'resumes', 'ats-checker', 'profile', 'create']);
      const target = allowed.has(event.state?.page) ? event.state.page : allowed.has(fromUrl) ? fromUrl : 'overview';
      setPage(target);
      setMobileOpen(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const updateProfile = (path, value) => {
    setProfile((current) => {
      const next = clone(current);
      const keys = path.split('.');
      let target = next;
      for (let index = 0; index < keys.length - 1; index += 1) target = target[keys[index]];
      target[keys[keys.length - 1]] = value;
      return next;
    });
    setProfileIsDemo(false);
  };

  const resetDemo = () => {
    setProfile(clone(DEMO_PROFILE));
    setProfileIsDemo(true);
    notify('Sample profile restored. Replace it with your own details when ready.');
  };

  const startNew = (withSample = false) => {
    setProfileReturn(false);
    const next = newDraft();
    if (withSample) {
      next.title = 'Senior Frontend Engineer';
      next.company = 'Northstar Commerce';
      next.jdText = SAMPLE_JD;
    }
    setDraft(next);
    setStep(1);
    navigate('create');
  };

  const runAnalysis = async () => {
    if (cleanText(draft.jdText).length < 30) {
      notify('Paste a little more of the job description to analyze it.', 'error');
      return;
    }
    setAnalysisLoading(true);
    const resolvedTitle = inferJobTitle(draft.jdText, draft.title, profile.personal?.role);
    try {
      let analysis;
      if (backendStatus === 'connected') {
        try {
          const result = await api.analyzeJob({
            profile,
            jdText: draft.jdText,
            title: resolvedTitle,
            company: draft.company,
            jobUrl: draft.jdUrl,
          });
          analysis = result.analysis;
        } catch (error) {
          console.warn('Backend analysis failed; switching to local matching.', error);
          setBackendStatus('offline');
          analysis = analyzeJobDescription(draft.jdText, profile);
        }
      } else {
        analysis = analyzeJobDescription(draft.jdText, profile);
      }
      setDraft((current) => ({ ...current, title: resolvedTitle, analysis, tailored: null, profileSnapshot: clone(profile) }));
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setAnalysisLoading(false);
    }
  };

  const buildPreview = async () => {
    setBuildLoading(true);
    const resolvedTitle = inferJobTitle(draft.jdText, draft.title, profile.personal?.role);
    try {
      let analysis = draft.analysis || analyzeJobDescription(draft.jdText, profile);
      let tailored;
      if (backendStatus === 'connected') {
        try {
          const result = await api.tailorResume({
            profile,
            title: resolvedTitle,
            company: draft.company,
            jdText: draft.jdText,
            jobUrl: draft.jdUrl,
            options: draft.options,
          });
          analysis = result.analysis;
          tailored = result.tailored;
        } catch (error) {
          console.warn('Backend tailoring failed; using local safe fallback.', error);
          setBackendStatus('offline');
        }
      }
      if (!tailored) tailored = buildTailoredContent(profile, { ...draft, title: resolvedTitle, analysis });
      setDraft((current) => ({ ...current, title: resolvedTitle, analysis, tailored, profileSnapshot: clone(profile) }));
      setStep(4);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setBuildLoading(false);
    }
  };

  const runWizardAgent = async () => {
    if (cleanText(draft.jdText).length < 20) {
      notify('Paste a little more of the job description before running the AI Agent.', 'error');
      return;
    }
    setBuildLoading(true);
    try {
      const res = await api.runAgent({
        profile,
        title: draft.title,
        company: draft.company,
        jdText: draft.jdText,
        jobUrl: draft.jdUrl,
        platform: draft.jdUrl ? getPortalLabel(draft.jdUrl) : 'Web Builder',
        savedId: draft.savedId || '',
        forceCreate: true,
      });
      if (res.record) {
        setHistory((current) => [res.record, ...current.filter((item) => item.id !== res.record.id)]);
      }
      setDraft((current) => ({
        ...current,
        title: res.record?.title || inferJobTitle(draft.jdText, draft.title, profile.personal?.role),
        company: res.record?.company || current.company,
        analysis: res.analysis,
        tailored: clone(res.tailored),
        profileSnapshot: clone(profile),
        savedId: res.record?.id || current.savedId,
        applicationStatus: res.record?.applicationStatus || current.applicationStatus,
        appliedAt: res.record?.appliedAt || current.appliedAt,
        agentTrace: res.trace || [],
        atsReview: res.atsReview || null,
        providerUsed: res.providerUsed || '',
      }));
      if (res.outreachItem) {
        try {
          const outreachRes = await api.listOutreach();
          setPendingOutreachCount(outreachRes?.stats?.pendingReview ?? 0);
        } catch {
          /* ignore */
        }
      }
      setStep(4);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      notify(
        res.autoSent
          ? `AI Agent built A4 resume & auto-sent email to ${res.emailDraft?.to}!`
          : `AI Agent (${res.providerUsed}) finished — ATS score ${res.atsReview?.atsScore ?? 0}/100!`,
      );
    } catch (error) {
      notify(error.message || 'AI Agent failed; try step-by-step analysis.', 'error');
    } finally {
      setBuildLoading(false);
    }
  };

  const saveCurrentResume = (statusOverride = null, silent = false, jobUrlOverride = null) => {
    if (!draft.tailored) {
      if (!silent) notify('Build the preview before saving a version.', 'error');
      return null;
    }
    const id = draft.savedId || globalThis.crypto?.randomUUID?.() || `resume-${Date.now()}`;
    const applicationStatus = statusOverride || draft.applicationStatus || 'Not applied';
    const appliedAt = applicationStatus === 'Applied' ? draft.appliedAt || new Date().toISOString() : draft.appliedAt || null;
    const record = {
      id,
      title: draft.title || 'Tailored resume',
      company: draft.company || '',
      jdText: draft.jdText || '',
      jdUrl: jobUrlOverride || draft.jdUrl || '',
      applicationStatus,
      appliedAt,
      analysis: draft.analysis,
      tailored: clone(draft.tailored),
      profileSnapshot: clone(draft.profileSnapshot || profile),
      options: clone(draft.options || {}),
      templateName: draft.templateName || '',
      createdAt: new Date().toISOString(),
    };
    setHistory((current) => [record, ...current.filter((item) => item.id !== id)]);
    setDraft((current) => ({ ...current, savedId: id, applicationStatus, appliedAt, ...(jobUrlOverride ? { jdUrl: jobUrlOverride } : {}) }));
    if (backendStatus === 'connected') {
      api.saveResume(record).catch((error) => {
        console.warn('Resume sync failed; switching to browser-only mode.', error);
        setBackendStatus('offline');
      });
    }
    if (!silent) notify('Resume version saved.');
    return record;
  };

  const openSavedResume = (record) => {
    setDraft({
      ...newDraft(),
      title: record.title,
      company: record.company,
      jdText: record.jdText,
      jdUrl: record.jdUrl || '',
      applicationStatus: record.applicationStatus || 'Not applied',
      appliedAt: record.appliedAt || null,
      analysis: record.analysis,
      tailored: clone(record.tailored),
      profileSnapshot: clone(record.profileSnapshot),
      options: clone(record.options || { length: '1 page', tone: 'Professional', includeSummary: true, onlyMatchedSkills: true }),
      templateName: record.templateName || '',
      savedId: record.id,
    });
    setStep(4);
    navigate('create');
  };

  const removeResume = (record) => {
    if (!window.confirm(`Delete the saved version for ${record.title || 'this role'}?`)) return;
    setHistory((current) => current.filter((item) => item.id !== record.id));
    if (backendStatus === 'connected') {
      api.deleteResume(record.id).catch((error) => {
        console.warn('Could not delete remote resume.', error);
        setBackendStatus('offline');
      });
    }
    notify('Saved version deleted.');
  };

  const exportCurrent = async () => {
    if (!draft.tailored) {
      notify('Build the preview before downloading.', 'error');
      return;
    }
    const record = saveCurrentResume(null, true);
    if (!record) return;
    try {
      if (backendStatus === 'connected') {
        await api.saveResume(record);
        const blob = await api.downloadDocx(record.id);
        downloadBlob(blob, `${safeFilename(record.profileSnapshot?.personal?.name)}_${safeFilename(record.title)}.docx`);
      } else {
        await downloadDocx(record.profileSnapshot, record, record.tailored);
      }
      notify('DOCX resume downloaded.');
    } catch (error) {
      console.error(error);
      if (backendStatus === 'connected') {
        setBackendStatus('offline');
        try {
          await downloadDocx(record.profileSnapshot, record, record.tailored);
          notify('Backend export unavailable; downloaded a local DOCX instead.');
          return;
        } catch {
          /* report below */
        }
      }
      notify('Could not create the DOCX file. Please try again.', 'error');
    }
  };

  const exportCurrentPdf = async () => {
    if (!draft.tailored) {
      notify('Build the preview before downloading.', 'error');
      return;
    }
    const record = saveCurrentResume(null, true);
    if (!record) return;
    if (backendStatus !== 'connected') {
      window.print();
      return;
    }
    try {
      await api.saveResume(record);
      const blob = await api.downloadPdf(record.id);
      downloadBlob(blob, `${safeFilename(record.profileSnapshot?.personal?.name)}_${safeFilename(record.title)}.pdf`);
      notify('PDF resume downloaded.');
    } catch (error) {
      console.error(error);
      notify('Could not export PDF. Using browser print view instead.', 'error');
      window.print();
    }
  };

  const exportSaved = async (record) => {
    try {
      if (backendStatus === 'connected') {
        const blob = await api.downloadDocx(record.id);
        downloadBlob(blob, `${safeFilename(record.profileSnapshot?.personal?.name)}_${safeFilename(record.title)}.docx`);
      } else {
        await downloadDocx(record.profileSnapshot, record, record.tailored);
      }
      notify('DOCX resume downloaded.');
    } catch (error) {
      console.error(error);
      if (backendStatus === 'connected') {
        setBackendStatus('offline');
        try {
          await downloadDocx(record.profileSnapshot, record, record.tailored);
          notify('Backend export unavailable; downloaded a local DOCX instead.');
          return;
        } catch {
          /* report below */
        }
      }
      notify('Could not export that resume. Try opening it first.', 'error');
    }
  };

  const printCurrent = () => {
    if (!draft.tailored) {
      notify('Build the preview before printing.', 'error');
      return;
    }
    document.title = `${safeFilename(profile.personal?.name)}_${safeFilename(draft.title || 'resume')}`;
    window.print();
    setTimeout(() => {
      document.title = 'AlignCV — Tailored resumes, true to you';
    }, 1200);
  };

  const applyExtractedProfile = (parsedOrDetected) => {
    const draftProfile = parsedOrDetected?.personal ? parsedOrDetected : null;
    setProfile((current) => {
      if (!draftProfile) {
        return {
          ...current,
          personal: {
            ...current.personal,
            ...(parsedOrDetected?.name ? { name: parsedOrDetected.name } : {}),
            ...(parsedOrDetected?.role ? { role: parsedOrDetected.role } : {}),
            ...(parsedOrDetected?.email ? { email: parsedOrDetected.email } : {}),
            ...(parsedOrDetected?.phone ? { phone: parsedOrDetected.phone } : {}),
            ...(parsedOrDetected?.location ? { location: parsedOrDetected.location } : {}),
            ...(parsedOrDetected?.linkedin ? { linkedin: parsedOrDetected.linkedin } : {}),
            ...(parsedOrDetected?.github ? { github: parsedOrDetected.github } : {}),
            ...(parsedOrDetected?.portfolio ? { portfolio: parsedOrDetected.portfolio } : {}),
            ...(parsedOrDetected?.totalExperience ? { totalExperience: parsedOrDetected.totalExperience } : {}),
            ...(parsedOrDetected?.currentCompany ? { currentCompany: parsedOrDetected.currentCompany } : {}),
          },
        };
      }
      const nextExp = (draftProfile.experience || []).filter((item) => item.role || item.company || item.bullets?.length);
      const nextEdu = (draftProfile.education || []).filter((item) => item.degree || item.school);
      const nextProj = (draftProfile.projects || []).filter((item) => item.name || item.description);
      return {
        ...current,
        personal: {
          ...current.personal,
          name: draftProfile.personal?.name || current.personal?.name || currentUser?.name || '',
          role: draftProfile.personal?.role || current.personal?.role || '',
          email: draftProfile.personal?.email || current.personal?.email || currentUser?.email || '',
          phone: draftProfile.personal?.phone || current.personal?.phone || '',
          location: draftProfile.personal?.location || current.personal?.location || '',
          linkedin: draftProfile.personal?.linkedin || current.personal?.linkedin || '',
          github: draftProfile.personal?.github || current.personal?.github || '',
          portfolio: draftProfile.personal?.portfolio || current.personal?.portfolio || '',
          totalExperience: draftProfile.personal?.totalExperience || current.personal?.totalExperience || '',
          relevantExperience: draftProfile.personal?.relevantExperience || current.personal?.relevantExperience || '',
          currentCompany: draftProfile.personal?.currentCompany || current.personal?.currentCompany || '',
          preferredLocations: draftProfile.personal?.preferredLocations || current.personal?.preferredLocations || draftProfile.personal?.location || '',
          preferredRoles: draftProfile.personal?.preferredRoles || current.personal?.preferredRoles || draftProfile.personal?.role || '',
        },
        summary: draftProfile.summary || current.summary || '',
        experience: nextExp.length ? nextExp : current.experience,
        education: nextEdu.length ? nextEdu : current.education,
        skills: draftProfile.skills?.length ? draftProfile.skills : current.skills,
        projects: nextProj.length ? nextProj : current.projects,
        certifications: draftProfile.certifications?.length ? draftProfile.certifications : current.certifications,
      };
    });
    setProfileIsDemo(false);
  };

  const handleProfileResumeUpload = async (file) => {
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      notify('Choose a file smaller than 12 MB.', 'error');
      return;
    }
    setResumeLoading(true);
    try {
      let parsed = null;
      if (backendStatus === 'connected') {
        try {
          parsed = await api.parseFile(file);
        } catch (error) {
          if (error?.status) {
            notify(error.message || 'Could not parse resume file.', 'error');
            return;
          }
          console.warn('Backend parser unavailable; using browser parser.', error);
          setBackendStatus('offline');
        }
      }
      const text = parsed ? parsed.text : await extractFileText(file);
      if (!text || !text.trim()) {
        notify(
          parsed?.scannedWarning || 'No selectable text found in that file. Try DOCX or a text-based PDF.',
          'error',
        );
        return;
      }
      const extracted = parsed?.profileDraft || detectResumeDetails(text);
      applyExtractedProfile(extracted);
      const expCount = (extracted?.experience || []).filter((e) => e.role || e.company).length;
      const skillCount = (extracted?.skills || []).length;
      const projCount = (extracted?.projects || []).filter((p) => p.name || p.description).length;
      notify(`Profile auto-filled (${skillCount} skills, ${expCount} roles, ${projCount} projects)! Review & edit any field below.`);
    } catch (error) {
      console.error(error);
      notify(error?.message || 'Could not read that resume file. Try DOCX, PDF, or TXT.', 'error');
    } finally {
      setResumeLoading(false);
    }
  };

  const handleResumeFile = async (file) => {
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      notify('Choose a file smaller than 12 MB.', 'error');
      return;
    }
    setResumeLoading(true);
    setDraft((current) => ({ ...current, templateName: file.name, resumeText: '', detected: null, profileDraft: null }));
    try {
      let parsed = null;
      if (backendStatus === 'connected') {
        try {
          parsed = await api.parseFile(file);
        } catch (error) {
          console.warn('Backend parser unavailable; using browser parser.', error);
          setBackendStatus('offline');
        }
      }
      const text = parsed ? parsed.text : await extractFileText(file);
      const detected = parsed?.detected || detectResumeDetails(text);
      const profileDraft = parsed?.profileDraft || null;
      setDraft((current) => ({ ...current, templateName: file.name, resumeText: text, detected, profileDraft }));
      const profileBlank = !cleanText(profile.summary) && !(profile.skills || []).length;
      if (text && profileBlank && (profileDraft || detected)) {
        applyExtractedProfile(profileDraft || detected);
        notify('Resume parsed and your empty profile was auto-filled!');
      } else {
        notify(
          text ? 'Resume text extracted. Click "Auto-fill full profile" to copy all details.' : 'The file is attached, but no text could be extracted.',
          text ? 'success' : 'error',
        );
      }
    } catch (error) {
      console.error(error);
      setDraft((current) => ({ ...current, templateName: file.name, resumeText: '', detected: null, profileDraft: null }));
      notify('Could not read that file. Try a DOCX or text-based PDF.', 'error');
    } finally {
      setResumeLoading(false);
    }
  };

  const handleJdFile = async (file) => {
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      notify('Choose a file smaller than 12 MB.', 'error');
      return;
    }
    setJdLoading(true);
    try {
      let parsed = null;
      if (backendStatus === 'connected') {
        try {
          parsed = await api.parseFile(file);
        } catch (error) {
          console.warn('Backend parser unavailable; using browser parser.', error);
          setBackendStatus('offline');
        }
      }
      const text = parsed ? parsed.text : await extractFileText(file);
      setDraft((current) => ({ ...current, jdText: text, jdUploadName: file.name, analysis: null, tailored: null }));
      notify(text ? 'Job description loaded from file.' : 'No selectable text was found in that file.', text ? 'success' : 'error');
    } catch (error) {
      console.error(error);
      notify('Could not read that job description. Try TXT, DOCX, or a text-based PDF.', 'error');
    } finally {
      setJdLoading(false);
    }
  };

  const openJobLink = (value) => {
    try {
      const url = normalizeHttpUrl(value);
      window.open(url, '_blank', 'noopener,noreferrer');
      setDraft((current) => ({ ...current, jdUrl: url }));
      notify(`${getPortalLabel(url)} opened. Copy the description, then paste it here.`);
    } catch {
      notify('Enter a valid job-page URL beginning with http or https.', 'error');
    }
  };

  const openPortalForApplication = () => {
    try {
      const url = normalizeHttpUrl(draft.jdUrl);
      window.open(url, '_blank', 'noopener,noreferrer');
      saveCurrentResume('Portal opened', true, url);
      notify('Job page opened. Submit there, then return here to update your tracker.');
    } catch {
      notify('Add a valid job-page link in Step 2 first.', 'error');
    }
  };

  const markAsApplied = () => {
    if (!draft.jdUrl) {
      notify('Add a job link before updating application status.', 'error');
      return;
    }
    saveCurrentResume('Applied', true);
    notify('Tracker marked as applied. AlignCV did not submit the application.');
  };

  const importDetected = (values) => {
    applyExtractedProfile(values);
    notify('Resume details copied into your Master Profile form. Review them for accuracy.');
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-[12px] font-semibold text-slate-500">
        Checking your AlignCV account…
      </div>
    );
  }

  if (!currentUser) {
    return <AuthPage onAuthSuccess={handleAuthSuccess} />;
  }

  if (portalMode === 'admin' && isAdminRole(currentUser.role)) {
    return (
      <>
        <AdminPortal
          currentUser={currentUser}
          onExitAdmin={() => setPortalMode('workspace')}
          onLogout={handleLogout}
          notify={notify}
        />
        <Toast toast={toast} />
      </>
    );
  }

  const pageTitle =
    page === 'overview'
      ? 'Overview'
      : page === 'discovery'
        ? 'AI Job Discovery'
        : page === 'career-links'
          ? 'Career Page Links'
          : page === 'agent'
            ? 'AI Agent'
          : page === 'outreach'
            ? 'Outreach Hub'
            : page === 'resumes'
              ? 'My resumes'
              : page === 'ats-checker'
                ? 'ATS Resume Check'
              : page === 'profile'
                ? 'Master profile'
                : 'Create resume';
  const stepNames = ['Resume & profile', 'Job description', 'Match analysis', 'Review & export'];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <Sidebar
        page={page}
        historyCount={history.length}
        pendingOutreachCount={pendingOutreachCount}
        backendStatus={backendStatus}
        profile={profile}
        currentUser={currentUser}
        mobileOpen={mobileOpen}
        onNavigate={navigate}
        onOpenAdmin={() => setPortalMode('admin')}
        onStartNew={() => startNew()}
        onLogout={handleLogout}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="min-h-screen min-w-0 lg:pl-[248px]">
        <Topbar
          pageTitle={pageTitle}
          page={page}
          step={step}
          stepNames={stepNames}
          backendStatus={backendStatus}
          profile={profile}
          onOpenMobile={() => setMobileOpen(true)}
          onHelp={() => notify('Help: add your profile, paste a job description, review the comparison, then export.')}
        />

        <main className="mx-auto min-h-[calc(100vh-65px)] max-w-[1600px] px-4 py-7 sm:px-7 sm:py-8 xl:px-10" key={page}>
          {page === 'overview' && (
            <OverviewPage
              profile={profile}
              history={history}
              profileIsDemo={profileIsDemo}
              dashboardMeta={dashboardMeta}
              onCreate={() => startNew()}
              onTrySample={() => startNew(true)}
              onNavigate={(nextPage) => {
                if (nextPage === 'overview') refreshDashboardMeta();
                navigate(nextPage);
              }}
              onOpenResume={openSavedResume}
            />
          )}

          {page === 'discovery' && (
            <DiscoveryPage
              profile={profile}
              backendStatus={backendStatus}
              onNavigateOutreach={() => navigate('outreach')}
              onOpenResumeById={async (resumeId) => {
                let target = history.find((item) => item.id === resumeId);
                if (!target && backendStatus === 'connected') {
                  try {
                    const latest = await api.listResumes();
                    setHistory(latest);
                    target = latest.find((item) => item.id === resumeId);
                  } catch {
                    /* ignore */
                  }
                }
                if (target) openSavedResume(target);
              }}
              onJobsChanged={refreshDashboardMeta}
              notify={notify}
            />
          )}

          {page === 'career-links' && (
            <CareerLinksPage
              profile={profile}
              backendStatus={backendStatus}
              onOpenResumeById={async (resumeId) => {
                let target = history.find((item) => item.id === resumeId);
                if (!target && backendStatus === 'connected') {
                  try {
                    const latest = await api.listResumes();
                    setHistory(latest);
                    target = latest.find((item) => item.id === resumeId);
                  } catch {
                    /* ignore */
                  }
                }
                if (target) openSavedResume(target);
              }}
              onJobsChanged={refreshDashboardMeta}
              notify={notify}
            />
          )}

          {page === 'agent' && (
            <AgentPage
              profile={profile}
              backendStatus={backendStatus}
              onOpenResume={openSavedResume}
              onNavigateOutreach={() => navigate('outreach')}
              onRunsSynced={async () => {
                try {
                  const h = await api.listResumes();
                  setHistory(h);
                  await refreshDashboardMeta();
                } catch {
                  /* ignore */
                }
              }}
              notify={notify}
            />
          )}

          {page === 'outreach' && (
            <OutreachPage
              backendStatus={backendStatus}
              onOpenResumeById={async (resumeId) => {
                let target = history.find((item) => item.id === resumeId);
                if (!target && backendStatus === 'connected') {
                  try {
                    const latest = await api.listResumes();
                    setHistory(latest);
                    target = latest.find((item) => item.id === resumeId);
                  } catch {
                    /* ignore */
                  }
                }
                if (target) {
                  openSavedResume(target);
                } else {
                  notify('Saved resume not found for this outreach entry.', 'error');
                }
              }}
              onQueueChanged={(count) => {
                setPendingOutreachCount(count);
                refreshDashboardMeta();
              }}
              onNavigateAgent={() => navigate('agent')}
              notify={notify}
            />
          )}

          {page === 'profile' && (
            <ProfilePage
              profile={profile}
              updateProfile={updateProfile}
              profileIsDemo={profileIsDemo}
              backendStatus={backendStatus}
              currentUser={currentUser}
              onUserUpdated={(user) => setCurrentUser(user)}
              onProfileSwitched={(nextProfile) => {
                setProfile(nextProfile);
                setProfileIsDemo(false);
              }}
              onAccountDeleted={() => {
                setAuthToken('');
                setCurrentUser(null);
                setHistory([]);
                setDraft(newDraft());
                setPage('overview');
              }}
              onResetDemo={resetDemo}
              fromWizard={profileReturn}
              onReturnToBuilder={() => {
                setProfileReturn(false);
                navigate('create');
              }}
              onSaveAndCreateResume={async () => {
                if (backendStatus === 'connected') {
                  try {
                    await api.saveProfile(profile, profileIsDemo);
                  } catch {
                    /* ignore */
                  }
                }
                startNew();
                setStep(2);
              }}
              onUploadResume={handleProfileResumeUpload}
              uploadLoading={resumeLoading}
            />
          )}

          {page === 'resumes' && (
            <HistoryPage
              history={history}
              backendStatus={backendStatus}
              onOpen={openSavedResume}
              onDownload={exportSaved}
              onDelete={removeResume}
              onCreate={() => startNew()}
              notify={notify}
            />
          )}

          {page === 'ats-checker' && (
            <AtsCheckerPage
              profile={profile}
              history={history}
              backendStatus={backendStatus}
              onStartTailoring={({ title: nextTitle, jdText: nextJd }) => {
                setDraft({
                  ...newDraft(),
                  title: nextTitle || '',
                  jdText: nextJd || '',
                });
                setStep(2);
                navigate('create');
              }}
              notify={notify}
            />
          )}

          {page === 'create' && (
            <div className="mx-auto max-w-[1440px]">
              <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <div>
                  <p className="muted-kicker">Build with your real experience</p>
                  <h1 className="mt-2 text-[25px] font-bold tracking-[-.04em] text-slate-900">Create a tailored resume</h1>
                  <p className="mt-1 text-[11px] text-slate-500">Your content stays yours. Review every change before downloading.</p>
                </div>
                <button
                  onClick={() => navigate('overview')}
                  className="inline-flex items-center gap-1.5 self-start text-[10px] font-semibold text-slate-400 hover:text-slate-700 sm:self-auto"
                >
                  <X size={14} /> Exit builder
                </button>
              </div>
              <WizardStepper
                step={step}
                setStep={(value) => {
                  if (value <= step) setStep(value);
                }}
              />
              {step === 1 && (
                <ResumeStep
                  profile={profile}
                  profileIsDemo={profileIsDemo}
                  draft={draft}
                  setDraft={setDraft}
                  onFile={handleResumeFile}
                  onImportDetected={importDetected}
                  fileLoading={resumeLoading}
                  backendStatus={backendStatus}
                  onNext={() => setStep(2)}
                  onGoProfile={() => {
                    setProfileReturn(true);
                    navigate('profile');
                  }}
                  onResetDemo={resetDemo}
                />
              )}
              {step === 2 && (
                <JobStep
                  draft={draft}
                  setDraft={setDraft}
                  onAnalyze={runAnalysis}
                  onRunAgent={runWizardAgent}
                  onFile={handleJdFile}
                  onOpenJobLink={openJobLink}
                  fileLoading={jdLoading}
                  analyzing={analysisLoading}
                  agentRunning={buildLoading}
                  backendStatus={backendStatus}
                />
              )}
              {step === 3 && (
                <AnalysisStep
                  analysis={draft.analysis || analyzeJobDescription(draft.jdText, profile)}
                  draft={draft}
                  onBack={() => setStep(2)}
                  onBuild={buildPreview}
                  building={buildLoading}
                />
              )}
              {step === 4 && (
                <ReviewStep
                  draft={draft}
                  setDraft={setDraft}
                  profile={profile}
                  backendStatus={backendStatus}
                  notify={notify}
                  onBack={() => setStep(3)}
                  onSave={Object.assign(() => saveCurrentResume(), { saved: !!draft.savedId })}
                  onDownload={exportCurrent}
                  onDownloadPdf={exportCurrentPdf}
                  onPrint={printCurrent}
                  onOpenPortal={openPortalForApplication}
                  onMarkApplied={markAsApplied}
                />
              )}
              {step === 1 && (
                <div className="mt-5 text-center text-[9px] text-slate-400">
                  By continuing, you confirm you have permission to use the resume and job description.
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      <Toast toast={toast} />
    </div>
  );
}
