(() => {
  'use strict';

  const { ext, constants, storage } = globalThis.VYP;
  const { STORAGE_KEYS } = constants;

  const statusSub = document.getElementById('statusSub');
  const statusDot = document.getElementById('statusDot');
  const nowThumb = document.getElementById('nowThumb');
  const nowThumbPh = document.getElementById('nowThumbPh');
  const nowTitle = document.getElementById('nowTitle');
  const nowAuthor = document.getElementById('nowAuthor');
  const enabledToggle = document.getElementById('enabledToggle');
  const tonearmToggle = document.getElementById('tonearmToggle');
  const hideOnlyBtn = document.getElementById('hideOnlyBtn');
  const excludeHostBtn = document.getElementById('excludeHostBtn');
  const popoutToggleBtn = document.getElementById('popoutToggleBtn');
  const playCurrentTabBtn = document.getElementById('playCurrentTabBtn');
  const remoteYtmBtn = document.getElementById('remoteYtmBtn');
  const centerBtn = document.getElementById('centerBtn');
  const openOptionsBtn = document.getElementById('openOptionsBtn');
  const apiKeyInput = document.getElementById('apiKeyInput');
  const oauthClientInput = document.getElementById('oauthClientInput');
  const saveApiBtn = document.getElementById('saveApiBtn');
  const oauthBtn = document.getElementById('oauthBtn');
  const apiStatus = document.getElementById('apiStatus');
  const themeBtns = Array.from(document.querySelectorAll('.seg-btn'));

  let currentHost = '';
  let currentTabId = null;
  let currentTabVideoId = null;
  let ytmTabId = null;
  let remoteActive = false;
  let settings = null;
  let playerState = null;
  let isLoggedIn = false;

  function render() {
    enabledToggle.checked = Boolean(settings.enabled);
    if (tonearmToggle) tonearmToggle.checked = settings.showTonearm !== false;
    const isHiddenOnly = Boolean(settings.hiddenOnly);
    if (tonearmToggle) {
      tonearmToggle.addEventListener('change', async () => {
        settings = await storage.patchSection(STORAGE_KEYS.settings, { showTonearm: tonearmToggle.checked });
        render();
      });
    }

    if (hideOnlyBtn) {
      hideOnlyBtn.disabled = !settings.enabled;
      hideOnlyBtn.textContent = isHiddenOnly ? 'Mostrar vinilo' : 'Sólo ocultar (seguir sonando)';
      hideOnlyBtn.setAttribute('aria-pressed', String(isHiddenOnly));
    }
    const theme = settings.theme === 'lain' ? 'lain' : 'vinyl';
    document.body.dataset.theme = theme;
    for (const b of themeBtns) b.setAttribute('aria-pressed', String(b.dataset.theme === theme));
    if (!currentHost) {
      statusSub.textContent = 'Abrí una web http/https (no chrome://)';
    } else if (playerState.mode === 'popout') {
      statusSub.textContent = 'Modo Continuo activo';
    } else if (!settings.enabled) {
      statusSub.textContent = 'Deshabilitado';
    } else if (isHiddenOnly) {
      statusSub.textContent = 'Oculto (audio activo)';
    } else {
      statusSub.textContent = 'Activo · Recargá (F5) si no aparece';
    }

    nowTitle.textContent = playerState.title || (playerState.videoId ? `Video ${playerState.videoId}` : 'Sin tema activo');
    nowAuthor.textContent = playerState.author || (playerState.paused ? 'Pausado' : 'Reproduciendo');

    const thumb = playerState.thumbnailUrl || '';
    if (thumb) {
      if (nowThumb.src !== thumb) nowThumb.src = thumb;
      nowThumb.hidden = false;
      nowThumbPh.hidden = true;
    } else {
      nowThumb.hidden = true;
      nowThumbPh.hidden = false;
    }

    statusDot.className = 'dot' + (
      playerState.mode === 'popout' ? ' popout' : (currentHost && settings.enabled ? ' on' : '')
    );

    if (!currentHost) {
      excludeHostBtn.disabled = true;
      excludeHostBtn.textContent = 'No excluible';
    } else {
      excludeHostBtn.disabled = false;
      const excluded = (settings.excludedHosts || []).includes(currentHost);
      excludeHostBtn.textContent = excluded
        ? 'Permitir sitio'
        : 'Excluir sitio';
      excludeHostBtn.title = currentHost;
    }

    popoutToggleBtn.textContent = playerState.mode === 'popout'
      ? 'Cerrar Modo Continuo'
      : 'Abrir Modo Continuo';

    if (oauthBtn) {
      oauthBtn.textContent = isLoggedIn ? 'Desconectar' : 'Conectar';
    }
    if (playCurrentTabBtn) {
      playCurrentTabBtn.hidden = !currentTabVideoId;
    }
    if (remoteYtmBtn) {
      const showRemote = remoteActive || typeof ytmTabId === 'number';
      remoteYtmBtn.hidden = !showRemote;
      remoteYtmBtn.textContent = remoteActive ? 'Desconectar YT Music' : 'Conectar YT Music (Remoto)';
    }
  }

  function extractVideoIdFromUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    try {
      const u = new URL(rawUrl);
      if (u.hostname === 'youtu.be') {
        const seg = u.pathname.replace('/', '').trim();
        return /^[A-Za-z0-9_-]{11}$/.test(seg) ? seg : null;
      }
      if (!u.hostname.endsWith('youtube.com')) return null;
      const v = u.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const shorts = u.pathname.match(/\/shorts\/([A-Za-z0-9_-]{11})/);
      if (shorts) return shorts[1];
    } catch {
      return null;
    }
    return null;
  }

  async function init() {
    const all = await storage.getAll();
    settings = all.settings;
    playerState = all.playerState;
    if (apiKeyInput) apiKeyInput.value = all.apiConfig?.apiKey || '';
    if (oauthClientInput) oauthClientInput.value = all.apiConfig?.oauthClientId || '';
    try {
      const ytmTabs = await ext.tabs.query({ url: '*://music.youtube.com/*' });
      ytmTabId = typeof ytmTabs?.[0]?.id === 'number' ? ytmTabs[0].id : null;
      const rStatus = await ext.runtime.sendMessage({ type: 'REMOTE_STATUS' });
      remoteActive = Boolean(rStatus?.active);
    } catch {
      ytmTabId = null;
      remoteActive = false;
    }

    try {
      const auth = await ext.runtime.sendMessage({ type: 'AUTH_STATUS' });
      isLoggedIn = Boolean(auth?.isLoggedIn);
    } catch {
      isLoggedIn = false;
    }

    try {
      const tabs = await ext.tabs.query({ active: true, currentWindow: true });
      const url = tabs?.[0]?.url || '';
      currentTabId = typeof tabs?.[0]?.id === 'number' ? tabs[0].id : null;
      currentTabVideoId = extractVideoIdFromUrl(url);
      if (url.startsWith('http://') || url.startsWith('https://')) {
        currentHost = new URL(url).hostname.toLowerCase();
      }
    } catch {
      currentHost = '';
      currentTabId = null;
      currentTabVideoId = null;
    }

    render();

    for (const b of themeBtns) {
      b.addEventListener('click', async () => {
        settings = await storage.patchSection(STORAGE_KEYS.settings, { theme: b.dataset.theme });
        render();
      });
    }

    enabledToggle.addEventListener('change', async () => {
      const patch = { enabled: enabledToggle.checked };
      if (enabledToggle.checked) patch.hiddenOnly = false;
      settings = await storage.patchSection(STORAGE_KEYS.settings, patch);
      render();
    });

    if (tonearmToggle) {
      tonearmToggle.addEventListener('change', async () => {
        settings = await storage.patchSection(STORAGE_KEYS.settings, { showTonearm: tonearmToggle.checked });
        render();
      });
    }

    if (hideOnlyBtn) {
      hideOnlyBtn.addEventListener('click', async () => {
        settings = await storage.patchSection(STORAGE_KEYS.settings, { hiddenOnly: !settings.hiddenOnly });
        render();
      });
    }

    excludeHostBtn.addEventListener('click', async () => {
      if (!currentHost) return;
      const list = new Set((settings.excludedHosts || []).map((h) => String(h).toLowerCase()));
      if (list.has(currentHost)) list.delete(currentHost);
      else list.add(currentHost);
      settings = await storage.patchSection(STORAGE_KEYS.settings, { excludedHosts: Array.from(list) });
      render();
    });

    if (remoteYtmBtn) {
      remoteYtmBtn.addEventListener('click', async () => {
        if (remoteActive) {
          await ext.runtime.sendMessage({ type: 'REMOTE_DETACH' }).catch(() => {});
          remoteActive = false;
        } else if (typeof ytmTabId === 'number') {
          const res = await ext.runtime.sendMessage({ type: 'REMOTE_REGISTER', tabId: ytmTabId }).catch(() => null);
          remoteActive = Boolean(res?.ok);
        }
        render();
      });
    }

    popoutToggleBtn.addEventListener('click', async () => {
      if (playerState.mode === 'popout') {
        await ext.runtime.sendMessage({ type: 'POPOUT_CLOSE', restoreEmbedded: true });
        playerState = { ...playerState, mode: 'embedded' };
      } else {
        await ext.runtime.sendMessage({
          type: 'POPOUT_OPEN',
          payload: {
            videoId: playerState.videoId,
            playlistId: playerState.playlistId,
            currentTime: playerState.currentTime,
            forceNativeWatch: false
          }
        });
        playerState = { ...playerState, mode: 'popout' };
      }
      render();
    });

    if (playCurrentTabBtn) {
      playCurrentTabBtn.addEventListener('click', async () => {
        if (!currentTabId || !currentTabVideoId) return;
        playCurrentTabBtn.disabled = true;
        playCurrentTabBtn.textContent = 'Enviando al vinilo...';
        try {
          await ext.tabs.sendMessage(currentTabId, {
            type: 'VYP_PLAY_DIRECT_VIDEO',
            videoId: currentTabVideoId
          });
          window.close();
        } catch {
          playCurrentTabBtn.disabled = false;
          playCurrentTabBtn.textContent = 'Recargá la pestaña (F5) y reintentá';
        }
      });
    }

    centerBtn.addEventListener('click', async () => {
      settings = await storage.patchSection(STORAGE_KEYS.settings, { vinylSideY: 50, vinylPos: null });
      centerBtn.textContent = '¡Centrado!';
      setTimeout(() => {
        centerBtn.textContent = 'Centrar vinilo';
      }, 1200);
    });

    if (openOptionsBtn) {
      openOptionsBtn.addEventListener('click', () => {
        if (ext.raw?.runtime?.openOptionsPage) {
          ext.raw.runtime.openOptionsPage();
        } else {
          ext.tabs.create({ url: ext.runtime.getURL('src/options/options.html') }).catch(() => {});
        }
      });
    }

    if (saveApiBtn) {
      saveApiBtn.addEventListener('click', async () => {
        await storage.patchSection(STORAGE_KEYS.apiConfig, {
          apiKey: (apiKeyInput?.value || '').trim(),
          oauthClientId: (oauthClientInput?.value || '').trim()
        });
        await ext.runtime.sendMessage({ type: 'YT_CLEAR_CACHE' }).catch(() => {});
        if (apiStatus) apiStatus.textContent = 'Credenciales guardadas localmente.';
      });
    }

    if (oauthBtn) {
      oauthBtn.addEventListener('click', async () => {
        if (apiStatus) apiStatus.textContent = isLoggedIn ? 'Desconectando...' : 'Abriendo Google OAuth...';
        const res = await ext.runtime.sendMessage({ type: isLoggedIn ? 'AUTH_LOGOUT' : 'AUTH_LOGIN' }).catch((e) => ({
          ok: false,
          error: e?.message || 'Error de autenticación.'
        }));
        isLoggedIn = Boolean(res?.isLoggedIn);
        if (apiStatus) {
          apiStatus.textContent = res?.ok
            ? (isLoggedIn ? 'Cuenta conectada.' : 'Sesión desconectada.')
            : (res?.error || 'No se pudo completar OAuth.');
        }
        render();
      });
    }
  }

  init().catch(() => {});
})();
