(() => {
  if (window.__aligncvInjected) return;
  window.__aligncvInjected = true;

  const HOST_ID = 'aligncv-extension-root';

  const sendBg = (payload) =>
    new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(payload, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (!response?.ok) {
          reject(new Error(response?.error || 'Request failed'));
          return;
        }
        resolve(response.data);
      });
    });

  const triggerDownload = (dataUrl, filename) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename || 'tailored_resume.docx';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const state = {
    open: false,
    dismissed: false,
    loading: false,
    autoTailor: true,
    autoTailoring: false,
    lastAutoKey: '',
    statusText: '',
    statusType: 'info',
    backendOk: null,
    authenticated: false,
    authMode: 'login',
    authName: '',
    authEmail: '',
    authPassword: '',
    user: null,
    profileReady: false,
    profileIsDemo: false,
    job: {
      platform: '',
      url: '',
      title: '',
      company: '',
      jdText: '',
      recipientEmail: '',
      companyEmails: [],
      recipientPhone: '',
      companyPhones: [],
      companyWebsite: '',
      recruiterName: '',
      companyInfo: '',
      isJobDetected: false,
    },
    profileSkills: [],
    analysis: null,
    tailored: null,
    savedRecord: null,
    emailDraft: null,
    outreachItem: null,
    duplicatePrevented: false,
    agentTrace: [],
    atsReview: null,
    providerUsed: '',
    autoSent: false,
    smtpConfigured: false,
    showSmtpForm: false,
    smtpUser: '',
    smtpPass: '',
    lastUrl: window.location.href,
    matchedCardsCount: 0,
    batchRunning: false,
    batchCancelled: false,
    batchProgress: '',
  };

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;z-index:2147483646;bottom:20px;right:20px;font-family:Inter,system-ui,-apple-system,sans-serif;';
  document.documentElement.appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });

  const escapeHtml = (value) =>
    String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const labelOf = (item) => (typeof item === 'string' ? item : item?.label || '');

  const isProfileComplete = (profile) =>
    Boolean(profile && (profile.summary?.trim() || (profile.skills || []).length || (profile.experience || []).some((e) => e.role || e.company)));

  const jobKeyOf = (job) => `${job.url}::${job.title}::${(job.jdText || '').length}`;

  const refreshJobFromPage = () => {
    const extracted = window.__aligncvExtractJob ? window.__aligncvExtractJob() : null;
    if (!extracted) return;
    const changed = extracted.url !== state.job.url || extracted.title !== state.job.title;
    state.job = extracted;
    if (changed) {
      state.analysis = null;
      state.tailored = null;
      state.savedRecord = null;
      state.emailDraft = null;
      state.agentTrace = [];
      state.atsReview = null;
      state.providerUsed = '';
      state.autoSent = false;
      state.statusText = '';
    }
  };

  const checkBackend = async () => {
    try {
      const [settings, res] = await Promise.all([
        sendBg({ type: 'ALIGNCV_GET_SETTINGS' }),
        sendBg({ type: 'ALIGNCV_HEALTH' }),
      ]);
      state.autoTailor = settings.autoTailor !== false;
      state.backendOk = true;
      state.authenticated = Boolean(res.authenticated);
      state.user = res.user || null;
      state.profileReady = Boolean(res.profileState?.initialized && isProfileComplete(res.profileState?.profile));
      state.profileIsDemo = Boolean(res.profileState?.profileIsDemo);
      state.profileSkills = Array.isArray(res.profileState?.profile?.skills) ? res.profileState.profile.skills : [];
      if (state.authenticated && state.profileSkills.length && window.__aligncvBadgeSearchCards) {
        state.matchedCardsCount = window.__aligncvBadgeSearchCards(state.profileSkills);
      }
    } catch {
      state.backendOk = false;
      state.authenticated = false;
      state.user = null;
      state.profileReady = false;
    }
  };

  const maybeAutoTailor = async () => {
    if (!state.autoTailor || !state.job.isJobDetected || state.autoTailoring || state.loading) return;
    const currentKey = jobKeyOf(state.job);
    if (currentKey === state.lastAutoKey) return;

    await checkBackend();
    if (!state.backendOk || !state.authenticated || !state.profileReady) {
      render();
      return;
    }

    state.lastAutoKey = currentKey;
    state.autoTailoring = true;
    render();
    try {
      const res = await sendBg({
        type: 'ALIGNCV_RUN_AGENT',
        jdText: state.job.jdText,
        title: state.job.title,
        company: state.job.company,
        jobUrl: state.job.url,
        platform: state.job.platform,
        recipientEmail: state.job.recipientEmail,
        recipientPhone: state.job.recipientPhone,
        recruiterName: state.job.recruiterName,
        recruiterDesignation: state.job.recruiterDesignation || '',
        location: state.job.location || '',
        applicationMethod: state.job.applicationMethod || '',
        companyInfo: state.job.companyInfo,
        companyWebsite: state.job.companyWebsite,
        savedId: state.savedRecord?.id,
        requireMatch: true,
      });
      state.analysis = res.analysis;
      state.agentTrace = res.trace || [];
      state.providerUsed = res.providerUsed || '';
      state.atsReview = res.atsReview || null;
      state.autoSent = Boolean(res.autoSent);
      state.duplicatePrevented = Boolean(res.duplicatePrevented);
      state.outreachItem = res.outreachItem || null;
      if (res.skippedNoMatch) {
        state.tailored = null;
        state.savedRecord = null;
        state.emailDraft = null;
        state.statusText = 'AI Agent: 0 matching skills found in your profile. Update your skills or click "Run AI Agent" to force build.';
        state.statusType = 'info';
      } else {
        state.tailored = res.tailored;
        state.savedRecord = res.record;
        state.emailDraft = res.emailDraft || null;
        state.smtpConfigured = Boolean(res.smtpConfigured);
        const matchedCount = (res.analysis?.matched || []).length;
        state.statusText = res.duplicatePrevented
          ? `Already contacted ${res.emailDraft?.to} earlier — duplicate email skipped!`
          : res.autoSent
            ? `Auto-Pilot sent A4 resume & email to ${res.emailDraft?.to} (${res.providerUsed})!`
            : `AI Agent (${res.providerUsed}) queued outreach + ATS ${res.atsReview?.atsScore ?? 0}/100 (${matchedCount} skills)!`;
        state.statusType = 'ok';
      }
    } catch (error) {
      state.statusText = error.message;
      state.statusType = 'err';
    } finally {
      state.autoTailoring = false;
      render();
    }
  };

  const render = () => {
    if (state.dismissed && !state.open) {
      shadow.innerHTML = '';
      return;
    }

    const styles = `
      <style>
        * { box-sizing: border-box; font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
        .pill {
          display: inline-flex; align-items: center; gap: 8px;
          background: #202923; color: #F5F5F1; border: 1px solid rgba(255,255,255,0.16);
          border-radius: 999px; padding: 10px 16px; font-size: 13px; font-weight: 600;
          cursor: pointer; box-shadow: 0 10px 28px rgba(16, 24, 19, 0.28);
          transition: transform 0.15s ease, background 0.15s ease;
        }
        .pill:hover { background: #304A39; transform: translateY(-1px); }
        .dot { width: 8px; height: 8px; border-radius: 999px; background: #4E8767; display: inline-block; }
        .dot.busy { background: #F59E0B; }
        .pill-close {
          margin-left: 4px; background: transparent; border: none; color: #BACDBD;
          cursor: pointer; font-size: 14px; line-height: 1; padding: 0 2px;
        }
        .drawer {
          width: 410px; max-width: calc(100vw - 28px); max-height: calc(100vh - 40px);
          background: #F5F5F1; color: #202923; border: 1px solid #D5E2D7;
          border-radius: 18px; box-shadow: 0 20px 50px rgba(20, 30, 24, 0.28);
          display: flex; flex-direction: column; overflow: hidden;
        }
        .header {
          background: #202923; color: #F5F5F1; padding: 14px 16px;
          display: flex; align-items: center; justify-content: space-between; gap: 8px;
        }
        .brand { font-size: 14px; font-weight: 700; display: flex; align-items: center; gap: 8px; }
        .badge {
          font-size: 11px; padding: 2px 8px; border-radius: 999px; font-weight: 600;
          background: rgba(255,255,255,0.12); color: #DFEDE2;
        }
        .badge.ok { background: #37684D; color: #EFF6F1; }
        .badge.err { background: #7F1D1D; color: #FEE2E2; }
        .icon-btn {
          background: rgba(255,255,255,0.12); color: #F5F5F1; border: none;
          border-radius: 8px; padding: 5px 9px; font-size: 12px; cursor: pointer;
        }
        .icon-btn:hover { background: rgba(255,255,255,0.22); }
        .body { padding: 14px 16px; overflow-y: auto; display: flex; flex-direction: column; gap: 11px; }
        .label { font-size: 11px; font-weight: 700; color: #3F5D49; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 4px; display: block; }
        .input, .textarea {
          width: 100%; border: 1px solid #D5E2D7; border-radius: 10px;
          background: #FFFFFF; color: #202923; padding: 8px 10px; font-size: 12.5px; outline: none;
        }
        .input:focus, .textarea:focus { border-color: #52705C; }
        .textarea { min-height: 88px; resize: vertical; line-height: 1.45; }
        .row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .actions { display: flex; flex-wrap: wrap; gap: 8px; }
        .btn {
          border: none; border-radius: 10px; padding: 9px 13px; font-size: 12.5px; font-weight: 600;
          cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
        }
        .btn:disabled { opacity: 0.55; cursor: not-allowed; }
        .btn-primary { background: #3F5D49; color: #FFFFFF; flex: 1; }
        .btn-primary:hover:not(:disabled) { background: #304A39; }
        .btn-secondary { background: #E4ECE5; color: #202923; }
        .btn-secondary:hover:not(:disabled) { background: #D5E2D7; }
        .card {
          background: #FFFFFF; border: 1px solid #D5E2D7; border-radius: 12px; padding: 11px;
          display: flex; flex-direction: column; gap: 8px;
        }
        .tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; background: #E4ECE5; padding: 3px; border-radius: 10px; }
        .tab { border: none; background: transparent; color: #3F5D49; font-size: 12px; font-weight: 600; padding: 7px; border-radius: 8px; cursor: pointer; }
        .tab.active { background: #FFFFFF; color: #202923; }
        .score-row { display: flex; align-items: center; justify-content: space-between; font-size: 13px; font-weight: 700; }
        .score-pill { background: #EFF6F1; color: #37684D; padding: 3px 9px; border-radius: 999px; font-size: 12px; }
        .chips { display: flex; flex-wrap: wrap; gap: 5px; }
        .chip { font-size: 11px; padding: 3px 8px; border-radius: 999px; font-weight: 600; }
        .chip.hit { background: #DFEDE2; color: #263A2D; }
        .chip.miss { background: #FEF3C7; color: #92400E; }
        .status { font-size: 12px; padding: 8px 10px; border-radius: 10px; line-height: 1.4; }
        .status.info { background: #E4ECE5; color: #202923; }
        .status.err { background: #FEE2E2; color: #991B1B; }
        .status.ok { background: #DFEDE2; color: #1C2B22; }
        .muted { font-size: 11.5px; color: #52705C; line-height: 1.4; }
        .toggle-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11.5px; color: #202923; }
      </style>
    `;

    if (!state.open) {
      const isKnownPortal = state.job.platform && state.job.platform !== 'Career page';
      if (!state.job.isJobDetected && !isKnownPortal) {
        shadow.innerHTML = '';
        return;
      }
      const pillLabel = !state.job.isJobDetected
        ? state.matchedCardsCount > 0
          ? `AlignCV · ${state.matchedCardsCount} Matched Jobs — Open one`
          : `AlignCV · Open job on ${state.job.platform || 'portal'}`
        : state.autoTailoring
          ? `AlignCV AI Agent · Running…`
          : !state.authenticated
            ? `AlignCV · Click to Sync / Sign In`
            : state.autoSent
              ? `AlignCV · Auto-Applied ✓`
              : state.savedRecord
                ? `AlignCV · ${state.analysis?.score ?? 0}% Match · ATS ${state.atsReview?.atsScore ?? ''}`
                : state.analysis && !(state.analysis.matched || []).length
                  ? `AlignCV · 0 Skills Matched`
                  : `AlignCV · AI Agent for ${state.job.platform || 'Job'}`;
      shadow.innerHTML = `
        ${styles}
        <div class="pill" id="open-btn" title="Open AlignCV ATS Resume Tailor">
          <span class="dot ${state.autoTailoring ? 'busy' : ''}"></span>
          <span>${escapeHtml(pillLabel)}</span>
          <button class="pill-close" id="dismiss-btn" title="Hide on this page">✕</button>
        </div>
      `;
      shadow.getElementById('open-btn')?.addEventListener('click', async (e) => {
        if (e.target?.id === 'dismiss-btn') return;
        state.open = true;
        refreshJobFromPage();
        render();
        await checkBackend();
        render();
        if (state.authenticated && state.profileReady && state.autoTailor && !state.savedRecord) {
          await maybeAutoTailor();
        }
      });
      shadow.getElementById('dismiss-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        state.dismissed = true;
        render();
      });
      return;
    }

    const connBadge = state.backendOk === null
      ? '<span class="badge">Checking API…</span>'
      : state.backendOk
        ? '<span class="badge ok">API Connected</span>'
        : '<span class="badge err">API Offline</span>';

    const matched = state.analysis?.matched || [];
    const missing = state.analysis?.missing || [];
    const atsChecks = state.tailored?.atsChecks;

    const authCard = !state.authenticated ? `
      <div class="card">
        <div class="tabs">
          <button class="tab ${state.authMode === 'login' ? 'active' : ''}" id="tab-login">Log in</button>
          <button class="tab ${state.authMode === 'register' ? 'active' : ''}" id="tab-register">Create account</button>
        </div>
        ${state.authMode === 'register' ? `<div><label class="label">Full Name</label><input class="input" id="auth-name" value="${escapeHtml(state.authName)}" placeholder="Your full name"/></div>` : ''}
        <div><label class="label">Email</label><input class="input" id="auth-email" type="email" value="${escapeHtml(state.authEmail)}" placeholder="you@example.com"/></div>
        <div><label class="label">Password</label><input class="input" id="auth-pass" type="password" value="${escapeHtml(state.authPassword)}" placeholder="At least 6 characters"/></div>
        <button class="btn btn-primary" id="auth-submit-btn" ${state.loading ? 'disabled' : ''}>
          ${state.loading ? 'Please wait…' : state.authMode === 'register' ? 'Create Account' : 'Log in'}
        </button>
      </div>
    ` : `
      <div class="card" style="padding:9px 11px;gap:6px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div class="muted" style="color:#202923;">Signed in as <strong>${escapeHtml(state.user?.name || state.user?.email)}</strong></div>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-secondary" id="open-profile-app" style="padding:5px 9px;font-size:11px;">Profile</button>
            <button class="btn btn-secondary" id="logout-btn" style="padding:5px 9px;font-size:11px;">Log out</button>
          </div>
        </div>
        <label class="toggle-row">
          <span>Auto-create ATS resume when opening a job</span>
          <input type="checkbox" id="auto-tailor-toggle" ${state.autoTailor ? 'checked' : ''} />
        </label>
      </div>
    `;

    shadow.innerHTML = `
      ${styles}
      <div class="drawer">
        <div class="header">
          <div class="brand">
            <span>AlignCV</span>
            <span class="badge">${escapeHtml(state.job.platform || 'Job')}</span>
            ${connBadge}
          </div>
          <div style="display:flex;gap:6px;">
            <button class="icon-btn" id="refresh-btn" title="Re-read job description from page">↻ Read</button>
            <button class="icon-btn" id="close-btn" title="Minimize">✕</button>
          </div>
        </div>
        <div class="body">
          ${state.backendOk === false ? `<div class="status err">AlignCV backend is offline at <code>http://127.0.0.1:8000</code>.</div>` : ''}
          ${authCard}
          ${state.authenticated && !state.profileReady ? `<div class="status err">Your profile is empty. Upload your resume or fill your profile form first so AlignCV can auto-build ATS resumes on job pages. <div style="margin-top:6px;"><button id="fill-profile-btn" class="btn btn-secondary" style="padding:6px 10px;">Upload Resume / Fill Profile →</button></div></div>` : ''}
          ${state.statusText ? `<div class="status ${state.statusType}">${escapeHtml(state.statusText)}</div>` : ''}

          ${state.authenticated ? `
            ${!state.job.isJobDetected && state.matchedCardsCount > 0 ? `<div class="status info"><strong>${state.matchedCardsCount} matching job cards</strong> highlighted on this search page. Click/open any highlighted job to extract its full JD, recruiter contact, and tailored resume.</div>` : ''}
            <div class="row">
              <div>
                <label class="label">Job Title</label>
                <input class="input" id="jd-title" value="${escapeHtml(state.job.title)}" placeholder="e.g. Frontend Engineer" />
              </div>
              <div>
                <label class="label">Company</label>
                <input class="input" id="jd-company" value="${escapeHtml(state.job.company)}" placeholder="Company name" />
              </div>
            </div>

            <div>
              <label class="label">Extracted Job Description (${state.job.jdText.length} chars)</label>
              <textarea class="textarea" id="jd-text" placeholder="Open a job description on LinkedIn, Naukri, or Indeed — or paste it here...">${escapeHtml(state.job.jdText)}</textarea>
            </div>

            <div class="actions">
              <button class="btn btn-secondary" id="analyze-btn" ${state.loading || state.autoTailoring || state.batchRunning ? 'disabled' : ''}>Analyze Match</button>
              <button class="btn btn-primary" id="tailor-btn" ${state.loading || state.autoTailoring || state.batchRunning ? 'disabled' : ''}>${state.loading || state.autoTailoring ? 'AI Agent Running…' : state.savedRecord ? 'Re-run AI Agent' : 'Run AI Agent (5 Steps)'}</button>
            </div>
            <div class="actions">
              ${state.batchRunning ? `
                <button class="btn btn-secondary" id="stop-batch-btn" style="flex:1;">Stop Batch (${escapeHtml(state.batchProgress || 'Running…')})</button>
              ` : `
                <button class="btn btn-secondary" id="batch-scan-btn" style="flex:1;" ${state.loading || state.autoTailoring ? 'disabled' : ''}>Batch Queue All Visible Jobs (w/ Contacts)</button>
              `}
            </div>
            ${state.batchProgress && !state.batchRunning ? `<div class="muted">${escapeHtml(state.batchProgress)}</div>` : ''}
          ` : ''}

          ${state.agentTrace?.length ? `
            <div class="card">
              <div class="score-row">
                <span class="label" style="margin:0;">AI Agent Reasoning Trace</span>
                <span class="score-pill">${escapeHtml(state.providerUsed || 'local-rules')}${state.atsReview ? ` · ATS ${state.atsReview.atsScore}/100` : ''}</span>
              </div>
              <div style="display:flex;flex-direction:column;gap:4px;">
                ${state.agentTrace.map((t, i) => `<div class="muted" style="color:#202923;"><strong>${i + 1}. ${escapeHtml(t.step)}:</strong> ${escapeHtml(t.detail)}</div>`).join('')}
              </div>
            </div>
          ` : ''}

          ${state.analysis ? `
            <div class="card">
              <div class="score-row">
                <span>JD & Skill Match</span>
                <span class="score-pill">${state.analysis.score ?? 0}% match</span>
              </div>
              ${matched.length ? `<div><span class="label">Matched Profile Skills</span><div class="chips">${matched.map((k) => `<span class="chip hit">${escapeHtml(labelOf(k))}</span>`).join('')}</div></div>` : ''}
              ${missing.length ? `<div><span class="label">Missing in Profile</span><div class="chips">${missing.map((k) => `<span class="chip miss">${escapeHtml(labelOf(k))}</span>`).join('')}</div></div>` : ''}
            </div>
          ` : ''}

          ${state.savedRecord ? `
            <div class="card">
              <div class="score-row">
                <span class="label" style="margin:0;">ATS-Friendly Resume Ready</span>
                <span class="score-pill">${atsChecks?.singleColumn !== false ? '✓ Single-Column ATS' : 'ATS Ready'}</span>
              </div>
              <div class="muted" style="color:#202923;">${escapeHtml(state.tailored?.summary || '')}</div>
              ${state.tailored?.skills?.length ? `<div><span class="label">Prioritized Top Skills</span><div class="chips">${state.tailored.skills.slice(0, 8).map((s) => `<span class="chip hit">${escapeHtml(s)}</span>`).join('')}</div></div>` : ''}
              <div class="actions">
                <button class="btn btn-primary" id="download-docx-btn">Download ATS .docx</button>
                <button class="btn btn-secondary" id="open-editor-btn">Edit / PDF</button>
              </div>
              <button class="btn btn-secondary" id="mark-applied-btn">
                ${state.savedRecord.applicationStatus === 'Applied' ? '✓ Marked as Applied' : 'Mark as Applied'}
              </button>
            </div>
          ` : ''}

          ${state.authenticated ? `
            <div class="card">
              <div class="score-row">
                <span class="label" style="margin:0;">Company Email & Outreach</span>
                <button class="btn btn-secondary" id="draft-email-btn" style="padding:4px 9px;font-size:11px;" ${state.loading ? 'disabled' : ''}>
                  ${state.emailDraft ? '↻ Refresh Email' : 'Create Email'}
                </button>
              </div>
              ${state.job.companyInfo ? `<div class="muted">${escapeHtml(state.job.companyInfo.slice(0, 180))}${state.job.companyInfo.length > 180 ? '…' : ''}</div>` : ''}
              ${state.duplicatePrevented ? `<div class="status info">Duplicate protection: you already sent an email to ${escapeHtml(state.emailDraft?.to || state.job.recipientEmail)} previously.</div>` : ''}
              <div class="row">
                <div>
                  <label class="label">Company / HR Email ${state.job.companyEmails?.length ? '(Detected)' : '(Optional)'}</label>
                  <input class="input" id="email-to-input" type="email" value="${escapeHtml(state.emailDraft?.to ?? state.job.recipientEmail ?? '')}" placeholder="hr@company.com" />
                </div>
                <div>
                  <label class="label">Phone / WhatsApp ${state.job.companyPhones?.length ? '(Detected)' : '(Optional)'}</label>
                  <input class="input" id="phone-to-input" value="${escapeHtml(state.emailDraft?.phone ?? state.job.recipientPhone ?? '')}" placeholder="+91 98765 43210" />
                </div>
              </div>
              ${state.job.companyEmails?.length > 1 ? `<div class="chips" style="margin-top:4px;">${state.job.companyEmails.map((em) => `<button type="button" class="chip hit pick-email-chip" data-email="${escapeHtml(em)}" style="border:none;cursor:pointer;">${escapeHtml(em)}</button>`).join('')}</div>` : ''}
              ${state.emailDraft ? `
                <div>
                  <label class="label">Email Subject</label>
                  <input class="input" id="email-subject-input" value="${escapeHtml(state.emailDraft.subject)}" />
                </div>
                <div>
                  <label class="label">Tailored Interview Email</label>
                  <textarea class="textarea" id="email-body-input" style="min-height:95px;">${escapeHtml(state.emailDraft.body)}</textarea>
                </div>
                ${state.emailDraft.whatsappMessage ? `
                  <div>
                    <label class="label">WhatsApp Message</label>
                    <textarea class="textarea" id="wa-body-input" style="min-height:58px;">${escapeHtml(state.emailDraft.whatsappMessage)}</textarea>
                  </div>
                ` : ''}
                ${state.emailDraft.smsMessage ? `
                  <div>
                    <label class="label">SMS Message</label>
                    <textarea class="textarea" id="sms-body-input" style="min-height:46px;">${escapeHtml(state.emailDraft.smsMessage)}</textarea>
                  </div>
                ` : ''}
                <div class="actions">
                  <button class="btn btn-primary" id="open-gmail-btn">Gmail</button>
                  <button class="btn btn-secondary" id="open-wa-btn">WhatsApp</button>
                  <button class="btn btn-secondary" id="open-sms-btn">SMS</button>
                  <button class="btn btn-secondary" id="copy-email-btn">Copy</button>
                </div>
                <div class="actions">
                  <button class="btn btn-secondary" id="send-smtp-btn" ${state.loading ? 'disabled' : ''}>
                    Send w/ .docx
                  </button>
                  <button class="btn btn-primary" id="open-outreach-hub-btn">
                    Outreach Hub (Send All)
                  </button>
                </div>
                ${state.showSmtpForm ? `
                  <div class="card" style="background:#F5F5F1;padding:9px;">
                    <div class="muted">Optional Gmail / SMTP App Password (sent only to your local backend, not stored):</div>
                    <input class="input" id="smtp-user-input" type="email" value="${escapeHtml(state.smtpUser)}" placeholder="Your Gmail (you@gmail.com)" />
                    <input class="input" id="smtp-pass-input" type="password" value="${escapeHtml(state.smtpPass)}" placeholder="16-char Gmail App Password" />
                    <button class="btn btn-primary" id="confirm-smtp-send-btn" ${state.loading ? 'disabled' : ''}>Confirm & Send Now</button>
                  </div>
                ` : ''}
              ` : `<div class="muted">Click <strong>Create Email</strong> or <strong>Run AI Agent</strong> to generate personalized interview Email, WhatsApp, and SMS drafts.</div>`}
            </div>
          ` : ''}
        </div>
      </div>
    `;

    shadow.getElementById('close-btn')?.addEventListener('click', () => {
      state.open = false;
      render();
    });

    shadow.getElementById('refresh-btn')?.addEventListener('click', async () => {
      state.lastAutoKey = '';
      refreshJobFromPage();
      await checkBackend();
      state.statusText = state.job.isJobDetected ? 'Job description refreshed from page.' : 'Could not find a full JD on this view — you can paste it manually.';
      state.statusType = state.job.isJobDetected ? 'info' : 'err';
      render();
      if (state.autoTailor && state.authenticated && state.profileReady && state.job.isJobDetected) {
        await maybeAutoTailor();
      }
    });

    shadow.getElementById('auto-tailor-toggle')?.addEventListener('change', async (e) => {
      state.autoTailor = Boolean(e.target.checked);
      await sendBg({ type: 'ALIGNCV_SAVE_SETTINGS', autoTailor: state.autoTailor });
      if (state.autoTailor && !state.savedRecord && state.job.isJobDetected && state.profileReady) {
        state.lastAutoKey = '';
        await maybeAutoTailor();
      }
    });

    shadow.getElementById('tab-login')?.addEventListener('click', () => { state.authMode = 'login'; state.statusText = ''; render(); });
    shadow.getElementById('tab-register')?.addEventListener('click', () => { state.authMode = 'register'; state.statusText = ''; render(); });
    shadow.getElementById('auth-name')?.addEventListener('input', (e) => { state.authName = e.target.value; });
    shadow.getElementById('auth-email')?.addEventListener('input', (e) => { state.authEmail = e.target.value; });
    shadow.getElementById('auth-pass')?.addEventListener('input', (e) => { state.authPassword = e.target.value; });

    shadow.getElementById('auth-submit-btn')?.addEventListener('click', async () => {
      state.loading = true;
      state.statusText = '';
      render();
      try {
        await sendBg(
          state.authMode === 'register'
            ? { type: 'ALIGNCV_REGISTER', name: state.authName, email: state.authEmail, password: state.authPassword }
            : { type: 'ALIGNCV_LOGIN', email: state.authEmail, password: state.authPassword },
        );
        state.authPassword = '';
        await checkBackend();
        state.statusText = state.profileReady
          ? 'Signed in! Tailoring your ATS resume for this job…'
          : 'Account ready! Upload your resume or fill your profile form in AlignCV first.';
        state.statusType = 'ok';
      } catch (error) {
        state.statusText = error.message;
        state.statusType = 'err';
      } finally {
        state.loading = false;
        render();
      }
      if (state.authenticated && state.profileReady && state.autoTailor && state.job.isJobDetected) {
        state.lastAutoKey = '';
        await maybeAutoTailor();
      }
    });

    shadow.getElementById('logout-btn')?.addEventListener('click', async () => {
      await sendBg({ type: 'ALIGNCV_LOGOUT' });
      state.authenticated = false;
      state.user = null;
      state.analysis = null;
      state.tailored = null;
      state.savedRecord = null;
      state.emailDraft = null;
      state.lastAutoKey = '';
      state.statusText = 'Logged out.';
      state.statusType = 'info';
      render();
    });

    shadow.getElementById('open-profile-app')?.addEventListener('click', () => sendBg({ type: 'ALIGNCV_OPEN_WEBAPP' }));
    shadow.getElementById('fill-profile-btn')?.addEventListener('click', () => sendBg({ type: 'ALIGNCV_OPEN_WEBAPP' }));

    shadow.getElementById('jd-title')?.addEventListener('input', (e) => { state.job.title = e.target.value; });
    shadow.getElementById('jd-company')?.addEventListener('input', (e) => { state.job.company = e.target.value; });
    shadow.getElementById('jd-text')?.addEventListener('input', (e) => { state.job.jdText = e.target.value; });

    shadow.getElementById('analyze-btn')?.addEventListener('click', async () => {
      if ((state.job.jdText || '').trim().length < 20) {
        state.statusText = 'Please extract or paste at least a short job description first.';
        state.statusType = 'err';
        render();
        return;
      }
      state.loading = true;
      state.statusText = '';
      render();
      try {
        const res = await sendBg({
          type: 'ALIGNCV_ANALYZE',
          jdText: state.job.jdText,
          title: state.job.title,
          company: state.job.company,
          jobUrl: state.job.url,
        });
        state.analysis = res.analysis;
        state.statusText = `Analyzed against your AlignCV profile (${res.analysis.score ?? 0}% match).`;
        state.statusType = 'ok';
      } catch (error) {
        state.statusText = error.message;
        state.statusType = 'err';
      } finally {
        state.loading = false;
        render();
      }
    });

    shadow.getElementById('tailor-btn')?.addEventListener('click', async () => {
      if ((state.job.jdText || '').trim().length < 20) {
        state.statusText = 'Please extract or paste at least a short job description first.';
        state.statusType = 'err';
        render();
        return;
      }
      state.loading = true;
      state.statusText = '';
      render();
      try {
        const res = await sendBg({
          type: 'ALIGNCV_RUN_AGENT',
          jdText: state.job.jdText,
          title: state.job.title,
          company: state.job.company,
          jobUrl: state.job.url,
          platform: state.job.platform,
          recipientEmail: state.job.recipientEmail,
          recipientPhone: state.job.recipientPhone,
          recruiterName: state.job.recruiterName,
          recruiterDesignation: state.job.recruiterDesignation || '',
          location: state.job.location || '',
          applicationMethod: state.job.applicationMethod || '',
          companyInfo: state.job.companyInfo,
          companyWebsite: state.job.companyWebsite,
          savedId: state.savedRecord?.id,
          requireMatch: false,
        });
        state.analysis = res.analysis;
        state.tailored = res.tailored;
        state.savedRecord = res.record;
        state.emailDraft = res.emailDraft || null;
        state.outreachItem = res.outreachItem || null;
        state.duplicatePrevented = Boolean(res.duplicatePrevented);
        state.agentTrace = res.trace || [];
        state.atsReview = res.atsReview || null;
        state.providerUsed = res.providerUsed || '';
        state.autoSent = Boolean(res.autoSent);
        state.smtpConfigured = Boolean(res.smtpConfigured);
        state.lastAutoKey = jobKeyOf(state.job);
        state.statusText = res.duplicatePrevented
          ? `Already contacted ${res.emailDraft?.to} earlier — duplicate email skipped!`
          : res.autoSent
            ? `AI Agent built A4 resume & auto-sent email to ${res.emailDraft?.to}!`
            : `AI Agent (${res.providerUsed}) completed — Email, WhatsApp, SMS & A4 resume ready!`;
        state.statusType = 'ok';
      } catch (error) {
        state.statusText = error.message;
        state.statusType = 'err';
      } finally {
        state.loading = false;
        render();
      }
    });

    shadow.getElementById('stop-batch-btn')?.addEventListener('click', () => {
      state.batchCancelled = true;
      state.statusText = 'Stopping batch scan after current job…';
      state.statusType = 'info';
      render();
    });

    shadow.getElementById('batch-scan-btn')?.addEventListener('click', async () => {
      if (state.batchRunning) return;
      state.batchRunning = true;
      state.batchCancelled = false;
      state.batchProgress = 'Loading job list…';
      state.statusText = 'Scrolling list & reading all visible jobs + company contacts…';
      state.statusType = 'info';
      render();

      const cards = window.__aligncvListVisibleCards ? await window.__aligncvListVisibleCards(30, true) : [];
      if (!cards.length) {
        state.batchRunning = false;
        state.statusText = 'No job list cards detected on this view. Use Run AI Agent for this single job.';
        state.statusType = 'err';
        render();
        return;
      }

      let scanned = 0;
      let queued = 0;
      let contactsFound = 0;
      let blockedCount = 0;
      const seenKeys = new Set();

      try {
        for (const card of cards) {
          if (state.batchCancelled) break;
          scanned += 1;
          state.batchProgress = `${scanned}/${cards.length} scanned · ${queued} queued`;
          render();

          let jobPayload = {
            title: card.title,
            company: card.company,
            jdText: card.snippet,
            url: card.url,
            platform: state.job.platform || 'Career page',
            recipientEmail: '',
            recipientPhone: '',
            recruiterName: '',
            companyInfo: '',
            companyWebsite: '',
          };

          if ((state.job.platform || '') === 'LinkedIn') {
            const cardEl = document.querySelector(`[data-aligncv-card-idx="${card.idx}"]`);
            const clickEl =
              cardEl?.querySelector('a.job-card-list__title--link, a.job-card-container__link, a[href*="/jobs/view"], a') ||
              cardEl;
            if (clickEl?.click) {
              const prevJd = window.__aligncvExtractJob?.()?.jdText || '';
              const prevUrl = window.location.href;
              cardEl.scrollIntoView({ block: 'nearest' });
              clickEl.click();
              for (let w = 0; w < 12; w += 1) {
                await new Promise((r) => setTimeout(r, 200));
                const next = window.__aligncvExtractJob?.();
                if (next?.jdText && (next.jdText !== prevJd || window.location.href !== prevUrl || next.title === card.title)) {
                  jobPayload = { ...jobPayload, ...next };
                  break;
                }
              }
            }
          } else if (
            card.url &&
            card.url !== window.location.href &&
            card.url.startsWith(window.location.origin) &&
            window.__aligncvExtractFromHtml
          ) {
            // Same-origin listing fetch on Naukri/Indeed/Foundit/Internshala after explicit user click
            try {
              const resp = await fetch(card.url, { credentials: 'include' });
              if (resp.ok) {
                const html = await resp.text();
                const parsed = window.__aligncvExtractFromHtml(html, card.url);
                if (!parsed) {
                  blockedCount += 1;
                } else if (parsed.jdText) {
                  jobPayload = {
                    ...jobPayload,
                    title: parsed.title || jobPayload.title,
                    company: parsed.company || jobPayload.company,
                    jdText: parsed.jdText,
                    recipientEmail: parsed.recipientEmail || '',
                    recipientPhone: parsed.recipientPhone || '',
                  };
                }
              }
              await new Promise((r) => setTimeout(r, 280));
            } catch {
              /* fall back to card snippet */
            }
          }

          const dedupKey = `${jobPayload.url}::${jobPayload.title}::${jobPayload.company}`.toLowerCase();
          if (seenKeys.has(dedupKey) || (jobPayload.jdText || '').trim().length < 25) continue;
          seenKeys.add(dedupKey);

          try {
            const res = await sendBg({
              type: 'ALIGNCV_RUN_AGENT',
              jdText: jobPayload.jdText,
              title: jobPayload.title,
              company: jobPayload.company,
              jobUrl: jobPayload.url,
              platform: jobPayload.platform,
              recipientEmail: jobPayload.recipientEmail,
              recipientPhone: jobPayload.recipientPhone,
              recruiterName: jobPayload.recruiterName,
              recruiterDesignation: jobPayload.recruiterDesignation || '',
              location: jobPayload.location || '',
              applicationMethod: jobPayload.applicationMethod || '',
              companyInfo: jobPayload.companyInfo,
              companyWebsite: jobPayload.companyWebsite,
              requireMatch: true,
              autoSend: false,
            });
            if (!res.skippedNoMatch) {
              queued += 1;
              if (res.emailDraft?.to || res.emailDraft?.phone) contactsFound += 1;
            }
          } catch {
            /* skip individual card errors cleanly */
          }
        }
        state.batchProgress = `Done: scanned ${scanned} jobs, queued ${queued} matches (${contactsFound} w/ email or phone)${blockedCount ? ` · ${blockedCount} skipped (verification/login)` : ''} in Outreach Hub.`;
        state.statusText = state.batchProgress;
        state.statusType = queued > 0 ? 'ok' : 'info';
      } finally {
        state.batchRunning = false;
        state.batchCancelled = false;
        render();
      }
    });

    shadow.getElementById('download-docx-btn')?.addEventListener('click', async () => {
      if (!state.savedRecord?.id) return;
      state.loading = true;
      render();
      try {
        const { dataUrl, filename } = await sendBg({ type: 'ALIGNCV_EXPORT_DOCX', id: state.savedRecord.id });
        triggerDownload(dataUrl, filename);
        state.statusText = `Downloaded ${filename}`;
        state.statusType = 'ok';
      } catch (error) {
        state.statusText = error.message;
        state.statusType = 'err';
      } finally {
        state.loading = false;
        render();
      }
    });

    shadow.getElementById('open-editor-btn')?.addEventListener('click', () => {
      sendBg({ type: 'ALIGNCV_OPEN_WEBAPP', resumeId: state.savedRecord?.id });
    });

    shadow.getElementById('mark-applied-btn')?.addEventListener('click', async () => {
      if (!state.savedRecord?.id) return;
      const nextStatus = state.savedRecord.applicationStatus === 'Applied' ? 'Not applied' : 'Applied';
      try {
        const res = await sendBg({ type: 'ALIGNCV_UPDATE_STATUS', id: state.savedRecord.id, applicationStatus: nextStatus });
        state.savedRecord = res.record;
        state.statusText = `Application status updated to "${nextStatus}".`;
        state.statusType = 'ok';
      } catch (error) {
        state.statusText = error.message;
        state.statusType = 'err';
      }
      render();
    });

    shadow.getElementById('email-to-input')?.addEventListener('input', (e) => {
      state.job.recipientEmail = e.target.value;
      if (state.emailDraft) state.emailDraft.to = e.target.value;
    });
    shadow.getElementById('phone-to-input')?.addEventListener('input', (e) => {
      state.job.recipientPhone = e.target.value;
      if (state.emailDraft) state.emailDraft.phone = e.target.value;
    });
    shadow.getElementById('email-subject-input')?.addEventListener('input', (e) => {
      if (state.emailDraft) state.emailDraft.subject = e.target.value;
    });
    shadow.getElementById('email-body-input')?.addEventListener('input', (e) => {
      if (state.emailDraft) state.emailDraft.body = e.target.value;
    });
    shadow.getElementById('wa-body-input')?.addEventListener('input', (e) => {
      if (state.emailDraft) state.emailDraft.whatsappMessage = e.target.value;
    });
    shadow.getElementById('sms-body-input')?.addEventListener('input', (e) => {
      if (state.emailDraft) state.emailDraft.smsMessage = e.target.value;
    });
    shadow.getElementById('smtp-user-input')?.addEventListener('input', (e) => { state.smtpUser = e.target.value; });
    shadow.getElementById('smtp-pass-input')?.addEventListener('input', (e) => { state.smtpPass = e.target.value; });

    shadow.querySelectorAll('.pick-email-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const picked = chip.getAttribute('data-email') || '';
        state.job.recipientEmail = picked;
        if (state.emailDraft) state.emailDraft.to = picked;
        render();
      });
    });

    shadow.getElementById('draft-email-btn')?.addEventListener('click', async () => {
      state.loading = true;
      state.statusText = '';
      render();
      try {
        const res = await sendBg({
          type: 'ALIGNCV_DRAFT_EMAIL',
          tailored: state.tailored,
          analysis: state.analysis,
          title: state.job.title,
          company: state.job.company,
          jdText: state.job.jdText,
          recipientEmail: state.job.recipientEmail,
          recipientPhone: state.job.recipientPhone,
          recruiterName: state.job.recruiterName,
          recruiterDesignation: state.job.recruiterDesignation || '',
          location: state.job.location || '',
          applicationMethod: state.job.applicationMethod || '',
          companyInfo: state.job.companyInfo,
          companyWebsite: state.job.companyWebsite,
          jobUrl: state.job.url,
        });
        state.emailDraft = res.emailDraft;
        state.smtpConfigured = Boolean(res.smtpConfigured);
        state.statusText = res.emailDraft?.to
          ? `Email drafted for ${res.emailDraft.to} using your resume.`
          : 'Email drafted! Enter the company/HR email in "To" and send.';
        state.statusType = 'ok';
      } catch (error) {
        state.statusText = error.message;
        state.statusType = 'err';
      } finally {
        state.loading = false;
        render();
      }
    });

    shadow.getElementById('open-gmail-btn')?.addEventListener('click', () => {
      const to = (state.emailDraft?.to || state.job.recipientEmail || '').trim();
      const subject = state.emailDraft?.subject || '';
      const body = state.emailDraft?.body || '';
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      window.open(gmailUrl, '_blank', 'noopener,noreferrer');
      state.statusText = 'Opened Gmail compose! Attach your downloaded .docx resume and click Send.';
      state.statusType = 'ok';
      render();
    });

    shadow.getElementById('open-wa-btn')?.addEventListener('click', () => {
      const digits = (state.emailDraft?.phone || state.job.recipientPhone || '').replace(/\D/g, '');
      const normalized = digits.length === 10 ? `91${digits}` : digits;
      const text = state.emailDraft?.whatsappMessage || '';
      const waUrl = normalized
        ? `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`
        : `https://wa.me/?text=${encodeURIComponent(text)}`;
      window.open(waUrl, '_blank', 'noopener,noreferrer');
    });

    shadow.getElementById('open-sms-btn')?.addEventListener('click', () => {
      const digits = (state.emailDraft?.phone || state.job.recipientPhone || '').replace(/\D/g, '');
      const normalized = digits.length === 10 ? `91${digits}` : digits;
      const text = state.emailDraft?.smsMessage || '';
      window.location.href = normalized
        ? `sms:${normalized}?body=${encodeURIComponent(text)}`
        : `sms:?body=${encodeURIComponent(text)}`;
    });

    shadow.getElementById('open-outreach-hub-btn')?.addEventListener('click', () => {
      sendBg({ type: 'ALIGNCV_OPEN_WEBAPP', page: 'outreach' });
    });

    shadow.getElementById('open-mailto-btn')?.addEventListener('click', () => {
      const to = (state.emailDraft?.to || state.job.recipientEmail || '').trim();
      const subject = state.emailDraft?.subject || '';
      const body = state.emailDraft?.body || '';
      window.location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    });

    shadow.getElementById('copy-email-btn')?.addEventListener('click', async () => {
      const text = `To: ${state.emailDraft?.to || ''}\nSubject: ${state.emailDraft?.subject || ''}\n\n${state.emailDraft?.body || ''}`;
      try {
        await navigator.clipboard.writeText(text);
        state.statusText = 'Email subject and body copied to clipboard!';
        state.statusType = 'ok';
      } catch {
        state.statusText = 'Copy failed — select text from the box directly.';
        state.statusType = 'err';
      }
      render();
    });

    const triggerSmtpSend = async () => {
      const to = (state.emailDraft?.to || state.job.recipientEmail || '').trim();
      if (!to) {
        state.statusText = 'Enter the company or HR email address first.';
        state.statusType = 'err';
        render();
        return;
      }
      state.loading = true;
      state.statusText = '';
      render();
      try {
        const res = await sendBg({
          type: 'ALIGNCV_SEND_EMAIL',
          to,
          subject: state.emailDraft?.subject || '',
          body: state.emailDraft?.body || '',
          resumeId: state.savedRecord?.id || '',
          smtp: state.smtpUser && state.smtpPass ? { user: state.smtpUser, pass: state.smtpPass } : null,
        });
        state.showSmtpForm = false;
        state.statusText = `Email sent to ${res.to}${res.attachedFilename ? ` with ${res.attachedFilename} attached!` : '!'}`;
        state.statusType = 'ok';
      } catch (error) {
        if (/not configured/i.test(error.message)) {
          state.showSmtpForm = true;
        }
        state.statusText = error.message;
        state.statusType = 'err';
      } finally {
        state.loading = false;
        render();
      }
    };

    shadow.getElementById('send-smtp-btn')?.addEventListener('click', () => {
      if (!state.smtpConfigured && (!state.smtpUser || !state.smtpPass)) {
        state.showSmtpForm = !state.showSmtpForm;
        render();
        return;
      }
      void triggerSmtpSend();
    });
    shadow.getElementById('confirm-smtp-send-btn')?.addEventListener('click', () => void triggerSmtpSend());
  };

  const syncWatcher = () => {
    const prevDetected = state.job.isJobDetected;
    const prevKey = jobKeyOf(state.job);
    const prevUrl = state.lastUrl;
    const currentUrl = window.location.href;
    const urlChanged = currentUrl !== prevUrl;
    if (urlChanged) {
      state.lastUrl = currentUrl;
      state.dismissed = false;
    }
    if (!state.open || urlChanged || !state.job.jdText) {
      refreshJobFromPage();
      if (state.authenticated && state.profileSkills?.length && window.__aligncvBadgeSearchCards) {
        state.matchedCardsCount = window.__aligncvBadgeSearchCards(state.profileSkills);
      }
      const newKey = jobKeyOf(state.job);
      if (urlChanged || state.job.isJobDetected !== prevDetected || newKey !== prevKey) {
        render();
        if (state.job.isJobDetected) void maybeAutoTailor();
      }
    }
  };

  refreshJobFromPage();
  render();
  if (state.job.isJobDetected) {
    void maybeAutoTailor();
  } else if (state.job.platform && state.job.platform !== 'Career page') {
    void checkBackend().then(() => render());
  }
  window.setInterval(syncWatcher, 1400);

  let domTimer = null;
  const observer = new MutationObserver(() => {
    if (domTimer) return;
    domTimer = window.setTimeout(() => {
      domTimer = null;
      syncWatcher();
    }, 550);
  });
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }
})();
