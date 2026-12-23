(() => {
  'use strict';

  const { constants } = globalThis.VYP;
  const { DEFAULT_AMBIENT_CONFIG } = constants;
  const clamp = (v, min, max, fallback = min) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };

  const TAU = Math.PI * 2;
  const LUT_SIZE = 1024; // muestras angulares por vuelta (potencia de 2: se usa como máscara)
  const MAX_SAMPLES = 1200; // píxeles analizados por frame (independiente de la resolución)
  const RING_RADIUS = 48;
  const RING_CIRC = TAU * RING_RADIUS;

  // Etapa 3.5 — proyección de video. Magnificaciones de las capas escaladas del halo
  // (de la más grande a la más chica; 1 = el video a su tamaño dentro del disco) y cuánto de
  // la relación de aspecto 16:9 se conserva (0 = cuadrado, 1 = 16:9 completo). Comprimir un
  // poco el ancho hace que los bordes izquierdo/derecho del video lleguen al borde del glow.
  const GLOW_LAYERS = [3.4, 2.4, 1.7, 1.2];
  const GLOW_ASPECT_BLEND = 0.5;
  const GLOW_CANVAS_PX = 176; // lado del canvas del glow a escala 1 (se reduce con _adaptiveScale)
  const SCREEN_VIDEO_SCALE = 1.9; // alto del video proyectado sobre la pantalla / alto del viewport
  const SCREEN_ASPECT_BLEND = 0.65;
  const NO_CROP = Object.freeze({ sx: 0, sy: 0, sw: 1, sh: 1 });

  // Genera las paradas de un gradiente de máscara (sólo alfa) a partir de f(t), t en [0, 1].
  function maskStops(fn, steps) {
    const parts = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const a = Math.min(1, Math.max(0, fn(t)));
      parts.push(`rgba(0,0,0,${a.toFixed(3)}) ${(t * 100).toFixed(1)}%`);
    }
    return parts.join(',');
  }

  // ---------------------------------------------------------------------------
  // Color: sRGB <-> OKLab / OKLCH
  // ---------------------------------------------------------------------------
  const SRGB_TO_LIN = new Float32Array(256);
  for (let i = 0; i < 256; i += 1) {
    const s = i / 255;
    SRGB_TO_LIN[i] = s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }

  function linToSrgb(v) {
    const x = clamp(v, 0, 1);
    return x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
  }

  // out = [L, a, b]
  function rgbToOklab(r, g, b, out) {
    const lr = SRGB_TO_LIN[r | 0];
    const lg = SRGB_TO_LIN[g | 0];
    const lb = SRGB_TO_LIN[b | 0];

    const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
    const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
    const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

    const l_ = Math.cbrt(l);
    const m_ = Math.cbrt(m);
    const s_ = Math.cbrt(s);

    out[0] = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
    out[1] = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
    out[2] = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
    return out;
  }

  // Devuelve [r, g, b] 0..255. Si el color sale de gamut, baja chroma en OKLCH.
  function oklchToRgb(L, C, h, out) {
    let c = Math.max(0, C);
    let r = 0;
    let g = 0;
    let b = 0;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const a = c * Math.cos(h);
      const bb = c * Math.sin(h);
      const l_ = L + 0.3963377774 * a + 0.2158037573 * bb;
      const m_ = L - 0.1055613458 * a - 0.0638541728 * bb;
      const s_ = L - 0.0894841775 * a - 1.291485548 * bb;
      const l = l_ * l_ * l_;
      const m = m_ * m_ * m_;
      const s = s_ * s_ * s_;

      const lr = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
      const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
      const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

      r = linToSrgb(lr) * 255;
      g = linToSrgb(lg) * 255;
      b = linToSrgb(lb) * 255;

      const inGamut =
        lr >= -0.001 && lr <= 1.001 &&
        lg >= -0.001 && lg <= 1.001 &&
        lb >= -0.001 && lb <= 1.001;
      if (inGamut) break;
      c *= 0.82;
    }
    out[0] = clamp(r, 0, 255);
    out[1] = clamp(g, 0, 255);
    out[2] = clamp(b, 0, 255);
    return out;
  }

  function smoothstep(a, b, x) {
    const t = clamp((x - a) / (b - a || 1e-6), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function rgba(c, alpha) {
    return `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${clamp(alpha, 0, 1).toFixed(3)})`;
  }

  // ---------------------------------------------------------------------------
  // Motor
  // ---------------------------------------------------------------------------
  class AmbientEngine {
    constructor() {
      this.config = {
        ...DEFAULT_AMBIENT_CONFIG,
        layers: { ...DEFAULT_AMBIENT_CONFIG.layers }
      };

      this.active = false;
      this.hidden = false;
      this.visible = false;

      this.paused = true;
      this.playbackRate = 1;
      this.angle = 0;
      this._lastDiscInput = null;
      this.coupling = DEFAULT_AMBIENT_CONFIG.rotationCoupling;

      this.geometry = {
        centerX: window.innerWidth - 90,
        centerY: window.innerHeight / 2,
        discSize: 180,
        zoom: 1.1,
        sleeveRect: null
      };
      this.haloRadius = 225;
      // Etapa 3.5: 'video' proyecta el frame real; 'sectors' es el modelo clásico.
      this.lightSource = DEFAULT_AMBIENT_CONFIG.lightSource === 'sectors' ? 'sectors' : 'video';
      this.rawCanvas = null;
      this.rawCtx = null;
      this.smoothCanvas = null;
      this.smoothCtx = null;
      this.hasVideoFrame = false;
      this._crop = NO_CROP;
      this._lastProjTs = 0;
      this._lastWasCut = false;
      this._glowVisible = false;
      this._screenVideoVisible = false;
      this._glowCssSize = 500;
      this.glowCanvas = null;
      this.glowCtx = null;
      this.glowDitherEl = null;
      this._screenMask = 'none';
      this._screenBlurPx = 30;
      this.sectorCount = 36;
      this.maxSamples = MAX_SAMPLES;

      // Estado de color
      this.current = []; // [{L,a,b}] por sector
      this.target = [];
      this.previousTarget = [];
      this.hasColors = false;
      this.meanL = 0.35;
      this.darkFactor = 1;
      this.dominantRgb = [255, 70, 95];
      this.spillRgb = [255, 70, 95];
      this.lut = new Uint8Array(LUT_SIZE * 3);
      // LUT con suavizado angular fuerte para screenCanvas (elimina rayos radiales).
      this.screenLut = new Uint8Array(LUT_SIZE * 3);
      this.rimRgb = new Uint8Array(72 * 3);
      this._tmpRgb = [0, 0, 0];
      this._tmpLab = [0, 0, 0];
      this._lastAnalysisTs = 0;
      this._lastFrameAt = 0;

      // Etapa 3: rendimiento adaptativo y ahorro en escenas estáticas.
      this._staticFrames = 0;
      this._staticMode = false;
      this._paintCostMs = 0;
      this._adaptiveScale = 1;
      this._lastAdaptiveAdjust = 0;
      this._lastIngestTs = 0;
      this._perfSamples = 0;
      this._perfMaxMs = 0;
      this._skippedStaticFrames = 0;

      // Fade / inercia
      this.fade = 1;
      this.fadeTarget = 1;
      this.sweepAngle = 0;
      this.sweepVel = 0;
      this.sweepTarget = 0;

      this.reducedMotion = false;
      try {
        this._motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
        this.reducedMotion = this._motionQuery.matches;
        const onMotion = (e) => {
          this.reducedMotion = e.matches;
          this.coupling = this._computeCoupling();
          this._writeRotorTransform(true);
          this._applyStyles();
        };
        if (this._motionQuery.addEventListener) this._motionQuery.addEventListener('change', onMotion);
        else if (this._motionQuery.addListener) this._motionQuery.addListener(onMotion);
      } catch {
        // matchMedia no disponible: seguimos con movimiento normal.
      }

      // DOM
      this.container = null;
      this.veilEl = null;
      this.screenCanvas = null;
      this.screenCtx = null;
      this.ditherEl = null;
      this._ditherUrl = null;
      this.rotor = null;
      this.farCanvas = null;
      this.farCtx = null;
      this.nearCanvas = null;
      this.nearCtx = null;
      this.rimEl = null;
      this.sweepEl = null;
      this.spillEl = null;
      this.frameEl = null;

      // Mapas precalculados
      this.nearMap = null;
      this.farMap = null;
      this.screenMap = null;
      this._mapsKey = '';

      // Relay (pop-out)
      this.relayCanvas = document.createElement('canvas');
      this.relayCanvas.width = 32;
      this.relayCanvas.height = 18;
      this.relayCtx = this.relayCanvas.getContext('2d', { willReadFrequently: true });
      this.relayImage = new Image();
      this.relayImage.decoding = 'async';
      this.relayImage.onload = () => this._ingestRelayPixels();

      // Loop
      this.rafId = null;
      this._lastTick = 0;
      this._lastRot = null;
      this._lastSweepRot = null;

      this._boundResize = () => {
        this._buildScreenMap();
        this._layout();
        this._paint();
      };
      window.addEventListener('resize', this._boundResize, { passive: true });
    }

    // -----------------------------------------------------------------------
    // Ciclo de vida
    // -----------------------------------------------------------------------
    mount() {
      if (this.container) return;
      const container = document.createElement('div');
      container.id = 'vyp-ambient-root';
      container.style.cssText = [
        'position: fixed',
        'inset: 0',
        'width: 100vw',
        'height: 100vh',
        'pointer-events: none',
        'z-index: 2147483640',
        'overflow: hidden',
        'opacity: 0',
        'transition: none',
        'contain: strict'
      ].join(';');

      const veil = document.createElement('div');
      veil.className = 'vyp-ambient-veil';
      veil.style.cssText = [
        'position: absolute',
        'inset: 0',
        'background: #050508',
        'opacity: 0',
        'pointer-events: none',
        'transition: opacity 320ms ease'
      ].join(';');

      const screenCanvas = document.createElement('canvas');
      screenCanvas.className = 'vyp-ambient-screen';
      screenCanvas.style.cssText = [
        'position: absolute',
        'left: -48px',
        'top: -48px',
        'width: calc(100% + 96px)',
        'height: calc(100% + 96px)',
        'pointer-events: none',
        'mix-blend-mode: screen',
        'opacity: 0'
      ].join(';');

      // Etapa 3a: dithering en capa aparte para que el blur del screenCanvas no lo borre.
      // Se genera una sola vez (128x128 estático) => costo por cuadro ~0 ms.
      const ditherEl = document.createElement('div');
      ditherEl.className = 'vyp-ambient-dither';
      ditherEl.style.cssText = [
        'position: absolute',
        'inset: 0',
        'pointer-events: none',
        'background-repeat: repeat',
        'background-size: 128px 128px',
        'opacity: 0',
        'mix-blend-mode: overlay'
      ].join(';');
      const ditherUrl = this._getDitherDataUrl();
      if (ditherUrl) {
        ditherEl.style.backgroundImage = `url("${ditherUrl}")`;
      }

      const rotor = document.createElement('div');
      rotor.className = 'vyp-ambient-rotor';
      rotor.style.cssText = [
        'position: absolute',
        'left: 50%',
        'top: 50%',
        'width: 500px',
        'height: 500px',
        'pointer-events: none',
        'transform-origin: 50% 50%',
        'will-change: transform',
        'mix-blend-mode: screen',
        'transform: translate(-50%, -50%)'
      ].join(';');

      const makeField = (className) => {
        const c = document.createElement('canvas');
        c.className = className;
        c.style.cssText = [
          'position: absolute',
          'left: 50%',
          'top: 50%',
          'width: 300px',
          'height: 300px',
          'pointer-events: none',
          'transform: translate(-50%, -50%)',
          'border-radius: 50%'
        ].join(';');
        return c;
      };

      const farCanvas = makeField('vyp-ambient-far');
      const nearCanvas = makeField('vyp-ambient-near');

      const rimEl = document.createElement('div');
      rimEl.className = 'vyp-ambient-rim';
      rimEl.style.cssText = [
        'position: absolute',
        'left: 50%',
        'top: 50%',
        'width: 190px',
        'height: 190px',
        'pointer-events: none',
        'transform: translate(-50%, -50%)',
        'border-radius: 50%',
        'opacity: 0',
        'mix-blend-mode: screen',
        'mask-image: radial-gradient(circle, transparent calc(50% - 2.5px), #000 calc(50% - 1px), #000 calc(50% + 1px), transparent calc(50% + 2.5px))',
        '-webkit-mask-image: radial-gradient(circle, transparent calc(50% - 2.5px), #000 calc(50% - 1px), #000 calc(50% + 1px), transparent calc(50% + 2.5px))'
      ].join(';');

      // Etapa 3.5: canvas de la proyección de video (halo). Va dentro del rotor para
      // heredar el acople a la rotación; el filtro y la máscara se aplican en _applyProjectionStyles.
      const glowCanvas = document.createElement('canvas');
      glowCanvas.className = 'vyp-ambient-glow';
      glowCanvas.style.cssText = [
        'position: absolute',
        'left: 50%',
        'top: 50%',
        'width: 300px',
        'height: 300px',
        'pointer-events: none',
        'transform: translate(-50%, -50%)',
        'display: none'
      ].join(';');

      rotor.append(farCanvas, nearCanvas, glowCanvas, rimEl);

      const sweepEl = document.createElement('div');
      sweepEl.className = 'vyp-ambient-sweep';
      sweepEl.style.cssText = [
        'position: absolute',
        'left: 50%',
        'top: 50%',
        'width: 420px',
        'height: 420px',
        'pointer-events: none',
        'transform-origin: 50% 50%',
        'transform: translate(-50%, -50%)',
        'border-radius: 50%',
        'opacity: 0',
        'mix-blend-mode: screen',
        'will-change: transform',
        'mask-image: radial-gradient(circle, transparent 34%, #000 42%, #000 88%, transparent 100%)',
        '-webkit-mask-image: radial-gradient(circle, transparent 34%, #000 42%, #000 88%, transparent 100%)'
      ].join(';');

      const spillEl = document.createElement('div');
      spillEl.className = 'vyp-ambient-spill';
      spillEl.style.cssText = [
        'position: absolute',
        'left: 0',
        'top: 0',
        'width: 300px',
        'height: 300px',
        'pointer-events: none',
        'transform: translate(-50%, -50%)',
        'opacity: 0',
        'mix-blend-mode: screen'
      ].join(';');

      const frameEl = document.createElement('div');
      frameEl.className = 'vyp-ambient-frame';
      frameEl.style.cssText = [
        'position: absolute',
        'inset: 0',
        'pointer-events: none',
        'opacity: 0',
        'mix-blend-mode: screen'
      ].join(';');

      // Dither del halo de video: capa aparte (no rota con el rotor, para que el patrón no
      // "nade") con la misma máscara que el glow; se posiciona en _layout.
      const glowDitherEl = document.createElement('div');
      glowDitherEl.className = 'vyp-ambient-glow-dither';
      glowDitherEl.style.cssText = [
        'position: absolute',
        'left: 50%',
        'top: 50%',
        'width: 300px',
        'height: 300px',
        'pointer-events: none',
        'transform: translate(-50%, -50%)',
        'background-repeat: repeat',
        'background-size: 128px 128px',
        'opacity: 0',
        'display: none',
        'mix-blend-mode: overlay'
      ].join(';');
      if (ditherUrl) {
        glowDitherEl.style.backgroundImage = `url("${ditherUrl}")`;
      }

      container.append(veil, screenCanvas, ditherEl, spillEl, rotor, sweepEl, glowDitherEl, frameEl);
      (document.documentElement || document.body).appendChild(container);

      this.container = container;
      this.veilEl = veil;
      this.screenCanvas = screenCanvas;
      this.screenCtx = screenCanvas.getContext('2d');
      this.ditherEl = ditherEl;
      this.rotor = rotor;
      this.glowCanvas = glowCanvas;
      this.glowCtx = glowCanvas.getContext('2d');
      this.glowDitherEl = glowDitherEl;
      this.farCanvas = farCanvas;
      this.farCtx = farCanvas.getContext('2d');
      this.nearCanvas = nearCanvas;
      this.nearCtx = nearCanvas.getContext('2d');
      this.rimEl = rimEl;
      this.sweepEl = sweepEl;
      this.spillEl = spillEl;
      this.frameEl = frameEl;

      this._applyStyles();
      this._layout();
      this._ensureMaps();
      this._buildScreenMap();
      this._writeRotorTransform(true);
      this._writeSweepTransform(true);
    }

    destroy() {
      this.stop();
      window.removeEventListener('resize', this._boundResize);
      if (this.container && this.container.parentNode) {
        this.container.parentNode.removeChild(this.container);
      }
      this.container = null;
      this.veilEl = null;
      this.screenCanvas = null;
      this.ditherEl = null;
      this.rotor = null;
      this.glowCanvas = null;
      this.glowCtx = null;
      this.glowDitherEl = null;
      this.farCanvas = null;
      this.nearCanvas = null;
      this.rimEl = null;
      this.sweepEl = null;
      this.spillEl = null;
      this.frameEl = null;
    }

    // Limpia los colores del tema anterior para que no se cuelen al cambiar de pestaña/pista.
    reset() {
      this.current = [];
      this.target = [];
      this.previousTarget = [];
      this.hasColors = false;
      this._staticFrames = 0;
      this._staticMode = false;
      this._lastFrameAt = 0;
      this.lut.fill(0);
      this.screenLut.fill(0);
      this.rimRgb.fill(0);
      // Etapa 3.5: también se descarta el frame acumulado de la proyección de video.
      this.hasVideoFrame = false;
      this._lastProjTs = 0;
      this._lastWasCut = false;
      this._crop = NO_CROP;
      if (this.smoothCtx && this.smoothCanvas) {
        this.smoothCtx.clearRect(0, 0, this.smoothCanvas.width, this.smoothCanvas.height);
      }
      if (this.glowCtx && this.glowCanvas) {
        this.glowCtx.clearRect(0, 0, this.glowCanvas.width, this.glowCanvas.height);
      }
      if (this.screenCtx && this.screenCanvas) {
        this.screenCtx.clearRect(0, 0, this.screenCanvas.width, this.screenCanvas.height);
      }
      if (this.farCtx && this.farCanvas) {
        this.farCtx.clearRect(0, 0, this.farCanvas.width, this.farCanvas.height);
      }
      if (this.nearCtx && this.nearCanvas) {
        this.nearCtx.clearRect(0, 0, this.nearCanvas.width, this.nearCanvas.height);
      }
      if (this.rimEl) this.rimEl.style.background = 'none';
      if (this.spillEl) this.spillEl.style.background = 'none';
      if (this.frameEl) {
        this.frameEl.style.background = 'none';
        this.frameEl.style.boxShadow = 'none';
      }
      this._setVisible(false);
    }

    getPerfStats() {
      return {
        avgPaintMs: Number(this._paintCostMs.toFixed(2)),
        maxPaintMs: Number(this._perfMaxMs.toFixed(2)),
        samples: this._perfSamples,
        adaptiveScale: Number(this._adaptiveScale.toFixed(2)),
        staticMode: this._staticMode,
        lightSource: this.lightSource,
        glowSize: this.glowCanvas ? `${this.glowCanvas.width}x${this.glowCanvas.height}` : '0x0',
        skippedStaticFrames: this._skippedStaticFrames,
        screenSize: this.screenCanvas ? `${this.screenCanvas.width}x${this.screenCanvas.height}` : '0x0'
      };
    }

    _getDitherDataUrl() {
      if (this._ditherUrl) return this._ditherUrl;
      try {
        const size = 128;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        const img = ctx.createImageData(size, size);
        const d = img.data;
        // PRNG determinista rápido (xorshift32) para ruido uniforme sin patrones.
        let seed = 0x9e3779b9;
        for (let i = 0; i < d.length; i += 4) {
          seed ^= seed << 13;
          seed ^= seed >>> 17;
          seed ^= seed << 5;
          const v = (seed >>> 0) & 255;
          d[i] = v;
          d[i + 1] = v;
          d[i + 2] = v;
          d[i + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
        this._ditherUrl = c.toDataURL('image/png');
        return this._ditherUrl;
      } catch {
        return null;
      }
    }

    _recordPaintCost(ms) {
      this._perfSamples += 1;
      if (ms > this._perfMaxMs) this._perfMaxMs = ms;
      this._paintCostMs = this._perfSamples === 1
        ? ms
        : this._paintCostMs * 0.85 + ms * 0.15;

      const now = performance.now();
      if (now - this._lastAdaptiveAdjust < 1500) return;

      // Si el pintado supera ~12 ms sostenidos bajamos la resolución de screenCanvas.
      if (this._paintCostMs > 12 && this._adaptiveScale > 0.5) {
        this._adaptiveScale = Math.max(0.5, this._adaptiveScale - 0.15);
        this._lastAdaptiveAdjust = now;
        this._buildScreenMap();
      } else if (this._paintCostMs < 5 && this._adaptiveScale < 1) {
        this._adaptiveScale = Math.min(1, this._adaptiveScale + 0.1);
        this._lastAdaptiveAdjust = now;
        this._buildScreenMap();
      }
    }

    // -----------------------------------------------------------------------
    // API pública
    // -----------------------------------------------------------------------
    updateConfig(cfg) {
      const next = cfg && typeof cfg === 'object' ? cfg : {};
      const prevSource = this.lightSource;
      const prevMode = this.config.mode;
      this.config = {
        ...DEFAULT_AMBIENT_CONFIG,
        ...this.config,
        ...next,
        layers: {
          ...DEFAULT_AMBIENT_CONFIG.layers,
          ...(this.config.layers || {}),
          ...(next.layers || {})
        }
      };
      this.lightSource = this.config.lightSource === 'sectors' ? 'sectors' : 'video';
      this.coupling = this._computeCoupling();
      this.sectorCount = 36;

      this._applyStyles();
      this._layout();
      this._ensureMaps();
      // Cambiar de fuente o de modo cambia cómo se arma el campo de pantalla.
      if (this.container && (prevSource !== this.lightSource || prevMode !== this.config.mode)) {
        this._buildScreenMap();
      }
      this._writeRotorTransform(true);
      this._paint();

      if (!this.config.enabled || this.hidden) {
        this._setVisible(false);
      } else if (this.active) {
        this._setVisible(true);
      }
    }

    // En modo Cine el halo rota despacio: con el acople completo, un sector claro
    // del video recorría la pantalla a ~30°/s y se leía como un destello blanco.
    _computeCoupling() {
      if (this.reducedMotion) return 0;
      const base = clamp(this.config.rotationCoupling, 0, 1, DEFAULT_AMBIENT_CONFIG.rotationCoupling);
      if (this.config.mode === 'cinema-veil') return Math.min(base, 0.18);
      // Con la imagen real proyectada, girarla rápido se lee como un caleidoscopio y no
      // como luz del video: tope de acople más bajo.
      return this._useVideo() ? Math.min(base, 0.35) : base;
    }

    setVinylCenter(x, y) {
      this.geometry.centerX = Number.isFinite(x) ? x : window.innerWidth - 90;
      this.geometry.centerY = Number.isFinite(y) ? y : window.innerHeight / 2;
      this._layout();
      this._buildScreenMap();
      this._paint();
    }

    setGeometry(geometry) {
      if (!geometry) return;
      const g = this.geometry;
      if (Number.isFinite(geometry.centerX)) g.centerX = geometry.centerX;
      if (Number.isFinite(geometry.centerY)) g.centerY = geometry.centerY;
      if (Number.isFinite(geometry.discSize)) g.discSize = clamp(geometry.discSize, 80, 400);
      if (Number.isFinite(geometry.zoom)) g.zoom = clamp(geometry.zoom, 1, 1.6);
      if (geometry.sleeveRect && Number.isFinite(geometry.sleeveRect.width)) {
        g.sleeveRect = {
          x: geometry.sleeveRect.x,
          y: geometry.sleeveRect.y,
          width: geometry.sleeveRect.width,
          height: geometry.sleeveRect.height
        };
      }
      this._layout();
      this._ensureMaps();
      this._buildScreenMap();
      this._paint();
    }

    setActive(isActive) {
      this.active = Boolean(isActive);
      if (this.active && this.config.enabled && !this.hidden) {
        this.mount();
        this._setVisible(true);
        this._startLoop();
      } else {
        this._setVisible(false);
        this.stop();
      }
    }

    setHidden(isHidden) {
      this.hidden = Boolean(isHidden);
      if (this.hidden) {
        this._setVisible(false);
        this.stop();
      } else if (this.active && this.config.enabled) {
        this._setVisible(true);
        this._startLoop();
      }
    }

    setPaused(isPaused) {
      this.paused = Boolean(isPaused);
      this.fadeTarget = this.paused ? 0.18 : 1;
      this._updateSweepTarget();
      if (!this.paused) this._startLoop();
      else if (this.active) this._startLoop(); // deja correr la inercia del fade
    }

    setPlayback({ paused, rate } = {}) {
      if (typeof paused === 'boolean') this.setPaused(paused);
      if (Number.isFinite(rate)) {
        this.playbackRate = clamp(rate, 0.25, 4, 1);
      }
      this._updateSweepTarget();
    }

    setDiscAngle(deg) {
      if (!Number.isFinite(deg)) return;
      // El overlay entrega el ángulo del disco normalizado a [0, 360). Para que
      // el acople fraccional (p. ej. 0.7) no dé un salto al cruzar 360°, llevamos
      // un ángulo continuo acumulando el delta más corto entre llamadas.
      const wrapped = ((deg % 360) + 360) % 360;
      if (this._lastDiscInput === null) {
        this.angle = wrapped;
      } else {
        let delta = wrapped - this._lastDiscInput;
        if (delta > 180) delta -= 360;
        else if (delta < -180) delta += 360;
        this.angle += delta;
      }
      this._lastDiscInput = wrapped;
      this._writeRotorTransform(false);
    }

    ingestFrame(frame) {
      if (!frame || !frame.buffer) return;
      if (!this.config.enabled || this.hidden) return;
      if (!this.active) this.setActive(true);
      this.mount();

      // Etapa 3b/c: si hay lag adaptativo o escena estática, espaciamos el análisis.
      const now = performance.now();
      const minGap = this._staticMode ? 320 : (this._adaptiveScale < 0.85 ? 90 : 0);
      if (minGap > 0 && now - this._lastIngestTs < minGap) {
        if (this._staticMode) this._skippedStaticFrames += 1;
        return;
      }
      this._lastIngestTs = now;

      const width = frame.width | 0;
      const height = frame.height | 0;
      if (width <= 0 || height <= 0) return;

      const buffer = frame.buffer instanceof Uint8ClampedArray
        ? frame.buffer
        : new Uint8ClampedArray(frame.buffer);
      if (buffer.length < width * height * 4) return;

      this._analyze(buffer, width, height, frame.cropRect);
      const changed = this._commitColors();
      if (this._useVideo()) {
        // Etapa 3.5: el frame completo se mezcla temporalmente y se proyecta; el análisis por
        // sectores sigue corriendo para rim, derrame en el sobre, color dominante y cortes de escena.
        this._loadRawFromBuffer(buffer, width, height);
        this._pushVideoFrame(frame.cropRect, this._lastWasCut);
        if (changed !== false) this._paint();
        else this._paintProjection();
      } else if (changed !== false) {
        this._paint();
      }
      this._startLoop();
    }

    ingestRelayFrame(frame) {
      if (!frame || !frame.dataUrl) return;
      if (!this.config.enabled || this.hidden) return;
      if (!this.active) this.setActive(true);
      this.mount();
      this.relayImage.src = frame.dataUrl;
    }

    stop() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    // -----------------------------------------------------------------------
    // Análisis de frame
    // -----------------------------------------------------------------------
    _analyze(buffer, width, height, cropRect) {
      const cr = cropRect && Number.isFinite(cropRect.sw)
        ? cropRect
        : { sx: 0, sy: 0, sw: 1, sh: 1 };

      let x0 = Math.floor(clamp(cr.sx, 0, 1) * width);
      let y0 = Math.floor(clamp(cr.sy, 0, 1) * height);
      let x1 = Math.ceil(clamp(cr.sx + cr.sw, 0, 1) * width);
      let y1 = Math.ceil(clamp(cr.sy + cr.sh, 0, 1) * height);
      x0 = clamp(x0, 0, width - 1);
      y0 = clamp(y0, 0, height - 1);
      x1 = clamp(x1, x0 + 1, width);
      y1 = clamp(y1, y0 + 1, height);

      const cw = x1 - x0;
      const ch = y1 - y0;
      const cx = x0 + cw / 2;
      const cy = y0 + ch / 2;

      // El círculo visible del disco es una elipse en el frame 16:9.
      const zoom = this.geometry.zoom || 1.1;
      const rx = Math.max(1, (cw * 0.28125) / zoom);
      const ry = Math.max(1, (ch * 0.5) / zoom);

      const N = this.sectorCount;
      const accL = new Float32Array(N);
      const accA = new Float32Array(N);
      const accB = new Float32Array(N);
      const accW = new Float32Array(N);
      let gL = 0;
      let gA = 0;
      let gB = 0;
      let gW = 0;
      let lumaSum = 0;
      let lumaWeight = 0;

      const area = cw * ch;
      const stride = Math.max(1, Math.floor(Math.sqrt(area / this.maxSamples)));
      const invTau = 1 / TAU;
      const lab = this._tmpLab;

      for (let y = y0; y < y1; y += stride) {
        const py = y + 0.5 - cy;
        const ny = py / ry;
        if (ny < -1 || ny > 1) continue;
        const row = y * width;
        for (let x = x0; x < x1; x += stride) {
          const nx = (x + 0.5 - cx) / rx;
          const r2 = nx * nx + ny * ny;
          if (r2 > 1) continue;
          const r = Math.sqrt(r2);
          if (r < 0.16) continue; // el centro queda tapado por la etiqueta

          const i = (row + x) * 4;
          rgbToOklab(buffer[i], buffer[i + 1], buffer[i + 2], lab);
          const L = lab[0];
          const A = lab[1];
          const B = lab[2];
          const C = Math.sqrt(A * A + B * B);

          // Peso: saturación + borde (lo que se ve en el rim) + luminosidad suave.
          const satW = 0.35 + Math.min(1.6, C * 7.5);
          const edgeW = 0.45 + 0.55 * r;
          const lumW = 0.45 + 0.55 * clamp(L, 0, 1);
          const w = satW * edgeW * lumW;

          let ang = Math.atan2(nx, -ny); // 0 arriba, sentido horario
          if (ang < 0) ang += TAU;
          const sector = Math.min(N - 1, Math.floor(ang * invTau * N));

          accL[sector] += L * w;
          accA[sector] += A * w;
          accB[sector] += B * w;
          accW[sector] += w;

          gL += L * w;
          gA += A * w;
          gB += B * w;
          gW += w;

          lumaSum += L;
          lumaWeight += 1;
        }
      }

      const satScale = clamp(this.config.saturation, 0, 300, 140) / 100;
      const brightScale = clamp(this.config.brightness, 50, 200, 112) / 100;
      const contrast = clamp(this.config.contrast, 50, 200, 105) / 100;

      const next = new Array(N);
      for (let s = 0; s < N; s += 1) {
        if (accW[s] > 0.0001) {
          next[s] = this._grade(accL[s] / accW[s], accA[s] / accW[s], accB[s] / accW[s], satScale, brightScale, contrast);
        } else {
          // Sector sin datos: usamos el promedio global para no dejar huecos.
          next[s] = gW > 0.0001
            ? this._grade(gL / gW, gA / gW, gB / gW, satScale, brightScale, contrast)
            : { L: 0.2, a: 0, b: 0 };
        }
      }

      const global = gW > 0.0001
        ? this._grade(gL / gW, gA / gW, gB / gW, satScale, brightScale, contrast)
        : { L: 0.2, a: 0, b: 0 };

      this.target = next;
      this.meanL = lumaWeight > 0 ? lumaSum / lumaWeight : 0.3;

      const dark = 0.28 + 0.72 * smoothstep(0.015, 0.2, this.meanL);
      // Con la proyección de video una escena oscura ya produce un glow oscuro por sí sola.
      this.darkFactor = this._useVideo() ? clamp(dark, 0.75, 1) : clamp(dark, 0.28, 1);

      const rgb = this._tmpRgb;
      const Cg = Math.sqrt(global.a * global.a + global.b * global.b);
      const hg = Math.atan2(global.b, global.a);
      oklchToRgb(clamp(global.L * 0.92 + 0.08, 0, 1), Cg, hg, rgb);
      this.dominantRgb = [rgb[0], rgb[1], rgb[2]];
      this._computeSpill();
    }

    _grade(L, a, b, satScale, brightScale, contrast) {
      let C = Math.sqrt(a * a + b * b);
      const h = Math.atan2(b, a);

      // Boost de chroma con curva suave: los grises siguen grises, los coloridos ganan.
      if (C > 0.004) {
        const boost = 1 + (satScale - 1) * (0.55 + 0.45 * Math.min(1, C * 12));
        C *= boost;
      }
      C = Math.min(C, 0.37); // límite razonable para que no se queme en gamut

      let l = L * brightScale;
      l = 0.5 + (l - 0.5) * contrast;
      // Las escenas oscuras se atenúan, nunca se apagan del todo.
      l = Math.max(l, 0.045);
      l = clamp(l, 0, 1);

      return { L: l, a: C * Math.cos(h), b: C * Math.sin(h) };
    }

    _computeSpill() {
      const N = this.sectorCount;
      if (!this.current.length) return;
      // El sobre está a la izquierda del disco: promedio de los sectores 225°..315°.
      let L = 0;
      let a = 0;
      let b = 0;
      let w = 0;
      for (let s = 0; s < N; s += 1) {
        const deg = (s + 0.5) * (360 / N);
        if (deg >= 215 && deg <= 325) {
          const c = this.current[s];
          L += c.L;
          a += c.a;
          b += c.b;
          w += 1;
        }
      }
      if (w === 0) return;
      L /= w;
      a /= w;
      b /= w;
      const C = Math.sqrt(a * a + b * b);
      const h = Math.atan2(b, a);
      const rgb = this._tmpRgb;
      oklchToRgb(clamp(L * 0.9 + 0.1, 0, 1), C * 1.05, h, rgb);
      this.spillRgb = [rgb[0], rgb[1], rgb[2]];
    }

    _commitColors() {
      const now = performance.now();
      const dt = this._lastFrameAt ? clamp((now - this._lastFrameAt) / 1000, 0.016, 0.5) : 1;
      this._lastFrameAt = now;

      const N = this.sectorCount;
      const target = this.target;
      if (!target || target.length !== N) return;

      if (!this.current.length) {
        this.current = target.map((c) => ({ ...c }));
        this.previousTarget = target.map((c) => ({ ...c }));
        this.hasColors = true;
        this._staticFrames = 0;
        this._staticMode = false;
        this._lastWasCut = true;
        this._computeSpill();
        return true;
      }

      // Detección de corte de escena sobre el target anterior.
      let diff = 0;
      let lumDiff = 0;
      if (this.previousTarget.length === N) {
        for (let s = 0; s < N; s += 1) {
          const p = this.previousTarget[s];
          const t = target[s];
          diff += Math.abs(t.L - p.L) + Math.abs(t.a - p.a) + Math.abs(t.b - p.b);
          lumDiff += Math.abs(t.L - p.L);
        }
        diff /= N;
        lumDiff /= N;
      }

      const sensitivity = clamp(this.config.sceneSensitivity, 0, 1, 0.55);
      const cutThreshold = 0.15 - 0.1 * sensitivity;
      const isCut = this.previousTarget.length === N && (diff > cutThreshold || lumDiff > cutThreshold * 0.9);
      this._lastWasCut = isCut;

      // Etapa 3c: ahorro de energía en escenas estáticas.
      if (!isCut && diff < 0.0045) {
        this._staticFrames += 1;
        if (this._staticFrames >= 10) this._staticMode = true;
      } else {
        this._staticFrames = 0;
        this._staticMode = false;
      }

      const smoothing = clamp(this.config.smoothing, 0, 0.96, 0.78);
      const tau = 0.1 + smoothing * 0.9;
      let alpha = 1 - Math.exp(-dt / tau);
      if (isCut) alpha = Math.max(alpha, 0.78);

      if (this.config.antiFlicker && !isCut && diff < 0.0035) {
        this._skippedStaticFrames += 1;
        return false; // micro-cambios: no movemos el target ni repintamos
      }

      for (let s = 0; s < N; s += 1) {
        const cur = this.current[s];
        const t = target[s];
        const d = Math.abs(t.L - cur.L) + Math.abs(t.a - cur.a) + Math.abs(t.b - cur.b);
        // Cambios locales fuertes (corte parcial / flash) aceleran solo ese sector.
        const localAlpha = d > cutThreshold * 0.55 ? Math.max(alpha, 0.5) : alpha;
        cur.L += (t.L - cur.L) * localAlpha;
        cur.a += (t.a - cur.a) * localAlpha;
        cur.b += (t.b - cur.b) * localAlpha;
      }

      this.previousTarget = target.map((c) => ({ ...c }));
      this.hasColors = true;
      this._computeSpill();
      return true;
    }

    _ingestRelayPixels() {
      if (!this.relayCtx || !this.config.enabled || this.hidden) return;
      const w = this.relayCanvas.width;
      const h = this.relayCanvas.height;
      try {
        this.relayCtx.drawImage(this.relayImage, 0, 0, w, h);
        const data = this.relayCtx.getImageData(0, 0, w, h).data;
        this._analyze(data, w, h, { sx: 0, sy: 0, sw: 1, sh: 1 });
        this._commitColors();
        if (this._useVideo()) {
          this._loadRawFromCanvas(this.relayCanvas, w, h);
          this._pushVideoFrame(null, this._lastWasCut);
        }
        this._paint();
        this._startLoop();
      } catch {
        // Frame relay no legible: ignoramos silenciosamente.
      }
    }

    // -----------------------------------------------------------------------
    // Layout / estilos
    // -----------------------------------------------------------------------
    _layout() {
      if (!this.container) return;
      const g = this.geometry;
      const discR = g.discSize / 2;
      const radiusPct = clamp(this.config.radiusPct, 40, 220, 100);
      this.haloRadius = Math.max(discR * 1.06, g.discSize * (0.5 + 0.75 * radiusPct / 100));

      this.rotor.style.left = `${g.centerX}px`;
      this.rotor.style.top = `${g.centerY}px`;
      this.rotor.style.width = `${this.haloRadius * 2.7}px`;
      this.rotor.style.height = `${this.haloRadius * 2.7}px`;

      const farSize = this.haloRadius * 2.7;
      const nearSize = this.haloRadius * 2.02;
      this.farCanvas.style.width = `${farSize}px`;
      this.farCanvas.style.height = `${farSize}px`;
      this.nearCanvas.style.width = `${nearSize}px`;
      this.nearCanvas.style.height = `${nearSize}px`;
      this.rimEl.style.width = `${g.discSize * 1.07}px`;
      this.rimEl.style.height = `${g.discSize * 1.07}px`;

      // Etapa 3.5: el canvas de la proyección ocupa lo mismo que el rotor (radio del glow =
      // 1,35 × haloRadius, igual que el viejo "glow lejano").
      this._glowCssSize = farSize;
      this.glowCanvas.style.width = `${farSize}px`;
      this.glowCanvas.style.height = `${farSize}px`;
      if (this.glowDitherEl) {
        this.glowDitherEl.style.left = `${g.centerX}px`;
        this.glowDitherEl.style.top = `${g.centerY}px`;
        this.glowDitherEl.style.width = `${farSize}px`;
        this.glowDitherEl.style.height = `${farSize}px`;
      }
      this._applyGlowStyle();

      this.sweepEl.style.left = `${g.centerX}px`;
      this.sweepEl.style.top = `${g.centerY}px`;
      this.sweepEl.style.width = `${this.haloRadius * 2.3}px`;
      this.sweepEl.style.height = `${this.haloRadius * 2.3}px`;

      const sr = g.sleeveRect;
      if (sr && sr.width > 0) {
        const visibleW = Math.max(60, sr.width - g.discSize * 0.44);
        const cx = sr.x + visibleW * 0.52;
        const cy = sr.y + sr.height / 2;
        this.spillEl.style.left = `${cx}px`;
        this.spillEl.style.top = `${cy}px`;
        this.spillEl.style.width = `${Math.max(180, visibleW * 2.1)}px`;
        this.spillEl.style.height = `${Math.max(160, sr.height * 1.7)}px`;
      }

      this._writeRotorTransform(true);
      this._writeSweepTransform(true);
    }

    _applyStyles() {
      if (!this.container) return;
      const c = this.config;
      const intensity = clamp(c.intensity, 0, 1.5, 0.62);
      const mode = c.mode;
      const layers = c.layers || DEFAULT_AMBIENT_CONFIG.layers;
      const reduced = this.reducedMotion;

      const useVideo = this._useVideo();
      const showFar = !useVideo && Boolean(layers.far) && mode !== 'cinema-veil';
      const showNear = !useVideo && Boolean(layers.near) && mode !== 'frame-glow';
      // Con la proyección de video, "Glow lejano" y "Halo cercano" controlan el mismo halo
      // (en Cine, que no tenía glow lejano, sólo responde al cercano).
      const showGlow = useVideo && mode !== 'frame-glow' &&
        (Boolean(layers.near) || (Boolean(layers.far) && mode !== 'cinema-veil'));
      const showRim = Boolean(layers.rim) && mode !== 'frame-glow';
      const showSleeve = Boolean(layers.sleeve) && mode !== 'frame-glow';
      // Cine (velo + luz perimetral): el barrido especular gira por su cuenta y se
      // leía como un artefacto blanco ajeno al video; en este modo toda la luz sale
      // de los colores muestreados (velo, campo de pantalla, halo, rim, marco).
      const showSweep = Boolean(layers.sweep) && !reduced &&
        mode !== 'frame-glow' && mode !== 'cinema-veil';
      const showScreen = mode === 'overlay-screen' || mode === 'cinema-veil' ||
        (useVideo && mode === 'frame-glow');
      // En video + frame-glow el borde sale de la proyección (screenCanvas), no del marco de 2 colores.
      const showFrame = (mode === 'frame-glow' && !useVideo) || mode === 'cinema-veil';
      const showVeil = mode === 'cinema-veil';

      this.farCanvas.style.display = showFar ? 'block' : 'none';
      this.farCanvas.style.opacity = String(clamp(intensity * 0.62, 0, 1));
      this.nearCanvas.style.display = showNear ? 'block' : 'none';
      this.nearCanvas.style.opacity = String(clamp(intensity * 1.02, 0, 1));
      this.rimEl.style.display = showRim ? 'block' : 'none';
      this.rimEl.style.opacity = String(clamp(intensity * 0.9, 0, 1));
      this.sweepEl.style.display = showSweep ? 'block' : 'none';
      this.sweepEl.style.opacity = String(clamp(intensity * 0.34, 0, 1));
      this.spillEl.style.display = showSleeve ? 'block' : 'none';
      this.spillEl.style.opacity = String(clamp(intensity * 0.52, 0, 1));
      this.screenCanvas.style.display = showScreen ? 'block' : 'none';
      const screenGain = useVideo
        ? (mode === 'cinema-veil' ? 0.55 : mode === 'frame-glow' ? 0.75 : 0.62)
        : (mode === 'cinema-veil' ? 0.42 : 0.52);
      this.screenCanvas.style.opacity = String(clamp(intensity * screenGain, 0, 1));
      if (this.ditherEl) {
        const showDither = showScreen && c.dither !== false;
        this.ditherEl.style.display = showDither ? 'block' : 'none';
        this.ditherEl.style.opacity = showDither ? (mode === 'cinema-veil' ? '0.035' : '0.024') : '0';
      }

      // Etapa 3.5: halo de proyección de video (+ su dither, con la misma máscara).
      this._glowVisible = showGlow;
      this._screenVideoVisible = useVideo && showScreen;
      if (this.glowCanvas) {
        this.glowCanvas.style.display = showGlow ? 'block' : 'none';
        this.glowCanvas.style.opacity = String(clamp(intensity * 1.0, 0, 1));
      }
      if (this.glowDitherEl) {
        const showGlowDither = showGlow && c.dither !== false;
        this.glowDitherEl.style.display = showGlowDither ? 'block' : 'none';
        this.glowDitherEl.style.opacity = showGlowDither ? (mode === 'cinema-veil' ? '0.035' : '0.028') : '0';
      }
      // Etapa 3.6 (bug 4): mezcla manual elegida por el usuario ('screen' para fondos oscuros,
      // 'normal' para que el halo sea visible sobre fondos blancos/claros).
      const blendMode = c.blendMode === 'normal' ? 'normal' : 'screen';
      const innerBlend = blendMode;
      // En Cine el velo oscuro necesita componerse normal; el halo se mezcla con el velo.
      this.container.style.mixBlendMode = (useVideo && mode !== 'cinema-veil' && blendMode === 'screen') ? 'screen' : 'normal';
      if (this.glowCanvas) this.glowCanvas.style.mixBlendMode = innerBlend;
      if (this.screenCanvas) this.screenCanvas.style.mixBlendMode = innerBlend;
      if (this.farCanvas) this.farCanvas.style.mixBlendMode = innerBlend;
      if (this.nearCanvas) this.nearCanvas.style.mixBlendMode = innerBlend;
      if (this.spillEl) this.spillEl.style.mixBlendMode = innerBlend;
      if (this.frameEl) this.frameEl.style.mixBlendMode = innerBlend;
      this.frameEl.style.display = showFrame ? 'block' : 'none';
      this.frameEl.style.opacity = String(clamp(intensity * (mode === 'cinema-veil' ? 0.32 : 0.62), 0, 1));
      this.veilEl.style.display = showVeil ? 'block' : 'none';
      if (showVeil) {
        if (c.lightsOut) {
          this.veilEl.style.opacity = String(clamp(0.76 + intensity * 0.14, 0.72, 0.9));
          const cx = this.geometry.centerX;
          const cy = this.geometry.centerY;
          const r = Math.max(180, this.geometry.discSize * 1.45);
          this.veilEl.style.background =
            `radial-gradient(circle ${r}px at ${cx}px ${cy}px, rgba(5,5,8,0.18) 0%, rgba(5,5,8,0.88) 72%, rgba(5,5,8,1) 100%)`;
        } else {
          this.veilEl.style.background = '#050508';
          this.veilEl.style.opacity = String(clamp(intensity * 0.58, 0, 0.72));
        }
      } else {
        this.veilEl.style.opacity = '0';
      }

      this._applyGlowStyle();
      this._applyScreenStyle();
      this._updateSweepTarget();
    }

    _updateSweepTarget() {
      if (this.reducedMotion || this.paused) {
        this.sweepTarget = 0;
      } else {
        const rate = clamp(this.playbackRate, 0.25, 4, 1);
        this.sweepTarget = 9 * (0.55 + 0.45 * Math.min(2, rate));
      }
    }

    _setVisible(visible) {
      this.visible = Boolean(visible);
      if (!this.container) return;
      this.container.style.opacity = this.visible ? String(clamp(this.fade * this.darkFactor, 0, 1)) : '0';
    }

    // -----------------------------------------------------------------------
    // Proyección de video (Etapa 3.5)
    //
    // En vez de resumir el frame en 36 colores, el frame muestreado (96×54 … 224×126) se
    // usa como imagen: se acumula con mezcla temporal en `smoothCanvas`, se dibuja varias
    // veces a escalas crecientes alrededor del disco (los bordes del video se "estiran"
    // hacia afuera, como en Ambient Light for YouTube) y el navegador hace el blur, el
    // filtro de color y la máscara de caída (CSS filter + mask-image sobre un canvas chico).
    // -----------------------------------------------------------------------
    _useVideo() {
      return this.lightSource !== 'sectors';
    }

    _ensureVideoCanvases(w, h) {
      if (!this.rawCanvas) {
        this.rawCanvas = document.createElement('canvas');
        this.rawCtx = this.rawCanvas.getContext('2d');
        this.smoothCanvas = document.createElement('canvas');
        this.smoothCtx = this.smoothCanvas.getContext('2d');
      }
      if (this.rawCanvas.width !== w || this.rawCanvas.height !== h) {
        this.rawCanvas.width = w;
        this.rawCanvas.height = h;
        this.smoothCanvas.width = w;
        this.smoothCanvas.height = h;
        this.hasVideoFrame = false; // el cambio de tamaño borró el acumulado: reinicia sin mezcla
      }
    }

    _loadRawFromBuffer(buffer, w, h) {
      this._ensureVideoCanvases(w, h);
      if (!this.rawCtx) return;
      const bytes = w * h * 4;
      const data = buffer.length === bytes ? buffer : buffer.subarray(0, bytes);
      this.rawCtx.putImageData(new ImageData(data, w, h), 0, 0);
    }

    _loadRawFromCanvas(src, w, h) {
      this._ensureVideoCanvases(w, h);
      if (!this.rawCtx) return;
      this.rawCtx.drawImage(src, 0, 0, w, h);
    }

    // Mezcla exponencial del frame nuevo sobre el acumulado: alpha = 1 - e^(-dt/tau).
    // En un corte de escena (o el primer frame) se reemplaza de golpe. tau va de 20 ms
    // (smoothing 0) a ~150 ms (smoothing 0,96).
    _pushVideoFrame(crop, isCut) {
      if (!this.smoothCtx || !this.rawCanvas) return;
      const now = performance.now();
      const dt = this._lastProjTs ? clamp((now - this._lastProjTs) / 1000, 0.008, 0.5) : 1;
      this._lastProjTs = now;
      const smoothing = clamp(this.config.smoothing, 0, 0.96, 0.78);
      const tau = 0.02 + 0.14 * smoothing;
      let alpha = 1 - Math.exp(-dt / tau);
      if (isCut || !this.hasVideoFrame) alpha = 1;
      this.smoothCtx.globalAlpha = alpha;
      this.smoothCtx.drawImage(this.rawCanvas, 0, 0);
      this.smoothCtx.globalAlpha = 1;
      this.hasVideoFrame = true;

      const cr = crop && Number.isFinite(crop.sw) && Number.isFinite(crop.sh) ? crop : null;
      this._crop = cr && cr.sw > 0.4 && cr.sh > 0.4
        ? {
            sx: clamp(cr.sx, 0, 0.3, 0),
            sy: clamp(cr.sy, 0, 0.3, 0),
            sw: clamp(cr.sw, 0.4, 1, 1),
            sh: clamp(cr.sh, 0.4, 1, 1)
          }
        : NO_CROP;
    }

    // Rectángulo de origen (en px del frame) sin las barras negras detectadas.
    _srcRect() {
      const w = this.smoothCanvas.width;
      const h = this.smoothCanvas.height;
      const c = this._crop || NO_CROP;
      const sx = clamp(c.sx * w, 0, w - 2);
      const sy = clamp(c.sy * h, 0, h - 2);
      return {
        sx,
        sy,
        sw: Math.max(2, Math.min(c.sw * w, w - sx)),
        sh: Math.max(2, Math.min(c.sh * h, h - sy))
      };
    }

    _paintProjection() {
      if (!this._useVideo() || !this.hasVideoFrame || !this.smoothCanvas || !this.container) return;
      if (this._glowVisible) this._paintGlow();
      if (this._screenVideoVisible) this._paintScreenVideo();
    }

    _paintGlow() {
      const canvas = this.glowCanvas;
      const ctx = this.glowCtx;
      if (!canvas || !ctx) return;
      const g = this.geometry;
      const px = Math.round(clamp(GLOW_CANVAS_PX * clamp(this._adaptiveScale, 0.5, 1, 1), 96, GLOW_CANVAS_PX));
      if (canvas.width !== px || canvas.height !== px) {
        canvas.width = px;
        canvas.height = px;
      }
      const cssSize = Math.max(1, this._glowCssSize);
      // Alto en canvas-px del video "a tamaño disco" (el disco muestra el video con zoom).
      const baseH = g.discSize * g.zoom * (px / cssSize);
      const hs = this.haloRadius / Math.max(1, g.discSize * 1.25);
      const radiusScale = clamp(hs, 0.7, 1.8, 1); // el radio del halo agranda también las capas
      const r = this._srcRect();
      const aspect = r.sw / r.sh;
      const aspectEff = 1 + (aspect - 1) * GLOW_ASPECT_BLEND;

      ctx.clearRect(0, 0, px, px);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      for (const m of GLOW_LAYERS) {
        const dh = baseH * m * radiusScale;
        const dw = dh * aspectEff;
        ctx.drawImage(this.smoothCanvas, r.sx, r.sy, r.sw, r.sh, px / 2 - dw / 2, px / 2 - dh / 2, dw, dh);
      }
    }

    // kind 'field' (overlay-screen / cine): el video, muy ampliado y centrado en el disco, cubre
    // la pantalla; la máscara (CSS) lo desvanece con la distancia. kind 'edge' (borde de pantalla):
    // el video se estira al viewport y la máscara deja sólo los bordes.
    _paintScreenVideo() {
      const canvas = this.screenCanvas;
      const ctx = this.screenCtx;
      if (!canvas || !ctx || !this.smoothCanvas) return;
      const w = canvas.width;
      const h = canvas.height;
      const r = this._srcRect();
      ctx.clearRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (this.config.mode === 'frame-glow') {
        ctx.drawImage(this.smoothCanvas, r.sx, r.sy, r.sw, r.sh, 0, 0, w, h);
        return;
      }
      const g = this.geometry;
      const pad = 48;
      const vw = Math.max(320, window.innerWidth);
      const vh = Math.max(240, window.innerHeight);
      const kx = w / (vw + pad * 2);
      const ky = h / (vh + pad * 2);
      const aspect = r.sw / r.sh;
      const aspectEff = 1 + (aspect - 1) * SCREEN_ASPECT_BLEND;
      const dh = vh * SCREEN_VIDEO_SCALE * ky;
      const dw = vh * SCREEN_VIDEO_SCALE * aspectEff * kx;
      const cx = (g.centerX + pad) * kx;
      const cy = (g.centerY + pad) * ky;
      ctx.drawImage(this.smoothCanvas, r.sx, r.sy, r.sw, r.sh, cx - dw / 2, cy - dh / 2, dw, dh);
    }

    // Brillo / contraste / saturación del usuario como filtro CSS (lo resuelve la GPU).
    _gradeFilter() {
      const sat = clamp(this.config.saturation, 0, 300, 140) / 100;
      const bri = clamp(this.config.brightness, 50, 200, 112) / 100;
      const con = clamp(this.config.contrast, 50, 200, 105) / 100;
      return `saturate(${sat.toFixed(2)}) brightness(${bri.toFixed(2)}) contrast(${con.toFixed(2)})`;
    }

    // Máscara de caída del halo: 1 detrás del disco y luego (1 - smoothstep)^1.35, con 28
    // paradas (curva de potencia suave => sin escalones visibles).
    _applyGlowStyle() {
      if (!this.glowCanvas) return;
      const g = this.geometry;
      const cssSize = Math.max(1, this._glowCssSize);
      const inner = clamp(g.discSize / cssSize, 0.05, 0.95, 0.3);
      const mask = `radial-gradient(circle closest-side, ${maskStops((t) => {
        if (t <= inner) return 1;
        const u = (t - inner) / (1 - inner);
        return Math.pow(1 - smoothstep(0, 1, u), 1.35);
      }, 28)})`;
      const blurPx = clamp(this.config.blurPx * 0.5, 6, 90, 30);
      this.glowCanvas.style.filter = `${this._gradeFilter()} blur(${blurPx.toFixed(1)}px)`;
      this.glowCanvas.style.maskImage = mask;
      this.glowCanvas.style.webkitMaskImage = mask;
      if (this.glowDitherEl) {
        this.glowDitherEl.style.maskImage = mask;
        this.glowDitherEl.style.webkitMaskImage = mask;
      }
    }

    // Filtro y máscara del campo de pantalla. En modo clásico (sectores) sólo blur, sin máscara
    // (el alfa va dentro de los mapas); en modo video la máscara hace la caída y el filtro
    // agrega la gradación de color.
    _applyScreenStyle() {
      if (!this.screenCanvas) return;
      const blur = `blur(${this._screenBlurPx}px)`;
      let mask = 'none';
      if (this._useVideo()) {
        const g = this.geometry;
        if (this.config.mode === 'frame-glow') {
          mask = `radial-gradient(ellipse farthest-corner at 50% 50%, ${maskStops(
            (t) => Math.pow(smoothstep(0.38, 1, t), 1.25), 24
          )})`;
        } else {
          const pad = 48;
          const vw = Math.max(320, window.innerWidth);
          const vh = Math.max(240, window.innerHeight);
          const R = Math.round(Math.hypot(vw, vh) * 0.92);
          mask = `radial-gradient(circle ${R}px at ${Math.round(g.centerX + pad)}px ${Math.round(g.centerY + pad)}px, ${maskStops(
            (t) => Math.pow(1 - t, 1.6), 24
          )})`;
        }
        this.screenCanvas.style.filter = `${this._gradeFilter()} ${blur}`;
      } else {
        this.screenCanvas.style.filter = blur;
      }
      this._screenMask = mask;
      this.screenCanvas.style.maskImage = mask;
      this.screenCanvas.style.webkitMaskImage = mask;
      if (this.ditherEl) {
        this.ditherEl.style.maskImage = mask;
        this.ditherEl.style.webkitMaskImage = mask;
      }
    }

    // -----------------------------------------------------------------------
    // Mapas precalculados
    // -----------------------------------------------------------------------
    _ensureMaps() {
      if (!this.farCanvas || !this.nearCanvas) return;
      const blur = clamp(this.config.blurPx, 0, 180, 60);
      const radiusPct = clamp(this.config.radiusPct, 40, 220, 100);
      const inner = clamp(0.5 / (0.5 + 0.75 * radiusPct / 100), 0.1, 0.9);
      const key = `${Math.round(blur)}|${Math.round(radiusPct)}|${this.geometry.discSize}`;
      if (key === this._mapsKey && this.nearMap && this.farMap) return;
      this._mapsKey = key;

      const farSize = Math.round(clamp(96 - blur * 0.32, 24, 96));
      const nearSize = Math.round(clamp(160 - blur * 0.55, 48, 160));

      this.farMap = this._buildRadialMap(farSize, (r) => {
        const w = Math.pow(clamp(1 - r, 0, 1), 2.1) * smoothstep(inner * 0.35, inner * 1.05, r);
        return w;
      });
      this.nearMap = this._buildRadialMap(nearSize, (r) => {
        const feather = Math.max(0.02, inner * 0.1);
        const rise = smoothstep(inner - feather, inner + feather * 0.6, r);
        const fall = Math.pow(clamp(1 - clamp((r - inner) / Math.max(0.05, 1 - inner), 0, 1), 0, 1), 1.7);
        return rise * fall;
      });

      this.farCanvas.width = farSize;
      this.farCanvas.height = farSize;
      this.nearCanvas.width = nearSize;
      this.nearCanvas.height = nearSize;
    }

    _buildRadialMap(size, profile) {
      const n = size * size;
      const ang = new Uint16Array(n);
      const alpha = new Uint8Array(n);
      const imageData = new ImageData(size, size);
      const data = imageData.data;
      const half = size / 2;
      for (let y = 0; y < size; y += 1) {
        const ny = (y + 0.5 - half) / half;
        for (let x = 0; x < size; x += 1) {
          const idx = y * size + x;
          const nx = (x + 0.5 - half) / half;
          const r = Math.sqrt(nx * nx + ny * ny);
          if (r > 1) {
            alpha[idx] = 0;
            continue;
          }
          let a = Math.atan2(nx, -ny);
          if (a < 0) a += TAU;
          ang[idx] = Math.floor((a / TAU) * LUT_SIZE) & (LUT_SIZE - 1);
          alpha[idx] = Math.round(clamp(profile(r), 0, 1) * 255);
          data[idx * 4 + 3] = alpha[idx];
        }
      }
      return { size, ang, alpha, imageData, ctx: null };
    }

    _buildScreenMap() {
      if (!this.screenCanvas) return;
      const vw = Math.max(320, window.innerWidth);
      const vh = Math.max(240, window.innerHeight);
      // El canvas cubre el viewport + 24px por lado, para que el desenfoque se apague
      // fuera de pantalla y no atenúe el borde (donde está el disco).
      const pad = 48;
      const vw2 = vw + pad * 2;
      const vh2 = vh + pad * 2;
      // Resolución escalada con el rendimiento adaptativo (_adaptiveScale).
      const scale = clamp(this._adaptiveScale, 0.5, 1, 1);
      const w = Math.round(clamp((vw2 / 6) * scale, 100, 320));
      const h = Math.round(clamp((vh2 / 6) * scale, 60, 180));
      let sizeChanged = false;
      if (this.screenCanvas.width !== w || this.screenCanvas.height !== h) {
        this.screenCanvas.width = w;
        this.screenCanvas.height = h;
        sizeChanged = true;
      }
      // Blur proporcional al viewport (~24–52 px) para fundir costuras angulares entre sectores.
      const blurPx = Math.round(clamp(vw2 * 0.024, 24, 52));
      this._screenBlurPx = blurPx;
      this._applyScreenStyle();
      if (this._useVideo()) {
        // Etapa 3.5: el campo de pantalla se pinta con la proyección de video; no hacen falta
        // los mapas angulares. Si el canvas cambió de tamaño se borró: lo repintamos ya.
        this.screenMap = null;
        if (sizeChanged && this._screenVideoVisible && this.hasVideoFrame) this._paintScreenVideo();
        return;
      }
      const n = w * h;
      const ang = new Uint16Array(n);
      const alpha = new Uint8Array(n);
      const imageData = new ImageData(w, h);
      const data = imageData.data;
      const g = this.geometry;
      const maxDist = Math.hypot(vw, vh) * 0.92;
      for (let y = 0; y < h; y += 1) {
        const py = ((y + 0.5) / h) * vh2 - pad - g.centerY;
        for (let x = 0; x < w; x += 1) {
          const idx = y * w + x;
          const px = ((x + 0.5) / w) * vw2 - pad - g.centerX;
          const dist = Math.hypot(px, py);
          let a = Math.atan2(px, -py);
          if (a < 0) a += TAU;
          ang[idx] = Math.floor((a / TAU) * LUT_SIZE) & (LUT_SIZE - 1);
          const wgt = 0.16 + 0.84 * Math.pow(clamp(1 - dist / maxDist, 0, 1), 1.55);
          alpha[idx] = Math.round(clamp(wgt, 0, 1) * 255);
          data[idx * 4 + 3] = alpha[idx];
        }
      }
      this.screenMap = { w, h, ang, alpha, imageData };
    }

    // -----------------------------------------------------------------------
    // Pintado
    // -----------------------------------------------------------------------
    _smoothSectors(src, passes) {
      const N = src.length;
      let cur = src.map((c) => ({ L: c.L, a: c.a, b: c.b }));
      for (let p = 0; p < passes; p += 1) {
        const next = new Array(N);
        for (let i = 0; i < N; i += 1) {
          const prev = cur[(i - 1 + N) % N];
          const mid = cur[i];
          const fwd = cur[(i + 1) % N];
          next[i] = {
            L: prev.L * 0.25 + mid.L * 0.5 + fwd.L * 0.25,
            a: prev.a * 0.25 + mid.a * 0.5 + fwd.a * 0.25,
            b: prev.b * 0.25 + mid.b * 0.5 + fwd.b * 0.25
          };
        }
        cur = next;
      }
      return cur;
    }

    _fillLutFromSectors(sectors, targetLut) {
      const N = sectors.length;
      const tmp = this._tmpRgb;
      for (let j = 0; j < LUT_SIZE; j += 1) {
        const t = (j / LUT_SIZE) * N;
        const i0 = Math.floor(t) % N;
        const i1 = (i0 + 1) % N;
        const f = t - Math.floor(t);
        const c0 = sectors[i0];
        const c1 = sectors[i1];
        const L = c0.L + (c1.L - c0.L) * f;
        const a = c0.a + (c1.a - c0.a) * f;
        const b = c0.b + (c1.b - c0.b) * f;
        const C = Math.sqrt(a * a + b * b);
        const h = Math.atan2(b, a);
        oklchToRgb(L, C, h, tmp);
        targetLut[j * 3] = tmp[0];
        targetLut[j * 3 + 1] = tmp[1];
        targetLut[j * 3 + 2] = tmp[2];
      }
    }

    // skipFields (Etapa 3.5): con la proyección de video no se usan las LUT de halo/pantalla;
    // sólo se recalcula el rim, que sigue saliendo de los sectores.
    _buildLut(skipFields = false) {
      const N = this.sectorCount;
      const rim = this.rimRgb;
      const tmp = this._tmpRgb;
      if (!this.current.length) return;

      if (!skipFields) {
        // Suavizado leve para halo cercano (conserva detalle local del disco).
        const haloSectors = this._smoothSectors(this.current, 1);
        this._fillLutFromSectors(haloSectors, this.lut);

        // Suavizado circular fuerte para screenCanvas (elimina los rayos radiales en abanico).
        const screenSectors = this._smoothSectors(this.current, 6);
        this._fillLutFromSectors(screenSectors, this.screenLut);
      }

      // Rim: un color por sector, más brillante y saturado que el halo.
      for (let s = 0; s < N; s += 1) {
        const c = this.current[s];
        const C = Math.sqrt(c.a * c.a + c.b * c.b);
        const h = Math.atan2(c.b, c.a);
        oklchToRgb(clamp(c.L * 0.7 + 0.12, 0.18, 0.78), Math.min(0.34, C * 1.25), h, tmp);
        rim[s * 3] = tmp[0];
        rim[s * 3 + 1] = tmp[1];
        rim[s * 3 + 2] = tmp[2];
      }
    }

    _paintField(map, ctx) {
      if (!map || !ctx || !this.current.length) return;
      const data = map.imageData.data;
      const ang = map.ang;
      const alpha = map.alpha;
      const lut = this.lut;
      const n = map.size * map.size;
      for (let i = 0, j = 0; i < n; i += 1, j += 4) {
        const k = ang[i] * 3;
        data[j] = lut[k];
        data[j + 1] = lut[k + 1];
        data[j + 2] = lut[k + 2];
        data[j + 3] = alpha[i];
      }
      ctx.putImageData(map.imageData, 0, 0);
    }

    _paintScreen() {
      if (!this.screenMap || !this.screenCtx || !this.current.length) return;
      const map = this.screenMap;
      const data = map.imageData.data;
      const lut = this.screenLut;
      // El campo de pantalla cubre todo el viewport: si rota con el disco, un sector claro
      // barre la pantalla como un haz que no sigue al video. En Cine queda fijo.
      const screenCoupling = this.config.mode === 'cinema-veil' ? 0 : this.coupling * 0.25;
      const offset = Math.round(((this.angle * screenCoupling) / 360) * LUT_SIZE) & (LUT_SIZE - 1);
      const n = map.w * map.h;
      for (let i = 0, j = 0; i < n; i += 1, j += 4) {
        const k = ((map.ang[i] - offset) & (LUT_SIZE - 1)) * 3;
        data[j] = lut[k];
        data[j + 1] = lut[k + 1];
        data[j + 2] = lut[k + 2];
        data[j + 3] = map.alpha[i];
      }
      this.screenCtx.putImageData(map.imageData, 0, 0);
    }

    _paintRim() {
      if (!this.rimEl || !this.current.length) return;
      const N = this.sectorCount;
      const rim = this.rimRgb;
      const stops = new Array(N + 1);
      for (let s = 0; s < N; s += 1) {
        const deg = (s * 360) / N;
        stops[s] = `rgb(${rim[s * 3]} ${rim[s * 3 + 1]} ${rim[s * 3 + 2]}) ${deg.toFixed(1)}deg`;
      }
      stops[N] = `rgb(${rim[0]} ${rim[1]} ${rim[2]}) 360deg`;
      this.rimEl.style.background = `conic-gradient(from 0deg, ${stops.join(',')})`;
    }

    _paintSweepTint() {
      if (!this.sweepEl) return;
      // Tinte derivado sólo del color dominante del video (más claro, misma
      // tonalidad): sin mezcla fija hacia blanco, que despegaba el barrido de la
      // paleta del video.
      const c = this.dominantRgb;
      const lab = this._tmpLab;
      rgbToOklab(c[0], c[1], c[2], lab);
      const C = Math.sqrt(lab[1] * lab[1] + lab[2] * lab[2]);
      const h = Math.atan2(lab[2], lab[1]);
      const rgb = this._tmpRgb;
      oklchToRgb(clamp(lab[0] * 1.14 + 0.03, 0, 1), Math.min(0.32, C * 1.08), h, rgb);
      const tint = rgba(rgb, 0.72);
      const soft = rgba(rgb, 0.16);
      this.sweepEl.style.background =
        `radial-gradient(ellipse 44% 15% at 50% 2%, ${tint} 0%, ${soft} 38%, ${rgba(rgb, 0)} 72%)`;
    }

    _paintSpill() {
      if (!this.spillEl) return;
      const c = this.spillRgb;
      this.spillEl.style.background =
        `radial-gradient(ellipse at 50% 50%, ${rgba(c, 0.9)} 0%, ${rgba(c, 0.35)} 38%, ${rgba(c, 0)} 72%)`;
    }

    _paintFrame() {
      if (!this.frameEl) return;
      const c = this.dominantRgb;
      const s = this.spillRgb;
      this.frameEl.style.background = [
        `linear-gradient(to bottom, ${rgba(c, 0.55)} 0%, ${rgba(c, 0)} 22%) top/100% 26% no-repeat`,
        `linear-gradient(to top, ${rgba(s, 0.45)} 0%, ${rgba(s, 0)} 22%) bottom/100% 26% no-repeat`,
        `linear-gradient(to right, ${rgba(c, 0.4)} 0%, ${rgba(c, 0)} 22%) left/26% 100% no-repeat`,
        `linear-gradient(to left, ${rgba(s, 0.4)} 0%, ${rgba(s, 0)} 22%) right/26% 100% no-repeat`
      ].join(',');
      this.frameEl.style.boxShadow = `inset 0 0 0 1px ${rgba(c, 0.22)}`;
    }

    _paint() {
      if (!this.container || !this.current.length) return;
      const t0 = performance.now();
      const video = this._useVideo();
      this._buildLut(video);
      if (video) {
        this._paintProjection();
      } else {
        this._paintField(this.farMap, this.farCtx);
        this._paintField(this.nearMap, this.nearCtx);
        this._paintScreen();
      }
      this._paintRim();
      this._paintSweepTint();
      this._paintSpill();
      this._paintFrame();
      if (this.visible) {
        this.container.style.opacity = String(clamp(this.fade * this.darkFactor, 0, 1));
      }
      this._recordPaintCost(performance.now() - t0);
    }

    // -----------------------------------------------------------------------
    // Rotación / loop
    // -----------------------------------------------------------------------
    _writeRotorTransform(force) {
      if (!this.rotor) return;
      const a = this.reducedMotion ? 0 : this.angle * this.coupling;
      if (!force && this._lastRot !== null && Math.abs(a - this._lastRot) < 0.01) return;
      this._lastRot = a;
      this.rotor.style.transform = `translate(-50%, -50%) rotate(${a.toFixed(2)}deg)`;
    }

    _writeSweepTransform(force) {
      if (!this.sweepEl) return;
      const a = this.sweepAngle;
      if (!force && this._lastSweepRot !== null && Math.abs(a - this._lastSweepRot) < 0.01) return;
      this._lastSweepRot = a;
      this.sweepEl.style.transform = `translate(-50%, -50%) rotate(${a.toFixed(2)}deg)`;
    }

    _startLoop() {
      if (this.rafId !== null) return;
      this._lastTick = 0;
      const tick = (ts) => {
        if (!this.active || !this.config.enabled || this.hidden || !this.visible) {
          this.rafId = null;
          return;
        }
        this.rafId = requestAnimationFrame(tick);
        const dt = this._lastTick ? clamp((ts - this._lastTick) / 1000, 0.001, 0.1) : 0.016;
        this._lastTick = ts;

        // Fade con inercia (pausa) y arranque con ease (play).
        const fadeSpeed = this.paused ? 3.8 : 6.5;
        this.fade += (this.fadeTarget - this.fade) * (1 - Math.exp(-dt * fadeSpeed));
        if (Math.abs(this.fadeTarget - this.fade) < 0.005) this.fade = this.fadeTarget;

        // Barrido especular con inercia propia.
        if (!this.reducedMotion) {
          const accel = this.paused ? 5 : 3.2;
          this.sweepVel += (this.sweepTarget - this.sweepVel) * (1 - Math.exp(-dt * accel));
          this.sweepAngle = (this.sweepAngle + this.sweepVel * dt) % 360;
          this._writeSweepTransform(false);
        }

        this.container.style.opacity = String(clamp(this.fade * this.darkFactor, 0, 1));

        const settled = Math.abs(this.fadeTarget - this.fade) < 0.005 &&
          (!this.paused || Math.abs(this.sweepVel) < 0.05);
        if (this.paused && settled) {
          this.rafId = null;
          return;
        }
      };
      this.rafId = requestAnimationFrame(tick);
    }
  }

  globalThis.VYP = globalThis.VYP || {};
  globalThis.VYP.AmbientEngine = AmbientEngine;
  // Exportamos utilidades de color por si el overlay quiere pintar muestras de preview.
  globalThis.VYP.ambientColor = { rgbToOklab, oklchToRgb, RING_RADIUS, RING_CIRC };
})();
