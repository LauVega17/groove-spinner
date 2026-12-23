(() => {
  'use strict';

  const { ext, constants } = globalThis.VYP;
  const { AMBIENT_RESOLUTIONS, LIMITS } = constants;

  const isTopFrame = window === window.top;
  const isEmbedPath = /\/embed\//i.test(location.pathname);

  let mode = null; // 'embedded' | 'popout'
  let bridgeToken = null;
  let hostOrigin = '*';
  let active = false;

  let videoEl = null;
  let playerRoot = null;
  let ambientEnabled = true;
  let ambientConfig = {
    fps: 20,
    sampleResolution: 'medium',
    cropBlackBars: true
  };

  let sampleCanvas = null;
  let sampleCtx = null;
  // Etapa 3.5: canvas intermedio (GPU) para reescalar en dos pasos y sincronización por frame real.
  let midCanvas = null;
  let midCtx = null;
  let vfcVideo = null;
  let vfcPending = false;
  let newVideoFrame = true;
  let captureSuspended = false;
  let blackFrameStreak = 0;
  let frameCounter = 0;
  let cachedCrop = null; // { sx, sy, sw, sh }
  let lastCaptureTime = 0;
  let lastStateSent = 0;
  let stateIntervalId = null;
  let captureRafId = null;
  let ambientPort = null;
  let lastReportedError = null;
  let endedSentForSrc = false;
  let initApplied = false;

  function getVideoIdFromLocation() {
    try {
      const m = location.pathname.match(/\/embed\/([A-Za-z0-9_-]{11})/);
      if (m) return m[1];
      const v = new URLSearchParams(location.search).get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
    } catch {
      // Ignore.
    }
    return '';
  }

  function findPlayerElements() {
    videoEl = document.querySelector('video.html5-main-video') || document.querySelector('video');
    playerRoot = document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
    return videoEl;
  }

  function isShowingAd() {
    const root = playerRoot || document.querySelector('.html5-video-player');
    return Boolean(root && root.classList.contains('ad-showing'));
  }

  function detectEmbedError() {
    const errEl = document.querySelector('.ytp-error, .ytp-error-content');
    if (!errEl) return null;
    const style = window.getComputedStyle(errEl);
    if (style.display === 'none' || style.visibility === 'hidden') return null;
    const text = (errEl.textContent || '').trim();
    if (!text) return null;

    if (/153/.test(text)) return 153;
    if (/152/.test(text)) return 152;
    if (/150|101|reproducir en otros sitios|playback on other websites|video unavailable|no est[aá] disponible/i.test(text)) {
      return 150;
    }
    if (/private|privad/i.test(text)) return 150;
    return 2;
  }

  function getTrackMetadata() {
    let title = '';
    let author = '';
    const titleEl =
      document.querySelector('.ytp-title-link') ||
      document.querySelector('h1.ytd-watch-metadata yt-formatted-string') ||
      document.querySelector('#title h1 yt-formatted-string');
    if (titleEl && titleEl.textContent) {
      title = titleEl.textContent.trim();
    } else if (document.title) {
      title = document.title.replace(/\s*-\s*YouTube$/i, '').trim();
    }
    const authorEl =
      document.querySelector('.ytp-title-expanded-heading a') ||
      document.querySelector('#owner #channel-name a') ||
      document.querySelector('ytd-channel-name a');
    if (authorEl && authorEl.textContent) {
      author = authorEl.textContent.trim();
    }
    return { title, author };
  }

  function postToHost(type, payload, transfer = []) {
    if (mode !== 'embedded' || !bridgeToken) return;
    try {
      const msg = {
        source: 'vyp-yt-bridge',
        bridgeToken,
        type,
        payload
      };
      window.parent.postMessage(msg, hostOrigin || '*', transfer);
    } catch {
      // Host frame may have navigated away.
    }
  }

  function reportState(force = false, extra = {}) {
    if (!active) return;
    const now = performance.now();
    if (!force && now - lastStateSent < 220) return;
    lastStateSent = now;

    const v = findPlayerElements();
    const ad = isShowingAd();
    const errorCode = detectEmbedError();
    if (errorCode !== null) lastReportedError = errorCode;
    const meta = getTrackMetadata();

    const state = {
      videoId: getVideoIdFromLocation(),
      paused: v ? v.paused : true,
      currentTime: v && Number.isFinite(v.currentTime) ? v.currentTime : 0,
      duration: v && Number.isFinite(v.duration) ? v.duration : 0,
      volume: v && Number.isFinite(v.volume) ? v.volume : 0.8,
      muted: v ? Boolean(v.muted) : false,
      playbackRate: v && Number.isFinite(v.playbackRate) ? v.playbackRate : 1.0,
      preservesPitch: v ? v.preservesPitch !== false : true,
      ended: Boolean(extra.ended),
      isAd: ad,
      errorCode: errorCode ?? lastReportedError,
      title: meta.title,
      author: meta.author
    };

    if (mode === 'embedded') {
      postToHost('STATE_UPDATE', state);
    } else if (mode === 'popout') {
      ext.runtime.sendMessage({
        type: 'POPOUT_STATE_UPDATE',
        state
      }).catch(() => {});
    }
  }

  function applyPreservesPitch(video, preserve) {
    if (!video) return;
    const flag = Boolean(preserve);
    if ('preservesPitch' in video) video.preservesPitch = flag;
    if ('mozPreservesPitch' in video) video.mozPreservesPitch = flag;
    if ('webkitPreservesPitch' in video) video.webkitPreservesPitch = flag;
  }

  function executeCommand(action, payload = {}) {
    const v = findPlayerElements();
    switch (action) {
      case 'PLAY': {
        if (!v) return;
        const p = v.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            // Autoplay blocked (NotAllowedError) - keep paused and report state.
            reportState(true);
          });
        }
        break;
      }
      case 'PAUSE': {
        if (v) v.pause();
        reportState(true);
        break;
      }
      case 'TOGGLE_PLAY': {
        if (!v) return;
        if (v.paused) {
          const p = v.play();
          if (p && typeof p.catch === 'function') p.catch(() => reportState(true));
        } else {
          v.pause();
        }
        reportState(true);
        break;
      }
      case 'SEEK': {
        if (!v) return;
        const t = Number(payload.time ?? payload.currentTime);
        if (Number.isFinite(t)) {
          const max = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : t;
          v.currentTime = Math.max(0, Math.min(max, t));
          endedSentForSrc = false;
        }
        reportState(true);
        break;
      }
      case 'SET_VOLUME': {
        if (!v) return;
        const vol = Number(payload.volume);
        if (Number.isFinite(vol)) {
          v.volume = Math.max(0, Math.min(1, vol));
          if (vol > 0 && v.muted) v.muted = false;
        }
        reportState(true);
        break;
      }
      case 'SET_MUTED': {
        if (!v) return;
        v.muted = Boolean(payload.muted);
        reportState(true);
        break;
      }
      case 'SET_RATE': {
        if (!v) return;
        const r = Number(payload.playbackRate ?? payload.rate);
        if (Number.isFinite(r)) {
          v.playbackRate = Math.max(LIMITS.minRate, Math.min(LIMITS.maxRate, r));
        }
        reportState(true);
        break;
      }
      case 'SET_PRESERVES_PITCH': {
        if (!v) return;
        applyPreservesPitch(v, payload.preservesPitch);
        reportState(true);
        break;
      }
      case 'CONFIGURE_AMBIENT': {
        if (payload && typeof payload === 'object') {
          ambientConfig = { ...ambientConfig, ...payload };
          if (payload.enabled !== undefined) {
            ambientEnabled = Boolean(payload.enabled);
          }
          cachedCrop = null;
        }
        break;
      }
      case 'SET_AMBIENT_ENABLED': {
        ambientEnabled = Boolean(payload.enabled);
        break;
      }
      case 'REQUEST_STATE': {
        reportState(true);
        break;
      }
      default:
        break;
    }
  }

  function detectBlackBars(data, w, h) {
    const threshold = 16;
    const isRowDark = (y) => {
      let sum = 0;
      const stride = w * 4;
      const offset = y * stride;
      for (let x = 0; x < w; x += 1) {
        const i = offset + x * 4;
        sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      }
      return sum / w < threshold;
    };
    const isColDark = (x) => {
      let sum = 0;
      const stride = w * 4;
      for (let y = 0; y < h; y += 1) {
        const i = y * stride + x * 4;
        sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      }
      return sum / h < threshold;
    };

    const maxTrimY = Math.floor(h * 0.25);
    const maxTrimX = Math.floor(w * 0.25);
    let top = 0;
    let bottom = h - 1;
    let left = 0;
    let right = w - 1;

    while (top < maxTrimY && isRowDark(top)) top += 1;
    while (bottom > h - 1 - maxTrimY && isRowDark(bottom)) bottom -= 1;
    while (left < maxTrimX && isColDark(left)) left += 1;
    while (right > w - 1 - maxTrimX && isColDark(right)) right -= 1;

    const sx = left;
    const sy = top;
    const sw = Math.max(4, right - left + 1);
    const sh = Math.max(4, bottom - top + 1);

    // Smooth crop rectangle transitions.
    if (!cachedCrop) {
      cachedCrop = { sx, sy, sw, sh };
    } else {
      cachedCrop = {
        sx: cachedCrop.sx * 0.7 + sx * 0.3,
        sy: cachedCrop.sy * 0.7 + sy * 0.3,
        sw: cachedCrop.sw * 0.7 + sw * 0.3,
        sh: cachedCrop.sh * 0.7 + sh * 0.3
      };
    }
    return cachedCrop;
  }

  function ensureSampleCanvas(w, h) {
    if (!sampleCanvas) {
      sampleCanvas = document.createElement('canvas');
      sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (sampleCanvas.width !== w || sampleCanvas.height !== h) {
      sampleCanvas.width = w;
      sampleCanvas.height = h;
      cachedCrop = null;
    }
  }

  // Reescalado de calidad: bajar de 1080p a ~160×90 en un solo paso con filtro bilineal
  // saltea casi todos los píxeles (aliasing => el glow "centellea"). Primero bajamos a 2× el
  // tamaño final en un canvas GPU (rápido, sin readback del frame completo) y después al
  // tamaño final. Con imageSmoothingQuality 'high' Chrome usa mipmaps.
  function drawVideoToSample(v, w, h) {
    sampleCtx.imageSmoothingEnabled = true;
    sampleCtx.imageSmoothingQuality = 'high';
    const vw = v.videoWidth || 0;
    const vh = v.videoHeight || 0;
    if (vw > w * 3 && vh > h * 3) {
      const mw = w * 2;
      const mh = h * 2;
      if (!midCanvas) {
        midCanvas = document.createElement('canvas');
        midCtx = midCanvas.getContext('2d');
      }
      if (midCtx) {
        if (midCanvas.width !== mw || midCanvas.height !== mh) {
          midCanvas.width = mw;
          midCanvas.height = mh;
        }
        midCtx.imageSmoothingEnabled = true;
        midCtx.imageSmoothingQuality = 'high';
        midCtx.drawImage(v, 0, 0, mw, mh);
        sampleCtx.drawImage(midCanvas, 0, 0, w, h);
        return;
      }
    }
    sampleCtx.drawImage(v, 0, 0, w, h);
  }

  // requestVideoFrameCallback: muestreamos sólo cuando hay un frame de video NUEVO (sin
  // duplicados ni saltos por desfasaje con requestAnimationFrame). Si el navegador no lo
  // soporta, o no dispara, se cae al muestreo por tiempo de siempre.
  function armVideoFrameCallback(v) {
    if (typeof v.requestVideoFrameCallback !== 'function') return false;
    if (vfcVideo !== v) {
      vfcVideo = v;
      vfcPending = false;
    }
    if (!vfcPending) {
      vfcPending = true;
      try {
        v.requestVideoFrameCallback(() => {
          vfcPending = false;
          newVideoFrame = true;
        });
      } catch {
        vfcPending = false;
        return false;
      }
    }
    return true;
  }

  function isMostlyBlack(data) {
    let total = 0;
    const step = 16; // sample every 4th pixel
    let count = 0;
    for (let i = 0; i < data.length; i += step) {
      total += data[i] + data[i + 1] + data[i + 2];
      count += 1;
    }
    return count > 0 && total / (count * 3) < 2;
  }

  function captureLoop(now) {
    if (!active) return;
    captureRafId = requestAnimationFrame(captureLoop);

    if (!ambientEnabled || captureSuspended || document.visibilityState === 'hidden') return;
    const v = findPlayerElements();
    if (!v || v.paused || v.ended || v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) return;

    const fps = Math.max(LIMITS.minFps, Math.min(LIMITS.maxFps, Number(ambientConfig.fps) || 20));
    // Pequeña tolerancia (2,5 ms) para que a 60 fps (16,67 ms) un rAF de 60 Hz no saltee frames.
    const interval = Math.max(0, 1000 / fps - 2.5);
    const hasVfc = armVideoFrameCallback(v);
    if (now - lastCaptureTime < interval) return;
    if (hasVfc && !newVideoFrame && now - lastCaptureTime < 500) return;
    newVideoFrame = false;
    lastCaptureTime = now;

    if (mode === 'embedded') {
      const res = AMBIENT_RESOLUTIONS[ambientConfig.sampleResolution] || AMBIENT_RESOLUTIONS.medium;
      ensureSampleCanvas(res.width, res.height);
      if (!sampleCtx) return;

      try {
        drawVideoToSample(v, res.width, res.height);
        const img = sampleCtx.getImageData(0, 0, res.width, res.height);
        if (isMostlyBlack(img.data)) {
          blackFrameStreak += 1;
          // ~3,75 s de negro (antes 45 frames a 12 fps); en fps mayores el umbral escala.
          if (blackFrameStreak > Math.round(fps * 3.75)) {
            captureSuspended = true;
            return;
          }
        } else {
          blackFrameStreak = 0;
        }

        frameCounter += 1;
        let cropRect = cachedCrop;
        if (ambientConfig.cropBlackBars) {
          if (!cropRect || frameCounter % 15 === 0) {
            cropRect = detectBlackBars(img.data, res.width, res.height);
          }
        } else {
          cropRect = { sx: 0, sy: 0, sw: res.width, sh: res.height };
        }

        const copy = new Uint8ClampedArray(img.data);
        postToHost(
          'AMBIENT_FRAME',
          {
            width: res.width,
            height: res.height,
            buffer: copy.buffer,
            cropRect: {
              sx: cropRect.sx / res.width,
              sy: cropRect.sy / res.height,
              sw: cropRect.sw / res.width,
              sh: cropRect.sh / res.height
            },
            timestamp: Date.now()
          },
          [copy.buffer]
        );
      } catch {
        // SecurityError (DRM / tainted canvas) — suspend capture silently without breaking playback.
        captureSuspended = true;
      }
    } else if (mode === 'popout' && ambientPort) {
      const w = 32;
      const h = 18;
      ensureSampleCanvas(w, h);
      if (!sampleCtx) return;
      try {
        sampleCtx.drawImage(v, 0, 0, w, h);
        const dataUrl = sampleCanvas.toDataURL('image/jpeg', 0.35);
        ambientPort.postMessage({
          role: 'popout',
          type: 'AMBIENT_RELAY_FRAME',
          frame: {
            width: w,
            height: h,
            dataUrl,
            timestamp: Date.now()
          }
        });
      } catch {
        captureSuspended = true;
      }
    }
  }

  function attachVideoListeners() {
    const v = findPlayerElements();
    if (!v || v.dataset.vypBound === '1') return;
    v.dataset.vypBound = '1';

    const onChange = () => reportState(true);
    v.addEventListener('play', onChange);
    v.addEventListener('pause', onChange);
    v.addEventListener('ratechange', onChange);
    v.addEventListener('volumechange', onChange);
    v.addEventListener('loadedmetadata', () => {
      endedSentForSrc = false;
      lastReportedError = null;
      captureSuspended = false;
      blackFrameStreak = 0;
      reportState(true);
    });
    v.addEventListener('ended', () => {
      if (isShowingAd()) return;
      if (endedSentForSrc) return;
      endedSentForSrc = true;
      reportState(true, { ended: true });
    });
    v.addEventListener('error', () => {
      reportState(true);
    });
  }

  function startBridge() {
    if (active) return;
    active = true;

    attachVideoListeners();
    stateIntervalId = setInterval(() => {
      attachVideoListeners();
      reportState(false);
    }, 350);

    if (captureRafId) cancelAnimationFrame(captureRafId);
    captureRafId = requestAnimationFrame(captureLoop);

    if (mode === 'embedded') {
      postToHost('BRIDGE_READY', {
        videoId: getVideoIdFromLocation(),
        canCaptureFrames: !captureSuspended
      });
    }
    reportState(true);
  }

  function connectPopoutRelay() {
    try {
      ambientPort = ext.runtime.connect({ name: 'ambient-relay' });
      if (!ambientPort) return;
      ambientPort.postMessage({ role: 'popout', type: 'REGISTER' });
      ambientPort.onDisconnect.addListener(() => {
        ambientPort = null;
      });
    } catch {
      ambientPort = null;
    }
  }

  // Case A: Embedded iframe inside an extension-injected host page.
  if (!isTopFrame && isEmbedPath) {
    window.addEventListener('message', (event) => {
      if (event.source !== window.parent) return;
      const data = event.data;
      if (!data || typeof data !== 'object' || data.source !== 'vyp-overlay') return;

      if (data.type === 'INIT' && data.bridgeToken) {
        bridgeToken = data.bridgeToken;
        hostOrigin = event.origin && event.origin !== 'null' ? event.origin : '*';
        mode = 'embedded';
        if (data.payload?.ambientConfig) {
          ambientConfig = { ...ambientConfig, ...data.payload.ambientConfig };
          ambientEnabled = data.payload.ambientConfig.enabled !== false;
        }
        startBridge();
        // El host reintenta INIT hasta recibir BRIDGE_READY: el estado inicial se aplica una sola vez.
        if (data.payload?.initialState && !initApplied) {
          initApplied = true;
          const init = data.payload.initialState;
          const v = findPlayerElements();
          if (v) {
            if (Number.isFinite(init.volume)) v.volume = Math.max(0, Math.min(1, init.volume));
            if (init.muted !== undefined) v.muted = Boolean(init.muted);
            if (Number.isFinite(init.playbackRate)) v.playbackRate = init.playbackRate;
            if (init.preservesPitch !== undefined) applyPreservesPitch(v, init.preservesPitch);
            if (Number.isFinite(init.currentTime) && init.currentTime > 1) {
              v.currentTime = init.currentTime;
            }
          }
        }
        return;
      }

      if (!bridgeToken || data.bridgeToken !== bridgeToken) return;
      executeCommand(data.type, data.payload || {});
    });

    // Handshake: este script se inyecta en document_idle y puede cargar DESPUÉS del evento "load"
    // del iframe, con lo que el INIT del host se perdería. Avisamos que estamos listos.
    try {
      window.parent.postMessage({ source: 'vyp-yt-bridge', type: 'BRIDGE_HELLO' }, '*');
    } catch {
      // Ignore.
    }
    return;
  }

  // Case B: Top-level YouTube tab — check strictly if this tab IS the registered popoutTabId.
  // On any normal YouTube tab opened by the user, exit immediately with zero overhead.
  if (isTopFrame) {
    ext.runtime
      .sendMessage({ type: 'GET_TAB_ROLE' })
      .then((role) => {
        if (!role || !role.isPopout) return;
        mode = 'popout';
        connectPopoutRelay();
        ext.runtime.onMessage.addListener((msg) => {
          if (msg && msg.type === 'VYP_POPOUT_COMMAND') {
            executeCommand(msg.action, msg.payload || {});
          }
        });
        startBridge();
      })
      .catch(() => {
        // Not a popout tab or extension reloaded — do nothing.
      });
  }
})();
