(() => {
  'use strict';

  const { ext, constants, utils, storage } = globalThis.VYP;
  const { YOUTUBE_ORIGINS, STORAGE_KEYS } = constants;
  const { buildEmbedUrl } = utils;

  const params = new URLSearchParams(location.search);
  const videoId = params.get('v') || '';
  const playlistId = params.get('list') || '';
  const startTime = Math.max(0, Number(params.get('t')) || 0);

  const iframe = document.getElementById('ytFrame');
  const titleEl = document.getElementById('trackTitle');
  const returnBtn = document.getElementById('returnBtn');
  const errorBanner = document.getElementById('errorBanner');
  const errorText = document.getElementById('errorText');
  const nativeBtn = document.getElementById('nativeBtn');

  const bridgeToken = globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  let relayPort = null;
  let relayCanvas = document.createElement('canvas');
  relayCanvas.width = 32;
  relayCanvas.height = 18;
  let relayCtx = relayCanvas.getContext('2d');
  let workCanvas = document.createElement('canvas');
  let workCtx = workCanvas.getContext('2d');

  function applyTheme(theme) {
    document.body.dataset.theme = theme === 'lain' ? 'lain' : 'vinyl';
  }

  storage.getSection(STORAGE_KEYS.settings)
    .then((s) => applyTheme(s?.theme))
    .catch(() => applyTheme('vinyl'));
  storage.subscribe((changes) => {
    if (changes[STORAGE_KEYS.settings]?.newValue) {
      applyTheme(changes[STORAGE_KEYS.settings].newValue.theme);
    }
  });

  function connectRelay() {
    try {
      relayPort = ext.runtime.connect({ name: 'ambient-relay' });
      if (relayPort) {
        relayPort.postMessage({ role: 'popout', type: 'REGISTER' });
        relayPort.onDisconnect.addListener(() => {
          relayPort = null;
        });
      }
    } catch {
      relayPort = null;
    }
  }

  // API oficial de postMessage del iframe de YouTube (requiere enablejsapi=1, ya incluido).
  function postYtApi(func, args = []) {
    if (!iframe || !iframe.contentWindow) return;
    try {
      iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), 'https://www.youtube.com');
    } catch {
      // Ignore.
    }
  }

  // Media Session (teclas multimedia / panel del navegador) para el pop-out.
  let msKey = '';
  let msPosTs = 0;
  function updateMediaSession(p) {
    const ms = navigator.mediaSession;
    if (!ms || !videoId) return;
    const title = p.title || titleEl.textContent || `Video ${videoId}`;
    const art = `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
    const key = `${title}|${p.author || ''}`;
    try {
      if (key !== msKey) {
        msKey = key;
        ms.metadata = new MediaMetadata({
          title,
          artist: p.author || '',
          album: 'Groove Spinner',
          artwork: [{ src: art, sizes: '480x360', type: 'image/jpeg' }]
        });
      }
      if (typeof p.paused === 'boolean') ms.playbackState = p.paused ? 'paused' : 'playing';
      const dur = Number(p.duration) || 0;
      const now = Date.now();
      if (dur > 0 && now - msPosTs > 1000) {
        msPosTs = now;
        ms.setPositionState({
          duration: dur,
          position: Math.min(dur, Math.max(0, Number(p.currentTime) || 0)),
          playbackRate: Number(p.playbackRate) || 1
        });
      }
    } catch {
      // Ignorar valores inválidos / API no disponible.
    }
  }

  function bindMediaSession() {
    const ms = navigator.mediaSession;
    if (!ms) return;
    const set = (action, fn) => {
      try { ms.setActionHandler(action, fn); } catch { /* no soportada */ }
    };
    set('play', () => { postToBridge('PLAY'); postYtApi('playVideo'); });
    set('pause', () => { postToBridge('PAUSE'); postYtApi('pauseVideo'); });
    set('seekto', (d) => {
      if (Number.isFinite(d?.seekTime)) postToBridge('SEEK', { time: Math.max(0, d.seekTime) });
    });
  }

  let bridgeReady = false;
  let initPayload = null;
  let lastRev = 0;

  function sendInit() {
    if (!initPayload) return;
    postToBridge('INIT', initPayload);
  }

  function postToBridge(type, payload = {}) {
    if (!iframe || !iframe.contentWindow) return;
    try {
      iframe.contentWindow.postMessage(
        {
          source: 'vyp-overlay',
          bridgeToken,
          type,
          payload
        },
        'https://www.youtube.com'
      );
    } catch {
      // Ignore.
    }
  }

  async function init() {
    const state = await storage.getSection(STORAGE_KEYS.playerState);
    const ambient = await storage.getSection(STORAGE_KEYS.ambientConfig);
    lastRev = Number(state.rev) || 0;
    titleEl.textContent = state.title || (videoId ? `Video ${videoId}` : 'Modo Continuo');

    connectRelay();
    bindMediaSession();

    if (videoId) {
      initPayload = {
        ambientConfig: { ...ambient, fps: Math.min(12, ambient.fps || 10), sampleResolution: 'low' },
        initialState: {
          volume: state.volume,
          muted: state.muted,
          playbackRate: state.playbackRate,
          preservesPitch: state.preservesPitch
        }
      };
      iframe.addEventListener('load', sendInit);
      // Reintentos por si el bridge se inyectó después de "load".
      let tries = 0;
      const retry = setInterval(() => {
        tries += 1;
        if (bridgeReady || tries > 30) {
          clearInterval(retry);
          return;
        }
        sendInit();
      }, 500);
      iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      iframe.src = buildEmbedUrl(videoId, { autoplay: true, start: startTime || state.currentTime });
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== iframe.contentWindow) return;
    if (!YOUTUBE_ORIGINS.includes(event.origin)) return;
    const msg = event.data;
    if (!msg || typeof msg !== 'object' || msg.source !== 'vyp-yt-bridge') return;
    if (msg.type === 'BRIDGE_HELLO') {
      if (!bridgeReady) sendInit();
      return;
    }
    if (msg.bridgeToken !== bridgeToken) return;

    if (msg.type === 'BRIDGE_READY') {
      bridgeReady = true;
      postToBridge('PLAY');
      postYtApi('playVideo');
      return;
    }

    if (msg.type === 'STATE_UPDATE' && msg.payload) {
      const p = msg.payload;
      if (p.title) titleEl.textContent = p.title;
      updateMediaSession(p);
      if (p.errorCode) {
        errorText.textContent = `Error de embed ${p.errorCode}. Podés abrirlo en YouTube nativo.`;
        errorBanner.classList.remove('hidden');
      }
      ext.runtime.sendMessage({
        type: 'POPOUT_STATE_UPDATE',
        baseRev: lastRev,
        state: { ...p, videoId: videoId || p.videoId, playlistId: playlistId || null }
      }).then((res) => {
        if (res?.playerState) {
          const r = Number(res.playerState.rev) || 0;
          if (r >= lastRev) lastRev = r;
        }
      }).catch(() => {});
      return;
    }

    if (msg.type === 'AMBIENT_FRAME' && msg.payload && relayPort) {
      try {
        const { width, height, buffer } = msg.payload;
        if (!buffer || !width || !height) return;
        const arr = new Uint8ClampedArray(buffer);
        if (workCanvas.width !== width || workCanvas.height !== height) {
          workCanvas.width = width;
          workCanvas.height = height;
        }
        workCtx.putImageData(new ImageData(arr, width, height), 0, 0);
        relayCtx.drawImage(workCanvas, 0, 0, 32, 18);
        const dataUrl = relayCanvas.toDataURL('image/jpeg', 0.35);
        relayPort.postMessage({
          role: 'popout',
          type: 'AMBIENT_RELAY_FRAME',
          frame: { width: 32, height: 18, dataUrl, timestamp: Date.now() }
        });
      } catch {
        // Ignore frame relay errors.
      }
    }
  });

  ext.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'VYP_POPOUT_COMMAND') {
      postToBridge(msg.action, msg.payload || {});
      if (msg.action === 'PLAY') postYtApi('playVideo');
    }
  });

  returnBtn.addEventListener('click', () => {
    ext.runtime.sendMessage({ type: 'POPOUT_CLOSE', restoreEmbedded: true }).catch(() => {});
  });

  nativeBtn.addEventListener('click', () => {
    ext.runtime.sendMessage({
      type: 'POPOUT_OPEN',
      payload: {
        videoId,
        playlistId,
        currentTime: startTime,
        forceNativeWatch: true
      }
    }).catch(() => {});
  });

  init().catch(() => {});
})();
