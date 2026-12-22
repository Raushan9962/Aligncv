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

const el = (id) => document.getElementById(id);

const state = {
  platform: 'Page',
  jobUrl: '',
  recipientEmail: '',
  companyEmails: [],
  recipientPhone: '',
  companyPhones: [],
  companyWebsite: '',
  recruiterName: '',
  companyInfo: '',
  authMode: 'login',
  authenticated: false,
  savedRecord: null,
  lastAnalysis: null,
  lastTailored: null,
  emailDraft: null,
  smtpConfigured: false,
};

function setStatus(message, type = 'info') {
  const banner = el('status-banner');
  if (!message) {
    banner.className = 'status hidden';
    banner.textContent = '';
    return;
  }
  banner.className = `status ${type}`;
  banner.textContent = message;
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function labelOf(item) {
  return typeof item === 'string' ? item : item?.label || '';
}

function isProfileComplete(profile) {
  return Boolean(profile && (profile.summary?.trim() || (profile.skills || []).length || (profile.experience || []).some((e) => e.role || e.company)));
}

function updateAuthUI(authenticated, user) {
  state.authenticated = Boolean(authenticated);
  el('auth-card').classList.toggle('hidden', state.authenticated);
  el('user-bar').classList.toggle('hidden', !state.authenticated);
  el('workspace-section').style.display = state.authenticated ? 'flex' : 'none';
  if (state.authenticated && user) {
    el('user-label').innerHTML = `Signed in as <strong>${escapeHtml(user.name || user.email)}</strong>`;
  }
}

function renderAnalysis(analysis) {
  const card = el('analysis-card');
  if (!analysis) {
    card.className = 'card hidden';
    card.innerHTML = '';
    return;
  }
  const matched = analysis.matched || [];
  const missing = analysis.missing || [];
  card.className = 'card';
  card.innerHTML = `
    <div class="score-row">
      <span>Profile Match Score</span>
      <span class="score-pill">${analysis.score ?? 0}% match</span>
    </div>
    ${matched.length ? `<div><span class="label">Matched Skills</span><div class="chips">${matched.map((k) => `<span class="chip hit">${escapeHtml(labelOf(k))}</span>`).join('')}</div></div>` : ''}
    ${missing.length ? `<div><span class="label">Missing / Not Found</span><div class="chips">${missing.map((k) => `<span class="chip miss">${escapeHtml(labelOf(k))}</span>`).join('')}</div></div>` : ''}
  `;
}

function renderResult(record, tailored) {
  const card = el('result-card');
  if (!record) {
    card.className = 'card hidden';
    card.innerHTML = '';
    return;
  }
  card.className = 'card';
  card.innerHTML = `
    <div class="label">Tailored Summary</div>
    <div class="muted" style="color:#202923;">${escapeHtml(tailored?.summary || record.tailored?.summary || '')}</div>
    <div class="actions">
      <button class="btn btn-primary" id="download-btn">Download .docx</button>
      <button class="btn btn-secondary" id="edit-btn">Edit in AlignCV</button>
    </div>
    <button class="btn btn-secondary" id="apply-btn">
      ${record.applicationStatus === 'Applied' ? '✓ Marked as Applied' : 'Mark as Applied'}
    </button>
  `;

  el('download-btn').addEventListener('click', async () => {
    try {
      const { dataUrl, filename } = await sendBg({ type: 'ALIGNCV_EXPORT_DOCX', id: record.id });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename || 'tailored_resume.docx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setStatus(`Downloaded ${filename}`, 'ok');
    } catch (error) {
      setStatus(error.message, 'err');
    }
  });

  el('edit-btn').addEventListener('click', () => {
    sendBg({ type: 'ALIGNCV_OPEN_WEBAPP', resumeId: record.id });
  });

  el('apply-btn').addEventListener('click', async () => {
    const nextStatus = state.savedRecord.applicationStatus === 'Applied' ? 'Not applied' : 'Applied';
    try {
      const res = await sendBg({ type: 'ALIGNCV_UPDATE_STATUS', id: state.savedRecord.id, applicationStatus: nextStatus });
      state.savedRecord = res.record;
      renderResult(state.savedRecord, state.savedRecord.tailored);
      setStatus(`Status updated to "${nextStatus}".`, 'ok');
    } catch (error) {
      setStatus(error.message, 'err');
    }
  });
}

function renderEmailCard(emailDraft) {
  const card = el('email-card');
  if (!state.authenticated) {
    card.className = 'card hidden';
    card.innerHTML = '';
    return;
  }
  state.emailDraft = emailDraft || state.emailDraft;
  const draft = state.emailDraft;
  card.className = 'card';
  card.innerHTML = `
    <div class="score-row">
      <span class="label" style="margin:0;">Company Email & Outreach</span>
      <button class="btn btn-secondary" id="draft-email-btn" style="padding:4px 9px;font-size:11px;">
        ${draft ? '↻ Refresh Email' : 'Create Email'}
      </button>
    </div>
    ${state.companyInfo ? `<div class="muted">${escapeHtml(state.companyInfo.slice(0, 160))}${state.companyInfo.length > 160 ? '…' : ''}</div>` : ''}
    <div class="row">
      <div>
        <label class="label">Company / HR Email ${state.companyEmails?.length ? '(Detected)' : '(Optional)'}</label>
        <input class="input" id="email-to-input" type="email" value="${escapeHtml(draft?.to ?? state.recipientEmail ?? '')}" placeholder="hr@company.com" />
      </div>
      <div>
        <label class="label">Phone / WhatsApp ${state.companyPhones?.length ? '(Detected)' : '(Optional)'}</label>
        <input class="input" id="phone-to-input" value="${escapeHtml(draft?.phone ?? state.recipientPhone ?? '')}" placeholder="+91 98765 43210" />
      </div>
    </div>
    ${state.companyEmails?.length > 1 ? `<div class="chips" style="margin-top:5px;">${state.companyEmails.map((em) => `<button type="button" class="chip hit pick-email-chip" data-email="${escapeHtml(em)}" style="border:none;cursor:pointer;">${escapeHtml(em)}</button>`).join('')}</div>` : ''}
    ${draft ? `
      <div>
        <label class="label">Subject</label>
        <input class="input" id="email-subject-input" value="${escapeHtml(draft.subject)}" />
      </div>
      <div>
        <label class="label">Email Body</label>
        <textarea class="textarea" id="email-body-input" style="min-height:95px;">${escapeHtml(draft.body)}</textarea>
      </div>
      ${draft.whatsappMessage ? `
        <div>
          <label class="label">WhatsApp Message</label>
          <textarea class="textarea" id="wa-body-input" style="min-height:56px;">${escapeHtml(draft.whatsappMessage)}</textarea>
        </div>
      ` : ''}
      ${draft.smsMessage ? `
        <div>
          <label class="label">SMS Message</label>
          <textarea class="textarea" id="sms-body-input" style="min-height:46px;">${escapeHtml(draft.smsMessage)}</textarea>
        </div>
      ` : ''}
      <div class="actions">
        <button class="btn btn-primary" id="open-gmail-btn">Gmail</button>
        <button class="btn btn-secondary" id="open-wa-btn">WhatsApp</button>
        <button class="btn btn-secondary" id="open-sms-btn">SMS</button>
        <button class="btn btn-secondary" id="copy-email-btn">Copy</button>
      </div>
      <button class="btn btn-secondary" id="send-smtp-btn">Send Directly with .docx Attachment</button>
      <div id="smtp-box" class="hidden" style="display:flex;flex-direction:column;gap:6px;background:#F5F5F1;padding:8px;border-radius:10px;">
        <div class="muted">Optional Gmail App Password (sent only to local backend):</div>
        <input class="input" id="smtp-user-input" type="email" placeholder="Your Gmail (you@gmail.com)" />
        <input class="input" id="smtp-pass-input" type="password" placeholder="16-char Gmail App Password" />
        <button class="btn btn-primary" id="confirm-smtp-btn">Confirm & Send Now</button>
      </div>
    ` : `<div class="muted">Click <strong>Create Email</strong> or <strong>Create Tailored Resume</strong> to generate a tailored application email.</div>`}
  `;

  el('email-to-input')?.addEventListener('input', (e) => {
    state.recipientEmail = e.target.value;
    if (state.emailDraft) state.emailDraft.to = e.target.value;
  });
  el('phone-to-input')?.addEventListener('input', (e) => {
    state.recipientPhone = e.target.value;
    if (state.emailDraft) state.emailDraft.phone = e.target.value;
  });
  el('email-subject-input')?.addEventListener('input', (e) => {
    if (state.emailDraft) state.emailDraft.subject = e.target.value;
  });
  el('email-body-input')?.addEventListener('input', (e) => {
    if (state.emailDraft) state.emailDraft.body = e.target.value;
  });
  el('wa-body-input')?.addEventListener('input', (e) => {
    if (state.emailDraft) state.emailDraft.whatsappMessage = e.target.value;
  });
  el('sms-body-input')?.addEventListener('input', (e) => {
    if (state.emailDraft) state.emailDraft.smsMessage = e.target.value;
  });
  card.querySelectorAll('.pick-email-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const picked = chip.getAttribute('data-email') || '';
      state.recipientEmail = picked;
      if (state.emailDraft) state.emailDraft.to = picked;
      el('email-to-input').value = picked;
    });
  });

  el('draft-email-btn')?.addEventListener('click', async () => {
    try {
      const res = await sendBg({
        type: 'ALIGNCV_DRAFT_EMAIL',
        tailored: state.lastTailored,
        analysis: state.lastAnalysis,
        title: el('title-input').value.trim(),
        company: el('company-input').value.trim(),
        jdText: el('jd-input').value.trim(),
        recipientEmail: state.recipientEmail,
        recipientPhone: state.recipientPhone,
        recruiterName: state.recruiterName,
        companyInfo: state.companyInfo,
        companyWebsite: state.companyWebsite,
        jobUrl: state.jobUrl,
      });
      state.smtpConfigured = Boolean(res.smtpConfigured);
      renderEmailCard(res.emailDraft);
      setStatus(res.emailDraft?.to ? `Email drafted for ${res.emailDraft.to}.` : 'Email drafted! Enter HR email and send.', 'ok');
    } catch (error) {
      setStatus(error.message, 'err');
    }
  });

  el('open-gmail-btn')?.addEventListener('click', () => {
    const to = (state.emailDraft?.to || state.recipientEmail || '').trim();
    const subject = state.emailDraft?.subject || '';
    const body = state.emailDraft?.body || '';
    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    chrome.tabs.create({ url });
  });

  el('open-wa-btn')?.addEventListener('click', () => {
    const digits = (state.emailDraft?.phone || state.recipientPhone || '').replace(/\D/g, '');
    const normalized = digits.length === 10 ? `91${digits}` : digits;
    const text = state.emailDraft?.whatsappMessage || '';
    const url = normalized
      ? `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    chrome.tabs.create({ url });
  });

  el('open-sms-btn')?.addEventListener('click', () => {
    const digits = (state.emailDraft?.phone || state.recipientPhone || '').replace(/\D/g, '');
    const normalized = digits.length === 10 ? `91${digits}` : digits;
    const text = state.emailDraft?.smsMessage || '';
    const url = normalized
      ? `sms:${normalized}?body=${encodeURIComponent(text)}`
      : `sms:?body=${encodeURIComponent(text)}`;
    chrome.tabs.create({ url });
  });

  el('copy-email-btn')?.addEventListener('click', async () => {
    const text = `To: ${state.emailDraft?.to || ''}\nSubject: ${state.emailDraft?.subject || ''}\n\n${state.emailDraft?.body || ''}`;
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Email copied to clipboard!', 'ok');
    } catch {
      setStatus('Copy failed — copy directly from the box.', 'err');
    }
  });

  const sendViaSmtp = async (smtp = null) => {
    const to = (state.emailDraft?.to || state.recipientEmail || '').trim();
    if (!to) {
      setStatus('Enter the company or HR email address first.', 'err');
      return;
    }
    try {
      const res = await sendBg({
        type: 'ALIGNCV_SEND_EMAIL',
        to,
        subject: state.emailDraft?.subject || '',
        body: state.emailDraft?.body || '',
        resumeId: state.savedRecord?.id || '',
        smtp,
      });
      setStatus(`Email sent to ${res.to}${res.attachedFilename ? ` with ${res.attachedFilename} attached!` : '!'}`, 'ok');
    } catch (error) {
      if (/not configured/i.test(error.message)) {
        el('smtp-box')?.classList.remove('hidden');
      }
      setStatus(error.message, 'err');
    }
  };

  el('send-smtp-btn')?.addEventListener('click', () => {
    if (!state.smtpConfigured) {
      el('smtp-box')?.classList.toggle('hidden');
      return;
    }
    void sendViaSmtp();
  });

  el('confirm-smtp-btn')?.addEventListener('click', () => {
    const user = el('smtp-user-input')?.value.trim();
    const pass = el('smtp-pass-input')?.value;
    void sendViaSmtp(user && pass ? { user, pass } : null);
  });
}

async function checkBackend() {
  const badge = el('api-badge');
  try {
    const res = await sendBg({ type: 'ALIGNCV_HEALTH' });
    badge.className = 'badge ok';
    badge.textContent = 'API Connected';
    updateAuthUI(res.authenticated, res.user);
    if (res.authenticated && (!res.profileState?.initialized || !isProfileComplete(res.profileState?.profile))) {
      setStatus('Your Master Profile form is empty. Click "Open AlignCV Web App / Profile Form" below to fill it first.', 'err');
    }
  } catch (error) {
    badge.className = 'badge err';
    badge.textContent = 'API Offline';
    updateAuthUI(false, null);
    setStatus(`Backend unreachable (${error.message}). Make sure the Express backend is running on port 8000.`, 'err');
  }
}

async function readActiveTabJob() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !/^https?:\/\//i.test(tab.url || '')) {
      el('platform-badge').textContent = 'No Page';
      return;
    }
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['extractor.js'],
    });
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => (window.__aligncvExtractJob ? window.__aligncvExtractJob() : null),
    });
    if (!result) return;
    state.platform = result.platform || 'Page';
    state.jobUrl = result.url || tab.url || '';
    state.recipientEmail = result.recipientEmail || '';
    state.companyEmails = result.companyEmails || [];
    state.recipientPhone = result.recipientPhone || '';
    state.companyPhones = result.companyPhones || [];
    state.companyWebsite = result.companyWebsite || '';
    state.recruiterName = result.recruiterName || '';
    state.companyInfo = result.companyInfo || '';
    el('platform-badge').textContent = state.platform;
    el('title-input').value = result.title || '';
    el('company-input').value = result.company || '';
    el('jd-input').value = result.jdText || '';
    renderEmailCard(state.emailDraft);
    if (state.authenticated && result.isJobDetected) {
      setStatus(
        result.recipientEmail
          ? `Extracted JD & company email (${result.recipientEmail}) from ${state.platform}.`
          : `Extracted job description from ${state.platform}.`,
        'info',
      );
    }
  } catch (error) {
    setStatus(`Could not read this tab: ${error.message}`, 'err');
  }
}

async function init() {
  const settings = await sendBg({ type: 'ALIGNCV_GET_SETTINGS' });
  el('api-base-input').value = settings.apiBase;
  el('webapp-base-input').value = settings.webAppBase;
  el('auto-tailor-input').checked = settings.autoTailor !== false;

  el('settings-toggle').addEventListener('click', () => {
    el('settings-panel').classList.toggle('hidden');
  });

  el('save-settings-btn').addEventListener('click', async () => {
    const saved = await sendBg({
      type: 'ALIGNCV_SAVE_SETTINGS',
      apiBase: el('api-base-input').value,
      webAppBase: el('webapp-base-input').value,
      autoTailor: el('auto-tailor-input').checked,
    });
    el('api-base-input').value = saved.apiBase;
    el('webapp-base-input').value = saved.webAppBase;
    el('auto-tailor-input').checked = saved.autoTailor !== false;
    el('settings-panel').classList.add('hidden');
    await checkBackend();
  });

  el('tab-login').addEventListener('click', () => {
    state.authMode = 'login';
    el('tab-login').classList.add('active');
    el('tab-register').classList.remove('active');
    el('auth-name-wrap').classList.add('hidden');
    el('auth-submit-btn').textContent = 'Log in';
    setStatus('');
  });

  el('tab-register').addEventListener('click', () => {
    state.authMode = 'register';
    el('tab-register').classList.add('active');
    el('tab-login').classList.remove('active');
    el('auth-name-wrap').classList.remove('hidden');
    el('auth-submit-btn').textContent = 'Create account';
    setStatus('');
  });

  el('auth-submit-btn').addEventListener('click', async () => {
    el('auth-submit-btn').disabled = true;
    setStatus('');
    try {
      await sendBg(
        state.authMode === 'register'
          ? {
              type: 'ALIGNCV_REGISTER',
              name: el('auth-name-input').value.trim(),
              email: el('auth-email-input').value.trim(),
              password: el('auth-password-input').value,
            }
          : {
              type: 'ALIGNCV_LOGIN',
              email: el('auth-email-input').value.trim(),
              password: el('auth-password-input').value,
            },
      );
      el('auth-password-input').value = '';
      await checkBackend();
      setStatus(state.authMode === 'register' ? 'Account created! Fill your Master Profile in the web app next.' : 'Signed in!', 'ok');
    } catch (error) {
      setStatus(error.message, 'err');
    } finally {
      el('auth-submit-btn').disabled = false;
    }
  });

  el('logout-btn').addEventListener('click', async () => {
    await sendBg({ type: 'ALIGNCV_LOGOUT' });
    state.savedRecord = null;
    state.emailDraft = null;
    renderAnalysis(null);
    renderResult(null);
    el('email-card').className = 'card hidden';
    updateAuthUI(false, null);
    setStatus('Logged out.', 'info');
  });

  el('read-btn').addEventListener('click', readActiveTabJob);
  el('open-webapp-btn').addEventListener('click', () => {
    sendBg({ type: 'ALIGNCV_OPEN_WEBAPP', resumeId: state.savedRecord?.id });
  });
  el('open-outreach-btn').addEventListener('click', () => {
    sendBg({ type: 'ALIGNCV_OPEN_WEBAPP', page: 'outreach' });
  });

  el('analyze-btn').addEventListener('click', async () => {
    const jdText = el('jd-input').value.trim();
    if (jdText.length < 20) {
      setStatus('Extract or paste more of the job description first.', 'err');
      return;
    }
    el('analyze-btn').disabled = true;
    try {
      const res = await sendBg({
        type: 'ALIGNCV_ANALYZE',
        jdText,
        title: el('title-input').value.trim(),
        company: el('company-input').value.trim(),
        jobUrl: state.jobUrl,
      });
      renderAnalysis(res.analysis);
      setStatus(`Matched ${res.analysis.score ?? 0}% against your AlignCV profile.`, 'ok');
    } catch (error) {
      setStatus(error.message, 'err');
    } finally {
      el('analyze-btn').disabled = false;
    }
  });

  el('tailor-btn').addEventListener('click', async () => {
    const jdText = el('jd-input').value.trim();
    if (jdText.length < 20) {
      setStatus('Extract or paste more of the job description first.', 'err');
      return;
    }
    el('tailor-btn').disabled = true;
    try {
      const res = await sendBg({
        type: 'ALIGNCV_RUN_AGENT',
        jdText,
        title: el('title-input').value.trim(),
        company: el('company-input').value.trim(),
        jobUrl: state.jobUrl,
        platform: state.platform,
        recipientEmail: state.recipientEmail,
        recipientPhone: state.recipientPhone,
        recruiterName: state.recruiterName,
        companyInfo: state.companyInfo,
        companyWebsite: state.companyWebsite,
        savedId: state.savedRecord?.id,
        requireMatch: false,
      });
      state.savedRecord = res.record;
      state.lastAnalysis = res.analysis;
      state.lastTailored = res.tailored;
      state.smtpConfigured = Boolean(res.smtpConfigured);
      renderAnalysis(res.analysis);
      renderResult(res.record, res.tailored);
      renderEmailCard(res.emailDraft);
      setStatus(
        res.duplicatePrevented
          ? `Already contacted ${res.emailDraft?.to} earlier — duplicate email skipped!`
          : res.autoSent
            ? `AI Agent (${res.providerUsed}) built A4 resume & auto-sent email to ${res.emailDraft?.to}!`
            : `AI Agent (${res.providerUsed}) queued outreach & built A4 resume (ATS ${res.atsReview?.atsScore ?? 0}/100)!`,
        'ok',
      );
    } catch (error) {
      setStatus(error.message, 'err');
    } finally {
      el('tailor-btn').disabled = false;
    }
  });

  await Promise.all([checkBackend(), readActiveTabJob()]);
}

init();
