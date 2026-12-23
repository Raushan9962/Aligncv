(() => {
  let lastToken = null;

  const syncToken = () => {
    try {
      const token = localStorage.getItem('aligncv-auth-token') || '';
      if (token === lastToken) return;
      lastToken = token;
      chrome.runtime.sendMessage(
        {
          type: 'ALIGNCV_SYNC_WEB_AUTH',
          token,
          webAppBase: window.location.origin,
        },
        () => {
          void chrome.runtime.lastError;
        },
      );
    } catch {
      /* ignore */
    }
  };

  syncToken();
  window.addEventListener('storage', syncToken);
  window.setInterval(syncToken, 2000);
})();
