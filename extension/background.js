const DEFAULT_SETTINGS = {
  apiBase: 'http://127.0.0.1:8000',
  webAppBase: 'http://localhost:5173',
  autoTailor: true,
};

async function getSettings() {
  const stored = await chrome.storage.local.get(['apiBase', 'webAppBase', 'autoTailor']);
  return {
    apiBase: (stored.apiBase || DEFAULT_SETTINGS.apiBase).replace(/\/+$/, ''),
    webAppBase: (stored.webAppBase || DEFAULT_SETTINGS.webAppBase).replace(/\/+$/, ''),
    autoTailor: stored.autoTailor !== undefined ? Boolean(stored.autoTailor) : DEFAULT_SETTINGS.autoTailor,
  };
}

async function getAuthState() {
  const stored = await chrome.storage.local.get(['authToken', 'authUser']);
  return {
    token: stored.authToken || '',
    user: stored.authUser || null,
  };
}

async function setAuthState(token, user) {
  if (token && user) {
    await chrome.storage.local.set({ authToken: token, authUser: user });
  } else {
    await chrome.storage.local.remove(['authToken', 'authUser']);
  }
}

async function apiFetch(path, options = {}, requiresAuth = true) {
  const { apiBase } = await getSettings();
  const { token } = await getAuthState();
  const headers = new Headers(options.headers || {});
  headers.set('X-AlignCV-Client', 'extension');
  try {
    headers.set('X-AlignCV-Ext-Version', chrome.runtime.getManifest()?.version || '0.2.1');
  } catch {
    headers.set('X-AlignCV-Ext-Version', '0.2.1');
  }
  if (requiresAuth && token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(`${apiBase}/api${path}`, { ...options, headers });
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const body = await response.json();
    if (!response.ok) {
      if (response.status === 401 && requiresAuth) await setAuthState('', null);
      throw new Error(body?.detail || `API error (${response.status})`);
    }
    return body;
  }
  if (!response.ok) {
    if (response.status === 401 && requiresAuth) await setAuthState('', null);
    throw new Error(`API error (${response.status})`);
  }
  return response;
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function extractFilename(disposition, fallback = 'tailored_resume.docx') {
  if (!disposition) return fallback;
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return utf8Match[1];
    }
  }
  const plainMatch = disposition.match(/filename="?([^";]+)"?/i);
  return plainMatch?.[1] || fallback;
}

async function handleMessage(message) {
  switch (message?.type) {
    case 'ALIGNCV_GET_SETTINGS':
      return getSettings();

    case 'ALIGNCV_SAVE_SETTINGS': {
      const current = await getSettings();
      const apiBase = String(message.apiBase ?? current.apiBase).trim().replace(/\/+$/, '');
      const webAppBase = String(message.webAppBase ?? current.webAppBase).trim().replace(/\/+$/, '');
      const autoTailor = message.autoTailor !== undefined ? Boolean(message.autoTailor) : current.autoTailor;
      await chrome.storage.local.set({ apiBase, webAppBase, autoTailor });
      return { apiBase, webAppBase, autoTailor };
    }

    case 'ALIGNCV_REGISTER': {
      const data = await apiFetch('/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: message.name,
          email: message.email,
          password: message.password,
        }),
      }, false);
      await setAuthState(data.token, data.user);
      return { user: data.user };
    }

    case 'ALIGNCV_LOGIN': {
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: message.email,
          password: message.password,
        }),
      }, false);
      await setAuthState(data.token, data.user);
      return { user: data.user };
    }

    case 'ALIGNCV_LOGOUT': {
      try {
        await apiFetch('/auth/logout', { method: 'POST' }, true);
      } catch {
        /* ignore remote logout errors */
      }
      await setAuthState('', null);
      return { ok: true };
    }

    case 'ALIGNCV_SYNC_WEB_AUTH': {
      const token = String(message.token || '').trim();
      if (message.webAppBase && /^https?:\/\//i.test(message.webAppBase)) {
        await chrome.storage.local.set({ webAppBase: message.webAppBase.replace(/\/+$/, '') });
      }
      if (!token) {
        await setAuthState('', null);
        return { authenticated: false };
      }
      const { apiBase } = await getSettings();
      const res = await fetch(`${apiBase}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return { authenticated: false };
      const data = await res.json();
      if (data?.user) {
        await setAuthState(token, data.user);
        return { authenticated: true, user: data.user };
      }
      return { authenticated: false };
    }

    case 'ALIGNCV_HEALTH': {
      const health = await apiFetch('/health', {}, false);
      const { token } = await getAuthState();
      if (!token) {
        return { health, authenticated: false, user: null, profileState: null };
      }
      try {
        const me = await apiFetch('/auth/me');
        const profileState = await apiFetch('/profile');
        await setAuthState(token, me.user);
        return { health, authenticated: true, user: me.user, profileState };
      } catch {
        return { health, authenticated: false, user: null, profileState: null };
      }
    }

    case 'ALIGNCV_ANALYZE': {
      const profileState = await apiFetch('/profile');
      if (!profileState?.initialized || !profileState.profile) {
        throw new Error('Fill and save your Master Profile in the AlignCV web app first.');
      }
      const { analysis } = await apiFetch('/jd/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: profileState.profile,
          jdText: message.jdText,
          title: message.title,
          company: message.company,
          jobUrl: message.jobUrl,
        }),
      });
      return { analysis, profileIsDemo: Boolean(profileState.profileIsDemo) };
    }

    case 'ALIGNCV_RUN_AGENT':
    case 'ALIGNCV_TAILOR_AND_SAVE': {
      const profileState = await apiFetch('/profile');
      if (!profileState?.initialized || !profileState.profile) {
        throw new Error('Fill and save your Master Profile in the AlignCV web app first.');
      }
      const res = await apiFetch('/agent/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: profileState.profile,
          title: message.title || '',
          company: message.company || '',
          location: message.location || '',
          jdText: message.jdText,
          jobUrl: message.jobUrl || '',
          platform: message.platform || '',
          recipientEmail: message.recipientEmail || '',
          recipientPhone: message.recipientPhone || '',
          recruiterName: message.recruiterName || '',
          recruiterDesignation: message.recruiterDesignation || '',
          applicationMethod: message.applicationMethod || '',
          companyInfo: message.companyInfo || '',
          companyWebsite: message.companyWebsite || '',
          savedId: message.savedId || '',
          forceCreate: message.requireMatch === false,
          autoSend: message.autoSend !== undefined ? Boolean(message.autoSend) : undefined,
        }),
      });
      return {
        ...res,
        profileIsDemo: Boolean(profileState.profileIsDemo),
      };
    }

    case 'ALIGNCV_GET_PROFILE_SKILLS': {
      const profileState = await apiFetch('/profile');
      return {
        skills: Array.isArray(profileState?.profile?.skills) ? profileState.profile.skills : [],
      };
    }

    case 'ALIGNCV_DRAFT_EMAIL': {
      const profileState = await apiFetch('/profile');
      if (!profileState?.initialized || !profileState.profile) {
        throw new Error('Fill and save your Master Profile in the AlignCV web app first.');
      }
      const data = await apiFetch('/email/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: profileState.profile,
          tailored: message.tailored || null,
          analysis: message.analysis || null,
          title: message.title || '',
          company: message.company || '',
          jdText: message.jdText || '',
          recipientEmail: message.recipientEmail || '',
          recipientPhone: message.recipientPhone || '',
          recruiterName: message.recruiterName || '',
          companyInfo: message.companyInfo || '',
          companyWebsite: message.companyWebsite || '',
          jobUrl: message.jobUrl || '',
        }),
      });
      return data;
    }

    case 'ALIGNCV_SEND_EMAIL': {
      const data = await apiFetch('/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: message.to,
          subject: message.subject,
          body: message.body,
          resumeId: message.resumeId || '',
          smtp: message.smtp || null,
        }),
      });
      return data;
    }

    case 'ALIGNCV_UPDATE_STATUS': {
      const updated = await apiFetch(`/resumes/${encodeURIComponent(message.id)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applicationStatus: message.applicationStatus }),
      });
      return { record: updated };
    }

    case 'ALIGNCV_EXPORT_DOCX': {
      const response = await apiFetch(`/resumes/${encodeURIComponent(message.id)}/export.docx`);
      const buffer = await response.arrayBuffer();
      const base64 = arrayBufferToBase64(buffer);
      const filename = extractFilename(response.headers.get('content-disposition'));
      return {
        dataUrl: `data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,${base64}`,
        filename,
      };
    }

    case 'ALIGNCV_OPEN_WEBAPP': {
      const { webAppBase } = await getSettings();
      let targetUrl = webAppBase;
      if (message.resumeId) {
        targetUrl = `${webAppBase}/?resumeId=${encodeURIComponent(message.resumeId)}`;
      } else if (message.page) {
        targetUrl = `${webAppBase}/?page=${encodeURIComponent(message.page)}`;
      }
      await chrome.tabs.create({ url: targetUrl });
      return { opened: targetUrl };
    }

    default:
      throw new Error(`Unsupported message type: ${message?.type}`);
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  handleMessage(message)
    .then((data) => sendResponse({ ok: true, data }))
    .catch((error) => sendResponse({ ok: false, error: error?.message || 'Unexpected extension error' }));
  return true;
});
