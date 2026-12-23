(() => {
  'use strict';

  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    excludedHosts: [],
    vinylSideY: 50,
    vinylPos: null, // Etapa 7l: { x: 0..1, y: 0..1 } o null (anclado a la derecha)
    vinylSizePx: 180,
    videoZoomPct: 110,
    groovesOpacity: 0.25,
    speedStep: 0.1,
    autoHideOnFullscreen: true,
    sleeveBlur: true,
    sleeveOpacity: 0.14,
    theme: 'vinyl', // 'vinyl' | 'lain'
    discStowed: false, // disco guardado dentro del sobre
    hiddenOnly: false, // Etapa 2: oculta el vinilo sin cortar el audio
    showTonearm: true // Etapa 4: mostrar/ocultar brazo del tocadiscos
  });

  // Capas del Ambient Light (se guardan como objeto en ambientConfig.layers).
  const AMBIENT_LAYERS = Object.freeze([
    { id: 'far', label: 'Glow lejano' },
    { id: 'near', label: 'Halo cercano' },
    { id: 'rim', label: 'Rim light' },
    { id: 'sleeve', label: 'Derrame en sobre' },
    { id: 'sweep', label: 'Barrido especular' }
  ]);

  const DEFAULT_AMBIENT_LAYERS = Object.freeze({
    far: true,
    near: true,
    rim: true,
    sleeve: true,
    sweep: true
  });

  const DEFAULT_AMBIENT_CONFIG = Object.freeze({
    enabled: true,
    mode: 'vinyl-halo',
    preset: 'normal',
    // Fuente de luz (Etapa 3.5): 'video' = proyección del frame real (calidad nueva),
    // 'sectors' = modelo clásico de 36 colores por sector angular.
    lightSource: 'video',
    // Etapa 3.6 (bug 4): mezcla manual ('screen' = aditiva para fondos oscuros, 'normal' = visible en fondos claros).
    blendMode: 'screen',
    // Controles nuevos (Parte A).
    intensity: 0.62,
    radiusPct: 100,
    rotationCoupling: 0.7,
    sceneSensitivity: 0.55,
    layers: DEFAULT_AMBIENT_LAYERS,
    // Muestreo / temporalidad.
    fps: 20,
    sampleResolution: 'medium',
    smoothing: 0.78,
    antiFlicker: true,
    cropBlackBars: true,
    // Etapa 3: dithering separado del blur y velo más fuerte en Cine.
    dither: true,
    lightsOut: false,
    // Compatibilidad y ajuste fino heredado.
    rangePct: 100,
    blurPx: 60,
    opacity: 0.62,
    brightness: 112,
    saturation: 140,
    contrast: 105
  });

  const DEFAULT_PLAYER_STATE = Object.freeze({
    mode: 'embedded',
    videoId: null,
    playlistId: null,
    title: '',
    author: '',
    thumbnailUrl: '',
    currentTime: 0,
    duration: 0,
    paused: true,
    volume: 0.8,
    muted: false,
    playbackRate: 1.0,
    preservesPitch: true,
    shuffle: false,
    repeat: 'none',
    rev: 0,
    ownerTabId: null
  });

  const DEFAULT_QUEUE_STATE = Object.freeze({
    items: [],
    currentIndex: -1,
    sourceLabel: ''
  });

  // Etapa 4: persistencia del temporizador para dormir entre pestañas.
  const DEFAULT_SLEEP_TIMER = Object.freeze({
    step: null, // null | 15 | 30 | 60 | 'track'
    endsAt: null // timestamp ms cuando step es numérico
  });

  // Etapa 10 (Store build): credenciales oficiales opcionales (cero claves hardcodeadas).
  const DEFAULT_API_CONFIG = Object.freeze({
    apiKey: '',
    oauthClientId: ''
  });

  // Etapa 10 (Store build, corto plazo): playlists locales sin API key ni cuenta.
  const DEFAULT_LOCAL_PLAYLISTS = Object.freeze([]);

  // Etapa 3.5: el frame muestreado ahora se usa como IMAGEN (proyección de video), no sólo
  // como fuente de estadísticas, así que la resolución subió (antes 24×14 / 48×27 / 96×54).
  const AMBIENT_RESOLUTIONS = Object.freeze({
    low: { width: 96, height: 54, label: 'Baja (96×54)' },
    medium: { width: 160, height: 90, label: 'Media (160×90)' },
    high: { width: 224, height: 126, label: 'Alta (224×126)' }
  });

  const AMBIENT_LIGHT_SOURCES = Object.freeze([
    { id: 'video', label: 'Video real (proyección)' },
    { id: 'sectors', label: 'Colores por sector (clásico)' }
  ]);

  const AMBIENT_BLEND_MODES = Object.freeze([
    { id: 'screen', label: 'Aditiva (screen — fondos oscuros)' },
    { id: 'normal', label: 'Normal (visible en fondos claros)' }
  ]);

  const AMBIENT_MODES = Object.freeze([
    { id: 'vinyl-halo', label: 'Halo del vinilo (luz desde el disco)' },
    { id: 'overlay-screen', label: 'Ambiente de pantalla (campo de color)' },
    { id: 'frame-glow', label: 'Borde de pantalla (edge glow)' },
    { id: 'cinema-veil', label: 'Cine (velo + luz perimetral)' }
  ]);

  const AMBIENT_PRESETS = Object.freeze({
    subtle: {
      label: 'Sutil',
      config: {
        ...DEFAULT_AMBIENT_CONFIG,
        preset: 'subtle',
        mode: 'vinyl-halo',
        intensity: 0.38,
        radiusPct: 78,
        rotationCoupling: 0.35,
        sceneSensitivity: 0.45,
        saturation: 118,
        fps: 14,
        sampleResolution: 'low',
        smoothing: 0.86,
        layers: { far: true, near: true, rim: true, sleeve: false, sweep: false }
      }
    },
    normal: {
      label: 'Normal',
      config: { ...DEFAULT_AMBIENT_CONFIG, preset: 'normal' }
    },
    cinema: {
      label: 'Cine',
      config: {
        ...DEFAULT_AMBIENT_CONFIG,
        preset: 'cinema',
        mode: 'cinema-veil',
        intensity: 0.8,
        radiusPct: 132,
        rotationCoupling: 0.8,
        sceneSensitivity: 0.6,
        saturation: 128,
        fps: 20,
        sampleResolution: 'medium',
        smoothing: 0.8,
        layers: { far: true, near: true, rim: true, sleeve: true, sweep: false }
      }
    },
    vibrant: {
      label: 'Vibrante',
      config: {
        ...DEFAULT_AMBIENT_CONFIG,
        preset: 'vibrant',
        mode: 'overlay-screen',
        intensity: 1.05,
        radiusPct: 150,
        rotationCoupling: 0.92,
        sceneSensitivity: 0.7,
        saturation: 190,
        fps: 24,
        sampleResolution: 'medium',
        smoothing: 0.66,
        layers: { far: true, near: true, rim: true, sleeve: true, sweep: true }
      }
    },
    wired: {
      label: 'Wired',
      config: {
        ...DEFAULT_AMBIENT_CONFIG,
        preset: 'wired',
        mode: 'cinema-veil',
        lightSource: 'video',
        blendMode: 'screen',
        intensity: 0.72,
        radiusPct: 120,
        rotationCoupling: 0.18,
        sceneSensitivity: 0.75,
        lightsOut: true,
        dither: true,
        brightness: 104,
        saturation: 165,
        contrast: 124,
        fps: 20,
        sampleResolution: 'medium',
        smoothing: 0.62,
        layers: { far: true, near: true, rim: true, sleeve: true, sweep: false }
      }
    }
  });

  const LIMITS = Object.freeze({
    minRate: 0.25,
    maxRate: 4.0,
    minZoom: 100,
    maxZoom: 150,
    minBlur: 0,
    maxBlur: 180,
    minFps: 1,
    maxFps: 60,
    minRange: 10,
    maxRange: 100,
    minBrightness: 50,
    maxBrightness: 200,
    minSaturation: 0,
    maxSaturation: 300,
    minContrast: 50,
    maxContrast: 200,
    minIntensity: 0,
    maxIntensity: 1.5,
    minRadius: 40,
    maxRadius: 220,
    minCoupling: 0,
    maxCoupling: 1,
    minSceneSensitivity: 0,
    maxSceneSensitivity: 1,
    degPerSecond: 36,
    timeSaveThrottleMs: 2000
  });

  const YOUTUBE_ORIGINS = Object.freeze([
    'https://www.youtube.com',
    'https://www.youtube-nocookie.com'
  ]);

  const SESSION_KEYS = Object.freeze({
    activeAudioTabId: 'vyp_activeAudioTabId',
    popoutTabId: 'vyp_popoutTabId',
    popoutWindowId: 'vyp_popoutWindowId',
    popoutMode: 'vyp_popoutMode',
    remoteTabId: 'vyp_remoteTabId'
  });

  const STORAGE_KEYS = Object.freeze({
    settings: 'settings',
    ambientConfig: 'ambientConfig',
    playerState: 'playerState',
    queueState: 'queueState',
    sleepTimer: 'sleepTimer',
    apiConfig: 'apiConfig',
    localPlaylists: 'localPlaylists',
    trackPositions: 'trackPositions'
  });

  // Etapa 7c: mapa videoId -> { time, updatedAt } (máx. 50 temas).
  const DEFAULT_TRACK_POSITIONS = Object.freeze({});

  function clamp(value, min, max, fallback = min) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function formatTime(seconds) {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }

  // Solo https y solo dominios de imágenes de YouTube/Google (el dominio exacto o un
  // subdominio: "evilytimg.com" ya no pasa por terminar en "ytimg.com").
  const IMAGE_HOSTS = ['ytimg.com', 'googleusercontent.com', 'ggpht.com'];

  function sanitizeImageUrl(url) {
    if (!url || typeof url !== 'string') return '';
    try {
      const trimmed = url.trim();
      const normalized = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
      const parsed = new URL(normalized);
      if (parsed.protocol !== 'https:') return '';
      const host = parsed.hostname.toLowerCase();
      const allowed = IMAGE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
      return allowed ? parsed.toString() : '';
    } catch {
      return '';
    }
  }

  function parsePlaylistIdInput(rawInput) {
    if (!rawInput || typeof rawInput !== 'string') return null;
    const value = rawInput.trim();
    if (!value) return null;
    try {
      const u = new URL(value);
      const list = u.searchParams.get('list');
      if (list && /^[A-Za-z0-9_-]{8,120}$/.test(list)) return list;
    } catch {
      // Not a URL, check raw ID below.
    }
    if (/^[A-Za-z0-9_-]{8,120}$/.test(value)) return value;
    return null;
  }

  function parseVideoIdInput(rawInput) {
    if (!rawInput || typeof rawInput !== 'string') return null;
    const value = rawInput.trim();
    if (!value) return null;
    try {
      const u = new URL(value);
      if (u.hostname.includes('youtu.be')) {
        const seg = u.pathname.replace('/', '').trim();
        if (/^[A-Za-z0-9_-]{11}$/.test(seg)) return seg;
      }
      const v = u.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const embedMatch = u.pathname.match(/\/embed\/([A-Za-z0-9_-]{11})/);
      if (embedMatch) return embedMatch[1];
    } catch {
      // Raw ID check.
    }
    if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;
    return null;
  }

  function buildEmbedUrl(videoId, { autoplay = false, start = 0 } = {}) {
    const safeId = encodeURIComponent(videoId || '');
    const params = new URLSearchParams({
      enablejsapi: '1',
      controls: '0',
      modestbranding: '1',
      rel: '0',
      playsinline: '1',
      iv_load_policy: '3',
      // Marcador para acotar las reglas DNR únicamente a los iframes de esta extensión.
      vyp: '1'
    });
    // Sin autoplay=1 el embed queda "cued": el <video> no tiene fuente y video.play() no hace nada.
    if (autoplay) params.set('autoplay', '1');
    const startSec = Math.floor(Number(start) || 0);
    if (startSec > 1) params.set('start', String(startSec));
    return `https://www.youtube.com/embed/${safeId}?${params.toString()}`;
  }

  globalThis.VYP = globalThis.VYP || {};
  globalThis.VYP.constants = {
    DEFAULT_SETTINGS,
    DEFAULT_AMBIENT_CONFIG,
    DEFAULT_PLAYER_STATE,
    DEFAULT_QUEUE_STATE,
    DEFAULT_SLEEP_TIMER,
    DEFAULT_API_CONFIG,
    DEFAULT_LOCAL_PLAYLISTS,
    DEFAULT_TRACK_POSITIONS,
    AMBIENT_RESOLUTIONS,
    AMBIENT_LIGHT_SOURCES,
    AMBIENT_BLEND_MODES,
    AMBIENT_MODES,
    AMBIENT_PRESETS,
    AMBIENT_LAYERS,
    DEFAULT_AMBIENT_LAYERS,
    LIMITS,
    YOUTUBE_ORIGINS,
    SESSION_KEYS,
    STORAGE_KEYS
  };
  globalThis.VYP.utils = {
    clamp,
    formatTime,
    sanitizeImageUrl,
    parsePlaylistIdInput,
    parseVideoIdInput,
    buildEmbedUrl
  };
})();
