(() => {
  'use strict';

  const { constants, utils, storage } = globalThis.VYP;
  const {
    STORAGE_KEYS,
    DEFAULT_SETTINGS,
    DEFAULT_AMBIENT_CONFIG,
    DEFAULT_AMBIENT_LAYERS,
    AMBIENT_MODES,
    AMBIENT_LIGHT_SOURCES,
    AMBIENT_BLEND_MODES,
    AMBIENT_RESOLUTIONS,
    LIMITS
  } = constants;
  const { clamp } = utils;

  const $ = (id) => document.getElementById(id);

  const themeSelect = $('themeSelect');
  const vinylSizeInput = $('vinylSizeInput');
  const vinylSizeVal = $('vinylSizeVal');
  const videoZoomInput = $('videoZoomInput');
  const videoZoomVal = $('videoZoomVal');
  const groovesInput = $('groovesInput');
  const groovesVal = $('groovesVal');
  const showTonearmCheck = $('showTonearmCheck');
  const sleeveBlurCheck = $('sleeveBlurCheck');
  const autoHideFsCheck = $('autoHideFsCheck');
  const excludedHostsInput = $('excludedHostsInput');
  const lookCodeInput = $('lookCodeInput');
  const exportLookBtn = $('exportLookBtn');
  const importLookBtn = $('importLookBtn');
  const exportJsonBtn = $('exportJsonBtn');
  const importJsonInput = $('importJsonInput');
  const clearPositionsBtn = $('clearPositionsBtn');
  const saveBtn = $('saveBtn');
  const statusText = $('statusText');

  const VALID_MODES = new Set(AMBIENT_MODES.map((m) => m.id));
  const VALID_SOURCES = new Set(AMBIENT_LIGHT_SOURCES.map((s) => s.id));
  const VALID_BLENDS = new Set(AMBIENT_BLEND_MODES.map((b) => b.id));
  const VALID_RES = new Set(Object.keys(AMBIENT_RESOLUTIONS));

  let settings = null;
  let ambientConfig = null;

  function setStatus(msg) {
    statusText.textContent = msg || '';
  }

  function sanitizeAmbient(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const layers = {};
    for (const key of Object.keys(DEFAULT_AMBIENT_LAYERS)) {
      layers[key] = src.layers && typeof src.layers[key] === 'boolean'
        ? src.layers[key]
        : DEFAULT_AMBIENT_LAYERS[key];
    }
    return {
      ...DEFAULT_AMBIENT_CONFIG,
      enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_AMBIENT_CONFIG.enabled,
      mode: VALID_MODES.has(src.mode) ? src.mode : DEFAULT_AMBIENT_CONFIG.mode,
      preset: typeof src.preset === 'string' ? src.preset.slice(0, 24) : DEFAULT_AMBIENT_CONFIG.preset,
      lightSource: VALID_SOURCES.has(src.lightSource) ? src.lightSource : DEFAULT_AMBIENT_CONFIG.lightSource,
      blendMode: VALID_BLENDS.has(src.blendMode) ? src.blendMode : DEFAULT_AMBIENT_CONFIG.blendMode,
      intensity: clamp(src.intensity, LIMITS.minIntensity, LIMITS.maxIntensity, DEFAULT_AMBIENT_CONFIG.intensity),
      radiusPct: clamp(src.radiusPct, LIMITS.minRadius, LIMITS.maxRadius, DEFAULT_AMBIENT_CONFIG.radiusPct),
      rotationCoupling: clamp(src.rotationCoupling, LIMITS.minCoupling, LIMITS.maxCoupling, DEFAULT_AMBIENT_CONFIG.rotationCoupling),
      sceneSensitivity: clamp(src.sceneSensitivity, LIMITS.minSceneSensitivity, LIMITS.maxSceneSensitivity, DEFAULT_AMBIENT_CONFIG.sceneSensitivity),
      layers,
      fps: Math.round(clamp(src.fps, LIMITS.minFps, LIMITS.maxFps, DEFAULT_AMBIENT_CONFIG.fps)),
      sampleResolution: VALID_RES.has(src.sampleResolution) ? src.sampleResolution : DEFAULT_AMBIENT_CONFIG.sampleResolution,
      smoothing: clamp(src.smoothing, 0, 1, DEFAULT_AMBIENT_CONFIG.smoothing),
      antiFlicker: typeof src.antiFlicker === 'boolean' ? src.antiFlicker : DEFAULT_AMBIENT_CONFIG.antiFlicker,
      cropBlackBars: typeof src.cropBlackBars === 'boolean' ? src.cropBlackBars : DEFAULT_AMBIENT_CONFIG.cropBlackBars,
      dither: typeof src.dither === 'boolean' ? src.dither : DEFAULT_AMBIENT_CONFIG.dither,
      lightsOut: typeof src.lightsOut === 'boolean' ? src.lightsOut : DEFAULT_AMBIENT_CONFIG.lightsOut,
      rangePct: clamp(src.rangePct, LIMITS.minRange, LIMITS.maxRange, DEFAULT_AMBIENT_CONFIG.rangePct),
      blurPx: Math.round(clamp(src.blurPx, LIMITS.minBlur, LIMITS.maxBlur, DEFAULT_AMBIENT_CONFIG.blurPx)),
      opacity: clamp(src.opacity, 0, 1, DEFAULT_AMBIENT_CONFIG.opacity),
      brightness: Math.round(clamp(src.brightness, LIMITS.minBrightness, LIMITS.maxBrightness, DEFAULT_AMBIENT_CONFIG.brightness)),
      saturation: Math.round(clamp(src.saturation, LIMITS.minSaturation, LIMITS.maxSaturation, DEFAULT_AMBIENT_CONFIG.saturation)),
      contrast: Math.round(clamp(src.contrast, LIMITS.minContrast, LIMITS.maxContrast, DEFAULT_AMBIENT_CONFIG.contrast))
    };
  }

  function encodeLook(cfg) {
    const payload = JSON.stringify({ v: 1, ambient: sanitizeAmbient(cfg) });
    const bytes = new TextEncoder().encode(payload);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    return `GSL1:${btoa(bin)}`;
  }

  function decodeLook(code) {
    const raw = String(code || '').trim();
    if (!raw.startsWith('GSL1:')) throw new Error('Código inválido (debe empezar con GSL1:).');
    const bin = atob(raw.slice(5).trim());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || parsed.v !== 1 || !parsed.ambient) throw new Error('Versión de código no soportada.');
    return sanitizeAmbient(parsed.ambient);
  }

  function syncLabels() {
    vinylSizeVal.textContent = String(vinylSizeInput.value);
    videoZoomVal.textContent = String(videoZoomInput.value);
    groovesVal.textContent = String(groovesInput.value);
    document.body.dataset.theme = themeSelect.value === 'lain' ? 'lain' : 'vinyl';
  }

  function populate() {
    themeSelect.value = settings.theme === 'lain' ? 'lain' : 'vinyl';
    vinylSizeInput.value = String(clamp(settings.vinylSizePx, 120, 260, 180));
    videoZoomInput.value = String(clamp(settings.videoZoomPct, LIMITS.minZoom, LIMITS.maxZoom, 110));
    groovesInput.value = String(Math.round(clamp(settings.groovesOpacity, 0, 1, 0.25) * 100));
    showTonearmCheck.checked = settings.showTonearm !== false;
    sleeveBlurCheck.checked = Boolean(settings.sleeveBlur);
    autoHideFsCheck.checked = Boolean(settings.autoHideOnFullscreen);
    excludedHostsInput.value = (Array.isArray(settings.excludedHosts) ? settings.excludedHosts : []).join('\n');
    syncLabels();
  }

  async function init() {
    const all = await storage.getAll();
    settings = { ...DEFAULT_SETTINGS, ...all.settings };
    ambientConfig = sanitizeAmbient(all.ambientConfig);
    populate();

    for (const el of [themeSelect, vinylSizeInput, videoZoomInput, groovesInput]) {
      el.addEventListener('input', syncLabels);
      el.addEventListener('change', syncLabels);
    }

    saveBtn.addEventListener('click', async () => {
      const excludedHosts = excludedHostsInput.value
        .split(/[\n,]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      settings = await storage.patchSection(STORAGE_KEYS.settings, {
        theme: themeSelect.value === 'lain' ? 'lain' : 'vinyl',
        vinylSizePx: Math.round(clamp(vinylSizeInput.value, 120, 260, 180)),
        videoZoomPct: Math.round(clamp(videoZoomInput.value, LIMITS.minZoom, LIMITS.maxZoom, 110)),
        groovesOpacity: clamp(Number(groovesInput.value) / 100, 0, 1, 0.25),
        showTonearm: Boolean(showTonearmCheck.checked),
        sleeveBlur: Boolean(sleeveBlurCheck.checked),
        autoHideOnFullscreen: Boolean(autoHideFsCheck.checked),
        excludedHosts: Array.from(new Set(excludedHosts))
      });
      setStatus('Cambios guardados.');
    });

    exportLookBtn.addEventListener('click', async () => {
      const fresh = await storage.getSection(STORAGE_KEYS.ambientConfig);
      ambientConfig = sanitizeAmbient(fresh);
      const code = encodeLook(ambientConfig);
      lookCodeInput.value = code;
      lookCodeInput.select();
      try {
        await navigator.clipboard.writeText(code);
        setStatus('Código generado y copiado al portapapeles.');
      } catch {
        setStatus('Código generado. Copialo desde el campo.');
      }
    });

    importLookBtn.addEventListener('click', async () => {
      try {
        const next = decodeLook(lookCodeInput.value);
        ambientConfig = await storage.setSection(STORAGE_KEYS.ambientConfig, next);
        setStatus('Look de Ambient Light importado correctamente.');
      } catch (err) {
        setStatus(err?.message || 'No se pudo importar el código.');
      }
    });

    exportJsonBtn.addEventListener('click', async () => {
      const allData = await storage.getAll();
      const backup = {
        v: 1,
        exportedAt: new Date().toISOString(),
        settings: allData.settings,
        ambientConfig: sanitizeAmbient(allData.ambientConfig),
        localPlaylists: Array.isArray(allData.localPlaylists) ? allData.localPlaylists : []
      };
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'groove-spinner-backup.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus('Respaldo JSON descargado.');
    });

    importJsonInput.addEventListener('change', async () => {
      const file = importJsonInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (!data || typeof data !== 'object' || data.v !== 1) {
          throw new Error('Archivo de respaldo no compatible.');
        }
        if (data.settings && typeof data.settings === 'object') {
          settings = await storage.patchSection(STORAGE_KEYS.settings, {
            ...DEFAULT_SETTINGS,
            ...data.settings
          });
        }
        if (data.ambientConfig && typeof data.ambientConfig === 'object') {
          ambientConfig = await storage.setSection(STORAGE_KEYS.ambientConfig, sanitizeAmbient(data.ambientConfig));
        }
        if (Array.isArray(data.localPlaylists)) {
          await storage.setSection(STORAGE_KEYS.localPlaylists, data.localPlaylists.slice(0, 100));
        }
        populate();
        setStatus('Respaldo importado correctamente.');
      } catch (err) {
        setStatus(err?.message || 'Error al importar JSON.');
      } finally {
        importJsonInput.value = '';
      }
    });

    clearPositionsBtn.addEventListener('click', async () => {
      await storage.setSection(STORAGE_KEYS.trackPositions, {});
      setStatus('Posiciones guardadas eliminadas.');
    });
  }

  init().catch((err) => setStatus(err?.message || 'Error al cargar opciones.'));
})();
