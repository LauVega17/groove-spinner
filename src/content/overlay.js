(() => {
  'use strict';

  // Prevent double injection.
  if (globalThis.__VYP_OVERLAY_LOADED__) return;
  globalThis.__VYP_OVERLAY_LOADED__ = true;

  const { ext, constants, utils, storage, AmbientEngine } = globalThis.VYP;
  const {
    DEFAULT_SETTINGS,
    DEFAULT_AMBIENT_CONFIG,
    DEFAULT_PLAYER_STATE,
    DEFAULT_QUEUE_STATE,
    DEFAULT_SLEEP_TIMER,
    AMBIENT_MODES,
    AMBIENT_LIGHT_SOURCES,
    AMBIENT_BLEND_MODES,
    AMBIENT_RESOLUTIONS,
    AMBIENT_PRESETS,
    AMBIENT_LAYERS,
    DEFAULT_AMBIENT_LAYERS,
    LIMITS,
    YOUTUBE_ORIGINS,
    STORAGE_KEYS
  } = constants;
  const { clamp, formatTime, sanitizeImageUrl, parsePlaylistIdInput, parseVideoIdInput, buildEmbedUrl } = utils;

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const SLEEP_STEPS = [15, 30, 60, 'track'];
  const SLEEP_FADE_MS = 15000;

  const ICONS = {
    play: [['polygon', { points: '6 4 20 12 6 20 6 4', fill: 'currentColor', stroke: 'none' }]],
    pause: [
      ['rect', { x: '6', y: '4', width: '4', height: '16', rx: '1', fill: 'currentColor', stroke: 'none' }],
      ['rect', { x: '14', y: '4', width: '4', height: '16', rx: '1', fill: 'currentColor', stroke: 'none' }]
    ],
    prev: [
      ['polygon', { points: '19 20 9 12 19 4 19 20', fill: 'currentColor', stroke: 'none' }],
      ['line', { x1: '5', y1: '5', x2: '5', y2: '19' }]
    ],
    next: [
      ['polygon', { points: '5 4 15 12 5 20 5 4', fill: 'currentColor', stroke: 'none' }],
      ['line', { x1: '19', y1: '5', x2: '19', y2: '19' }]
    ],
    playlist: [
      ['line', { x1: '8', y1: '6', x2: '21', y2: '6' }],
      ['line', { x1: '8', y1: '12', x2: '21', y2: '12' }],
      ['line', { x1: '8', y1: '18', x2: '16', y2: '18' }],
      ['circle', { cx: '4', cy: '6', r: '1', fill: 'currentColor' }],
      ['circle', { cx: '4', cy: '12', r: '1', fill: 'currentColor' }],
      ['circle', { cx: '4', cy: '18', r: '1', fill: 'currentColor' }]
    ],
    search: [
      ['circle', { cx: '11', cy: '11', r: '7' }],
      ['line', { x1: '21', y1: '21', x2: '16.65', y2: '16.65' }]
    ],
    popout: [
      ['path', { d: 'M14 4h6v6' }],
      ['path', { d: 'M10 14L20 4' }],
      ['path', { d: 'M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5' }]
    ],
    sliders: [
      ['line', { x1: '4', y1: '21', x2: '4', y2: '14' }],
      ['line', { x1: '4', y1: '10', x2: '4', y2: '3' }],
      ['line', { x1: '12', y1: '21', x2: '12', y2: '12' }],
      ['line', { x1: '12', y1: '8', x2: '12', y2: '3' }],
      ['line', { x1: '20', y1: '21', x2: '20', y2: '16' }],
      ['line', { x1: '20', y1: '12', x2: '20', y2: '3' }],
      ['line', { x1: '2', y1: '14', x2: '6', y2: '14' }],
      ['line', { x1: '10', y1: '8', x2: '14', y2: '8' }],
      ['line', { x1: '18', y1: '16', x2: '22', y2: '16' }]
    ],
    plus: [
      ['line', { x1: '12', y1: '5', x2: '12', y2: '19' }],
      ['line', { x1: '5', y1: '12', x2: '19', y2: '12' }]
    ],
    minus: [['line', { x1: '5', y1: '12', x2: '19', y2: '12' }]],
    volHigh: [
      ['polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5', fill: 'currentColor', stroke: 'none' }],
      ['path', { d: 'M15.5 8.5a5 5 0 0 1 0 7' }],
      ['path', { d: 'M18.8 5.2a9 9 0 0 1 0 13.6' }]
    ],
    volMed: [
      ['polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5', fill: 'currentColor', stroke: 'none' }],
      ['path', { d: 'M15.5 8.5a5 5 0 0 1 0 7' }]
    ],
    volLow: [['polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5', fill: 'currentColor', stroke: 'none' }]],
    volMute: [
      ['polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5', fill: 'currentColor', stroke: 'none' }],
      ['line', { x1: '22', y1: '9', x2: '16', y2: '15' }],
      ['line', { x1: '16', y1: '9', x2: '22', y2: '15' }]
    ],
    spark: [
      ['path', { d: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z' }]
    ],
    moon: [
      ['path', { d: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z' }]
    ],
    stow: [
      ['circle', { cx: '16', cy: '12', r: '5' }],
      ['circle', { cx: '16', cy: '12', r: '1.3', fill: 'currentColor', stroke: 'none' }],
      ['line', { x1: '3', y1: '12', x2: '9', y2: '12' }],
      ['polyline', { points: '6 9 3 12 6 15' }]
    ],
    power: [
      ['path', { d: 'M12 3v9' }],
      ['path', { d: 'M6.4 6.4a8 8 0 1 0 11.2 0' }]
    ],
    grip: [
      ['circle', { cx: '9', cy: '6', r: '1', fill: 'currentColor' }],
      ['circle', { cx: '15', cy: '6', r: '1', fill: 'currentColor' }],
      ['circle', { cx: '9', cy: '12', r: '1', fill: 'currentColor' }],
      ['circle', { cx: '15', cy: '12', r: '1', fill: 'currentColor' }],
      ['circle', { cx: '9', cy: '18', r: '1', fill: 'currentColor' }],
      ['circle', { cx: '15', cy: '18', r: '1', fill: 'currentColor' }]
    ],
    close: [
      ['line', { x1: '18', y1: '6', x2: '6', y2: '18' }],
      ['line', { x1: '6', y1: '6', x2: '18', y2: '18' }]
    ],
    alert: [
      ['path', { d: 'M12 3.5 22 20H2L12 3.5z' }],
      ['line', { x1: '12', y1: '10', x2: '12', y2: '14' }],
      ['circle', { cx: '12', cy: '17', r: '0.6', fill: 'currentColor' }]
    ],
    refresh: [
      ['path', { d: 'M20 11a8 8 0 0 0-14.3-4.9L4 8' }],
      ['path', { d: 'M4 4v4h4' }],
      ['path', { d: 'M4 13a8 8 0 0 0 14.3 4.9L20 16' }],
      ['path', { d: 'M20 20v-4h-4' }]
    ],
    shuffle: [
      ['path', { d: 'M3 7h3.5c2 0 3.6 1 4.8 2.8l2.4 4.4c1.2 1.8 2.8 2.8 4.8 2.8H21' }],
      ['path', { d: 'M3 17h3.5c1.2 0 2.3-.4 3.2-1.1' }],
      ['path', { d: 'M14.3 8.1C15.2 7.4 16.3 7 17.5 7H21' }],
      ['path', { d: 'M18 4l3 3-3 3' }],
      ['path', { d: 'M18 14l3 3-3 3' }]
    ],
    repeat: [
      ['path', { d: 'M17 2l4 4-4 4' }],
      ['path', { d: 'M3 11V9a3 3 0 0 1 3-3h15' }],
      ['path', { d: 'M7 22l-4-4 4-4' }],
      ['path', { d: 'M21 13v2a3 3 0 0 1-3 3H3' }]
    ],
    music: [
      ['path', { d: 'M9 18V5l11-2v13' }],
      ['circle', { cx: '6', cy: '18', r: '3' }],
      ['circle', { cx: '17', cy: '16', r: '3' }]
    ],
    queue: [
      ['line', { x1: '3', y1: '6', x2: '14', y2: '6' }],
      ['line', { x1: '3', y1: '12', x2: '14', y2: '12' }],
      ['line', { x1: '3', y1: '18', x2: '10', y2: '18' }],
      ['polygon', { points: '16 13 22 16.5 16 20 16 13', fill: 'currentColor', stroke: 'none' }]
    ]
  };

  function makeIcon(name) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'vyp-icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const shapes = ICONS[name] || [];
    for (const [tag, attrs] of shapes) {
      const node = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        node.setAttribute(k, v);
      }
      svg.appendChild(node);
    }
    return svg;
  }

  const RING_RADIUS = 48;
  const RING_CIRC = 2 * Math.PI * RING_RADIUS;

  function setAria(node, attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === false || v === null || v === undefined) node.removeAttribute(k);
      else node.setAttribute(k, String(v));
    }
  }

  function setButtonIcon(btn, name) {
    while (btn.firstChild) btn.removeChild(btn.firstChild);
    btn.appendChild(makeIcon(name));
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  class VinylOverlayApp {
    constructor() {
      this.settings = { ...DEFAULT_SETTINGS };
      this.ambientConfig = { ...DEFAULT_AMBIENT_CONFIG };
      this.playerState = { ...DEFAULT_PLAYER_STATE };
      this.queueState = { ...DEFAULT_QUEUE_STATE };

      this.host = null;
      this.shadow = null;
      this.ui = {};
      this.ambient = new AmbientEngine();

      this.iframe = null;
      this.bridgeToken = null;
      this.bridgeReady = false;
      this.loadedVideoId = null;

      this.hasAudioClaim = false;
      this.otherTabOwnsAudio = false;
      this.embedErrorCode = null;
      this.isSeeking = false;
      this.vbarOpen = false;
      this.activePanel = null; // 'playlists' | 'search' | 'ambient' | null
      this.playlistTab = 'lists'; // 'lists' | 'items' | 'queue'
      this._stylesReady = false;
      // Bug 2: mientras la pestaña está oculta (o recién vuelve) no sabemos si los
      // ajustes siguen vigentes (una pestaña congelada recibe los eventos de storage
      // recién al reactivarse). Ocultamos el overlay hasta releer los ajustes frescos.
      this._settingsStale = document.visibilityState === 'hidden';
      // Bug 1: pista que esta pestaña está por reproducir (aún sin persistir).
      this._pendingTrackId = null;
      this._pendingTrackTimer = null;
      // Etapa 1: throttle local para enviar playerState al SW (único escritor).
      this._psThrottle = { lastRun: 0, timer: null, pendingPatch: {}, guard: null, opts: {} };

      this.playlistsCache = null;
      this.playlistsLoggedIn = false;
      this.localPlaylists = [];
      this.selectedLocalPlaylistId = null;
      this.selectedPlaylistId = null;
      this.selectedPlaylistTitle = '';
      this.playlistItems = [];
      this.playlistContinuation = null;
      this.searchResults = [];
      this.searchQuery = '';
      this.searchNextPageToken = null;

      // Exact JS rotation state
      this.angle = 0;
      this.lastFrameTs = null;
      this.rotationRafId = null;

      // UI state (Parte B)
      this.playlistLoading = false;
      this.playlistItemsLoading = false;
      this.searchLoading = false;
      this.playlistsError = null;
      this.playlistItemsError = null;
      this._lastTitleText = null;
      this._lastAnnouncedId = null;
      this._geometryRaf = null;
      this._marqueeRaf = null;
      this._lastSleeveKey = '';

      // Etapa 4: estado compartido del temporizador para dormir.
      this._sleepState = { ...DEFAULT_SLEEP_TIMER };
      this._sleep = null;

      this.relayPort = null;
      this.destroyed = false;
    }

    async init() {
      try {
        const all = await storage.getAll();
        this.settings = all.settings;
        this.ambientConfig = all.ambientConfig;
        this.playerState = all.playerState;
        this.queueState = all.queueState;
        this.localPlaylists = Array.isArray(all.localPlaylists) ? all.localPlaylists : [];
        const incomingSleep = { ...DEFAULT_SLEEP_TIMER, ...(all.sleepTimer || {}) };
        if (incomingSleep.step !== null && incomingSleep.endsAt !== null && incomingSleep.endsAt <= Date.now()) {
          this._sleepState = { ...DEFAULT_SLEEP_TIMER };
          storage.setSection(STORAGE_KEYS.sleepTimer, this._sleepState).catch(() => {});
        } else {
          this._sleepState = incomingSleep;
        }
      } catch (err) {
        console.warn('[Groove Spinner] Fallback a valores por defecto:', err);
      }

      this._buildShadowUI();
      this._bindEvents();
      this._applySettings();
      this._applyAmbientConfig();
      this._renderPlayerState();
      this._renderQueue();
      this._renderSleep();

      this._syncAudioRole({ initialLoad: true }).then(() => {
        // Etapa 3.7 (opción D) y Bugs 1–3: una página recién cargada (F5 o navegación)
        // nunca tiene un iframe vivo reproduciendo. Si el estado guardado dice "reproduciendo"
        // y no hay pop-out ni otra pestaña dueña, lo dejamos pausado y sin autoplay para que
        // la interfaz sea consistente y el primer clic reproduzca sin desfasaje.
        if (this.playerState.mode === 'embedded' && !this.otherTabOwnsAudio) {
          const wasPlaying = !this.playerState.paused;
          this.hasAudioClaim = false;
          this.playerState = { ...this.playerState, paused: true };
          if (wasPlaying) {
            this._syncPlayerStateToSW({ paused: true }, { force: true });
          }
          ext.runtime.sendMessage({ type: 'RELEASE_AUDIO_TAB', pause: true }).catch(() => {});
          this._renderPlayerState();
        }
        this._syncIframeForState({ autoplay: false });
        this._syncRelayPort();
      }).catch(() => {});

      storage.subscribe((changes) => this._handleStorageChanges(changes));
      this._startRotationLoop();

      // Listen for iframe bridge messages
      window.addEventListener('message', (e) => this._handleBridgeMessage(e));

      // Listen for background popout events and audio ownership release.
      if (ext.runtime.onMessage) {
        ext.runtime.onMessage.addListener((msg) => {
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'VYP_AUDIO_RELEASED') {
            this._handleAudioReleased(msg);
            return;
          }
          if (msg.type === 'VYP_PLAY_DIRECT_VIDEO' && msg.videoId) {
            this._playDirectVideo(msg.videoId);
            return;
          }
          if (msg.type === 'VYP_COMMAND' && msg.command) {
            if (msg.command === 'toggle-playback') this.togglePlayPause();
            else if (msg.command === 'toggle-ambient') this._updateAmbientConfig({ enabled: !this.ambientConfig.enabled });
            else if (msg.command === 'toggle-stow') this._setStowed(!this.settings.discStowed);
            else if (msg.command === 'cycle-sleep') this._cycleSleepTimer();
            return;
          }
          if (msg.type === 'VYP_POPOUT_EVENT' && msg.event) {
            if (msg.event.ended && !msg.event.isAd) {
              if (!this._sleepConsumeTrackEnd()) this.playNext(true);
            } else if (msg.event.errorCode) {
              this._showEmbedError(msg.event.errorCode);
            }
          }
        });
      }

      document.addEventListener('fullscreenchange', () => this._applySettings());
      document.addEventListener('visibilitychange', () => this._handleVisibilityChange());
      // Etapa 3e: atajo de teclado Alt+Shift+A para encender/apagar Ambient Light.
      window.addEventListener('keydown', (e) => {
        if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
        const code = e.code || '';
        if (code !== 'KeyA') return;
        const t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
        if (this._shouldBeHidden()) return;
        e.preventDefault();
        this._updateAmbientConfig({ enabled: !this.ambientConfig.enabled });
      });
      window.addEventListener('pageshow', (e) => {
        if (e.persisted) this._revalidateSettings();
      });
      window.addEventListener('resize', () => this._scheduleGeometry(), { passive: true });
      const releaseOnLeave = () => {
        if (this._leaveReleased) return;
        this._leaveReleased = true;
        this._flushPlayerStateThrottled();
        if (this.hasAudioClaim) {
          ext.runtime.sendMessage({ type: 'RELEASE_AUDIO_TAB', pause: true }).catch(() => {});
        }
      };
      window.addEventListener('pagehide', releaseOnLeave);
      window.addEventListener('beforeunload', releaseOnLeave);
    }

    _isHostExcluded() {
      const host = location.hostname.toLowerCase();
      return Array.isArray(this.settings.excludedHosts) &&
        this.settings.excludedHosts.some((h) => String(h).toLowerCase() === host);
    }

    // Etapa 2: separa "deshabilitado/excluido" de "sólo ocultar" y de pantalla completa
    // para que Sólo ocultar y autoHideOnFullscreen nunca corten la música.
    _isDisabledForTab() {
      return !this.settings.enabled || this._isHostExcluded();
    }

    _shouldBeHidden() {
      if (this._isDisabledForTab()) return true;
      if (this.settings.hiddenOnly) return true;
      if (this.settings.autoHideOnFullscreen && document.fullscreenElement) return true;
      return false;
    }

    _suspendAudioForDisable() {
      if (!this._isDisabledForTab()) return;
      if (!this.hasAudioClaim || this.playerState.mode !== 'embedded') return;
      this._cancelSleep(false, { persist: false });
      this._discardPlayerStateThrottled();
      this._sendPlayerCommand('PAUSE');
      this._unmountIframe();
      this.ambient.reset();
      this.hasAudioClaim = false;
      this.otherTabOwnsAudio = false;
      this.playerState = { ...this.playerState, paused: true };
      this._syncPlayerStateToSW({ paused: true }, { force: true });
      ext.runtime.sendMessage({ type: 'RELEASE_AUDIO_TAB' }).catch(() => {});
      this._renderPlayerState();
    }

    _buildShadowUI() {
      const host = document.createElement('div');
      host.id = 'vinyl-youtube-player-host';
      // Oculto por inline hasta que overlay.css esté aplicado: sin esto el Shadow DOM
      // se pinta sin estilos (y el overlay deshabilitado "aparece" un instante al cambiar
      // de pestaña / recargar la página).
      host.style.cssText = 'all: initial; position: fixed; top: 0; right: 0; width: 0; height: 0; z-index: 2147483646; pointer-events: none; overflow: visible; visibility: hidden;';
      const shadow = host.attachShadow({ mode: 'open' });

      const markStylesReady = () => {
        if (this._stylesReady) return;
        this._stylesReady = true;
        if (this.ui && this.ui.root) this._applyRootVisibility();
      };

      const cssUrl = ext.runtime.getURL('src/content/overlay.css');
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = cssUrl;
      link.addEventListener('load', markStylesReady, { once: true });
      link.addEventListener('error', () => {
        fetch(cssUrl)
          .then((r) => r.text())
          .then((cssText) => {
            const style = document.createElement('style');
            style.textContent = cssText;
            shadow.insertBefore(style, shadow.firstChild);
          })
          .catch(() => {})
          .finally(markStylesReady);
      }, { once: true });
      shadow.appendChild(link);

      const root = el('div', 'vyp-root');

      // Assembly: Sleeve + Vinyl Disc
      const assembly = el('div', 'vyp-assembly');

      // Sleeve
      const sleeve = el('div', 'vyp-sleeve');
      const header = el('div', 'vyp-sleeve-header');

      const dragHandle = el('div', 'vyp-drag-handle');
      dragHandle.title = 'Arrastrá para mover (doble clic para acoplar a la derecha)';
      dragHandle.setAttribute('role', 'slider');
      dragHandle.setAttribute('tabindex', '0');
      dragHandle.setAttribute('aria-label', 'Mover el vinilo por la pantalla (doble clic para centrar)');
      dragHandle.setAttribute('aria-valuemin', '12');
      dragHandle.setAttribute('aria-valuemax', '88');
      dragHandle.setAttribute('aria-valuenow', '50');
      dragHandle.appendChild(makeIcon('grip'));

      const meta = el('div', 'vyp-track-meta');
      const titleEl = el('div', 'vyp-track-title');
      const titleInner = el('span', 'vyp-track-title-inner', 'Sin tema activo');
      titleEl.appendChild(titleInner);
      const subRow = el('div', 'vyp-sleeve-sub');
      const authorEl = el('div', 'vyp-track-author', 'Groove Spinner');
      const sleepSleeveBadge = el('button', 'vyp-sleeve-badge vyp-sleep-sleeve-badge', '');
      sleepSleeveBadge.type = 'button';
      sleepSleeveBadge.hidden = true;
      sleepSleeveBadge.title = 'Temporizador para dormir (T)';
      sleepSleeveBadge.setAttribute('aria-label', 'Temporizador para dormir');
      const sleeveBadge = el('span', 'vyp-sleeve-badge', 'EMBED');
      subRow.append(authorEl, sleepSleeveBadge, sleeveBadge);
      meta.append(titleEl, subRow);

      const toolbarToggle = el('button', 'vyp-toolbar-toggle vyp-icon-btn');
      toolbarToggle.type = 'button';
      toolbarToggle.title = 'Mostrar/ocultar opciones';
      toolbarToggle.setAttribute('aria-label', 'Mostrar u ocultar opciones');
      toolbarToggle.setAttribute('aria-expanded', 'false');
      toolbarToggle.setAttribute('aria-controls', 'vyp-vbar');
      toolbarToggle.dataset.tip = 'Opciones';
      toolbarToggle.appendChild(makeIcon('sliders'));

      header.append(dragHandle, meta, toolbarToggle);

      // Notice banner (embed error or multi-tab audio)
      const notice = el('div', 'vyp-notice hidden');
      const noticeText = el('div', 'vyp-notice-text');
      const noticeActions = el('div', 'vyp-notice-actions');
      notice.append(noticeText, noticeActions);

      // Progress
      const progressWrap = el('div', 'vyp-progress-wrap');
      const seek = document.createElement('input');
      seek.type = 'range';
      seek.min = '0';
      seek.max = '100';
      seek.step = '0.1';
      seek.value = '0';
      seek.className = 'vyp-seek';
      seek.setAttribute('aria-label', 'Progreso del tema');

      const times = el('div', 'vyp-times');
      const curTimeEl = el('span', '', '0:00');
      const durTimeEl = el('span', '', '0:00');
      times.append(curTimeEl, durTimeEl);
      progressWrap.append(seek, times);

      // Transport controls
      const controls = el('div', 'vyp-sleeve-controls');
      const prevBtn = el('button', 'vyp-icon-btn');
      prevBtn.type = 'button';
      prevBtn.title = 'Anterior';
      prevBtn.setAttribute('aria-label', 'Tema anterior');
      prevBtn.dataset.tip = 'Anterior';
      prevBtn.appendChild(makeIcon('prev'));

      const playPauseSleeveBtn = el('button', 'vyp-icon-btn');
      playPauseSleeveBtn.type = 'button';
      playPauseSleeveBtn.title = 'Reproducir';
      playPauseSleeveBtn.setAttribute('aria-label', 'Reproducir');
      playPauseSleeveBtn.dataset.tip = 'Reproducir';
      playPauseSleeveBtn.appendChild(makeIcon('play'));

      const nextBtn = el('button', 'vyp-icon-btn');
      nextBtn.type = 'button';
      nextBtn.title = 'Siguiente';
      nextBtn.setAttribute('aria-label', 'Tema siguiente');
      nextBtn.dataset.tip = 'Siguiente';
      nextBtn.appendChild(makeIcon('next'));

      const modeBadge = el('span', 'vyp-mode-badge', 'POPOUT');
      controls.append(prevBtn, playPauseSleeveBtn, nextBtn, modeBadge);

      // Sleeve action buttons
      const actions = el('div', 'vyp-sleeve-actions');
      const playlistsBtn = el('button', 'vyp-icon-btn');
      playlistsBtn.type = 'button';
      playlistsBtn.title = 'Playlists y cola';
      playlistsBtn.setAttribute('aria-label', 'Playlists y cola');
      playlistsBtn.setAttribute('aria-expanded', 'false');
      playlistsBtn.setAttribute('aria-controls', 'vyp-panel-playlists');
      playlistsBtn.dataset.tip = 'Playlists y cola';
      playlistsBtn.appendChild(makeIcon('playlist'));

      const searchBtn = el('button', 'vyp-icon-btn');
      searchBtn.type = 'button';
      searchBtn.title = 'Buscar en YouTube';
      searchBtn.setAttribute('aria-label', 'Buscar en YouTube');
      searchBtn.setAttribute('aria-expanded', 'false');
      searchBtn.setAttribute('aria-controls', 'vyp-panel-search');
      searchBtn.dataset.tip = 'Buscar';
      searchBtn.appendChild(makeIcon('search'));

      const popoutBtn = el('button', 'vyp-icon-btn');
      popoutBtn.type = 'button';
      popoutBtn.title = 'Modo Continuo (Pop-out)';
      popoutBtn.setAttribute('aria-label', 'Modo Continuo (Pop-out)');
      popoutBtn.dataset.tip = 'Modo Continuo';
      popoutBtn.appendChild(makeIcon('popout'));

      actions.append(playlistsBtn, searchBtn, popoutBtn);

      sleeve.append(header, notice, progressWrap, controls, actions);

      // Vinyl Disc: solo lo físico (video, ranuras, etiqueta) rota con el disco.
      const vinylWrap = el('div', 'vyp-vinyl-wrap');
      const disc = el('div', 'vyp-vinyl-disc');
      const videoLayer = el('div', 'vyp-vinyl-video-layer');

      const thumbImg = document.createElement('img');
      thumbImg.className = 'vyp-vinyl-thumb';
      thumbImg.alt = '';
      thumbImg.decoding = 'async';

      const emptyMsg = el('div', 'vyp-vinyl-empty', 'Elegí un tema o buscá en YouTube');
      videoLayer.append(thumbImg, emptyMsg);

      const grooves = el('div', 'vyp-vinyl-grooves');
      const label = el('div', 'vyp-vinyl-label');
      disc.append(videoLayer, grooves, label);

      // Capas de luz FIJA (no rotan): specular, anisotropía, borde y agujero central.
      const sheen = el('div', 'vyp-vinyl-sheen');
      const anisotropy = el('div', 'vyp-vinyl-anisotropy');
      const edge = el('div', 'vyp-vinyl-edge');
      const hole = el('div', 'vyp-vinyl-hole');

      // Anillo de progreso SVG alrededor del disco.
      const ringSvg = document.createElementNS(SVG_NS, 'svg');
      ringSvg.setAttribute('class', 'vyp-progress-ring');
      ringSvg.setAttribute('viewBox', '0 0 100 100');
      ringSvg.setAttribute('aria-hidden', 'true');
      ringSvg.setAttribute('focusable', 'false');
      const ringTrack = document.createElementNS(SVG_NS, 'circle');
      ringTrack.setAttribute('class', 'vyp-progress-ring-track');
      ringTrack.setAttribute('cx', '50');
      ringTrack.setAttribute('cy', '50');
      ringTrack.setAttribute('r', String(RING_RADIUS));
      const ringFill = document.createElementNS(SVG_NS, 'circle');
      ringFill.setAttribute('class', 'vyp-progress-ring-fill');
      ringFill.setAttribute('cx', '50');
      ringFill.setAttribute('cy', '50');
      ringFill.setAttribute('r', String(RING_RADIUS));
      ringFill.style.strokeDasharray = `${RING_CIRC.toFixed(3)}`;
      ringFill.style.strokeDashoffset = `${RING_CIRC.toFixed(3)}`;
      ringSvg.append(ringTrack, ringFill);

      const clickShield = el('div', 'vyp-vinyl-click-shield');
      clickShield.title = 'Clic para pausar/reanudar';
      clickShield.setAttribute('role', 'button');
      clickShield.setAttribute('tabindex', '0');
      clickShield.setAttribute('aria-label', 'Reproducir o pausar');
      // Brazo del tocadiscos: baja sobre el disco al reproducir y se levanta al pausar.
      const tonearm = el('div', 'vyp-tonearm');
      tonearm.setAttribute('aria-hidden', 'true');
      tonearm.append(el('div', 'vyp-tonearm-base'), el('div', 'vyp-tonearm-bar'), el('div', 'vyp-tonearm-head'));
      vinylWrap.append(disc, sheen, anisotropy, edge, hole, ringSvg, clickShield, tonearm);

      // Mini disco: asoma por el borde del sobre cuando el disco está guardado.
      const miniDisc = el('button', 'vyp-mini-disc');
      miniDisc.type = 'button';
      miniDisc.title = 'Sacar el disco';
      miniDisc.setAttribute('aria-label', 'Sacar el disco del sobre');
      miniDisc.setAttribute('aria-hidden', 'true');
      miniDisc.tabIndex = -1;

      assembly.append(sleeve, vinylWrap, miniDisc);

      // Vertical Side Toolbar (RF-03)
      const vbar = el('div', 'vyp-vbar hidden');
      vbar.id = 'vyp-vbar';
      vbar.setAttribute('role', 'toolbar');
      vbar.setAttribute('aria-label', 'Controles del reproductor');
      vbar.setAttribute('aria-orientation', 'vertical');

      const speedUpBtn = el('button', 'vyp-icon-btn');
      speedUpBtn.type = 'button';
      speedUpBtn.title = 'Aumentar velocidad (+)';
      speedUpBtn.setAttribute('aria-label', 'Aumentar velocidad');
      speedUpBtn.dataset.tip = 'Velocidad +';
      speedUpBtn.appendChild(makeIcon('plus'));

      const speedBadge = el('div', 'vyp-speed-badge', '1.00x');
      speedBadge.setAttribute('aria-live', 'off');

      const speedDownBtn = el('button', 'vyp-icon-btn');
      speedDownBtn.type = 'button';
      speedDownBtn.title = 'Disminuir velocidad (-)';
      speedDownBtn.setAttribute('aria-label', 'Disminuir velocidad');
      speedDownBtn.dataset.tip = 'Velocidad −';
      speedDownBtn.appendChild(makeIcon('minus'));

      const pitchBtn = el('button', 'vyp-icon-btn vyp-pitch-btn', 'PITCH');
      pitchBtn.type = 'button';
      pitchBtn.title = 'Pitch de vinilo (desactivado conserva el tono)';
      pitchBtn.setAttribute('aria-label', 'Pitch de vinilo');
      pitchBtn.setAttribute('aria-pressed', 'false');
      pitchBtn.dataset.tip = 'Pitch de vinilo';

      const vPlayBtn = el('button', 'vyp-icon-btn');
      vPlayBtn.type = 'button';
      vPlayBtn.title = 'Reanudar';
      vPlayBtn.setAttribute('aria-label', 'Reanudar');
      vPlayBtn.dataset.tip = 'Reproducir / pausar';
      vPlayBtn.appendChild(makeIcon('play'));

      const volWrap = el('div', 'vyp-volume-wrap');
      const volBtn = el('button', 'vyp-icon-btn');
      volBtn.type = 'button';
      volBtn.title = 'Volumen';
      volBtn.setAttribute('aria-label', 'Volumen');
      volBtn.setAttribute('aria-expanded', 'false');
      volBtn.setAttribute('aria-controls', 'vyp-volume-popover');
      volBtn.dataset.tip = 'Volumen';
      volBtn.appendChild(makeIcon('volHigh'));

      const volPopover = el('div', 'vyp-volume-popover hidden');
      volPopover.id = 'vyp-volume-popover';
      volPopover.setAttribute('role', 'group');
      volPopover.setAttribute('aria-label', 'Volumen');
      const muteBtn = el('button', 'vyp-mini-btn', 'Sil.');
      muteBtn.type = 'button';
      muteBtn.setAttribute('aria-label', 'Silenciar o activar sonido');
      const volSlider = document.createElement('input');
      volSlider.type = 'range';
      volSlider.min = '0';
      volSlider.max = '100';
      volSlider.value = '80';
      volSlider.className = 'vyp-volume-slider';
      volSlider.setAttribute('aria-label', 'Nivel de volumen');
      const volPct = el('span', 'vyp-volume-pct', '80%');
      volPopover.append(muteBtn, volSlider, volPct);
      volWrap.append(volBtn, volPopover);

      const ambientBtn = el('button', 'vyp-icon-btn');
      ambientBtn.type = 'button';
      ambientBtn.title = 'Visuales (Ambient Light)';
      ambientBtn.setAttribute('aria-label', 'Abrir panel de Ambient Light');
      ambientBtn.setAttribute('aria-expanded', 'false');
      ambientBtn.setAttribute('aria-controls', 'vyp-panel-ambient');
      ambientBtn.dataset.tip = 'Ambient Light';
      ambientBtn.appendChild(makeIcon('spark'));

      const stowBtn = el('button', 'vyp-icon-btn');
      stowBtn.type = 'button';
      stowBtn.title = 'Guardar el disco en el sobre';
      stowBtn.setAttribute('aria-label', 'Guardar el disco en el sobre');
      stowBtn.dataset.tip = 'Guardar disco';
      stowBtn.appendChild(makeIcon('stow'));

      const sleepBtn = el('button', 'vyp-icon-btn');
      sleepBtn.type = 'button';
      sleepBtn.title = 'Temporizador para dormir (T)';
      sleepBtn.setAttribute('aria-label', 'Temporizador para dormir');
      sleepBtn.dataset.tip = 'Temporizador (T)';
      sleepBtn.appendChild(makeIcon('moon'));
      const sleepBadge = el('div', 'vyp-speed-badge vyp-sleep-badge', '');
      sleepBadge.hidden = true;

      const powerBtn = el('button', 'vyp-icon-btn vyp-power-btn');
      powerBtn.type = 'button';
      powerBtn.title = 'Apagar la extensión';
      powerBtn.setAttribute('aria-label', 'Apagar la extensión');
      powerBtn.dataset.tip = 'Apagar extensión';
      powerBtn.appendChild(makeIcon('power'));

      vbar.append(speedUpBtn, speedBadge, speedDownBtn, pitchBtn, vPlayBtn, volWrap, ambientBtn, sleepBtn, sleepBadge, stowBtn, powerBtn);

      const liveRegion = el('div', 'vyp-sr-only');
      liveRegion.setAttribute('aria-live', 'polite');
      liveRegion.setAttribute('aria-atomic', 'true');

      root.append(assembly, vbar);

      // Panels
      const playlistsPanel = this._buildPlaylistsPanel();
      const searchPanel = this._buildSearchPanel();
      const ambientPanel = this._buildAmbientPanel();

      shadow.append(root, liveRegion, playlistsPanel, searchPanel, ambientPanel);
      (document.documentElement || document.body).appendChild(host);

      root.setAttribute('role', 'region');
      root.setAttribute('aria-label', 'Groove Spinner');

      this.host = host;
      this.shadow = shadow;
      this.ui = {
        root,
        sleeve,
        dragHandle,
        titleEl,
        titleInner,
        authorEl,
        sleepSleeveBadge,
        sleeveBadge,
        toolbarToggle,
        notice,
        noticeText,
        noticeActions,
        seek,
        curTimeEl,
        durTimeEl,
        prevBtn,
        playPauseSleeveBtn,
        nextBtn,
        modeBadge,
        playlistsBtn,
        searchBtn,
        popoutBtn,
        disc,
        videoLayer,
        thumbImg,
        emptyMsg,
        clickShield,
        ringFill,
        vbar,
        speedUpBtn,
        speedBadge,
        speedDownBtn,
        pitchBtn,
        vPlayBtn,
        volBtn,
        volPopover,
        muteBtn,
        volSlider,
        volPct,
        ambientBtn,
        vinylWrap,
        miniDisc,
        stowBtn,
        powerBtn,
        sleepBtn,
        sleepBadge,
        liveRegion,
        playlistsPanel,
        searchPanel,
        ambientPanel
      };
    }

    _buildPlaylistsPanel() {
      const panel = el('div', 'vyp-panel hidden');
      panel.id = 'vyp-panel-playlists';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-label', 'Playlists y cola');
      const header = el('div', 'vyp-panel-header');
      header.appendChild(el('span', '', 'Playlists y cola'));
      const closeBtn = el('button', 'vyp-icon-btn');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', 'Cerrar panel de playlists');
      closeBtn.dataset.tip = 'Cerrar';
      closeBtn.appendChild(makeIcon('close'));
      closeBtn.addEventListener('click', () => this._togglePanel(null));
      header.appendChild(closeBtn);

      const body = el('div', 'vyp-panel-body');

      // Tabs (segmented control con indicador animado)
      const tabs = el('div', 'vyp-tabs');
      tabs.setAttribute('role', 'tablist');
      tabs.setAttribute('aria-label', 'Vistas de playlists');
      const tabIndicator = el('div', 'vyp-tab-indicator');
      tabIndicator.setAttribute('aria-hidden', 'true');

      const tabLists = el('button', 'vyp-tab active', 'Mis Playlists');
      tabLists.type = 'button';
      tabLists.id = 'vyp-tab-lists';
      tabLists.setAttribute('role', 'tab');
      tabLists.setAttribute('aria-selected', 'true');
      tabLists.setAttribute('aria-controls', 'vyp-pl-list');

      const tabItems = el('button', 'vyp-tab', 'Temas');
      tabItems.type = 'button';
      tabItems.id = 'vyp-tab-items';
      tabItems.setAttribute('role', 'tab');
      tabItems.setAttribute('aria-selected', 'false');

      const tabQueue = el('button', 'vyp-tab', 'Cola');
      tabQueue.type = 'button';
      tabQueue.id = 'vyp-tab-queue';
      tabQueue.setAttribute('role', 'tab');
      tabQueue.setAttribute('aria-selected', 'false');

      tabs.append(tabIndicator, tabLists, tabItems, tabQueue);

      // Manual playlist URL/ID input
      const manualRow = el('div', 'vyp-row');
      const manualInput = el('input', 'vyp-input');
      manualInput.type = 'text';
      manualInput.placeholder = 'Pegá URL o ID de playlist...';
      manualInput.setAttribute('aria-label', 'URL o ID de playlist');
      const manualBtn = el('button', 'vyp-btn primary', 'Cargar');
      manualBtn.type = 'button';
      manualRow.append(manualInput, manualBtn);

      // Shuffle / Repeat / Refresh
      const queueBar = el('div', 'vyp-row');
      const shuffleBtn = el('button', 'vyp-btn');
      shuffleBtn.type = 'button';
      shuffleBtn.setAttribute('aria-pressed', 'false');
      const shuffleLabel = el('span', '', 'Aleatorio: OFF');
      shuffleBtn.append(makeIcon('shuffle'), shuffleLabel);

      const repeatBtn = el('button', 'vyp-btn');
      repeatBtn.type = 'button';
      repeatBtn.setAttribute('aria-pressed', 'false');
      const repeatLabel = el('span', '', 'Repetir: NO');
      repeatBtn.append(makeIcon('repeat'), repeatLabel);

      const refreshBtn = el('button', 'vyp-btn');
      refreshBtn.type = 'button';
      refreshBtn.setAttribute('aria-label', 'Actualizar playlists');
      refreshBtn.appendChild(makeIcon('refresh'));
      queueBar.append(shuffleBtn, repeatBtn, refreshBtn);

      const status = el('div', 'vyp-status', '');
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      const listContainer = el('div', 'vyp-list');
      listContainer.id = 'vyp-pl-list';
      listContainer.setAttribute('role', 'tabpanel');
      listContainer.setAttribute('aria-labelledby', 'vyp-tab-lists');
      const loadMoreBtn = el('button', 'vyp-btn', 'Cargar más temas');
      loadMoreBtn.type = 'button';
      loadMoreBtn.style.display = 'none';

      body.append(tabs, manualRow, queueBar, status, listContainer, loadMoreBtn);
      panel.append(header, body);

      this.plUI = {
        tabs, tabLists, tabItems, tabQueue, tabIndicator,
        manualInput, manualBtn,
        shuffleBtn, shuffleLabel, repeatBtn, repeatLabel, refreshBtn,
        status, listContainer, loadMoreBtn
      };
      tabs.setAttribute('data-tab', 'lists');
      tabs.setAttribute('aria-orientation', 'horizontal');

      tabLists.addEventListener('click', () => this._switchPlaylistTab('lists'));
      tabItems.addEventListener('click', () => this._switchPlaylistTab('items'));
      tabQueue.addEventListener('click', () => this._switchPlaylistTab('queue'));
      tabs.addEventListener('keydown', (e) => {
        const order = ['lists', 'items', 'queue'];
        const idx = order.indexOf(this.playlistTab);
        let nextIdx = null;
        if (e.key === 'ArrowRight') nextIdx = (idx + 1) % order.length;
        else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + order.length) % order.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = order.length - 1;
        if (nextIdx === null) return;
        e.preventDefault();
        this._switchPlaylistTab(order[nextIdx]);
        const btn = { lists: tabLists, items: tabItems, queue: tabQueue }[order[nextIdx]];
        if (btn) btn.focus({ preventScroll: true });
      });

      refreshBtn.addEventListener('click', () => this._loadUserPlaylists(true));
      manualBtn.addEventListener('click', () => {
        const pid = parsePlaylistIdInput(manualInput.value);
        if (!pid) {
          this._setPlaylistStatus('URL o ID de playlist inválido.', true);
          return;
        }
        this._openPlaylist(pid, 'Playlist manual');
      });
      manualInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') manualBtn.click();
      });

      shuffleBtn.addEventListener('click', () => {
        this._updatePlayerState({ shuffle: !this.playerState.shuffle }, true);
      });
      repeatBtn.addEventListener('click', () => {
        const order = ['none', 'playlist', 'one'];
        const next = order[(order.indexOf(this.playerState.repeat) + 1) % order.length];
        this._updatePlayerState({ repeat: next }, true);
      });
      loadMoreBtn.addEventListener('click', () => this._loadMorePlaylistItems());

      return panel;
    }

    _buildSearchPanel() {
      const panel = el('div', 'vyp-panel hidden');
      panel.id = 'vyp-panel-search';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-label', 'Buscar en YouTube');
      const header = el('div', 'vyp-panel-header');
      header.appendChild(el('span', '', 'Buscar en YouTube'));
      const closeBtn = el('button', 'vyp-icon-btn');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', 'Cerrar panel de búsqueda');
      closeBtn.dataset.tip = 'Cerrar';
      closeBtn.appendChild(makeIcon('close'));
      closeBtn.addEventListener('click', () => this._togglePanel(null));
      header.appendChild(closeBtn);

      const body = el('div', 'vyp-panel-body');
      const row = el('div', 'vyp-row');
      const input = el('input', 'vyp-input');
      input.type = 'text';
      input.placeholder = 'Canción, artista o URL de video...';
      input.setAttribute('aria-label', 'Buscar canción, artista o URL de video');
      const goBtn = el('button', 'vyp-btn primary', 'Buscar');
      goBtn.type = 'button';
      row.append(input, goBtn);

      const status = el('div', 'vyp-status', 'Escribí para buscar en YouTube sin API key.');
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      const list = el('div', 'vyp-list');
      list.setAttribute('role', 'listbox');
      list.setAttribute('aria-label', 'Resultados de búsqueda');
      body.append(row, status, list);
      panel.append(header, body);

      this.searchUI = { input, goBtn, status, list };

      const runSearch = () => this._executeSearch(input.value);
      goBtn.addEventListener('click', runSearch);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') runSearch();
      });

      return panel;
    }

    _buildAmbientPanel() {
      const panel = el('div', 'vyp-panel hidden');
      panel.id = 'vyp-panel-ambient';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-label', 'Ambient Light');
      const header = el('div', 'vyp-panel-header');
      header.appendChild(el('span', '', 'Ambient Light'));
      const liveTag = el('span', 'vyp-sleeve-badge', 'EN VIVO');
      header.appendChild(liveTag);
      const closeBtn = el('button', 'vyp-icon-btn');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', 'Cerrar panel de Ambient Light');
      closeBtn.dataset.tip = 'Cerrar';
      closeBtn.appendChild(makeIcon('close'));
      closeBtn.addEventListener('click', () => this._togglePanel(null));
      header.appendChild(closeBtn);

      const body = el('div', 'vyp-panel-body');

      const makeCheck = (labelText, onChange, extraClass = '') => {
        const label = el('label', `vyp-check${extraClass ? ` ${extraClass}` : ''}`);
        label.appendChild(el('span', '', labelText));
        const input = document.createElement('input');
        input.type = 'checkbox';
        label.appendChild(input);
        input.addEventListener('change', () => onChange(input.checked));
        return { label, input };
      };

      // Activar
      const enable = makeCheck('Activar Ambient Light', (checked) => {
        this._updateAmbientConfig({ enabled: checked, preset: 'custom' });
      });
      body.appendChild(enable.label);

      // Modo
      const modeField = el('div', 'vyp-field');
      const modeLabel = el('div', 'vyp-field-label');
      modeLabel.appendChild(el('span', '', 'Modo de integración'));
      modeField.appendChild(modeLabel);
      const modeSelect = el('select', 'vyp-select');
      modeSelect.setAttribute('aria-label', 'Modo de integración del Ambient Light');
      for (const m of AMBIENT_MODES) {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = m.label;
        modeSelect.appendChild(opt);
      }
      modeField.appendChild(modeSelect);
      body.appendChild(modeField);

      // Fuente de luz (Etapa 3.5): proyección del video real vs. colores por sector (clásico)
      const sourceField = el('div', 'vyp-field');
      const sourceLabel = el('div', 'vyp-field-label');
      sourceLabel.appendChild(el('span', '', 'Fuente de luz'));
      sourceField.appendChild(sourceLabel);
      const sourceSelect = el('select', 'vyp-select');
      sourceSelect.setAttribute('aria-label', 'Fuente de luz del Ambient Light');
      for (const s of AMBIENT_LIGHT_SOURCES) {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = s.label;
        sourceSelect.appendChild(opt);
      }
      sourceField.appendChild(sourceSelect);
      body.appendChild(sourceField);

      // Mezcla (Etapa 3.6, bug 4): ajuste manual para fondos oscuros vs. blancos/claros.
      const blendField = el('div', 'vyp-field');
      const blendLabel = el('div', 'vyp-field-label');
      blendLabel.appendChild(el('span', '', 'Mezcla con la página'));
      blendField.appendChild(blendLabel);
      const blendSelect = el('select', 'vyp-select');
      blendSelect.setAttribute('aria-label', 'Modo de mezcla del Ambient Light con la página');
      for (const b of AMBIENT_BLEND_MODES) {
        const opt = document.createElement('option');
        opt.value = b.id;
        opt.textContent = b.label;
        blendSelect.appendChild(opt);
      }
      blendField.appendChild(blendSelect);
      body.appendChild(blendField);

      // Presets
      body.appendChild(el('div', 'vyp-section-title', 'Presets'));
      const presetsWrap = el('div', 'vyp-presets');
      const presetBtns = [];
      for (const [key, preset] of Object.entries(AMBIENT_PRESETS)) {
        const btn = el('button', 'vyp-btn', preset.label);
        btn.type = 'button';
        btn.dataset.preset = key;
        btn.addEventListener('click', () => {
          this._updateAmbientConfig({ ...preset.config, layers: { ...preset.config.layers } });
        });
        presetBtns.push(btn);
        presetsWrap.appendChild(btn);
      }
      body.append(presetsWrap, el('div', 'vyp-divider'));

      // Luz (controles nuevos, con live preview)
      body.appendChild(el('div', 'vyp-section-title', 'Luz'));
      const sliders = {};
      const makeSlider = (key, label, min, max, step, fmt, describedBy) => {
        const field = el('div', 'vyp-field');
        const head = el('div', 'vyp-field-label');
        head.appendChild(el('span', '', label));
        const valSpan = el('span', 'vyp-field-value', '');
        head.appendChild(valSpan);
        const input = document.createElement('input');
        input.type = 'range';
        input.min = String(min);
        input.max = String(max);
        input.step = String(step);
        input.setAttribute('aria-label', label);
        const sync = () => {
          const v = Number(input.value);
          valSpan.textContent = fmt(v);
          this._setRangeFill(input, (v - min) / (max - min));
        };
        input.addEventListener('input', () => {
          sync();
          this._updateAmbientConfig({ [key]: Number(input.value), preset: 'custom' });
        });
        field.append(head, input);
        body.appendChild(field);
        sliders[key] = { input, valSpan, fmt, sync };
        return input;
      };

      makeSlider('intensity', 'Intensidad', LIMITS.minIntensity, LIMITS.maxIntensity, 0.01, (v) => `${Math.round(v * 100)}%`);
      makeSlider('radiusPct', 'Radio del halo', LIMITS.minRadius, LIMITS.maxRadius, 1, (v) => `${Math.round(v)}%`);
      makeSlider('rotationCoupling', 'Acople a la rotación', LIMITS.minCoupling, LIMITS.maxCoupling, 0.01, (v) => `${Math.round(v * 100)}%`);
      makeSlider('sceneSensitivity', 'Sensibilidad de escena', LIMITS.minSceneSensitivity, LIMITS.maxSceneSensitivity, 0.01, (v) => `${Math.round(v * 100)}%`);

      body.appendChild(el('div', 'vyp-divider'));
      body.appendChild(el('div', 'vyp-section-title', 'Color y movimiento'));
      makeSlider('saturation', 'Saturación', LIMITS.minSaturation, LIMITS.maxSaturation, 5, (v) => `${Math.round(v)}%`);
      makeSlider('fps', 'FPS objetivo', LIMITS.minFps, LIMITS.maxFps, 1, (v) => `${Math.round(v)} fps`);
      makeSlider('smoothing', 'Suavizado temporal', 0, 0.96, 0.02, (v) => `${Math.round(v * 100)}%`);

      // Capas
      body.appendChild(el('div', 'vyp-divider'));
      body.appendChild(el('div', 'vyp-section-title', 'Capas'));
      const layersGrid = el('div', 'vyp-layer-grid');
      const layerInputs = {};
      for (const layer of AMBIENT_LAYERS) {
        const check = makeCheck(layer.label, (checked) => {
          this._updateAmbientConfig({ layers: { [layer.id]: checked }, preset: 'custom' });
        });
        layerInputs[layer.id] = check.input;
        layersGrid.appendChild(check.label);
      }
      body.appendChild(layersGrid);

      // Muestreo
      body.appendChild(el('div', 'vyp-divider'));
      body.appendChild(el('div', 'vyp-section-title', 'Muestreo'));
      const resField = el('div', 'vyp-field');
      const resLabel = el('div', 'vyp-field-label');
      resLabel.appendChild(el('span', '', 'Resolución de muestreo'));
      resField.appendChild(resLabel);
      const resSelect = el('select', 'vyp-select');
      resSelect.setAttribute('aria-label', 'Resolución de muestreo del video');
      for (const [key, info] of Object.entries(AMBIENT_RESOLUTIONS)) {
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = info.label;
        resSelect.appendChild(opt);
      }
      resField.appendChild(resSelect);
      body.appendChild(resField);

      const antiFlicker = makeCheck('Reducción de parpadeo', (checked) => {
        this._updateAmbientConfig({ antiFlicker: checked, preset: 'custom' });
      });
      const crop = makeCheck('Recortar barras negras', (checked) => {
        this._updateAmbientConfig({ cropBlackBars: checked, preset: 'custom' });
      });
      const dither = makeCheck('Dithering (anti-banding)', (checked) => {
        this._updateAmbientConfig({ dither: checked, preset: 'custom' });
      });
      const lightsOut = makeCheck('Luces apagadas (Cine)', (checked) => {
        this._updateAmbientConfig({ lightsOut: checked, preset: 'custom' });
      });
      body.append(antiFlicker.label, crop.label, dither.label, lightsOut.label);

      // Reset
      const resetBtn = el('button', 'vyp-btn');
      resetBtn.type = 'button';
      resetBtn.append(makeIcon('refresh'), el('span', '', 'Restablecer valores'));
      resetBtn.addEventListener('click', () => {
        this._updateAmbientConfig({
          ...DEFAULT_AMBIENT_CONFIG,
          layers: { ...DEFAULT_AMBIENT_LAYERS }
        });
      });
      body.appendChild(resetBtn);

      // Wire controls
      enable.input.addEventListener('change', () => {});
      modeSelect.addEventListener('change', () => {
        this._updateAmbientConfig({ mode: modeSelect.value, preset: 'custom' });
      });
      resSelect.addEventListener('change', () => {
        this._updateAmbientConfig({ sampleResolution: resSelect.value, preset: 'custom' });
      });
      sourceSelect.addEventListener('change', () => {
        this._updateAmbientConfig({ lightSource: sourceSelect.value, preset: 'custom' });
      });
      blendSelect.addEventListener('change', () => {
        this._updateAmbientConfig({ blendMode: blendSelect.value, preset: 'custom' });
      });

      this.ambUI = {
        enableCheck: enable.input,
        modeSelect,
        sourceSelect,
        blendSelect,
        resSelect,
        antiFlickerCheck: antiFlicker.input,
        cropCheck: crop.input,
        ditherCheck: dither.input,
        lightsOutCheck: lightsOut.input,
        sliders,
        layers: layerInputs,
        presetBtns
      };

      panel.append(header, body);
      return panel;
    }

    _bindEvents() {
      const u = this.ui;

      // Direct click on vinyl pauses/resumes cleanly at exact angle.
      u.clickShield.addEventListener('click', (e) => {
        e.stopPropagation();
        this.togglePlayPause();
      });

      // Clicking free area of sleeve or toggle button toggles vertical toolbar.
      u.toolbarToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        this._toggleVbar();
      });
      u.sleeve.addEventListener('click', (e) => {
        if (e.target === u.sleeve || u.titleEl.contains(e.target) || e.target === u.authorEl || e.target === u.sleeveBadge) {
          this._toggleVbar();
        }
      });

      // Etapa 7l: arrastre libre 2D con Pointer Events (doble clic vuelve al borde derecho).
      let dragging = false;
      let dragOffsetX = 0;
      let dragOffsetY = 0;
      let dragRectW = 0;
      let dragRectH = 0;
      u.dragHandle.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.stopPropagation();
        e.preventDefault();
        const r = u.root.getBoundingClientRect();
        dragRectW = r.width;
        dragRectH = r.height;
        dragOffsetX = e.clientX - r.left;
        dragOffsetY = e.clientY - r.top;
        dragging = true;
        u.root.classList.add('vyp-dragging');
        try {
          u.dragHandle.setPointerCapture(e.pointerId);
        } catch {
          // Ignore.
        }
      });
      u.dragHandle.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const maxLeft = Math.max(0, window.innerWidth - dragRectW);
        const maxTop = Math.max(0, window.innerHeight - dragRectH);
        const left = clamp(e.clientX - dragOffsetX, 0, maxLeft);
        const top = clamp(e.clientY - dragOffsetY, 0, maxTop);
        const x = maxLeft > 0 ? left / maxLeft : 1;
        const y = maxTop > 0 ? top / maxTop : 0.5;
        this.settings.vinylPos = { x, y };
        this.settings.vinylSideY = clamp((y * 100), 12, 88);
        this._applyPosition();
      });
      const finishDrag = (e) => {
        if (!dragging) return;
        dragging = false;
        u.root.classList.remove('vyp-dragging');
        try {
          u.dragHandle.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore.
        }
        storage.patchSection(STORAGE_KEYS.settings, {
          vinylPos: this.settings.vinylPos,
          vinylSideY: this.settings.vinylSideY
        }).catch(() => {});
      };
      u.dragHandle.addEventListener('pointerup', finishDrag);
      u.dragHandle.addEventListener('pointercancel', finishDrag);
      u.dragHandle.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        this.settings.vinylPos = null;
        this.settings.vinylSideY = 50;
        this._applyPosition();
        this._announce('Vinilo acoplado al borde derecho');
        storage.patchSection(STORAGE_KEYS.settings, { vinylPos: null, vinylSideY: 50 }).catch(() => {});
      });
      u.dragHandle.addEventListener('keydown', (e) => {
        const step = e.shiftKey ? 0.08 : 0.025;
        const cur = this.settings.vinylPos;
        let nextPos = null;
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          const base = cur && typeof cur === 'object'
            ? { x: clamp(cur.x, 0, 1, 1), y: clamp(cur.y, 0, 1, 0.5) }
            : { x: 1, y: clamp((this.settings.vinylSideY - 12) / 76, 0, 1, 0.5) };
          if (e.key === 'ArrowUp') base.y = clamp(base.y - step, 0, 1);
          if (e.key === 'ArrowDown') base.y = clamp(base.y + step, 0, 1);
          if (e.key === 'ArrowLeft') base.x = clamp(base.x - step, 0, 1);
          if (e.key === 'ArrowRight') base.x = clamp(base.x + step, 0, 1);
          nextPos = base;
        } else if (e.key === 'Home') {
          nextPos = null;
        } else {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        this.settings.vinylPos = nextPos;
        if (nextPos === null) this.settings.vinylSideY = 50;
        this._applyPosition();
        this._announce(nextPos ? 'Posición del vinilo actualizada' : 'Vinilo acoplado al borde derecho');
        storage.patchSection(STORAGE_KEYS.settings, {
          vinylPos: this.settings.vinylPos,
          vinylSideY: this.settings.vinylSideY
        }).catch(() => {});
      });

      // Transport
      u.prevBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.playPrev();
      });
      u.nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.playNext(false);
      });
      u.playPauseSleeveBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.togglePlayPause();
      });
      u.vPlayBtn.addEventListener('click', () => this.togglePlayPause());

      // Seek bar
      u.seek.addEventListener('input', () => {
        this.isSeeking = true;
        const max = Number(u.seek.max) || 100;
        const value = Number(u.seek.value) || 0;
        u.curTimeEl.textContent = formatTime(value);
        this._setRangeFill(u.seek, max > 0 ? value / max : 0);
        this._setRingProgress(max > 0 ? value / max : 0);
      });
      u.seek.addEventListener('change', () => {
        const targetTime = Number(u.seek.value);
        this.isSeeking = false;
        this._sendPlayerCommand('SEEK', { time: targetTime });
        this._updatePlayerState({ currentTime: targetTime }, true);
      });

      // Main drawer triggers
      u.playlistsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._togglePanel('playlists');
      });
      u.searchBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._togglePanel('search');
      });
      u.sleepBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._cycleSleepTimer();
      });
      u.sleepSleeveBadge.addEventListener('click', (e) => {
        e.stopPropagation();
        this._cycleSleepTimer();
      });
      u.stowBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._setStowed(true);
      });
      u.miniDisc.addEventListener('click', (e) => {
        e.stopPropagation();
        this._setStowed(false);
      });
      u.powerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._powerArmed) {
          this._disarmPower();
          this._powerOff();
          return;
        }
        this._powerArmed = true;
        u.powerBtn.classList.add('confirm');
        const msg = '¿Apagar la extensión? Hacé clic de nuevo para confirmar';
        u.powerBtn.title = msg;
        u.powerBtn.setAttribute('aria-label', msg);
        this._announce(msg);
        this._powerTimer = setTimeout(() => this._disarmPower(), 3500);
      });

      u.ambientBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._togglePanel('ambient');
      });
      u.popoutBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._togglePopout();
      });

      // Vertical toolbar controls
      u.speedUpBtn.addEventListener('click', () => this._stepSpeed(1));
      u.speedDownBtn.addEventListener('click', () => this._stepSpeed(-1));
      u.pitchBtn.addEventListener('click', () => {
        const nextPreserve = !this.playerState.preservesPitch;
        this._sendPlayerCommand('SET_PRESERVES_PITCH', { preservesPitch: nextPreserve });
        this._updatePlayerState({ preservesPitch: nextPreserve }, true);
      });

      u.volBtn.addEventListener('click', () => {
        const willOpen = u.volPopover.classList.contains('hidden');
        u.volPopover.classList.toggle('hidden', !willOpen);
        u.volBtn.setAttribute('aria-expanded', String(willOpen));
      });
      u.muteBtn.addEventListener('click', () => {
        const nextMuted = !this.playerState.muted;
        this._sendPlayerCommand('SET_MUTED', { muted: nextMuted });
        this._updatePlayerState({ muted: nextMuted }, true);
      });
      u.volSlider.addEventListener('input', () => {
        const vol = clamp(Number(u.volSlider.value) / 100, 0, 1);
        this._setRangeFill(u.volSlider, vol);
        this._sendPlayerCommand('SET_VOLUME', { volume: vol });
        this._updatePlayerState({ volume: vol, muted: vol === 0 }, false);
      });

      // Bug 5: aislar eventos de teclado de los campos editables dentro del Shadow DOM
      // para que escribir en el buscador (o filtro/URL) no dispare los atajos de YouTube
      // (Espacio pausa, números saltan de posición, k/j/l/m/f, etc.).
      const isolateEditableKey = (e) => {
        const path = typeof e.composedPath === 'function' ? e.composedPath() : [e.target];
        const target = path[0] || e.target;
        const tag = target && target.tagName ? String(target.tagName).toLowerCase() : '';
        const isEditable =
          tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(target && target.isContentEditable);
        if (!isEditable) return;
        if (e.type === 'keydown' && e.key === 'Escape') {
          this._handleKeydown(e);
        }
        e.stopPropagation();
      };
      this.shadow.addEventListener('keydown', isolateEditableKey);
      this.shadow.addEventListener('keypress', isolateEditableKey);
      this.shadow.addEventListener('keyup', isolateEditableKey);

      // Atajos de teclado cuando el foco está dentro del overlay.
      this.host.addEventListener('keydown', (e) => this._handleKeydown(e));

      // Cerrar popover de volumen al hacer clic afuera.
      this.shadow.addEventListener('pointerdown', (e) => {
        if (u.volPopover.classList.contains('hidden')) return;
        if (e.target === u.volBtn || u.volPopover.contains(e.target)) return;
        u.volPopover.classList.add('hidden');
        u.volBtn.setAttribute('aria-expanded', 'false');
      });
    }

    _toggleVbar() {
      this.vbarOpen = !this.vbarOpen;
      this.ui.vbar.classList.toggle('hidden', !this.vbarOpen);
      this.ui.toolbarToggle.classList.toggle('active', this.vbarOpen);
      this.ui.toolbarToggle.setAttribute('aria-expanded', String(this.vbarOpen));
      if (!this.vbarOpen) {
        this.ui.volPopover.classList.add('hidden');
        this.ui.volBtn.setAttribute('aria-expanded', 'false');
      }
    }

    _togglePanel(panelName, focusPanel = false) {
      this.activePanel = this.activePanel === panelName ? null : panelName;
      const panels = {
        playlists: this.ui.playlistsPanel,
        search: this.ui.searchPanel,
        ambient: this.ui.ambientPanel
      };
      for (const [name, node] of Object.entries(panels)) {
        const open = this.activePanel === name;
        node.classList.toggle('hidden', !open);
        node.setAttribute('aria-hidden', String(!open));
      }
      const triggers = {
        playlists: this.ui.playlistsBtn,
        search: this.ui.searchBtn,
        ambient: this.ui.ambientBtn
      };
      for (const [name, btn] of Object.entries(triggers)) {
        const open = this.activePanel === name;
        btn.classList.toggle('active', open);
        btn.setAttribute('aria-expanded', String(open));
      }

      if (this.activePanel === 'playlists' && this.playlistsCache === null) {
        this._loadUserPlaylists(false);
      }
      if (focusPanel && this.activePanel) {
        const first = panels[this.activePanel].querySelector('input, select, button');
        if (first) first.focus({ preventScroll: true });
      }
    }

    _scheduleGeometry() {
      if (this._geometryRaf !== null) return;
      this._geometryRaf = requestAnimationFrame(() => {
        this._geometryRaf = null;
        this._applyPosition();
      });
    }

    _applyPosition() {
      const u = this.ui;
      if (!u || !u.root) return;
      const size = clamp(this.settings.vinylSizePx, 120, 260);
      const pos = this.settings.vinylPos;
      const isFree = Boolean(
        pos && typeof pos === 'object' &&
        Number.isFinite(Number(pos.x)) && Number.isFinite(Number(pos.y))
      );

      if (isFree) {
        u.root.classList.add('vyp-free-pos');
        const r = u.root.getBoundingClientRect();
        const maxLeft = Math.max(0, window.innerWidth - (r.width || 0));
        const maxTop = Math.max(0, window.innerHeight - (r.height || 0));
        const left = clamp(Number(pos.x), 0, 1, 1) * maxLeft;
        const top = clamp(Number(pos.y), 0, 1, 0.5) * maxTop;
        u.root.style.left = `${left.toFixed(1)}px`;
        u.root.style.top = `${top.toFixed(1)}px`;
        u.root.style.right = 'auto';
        if (u.dragHandle) {
          u.dragHandle.setAttribute('aria-valuenow', String(Math.round(clamp(Number(pos.y), 0, 1, 0.5) * 100)));
        }
      } else {
        const y = clamp(this.settings.vinylSideY, 12, 88);
        u.root.classList.remove('vyp-free-pos');
        u.root.style.left = '';
        u.root.style.right = '0';
        u.root.style.top = `${y}%`;
        if (u.dragHandle) {
          u.dragHandle.setAttribute('aria-valuenow', String(Math.round(y)));
        }
      }

      let sleeveRect = null;
      try {
        const r = u.sleeve.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          sleeveRect = { x: r.left, y: r.top, width: r.width, height: r.height };
        }
      } catch {
        sleeveRect = null;
      }

      let centerX = window.innerWidth - size / 2 - 4;
      let centerY = (window.innerHeight * clamp(this.settings.vinylSideY, 12, 88)) / 100;
      try {
        const dr = u.vinylWrap.getBoundingClientRect();
        if (dr.width > 0 && dr.height > 0) {
          centerX = dr.left + dr.width / 2;
          centerY = dr.top + dr.height / 2;
        }
      } catch {
        // Fallback al borde derecho.
      }

      this.ambient.setGeometry({
        centerX,
        centerY,
        discSize: size,
        zoom: clamp(this.settings.videoZoomPct, LIMITS.minZoom, LIMITS.maxZoom) / 100,
        sleeveRect
      });
    }

    _applyRootVisibility() {
      const root = this.ui && this.ui.root;
      if (!root || !this.host) return;
      // Ocultar "de verdad" (visibility) sólo cuando corresponde. Mientras la pestaña está
      // en segundo plano (ajustes sin revalidar) usamos sólo opacity: poner visibility:hidden
      // sobre el iframe de YouTube puede dejarlo en blanco al volver a mostrarlo.
      const hiddenForReal = !this._stylesReady || this._shouldBeHidden();
      const hidden = hiddenForReal || this._settingsStale;
      root.classList.toggle('vyp-hidden', hidden);
      // Doble seguro inline: aunque overlay.css todavía no haya cargado (o falle),
      // el host y sus paneles quedan invisibles; con la extensión deshabilitada no
      // hay ningún frame en que el overlay pueda asomar.
      this.host.style.visibility = hiddenForReal ? 'hidden' : 'visible';
      root.style.visibility = hiddenForReal ? 'hidden' : 'visible';
      this.host.style.opacity = this._settingsStale ? '0' : '1';
    }

    _applySettings() {
      const hidden = this._shouldBeHidden();
      this._applyRootVisibility();
      this.ambient.setHidden(hidden || Boolean(this.settings.discStowed) || document.visibilityState === 'hidden');
      this._suspendAudioForDisable();

      const s = this.settings;
      if (this.host) {
        this.host.setAttribute('data-vyp-theme', s.theme === 'lain' ? 'lain' : 'vinyl');
      }
      this.ui.root.style.setProperty('--vinyl-size', `${clamp(s.vinylSizePx, 120, 260)}px`);
      this.ui.root.style.setProperty('--video-zoom', String(clamp(s.videoZoomPct, LIMITS.minZoom, LIMITS.maxZoom) / 100));
      this.ui.root.style.setProperty('--grooves-opacity', String(clamp(s.groovesOpacity, 0, 1)));
      this.ui.root.style.setProperty('--sleeve-opacity', String(clamp(s.sleeveOpacity, 0, 0.85)));
      this.ui.root.style.setProperty('--sleeve-blur', s.sleeveBlur ? '4px' : '0px');
      this._applyStowed();
      this.ui.root.classList.toggle('no-tonearm', s.showTonearm === false);
      this._applyPosition();
      // Con el layout aplicado, medimos el sobre y centramos el halo.
      this._scheduleGeometry();
      this._measureMarquee();
    }

    _applyAmbientConfig() {
      const c = {
        ...DEFAULT_AMBIENT_CONFIG,
        ...this.ambientConfig,
        layers: { ...DEFAULT_AMBIENT_LAYERS, ...(this.ambientConfig.layers || {}) }
      };
      this.ambientConfig = c;
      this.ambient.updateConfig(c);
      this._sendPlayerCommand('CONFIGURE_AMBIENT', c);

      if (this.ambUI) {
        this.ambUI.enableCheck.checked = Boolean(c.enabled);
        this.ambUI.modeSelect.value = c.mode;
        if (this.ambUI.sourceSelect) this.ambUI.sourceSelect.value = c.lightSource === 'sectors' ? 'sectors' : 'video';
        if (this.ambUI.blendSelect) this.ambUI.blendSelect.value = c.blendMode === 'normal' ? 'normal' : 'screen';
        this.ambUI.resSelect.value = c.sampleResolution;
        this.ambUI.antiFlickerCheck.checked = Boolean(c.antiFlicker);
        this.ambUI.cropCheck.checked = Boolean(c.cropBlackBars);
        if (this.ambUI.ditherCheck) this.ambUI.ditherCheck.checked = c.dither !== false;
        if (this.ambUI.lightsOutCheck) this.ambUI.lightsOutCheck.checked = Boolean(c.lightsOut);
        for (const [key, item] of Object.entries(this.ambUI.sliders)) {
          const val = Number.isFinite(Number(c[key])) ? Number(c[key]) : 0;
          item.input.value = String(val);
          item.sync();
        }
        for (const [key, input] of Object.entries(this.ambUI.layers)) {
          input.checked = Boolean(c.layers[key]);
        }
        for (const btn of this.ambUI.presetBtns) {
          btn.classList.toggle('active', btn.dataset.preset === c.preset);
        }
      }
      this._syncAmbientActive();
    }

    _syncAmbientActive() {
      // El motor queda activo aunque esté en pausa para poder atenuar con inercia.
      const shouldRun =
        this.ambientConfig.enabled &&
        Boolean(this.playerState.videoId) &&
        !this._ambientSuppressed() &&
        document.visibilityState !== 'hidden' &&
        (this.playerState.mode === 'popout' || this.hasAudioClaim);
      this.ambient.setPlayback({
        paused: Boolean(this.playerState.paused),
        rate: Number(this.playerState.playbackRate) || 1
      });
      this.ambient.setActive(shouldRun);
      if (shouldRun) this.ambient.setDiscAngle(this.angle);
    }

    // ---- Temporizador para dormir: 15 / 30 / 60 min o al terminar el tema ----
    // Persiste en storage.local (sleepTimer) para sobrevivir cambios de pestaña dueña.
    _isSleepOwner() {
      return this.playerState.mode === 'popout' || this.hasAudioClaim;
    }

    _cycleSleepTimer() {
      const curState = this._sleep || this._sleepState;
      const cur = curState && curState.step !== null ? curState.step : null;
      const idx = cur === null ? -1 : SLEEP_STEPS.indexOf(cur);
      const next = idx + 1 < SLEEP_STEPS.length ? SLEEP_STEPS[idx + 1] : null;
      if (next === null) {
        this._cancelSleep(true);
        return;
      }
      this._startSleep(next);
    }

    _persistSleepState(state) {
      const clean = {
        step: state && state.step !== null ? state.step : null,
        endsAt: state && typeof state.endsAt === 'number' ? state.endsAt : null
      };
      this._sleepState = clean;
      storage.setSection(STORAGE_KEYS.sleepTimer, clean).catch(() => {});
    }

    _startSleep(step) {
      this._stopLocalSleep(true);
      const state = {
        step,
        endsAt: step === 'track' ? null : Date.now() + step * 60000
      };
      this._persistSleepState(state);
      this._armLocalSleep(state);
      this._renderSleep();
      this._announce(
        step === 'track'
          ? 'Temporizador: se detiene al terminar el tema'
          : `Temporizador: ${step} minutos`
      );
    }

    _armLocalSleep(state) {
      if (!state || state.step === null) return;
      if (!this._isSleepOwner()) return;
      if (state.endsAt !== null && state.endsAt <= Date.now()) {
        this._persistSleepState(DEFAULT_SLEEP_TIMER);
        return;
      }
      if (this._sleep) clearInterval(this._sleep.intervalId);
      const s = {
        step: state.step,
        endsAt: state.endsAt,
        fading: false,
        origVolume: null,
        intervalId: null
      };
      s.intervalId = setInterval(() => this._sleepTick(), 500);
      this._sleep = s;
    }

    _stopLocalSleep(restoreVolume = true) {
      const s = this._sleep;
      if (!s) return;
      clearInterval(s.intervalId);
      this._sleep = null;
      if (restoreVolume && s.fading && s.origVolume !== null) {
        this._sendPlayerCommand('SET_VOLUME', { volume: s.origVolume });
      }
    }

    _syncSleepWithClaim() {
      const st = this._sleepState;
      if (!st || st.step === null) {
        this._stopLocalSleep(true);
        this._renderSleep();
        return;
      }
      if (st.endsAt !== null && st.endsAt <= Date.now()) {
        this._stopLocalSleep(true);
        this._persistSleepState(DEFAULT_SLEEP_TIMER);
        this._renderSleep();
        return;
      }
      if (!this._sleep || this._sleep.step !== st.step || this._sleep.endsAt !== st.endsAt) {
        this._armLocalSleep(st);
      }
      this._renderSleep();
    }

    _cancelSleep(announce, { persist = true } = {}) {
      this._stopLocalSleep(true);
      if (persist) {
        this._persistSleepState(DEFAULT_SLEEP_TIMER);
      }
      this._renderSleep();
      if (announce) this._announce('Temporizador desactivado');
    }

    _sleepTick() {
      const s = this._sleep;
      if (!s) return;
      // Si otra pestaña tomó el audio, soltamos el intervalo local pero conservamos la elección.
      if (!this._isSleepOwner()) {
        this._stopLocalSleep(true);
        this._renderSleep();
        return;
      }
      if (s.endsAt !== null) {
        const left = s.endsAt - Date.now();
        if (left <= 0) {
          this._sleepFinish();
          return;
        }
        if (left <= SLEEP_FADE_MS && !this.playerState.paused) {
          if (!s.fading) {
            s.fading = true;
            s.origVolume = clamp(Number(this.playerState.volume) || 0.8, 0, 1);
          }
          this._sendPlayerCommand('SET_VOLUME', { volume: Math.max(0, s.origVolume * (left / SLEEP_FADE_MS)) });
        }
      }
      this._renderSleep();
    }

    _sleepFinish() {
      const s = this._sleep;
      if (!s) return;
      clearInterval(s.intervalId);
      this._sleep = null;
      this._persistSleepState(DEFAULT_SLEEP_TIMER);
      if (!this.playerState.paused) {
        this._sendPlayerCommand('PAUSE');
        this._updatePlayerState({ paused: true }, true);
      }
      // Volumen de vuelta al valor original para la próxima vez que se reproduzca.
      if (s.fading && s.origVolume !== null) {
        this._sendPlayerCommand('SET_VOLUME', { volume: s.origVolume });
      }
      this._renderSleep();
      this._announce('Temporizador: música detenida');
    }

    // Devuelve true si el tema que terminó debía ser el último (no avanzar a la cola).
    _sleepConsumeTrackEnd() {
      const s = this._sleep;
      if (!s || s.endsAt !== null) return false;
      clearInterval(s.intervalId);
      this._sleep = null;
      this._persistSleepState(DEFAULT_SLEEP_TIMER);
      this._updatePlayerState({ paused: true }, true);
      this._renderSleep();
      this._announce('Temporizador: música detenida al terminar el tema');
      return true;
    }

    _renderSleep() {
      const u = this.ui;
      if (!u || !u.sleepBtn) return;
      const s = this._sleep || (this._sleepState && this._sleepState.step !== null ? this._sleepState : null);
      u.sleepBtn.classList.toggle('active', Boolean(s));
      u.sleepBadge.hidden = !s;
      if (u.sleepSleeveBadge) u.sleepSleeveBadge.hidden = !s;
      if (!s) {
        u.sleepBtn.title = 'Temporizador para dormir (T)';
        u.sleepBtn.setAttribute('aria-label', 'Temporizador para dormir');
        return;
      }
      let text = 'fin';
      if (s.endsAt !== null) {
        const left = Math.max(0, s.endsAt - Date.now());
        text = left >= 60000 ? `${Math.ceil(left / 60000)}m` : `${Math.ceil(left / 1000)}s`;
      }
      u.sleepBadge.textContent = text;
      const label = s.endsAt === null
        ? 'Temporizador: al terminar el tema (clic o T para cambiar)'
        : `Temporizador: quedan ${text} (clic o T para cambiar)`;
      u.sleepBtn.title = label;
      u.sleepBtn.setAttribute('aria-label', label);
      if (u.sleepSleeveBadge) {
        u.sleepSleeveBadge.textContent = `☾ ${text}`;
        u.sleepSleeveBadge.title = label;
        u.sleepSleeveBadge.setAttribute('aria-label', label);
      }
    }

    // ---- Disco guardado en el sobre / apagado desde el disco ----
    _ambientSuppressed() {
      return this._shouldBeHidden() || Boolean(this.settings.discStowed);
    }

    async _setStowed(stowed) {
      this.settings = { ...this.settings, discStowed: stowed };
      this._applyStowed();
      this._announce(stowed ? 'Disco guardado en el sobre' : 'Disco fuera del sobre');
      try {
        this.settings = await storage.patchSection(STORAGE_KEYS.settings, { discStowed: stowed });
      } catch {
        // Si falla el guardado, el estado local ya cambió.
      }
    }

    _applyStowed() {
      const u = this.ui;
      if (!u || !u.root) return;
      const stowed = Boolean(this.settings.discStowed);
      u.root.classList.toggle('stowed', stowed);
      if ('inert' in u.vinylWrap) u.vinylWrap.inert = stowed;
      u.miniDisc.tabIndex = stowed ? 0 : -1;
      u.miniDisc.setAttribute('aria-hidden', String(!stowed));
      if (this._lastStowed === stowed) return;
      this._lastStowed = stowed;
      if (stowed) {
        u.vbar.classList.add('hidden');
        u.toolbarToggle.setAttribute('aria-expanded', 'false');
      }
      // El halo sale del disco: guardado el disco, apagamos luz y muestreo (el audio sigue).
      this.ambient.setHidden(this._ambientSuppressed() || document.visibilityState === 'hidden');
      this._sendPlayerCommand('SET_AMBIENT_ENABLED', {
        enabled: !stowed && this.ambientConfig.enabled && document.visibilityState !== 'hidden'
      });
      this._syncAmbientActive();
    }

    _disarmPower() {
      this._powerArmed = false;
      if (this._powerTimer) {
        clearTimeout(this._powerTimer);
        this._powerTimer = null;
      }
      const b = this.ui && this.ui.powerBtn;
      if (!b) return;
      b.classList.remove('confirm');
      b.title = 'Apagar la extensión';
      b.setAttribute('aria-label', 'Apagar la extensión');
    }

    // Apaga todo: pausa, suelta el audio y deshabilita el overlay (se reactiva desde el popup).
    async _powerOff() {
      this._cancelSleep(false);
      try {
        if (this.playerState.mode === 'popout') {
          await ext.runtime.sendMessage({ type: 'POPOUT_CLOSE', restoreEmbedded: true });
        } else {
          this._sendPlayerCommand('PAUSE');
        }
      } catch {
        // Seguimos apagando igual.
      }
      this._discardPlayerStateThrottled();
      this._unmountIframe();
      this.playerState = { ...this.playerState, paused: true, mode: 'embedded' };
      await this._syncPlayerStateToSW({ paused: true, mode: 'embedded' }, { force: true });
      if (this.hasAudioClaim) {
        this.hasAudioClaim = false;
        ext.runtime.sendMessage({ type: 'RELEASE_AUDIO_TAB' }).catch(() => {});
      }
      try {
        this.settings = await storage.patchSection(STORAGE_KEYS.settings, { enabled: false });
      } catch {
        this.settings = { ...this.settings, enabled: false };
      }
      this._applySettings();
      this._renderPlayerState();
    }

    // ---- Media Session: teclas multimedia, panel del navegador, pantalla de bloqueo ----
    // Sólo mientras esta pestaña es dueña del audio embebido; si no, soltamos los handlers
    // para no pisar los de la propia página (p. ej. youtube.com).
    _mediaSessionActive() {
      const ps = this.playerState;
      return Boolean(
        ps.videoId && this.hasAudioClaim && ps.mode === 'embedded' && !this._shouldBeHidden()
      );
    }

    _setMediaHandlers(on) {
      const ms = navigator.mediaSession;
      if (!ms || this._msHandlersOn === on) return;
      this._msHandlersOn = on;
      const set = (action, fn) => {
        try {
          ms.setActionHandler(action, on ? fn : null);
        } catch {
          // Acción no soportada en este navegador.
        }
      };
      const seekTo = (time) => {
        const dur = Number(this.playerState.duration) || 0;
        const t = clamp(time, 0, dur > 0 ? dur : Math.max(0, time));
        this._sendPlayerCommand('SEEK', { time: t });
        this._updatePlayerState({ currentTime: t }, true);
      };
      set('play', () => { if (this.playerState.paused) this.togglePlayPause(); });
      set('pause', () => { if (!this.playerState.paused) this.togglePlayPause(); });
      set('previoustrack', () => this.playPrev());
      set('nexttrack', () => this.playNext(false));
      set('seekto', (d) => { if (Number.isFinite(d?.seekTime)) seekTo(d.seekTime); });
      set('seekbackward', (d) => seekTo((Number(this.playerState.currentTime) || 0) - (d?.seekOffset || 10)));
      set('seekforward', (d) => seekTo((Number(this.playerState.currentTime) || 0) + (d?.seekOffset || 10)));
    }

    _updateMediaSession() {
      const ms = navigator.mediaSession;
      if (!ms) return;
      const ps = this.playerState;
      const active = this._mediaSessionActive();
      this._setMediaHandlers(active);

      if (!active) {
        if (this._msKey) {
          this._msKey = '';
          try {
            ms.metadata = null;
            ms.playbackState = 'none';
          } catch {
            // Ignorar.
          }
        }
        return;
      }

      const art = sanitizeImageUrl(ps.thumbnailUrl || '') ||
        `https://i.ytimg.com/vi/${encodeURIComponent(ps.videoId)}/hqdefault.jpg`;
      const key = `${ps.videoId}|${ps.title}|${ps.author}|${art}`;
      if (key !== this._msKey) {
        this._msKey = key;
        try {
          ms.metadata = new MediaMetadata({
            title: ps.title || `Video ${ps.videoId}`,
            artist: ps.author || '',
            album: this.queueState?.sourceLabel || 'Groove Spinner',
            artwork: [{ src: art, sizes: '480x360', type: 'image/jpeg' }]
          });
        } catch {
          // MediaMetadata no disponible.
        }
      }

      try {
        ms.playbackState = ps.paused ? 'paused' : 'playing';
        const dur = Number(ps.duration) || 0;
        const now = Date.now();
        if (dur > 0 && now - (this._msPosTs || 0) > 1000) {
          this._msPosTs = now;
          ms.setPositionState({
            duration: dur,
            position: clamp(Number(ps.currentTime) || 0, 0, dur),
            playbackRate: Number(ps.playbackRate) || 1
          });
        }
      } catch {
        // setPositionState lanza si los valores no son válidos: lo ignoramos.
      }
    }

    _renderPlayerState() {
      const ps = this.playerState;
      this._updateMediaSession();
      this.ui.root.classList.toggle('vyp-playing', Boolean(ps.videoId) && !ps.paused);
      const u = this.ui;

      const titleText = ps.title || (ps.videoId ? `Video ${ps.videoId}` : 'Sin tema activo');
      if (titleText !== this._lastTitleText) {
        u.titleInner.textContent = titleText;
        u.titleEl.title = titleText;
        this._lastTitleText = titleText;
        if (this._marqueeRaf !== null && this._marqueeRaf !== undefined) {
          cancelAnimationFrame(this._marqueeRaf);
        }
        this._marqueeRaf = requestAnimationFrame(() => {
          this._marqueeRaf = null;
          this._measureMarquee();
        });
      }
      u.authorEl.textContent = ps.author || (
        ps.mode === 'popout'
          ? 'Reproduciendo en Modo Continuo'
          : (ps.mode === 'remote' ? 'YouTube Music (Remoto)' : 'Groove Spinner')
      );

      const thumbUrl = sanitizeImageUrl(
        ps.thumbnailUrl || (ps.videoId && ps.mode !== 'remote' ? `https://i.ytimg.com/vi/${encodeURIComponent(ps.videoId)}/hqdefault.jpg` : '')
      );
      if (thumbUrl) {
        if (u.thumbImg.dataset.src !== thumbUrl) {
          u.thumbImg.dataset.src = thumbUrl;
          u.thumbImg.src = thumbUrl;
        }
        u.thumbImg.classList.toggle('visible', !this.iframe || ps.mode === 'popout' || ps.mode === 'remote' || this.otherTabOwnsAudio);
      } else {
        u.thumbImg.classList.remove('visible');
        u.thumbImg.removeAttribute('src');
        delete u.thumbImg.dataset.src;
      }
      u.emptyMsg.style.display = ps.videoId ? 'none' : 'flex';

      const isPlaying = !ps.paused;
      setButtonIcon(u.playPauseSleeveBtn, isPlaying ? 'pause' : 'play');
      u.playPauseSleeveBtn.title = isPlaying ? 'Pausar' : 'Reanudar';
      u.playPauseSleeveBtn.setAttribute('aria-label', isPlaying ? 'Pausar' : 'Reanudar');
      u.playPauseSleeveBtn.dataset.tip = isPlaying ? 'Pausar' : 'Reproducir';
      setButtonIcon(u.vPlayBtn, isPlaying ? 'pause' : 'play');
      u.vPlayBtn.title = isPlaying ? 'Pausar' : 'Reanudar';
      u.vPlayBtn.setAttribute('aria-label', isPlaying ? 'Pausar' : 'Reanudar');
      u.clickShield.setAttribute('aria-label', isPlaying ? 'Pausar' : 'Reproducir');

      u.speedBadge.textContent = `${Number(ps.playbackRate || 1).toFixed(2)}x`;
      // Pitch button is active when vinyl pitch effect is ON (preservesPitch === false)
      const vinylPitchOn = ps.preservesPitch === false;
      u.pitchBtn.classList.toggle('active', vinylPitchOn);
      u.pitchBtn.setAttribute('aria-pressed', String(vinylPitchOn));
      u.pitchBtn.title = vinylPitchOn
        ? 'Pitch de vinilo: ACTIVADO (cambia el tono con la velocidad)'
        : 'Pitch de vinilo: DESACTIVADO (conserva el tono)';

      // Volume icon & popover
      const vol = clamp(ps.volume, 0, 1);
      u.volSlider.value = String(Math.round(vol * 100));
      this._setRangeFill(u.volSlider, vol);
      u.volPct.textContent = ps.muted || vol === 0 ? '0%' : `${Math.round(vol * 100)}%`;
      u.muteBtn.textContent = ps.muted ? 'Act.' : 'Sil.';
      u.muteBtn.setAttribute('aria-pressed', String(Boolean(ps.muted)));
      if (ps.muted || vol === 0) setButtonIcon(u.volBtn, 'volMute');
      else if (vol < 0.35) setButtonIcon(u.volBtn, 'volLow');
      else if (vol < 0.7) setButtonIcon(u.volBtn, 'volMed');
      else setButtonIcon(u.volBtn, 'volHigh');

      // Progress / Seek
      if (!this.isSeeking) {
        const dur = Number(ps.duration) || 0;
        const cur = Number(ps.currentTime) || 0;
        const ratio = dur > 0 ? clamp(cur / dur, 0, 1) : 0;
        u.seek.max = String(dur > 0 ? dur : 100);
        u.seek.value = String(dur > 0 ? Math.min(dur, cur) : 0);
        u.seek.setAttribute('aria-valuetext', `${formatTime(cur)} de ${formatTime(dur)}`);
        u.curTimeEl.textContent = formatTime(cur);
        u.durTimeEl.textContent = formatTime(dur);
        this._setRangeFill(u.seek, ratio);
        this._setRingProgress(ratio);
      }

      // Pop-out / Remote indicator
      const inPopout = ps.mode === 'popout';
      const inRemote = ps.mode === 'remote';
      u.modeBadge.classList.toggle('visible', inPopout || inRemote);
      u.modeBadge.textContent = inRemote ? 'REMOTE' : 'POPOUT';
      u.popoutBtn.classList.toggle('active', inPopout);
      u.popoutBtn.setAttribute('aria-pressed', String(inPopout));
      u.popoutBtn.title = inPopout ? 'Volver a modo embebido' : 'Abrir Modo Continuo (Pop-out)';
      u.sleeveBadge.textContent = inRemote ? 'REMOTE' : (inPopout ? 'POPOUT' : 'EMBED');
      u.sleeveBadge.classList.toggle('popout', inPopout || inRemote);
      u.sleeveBadge.title = inRemote
        ? 'Controlando la pestaña de YouTube Music'
        : (inPopout ? 'Reproduciendo en la ventana de Modo Continuo' : 'Video embebido en el disco');

      // Shuffle / Repeat UI
      if (this.plUI) {
        this.plUI.shuffleLabel.textContent = ps.shuffle ? 'Aleatorio: ON' : 'Aleatorio: OFF';
        this.plUI.shuffleBtn.classList.toggle('active', Boolean(ps.shuffle));
        this.plUI.shuffleBtn.setAttribute('aria-pressed', String(Boolean(ps.shuffle)));
        const repLabels = { none: 'NO', playlist: 'LISTA', one: '1' };
        this.plUI.repeatLabel.textContent = `Repetir: ${repLabels[ps.repeat] || 'NO'}`;
        this.plUI.repeatBtn.classList.toggle('active', ps.repeat !== 'none');
        this.plUI.repeatBtn.setAttribute('aria-pressed', String(ps.repeat !== 'none'));
        this.plUI.tabs.setAttribute('data-tab', this.playlistTab || 'lists');
        const tabIdx = { lists: 0, items: 1, queue: 2 }[this.playlistTab || 'lists'] || 0;
        this.plUI.tabIndicator.style.transform = `translateX(${tabIdx * 100}%)`;
      }

      // Anuncio accesible sólo cuando cambia el tema.
      if (ps.videoId && ps.videoId !== this._lastAnnouncedId) {
        this._lastAnnouncedId = ps.videoId;
        this._announce(`Reproduciendo: ${titleText}${ps.author ? ` — ${ps.author}` : ''}`);
      } else if (!ps.videoId && this._lastAnnouncedId) {
        this._lastAnnouncedId = null;
      }

      this._renderNoticeBanner();
      this._syncAmbientActive();
    }

    _announce(text) {
      const region = this.ui.liveRegion;
      if (!region || !text) return;
      region.textContent = '';
      requestAnimationFrame(() => {
        if (this.ui.liveRegion) this.ui.liveRegion.textContent = String(text);
      });
    }

    _setRangeFill(input, ratio) {
      if (!input) return;
      const pct = clamp(Number.isFinite(ratio) ? ratio : 0, 0, 1) * 100;
      input.style.setProperty('--fill', `${pct.toFixed(2)}%`);
    }

    _setRingProgress(ratio) {
      const ring = this.ui.ringFill;
      if (!ring) return;
      const p = clamp(Number.isFinite(ratio) ? ratio : 0, 0, 1);
      ring.style.strokeDashoffset = (RING_CIRC * (1 - p)).toFixed(3);
      ring.style.opacity = p > 0.001 ? '1' : '0.55';
    }

    _measureMarquee() {
      const { titleEl, titleInner } = this.ui;
      if (!titleEl || !titleInner) return;
      titleEl.classList.remove('marquee');
      titleEl.style.removeProperty('--marquee-distance');
      titleEl.style.removeProperty('--marquee-duration');
      const overflow = titleInner.scrollWidth - titleEl.clientWidth;
      if (overflow > 4 && titleEl.clientWidth > 0) {
        titleEl.style.setProperty('--marquee-distance', `${Math.min(overflow + 8, 220)}px`);
        titleEl.style.setProperty('--marquee-duration', `${clamp(5 + overflow / 12, 7, 20).toFixed(1)}s`);
        titleEl.classList.add('marquee');
      }
    }

    _renderNoticeBanner() {
      const n = this.ui.notice;
      const textEl = this.ui.noticeText;
      const actionsEl = this.ui.noticeActions;
      while (actionsEl.firstChild) actionsEl.removeChild(actionsEl.firstChild);

      if (this.embedErrorCode !== null) {
        n.classList.remove('hidden');
        textEl.textContent = `No se puede reproducir embebido (error ${this.embedErrorCode}). Puede tener restricción de edad o el embed bloqueado.`;
        const openPopBtn = el('button', 'vyp-mini-btn primary', 'Abrir en YouTube');
        openPopBtn.type = 'button';
        openPopBtn.addEventListener('click', () => this._openPopout(true));
        const skipBtn = el('button', 'vyp-mini-btn', 'Saltar');
        skipBtn.type = 'button';
        skipBtn.addEventListener('click', () => {
          this.embedErrorCode = null;
          this.playNext(false);
        });
        actionsEl.append(openPopBtn, skipBtn);
        return;
      }

      if (this.playerState.mode === 'embedded' && this.otherTabOwnsAudio && this.playerState.videoId) {
        n.classList.remove('hidden');
        textEl.textContent = 'Audio activo en otra pestaña.';
        const moveBtn = el('button', 'vyp-mini-btn primary', 'Mover reproducción aquí');
        moveBtn.type = 'button';
        moveBtn.addEventListener('click', () => this._claimAudioHere(true));
        actionsEl.appendChild(moveBtn);
        return;
      }

      n.classList.add('hidden');
    }

    async _syncAudioRole() {
      const hadClaim = this.hasAudioClaim;
      try {
        const status = await ext.runtime.sendMessage({ type: 'GET_AUDIO_STATUS' });
        if (status?.isPopoutActive) {
          this.hasAudioClaim = false;
          this.otherTabOwnsAudio = false;
        } else if (status?.isThisTabAudio) {
          this.hasAudioClaim = true;
          this.otherTabOwnsAudio = false;
        } else if (status?.activeAudioTabId !== null && status?.activeAudioTabId !== undefined) {
          this.hasAudioClaim = false;
          this.otherTabOwnsAudio = true;
        } else {
          this.hasAudioClaim = false;
          this.otherTabOwnsAudio = false;
        }
      } catch {
        this.hasAudioClaim = false;
      }
      if (hadClaim && !this.hasAudioClaim) {
        // Perdimos el audio: nada de lo que estaba pendiente del iframe anterior debe
        // seguir enviándose al SW.
        this._discardPlayerStateThrottled();
        this._unmountIframe();
      }
      this._renderNoticeBanner();
    }

    _handleAudioReleased(msg = {}) {
      const hadClaim = this.hasAudioClaim;
      this.hasAudioClaim = false;
      const nextOwner = msg.activeAudioTabId;
      this.otherTabOwnsAudio = nextOwner !== null && nextOwner !== undefined;
      this._stopLocalSleep(true);
      this._discardPlayerStateThrottled();
      this._unmountIframe();
      this.ambient.reset();
      this._renderPlayerState();
      this._renderSleep();
      if (hadClaim) {
        // El nuevo dueño puede haber escrito su pista antes o después de esta
        // notificación: releemos para mostrar el estado vigente sin alternar.
        storage.getSection(STORAGE_KEYS.playerState).then((ps) => {
          if (this.hasAudioClaim || this.playerState.mode !== 'embedded') return;
          this.playerState = { ...DEFAULT_PLAYER_STATE, ...ps };
          this._renderPlayerState();
        }).catch(() => {});
      }
    }

    async _claimAudioHere(force = false, opts = {}) {
      try {
        const res = await ext.runtime.sendMessage({ type: 'CLAIM_AUDIO_TAB', force });
        if (res?.granted) {
          this.hasAudioClaim = true;
          this.otherTabOwnsAudio = false;
          this._syncIframeForState(opts);
          this._syncSleepWithClaim();
          this._renderNoticeBanner();
          if (this.bridgeReady) {
            this._sendPlayerCommand('PLAY');
          }
          return true;
        }
        if (res?.reason === 'other-tab-active') {
          this.otherTabOwnsAudio = true;
          this.hasAudioClaim = false;
          this._renderNoticeBanner();
          this._announce('El audio está activo en otra pestaña.');
        } else if (res?.reason === 'popout-active') {
          this.hasAudioClaim = false;
          this.otherTabOwnsAudio = false;
          this._renderNoticeBanner();
          this._announce('El audio está activo en Modo Continuo (pop-out).');
        }
      } catch {
        // Ignore.
      }
      return false;
    }

    _mountIframe(videoId, { autoplay = false } = {}) {
      this._unmountIframe();
      if (!videoId) return;

      this.bridgeToken = globalThis.crypto?.randomUUID
        ? globalThis.crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      this.bridgeReady = false;
      this.embedErrorCode = null;
      this.loadedVideoId = videoId;

      const iframe = document.createElement('iframe');
      iframe.className = 'vyp-vinyl-iframe';
      iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      iframe.setAttribute('loading', 'eager');
      // autoplay=1 + start=<seg>: sin esto el embed queda "cued" y no hay nada que reproducir.
      iframe.src = buildEmbedUrl(videoId, {
        autoplay,
        start: this.playerState.currentTime
      });

      iframe.addEventListener('load', () => this._sendInit());

      this.ui.videoLayer.insertBefore(iframe, this.ui.thumbImg);
      this.iframe = iframe;
      this.ui.thumbImg.classList.remove('visible');

      // El bridge se inyecta en document_idle y puede cargar después del evento "load":
      // reintentamos INIT hasta recibir BRIDGE_READY (además del BRIDGE_HELLO que manda el bridge).
      let tries = 0;
      this._initTimer = setInterval(() => {
        tries += 1;
        if (this.bridgeReady || this.iframe !== iframe || tries > 30) {
          clearInterval(this._initTimer);
          this._initTimer = null;
          return;
        }
        this._sendInit();
      }, 500);
    }

    _sendInit() {
      this._postToBridge('INIT', {
        ambientConfig: this.ambientConfig,
        initialState: {
          volume: this.playerState.volume,
          muted: this.playerState.muted,
          playbackRate: this.playerState.playbackRate,
          preservesPitch: this.playerState.preservesPitch
        }
      });
    }

    _unmountIframe() {
      if (this._initTimer) {
        clearInterval(this._initTimer);
        this._initTimer = null;
      }
      if (this.iframe && this.iframe.parentNode) {
        this.iframe.parentNode.removeChild(this.iframe);
      }
      this.iframe = null;
      this.bridgeReady = false;
      this.loadedVideoId = null;
    }

    _syncIframeForState({ autoplay } = {}) {
      const ps = this.playerState;
      if (ps.mode === 'popout' || !ps.videoId || this._shouldBeHidden() || !this.hasAudioClaim) {
        this._unmountIframe();
        this.ui.thumbImg.classList.toggle('visible', Boolean(ps.videoId));
        return;
      }
      if (this.loadedVideoId !== ps.videoId || !this.iframe) {
        this._mountIframe(ps.videoId, { autoplay: autoplay ?? !ps.paused });
      }
    }

    // API oficial de postMessage del iframe de YouTube (enablejsapi=1 ya está en la URL).
    _postYtApi(func, args = []) {
      if (!this.iframe || !this.iframe.contentWindow) return;
      try {
        this.iframe.contentWindow.postMessage(
          JSON.stringify({ event: 'command', func, args }),
          'https://www.youtube.com'
        );
      } catch {
        // Ignore cross-origin teardown.
      }
    }

    _postToBridge(type, payload = {}) {
      if (!this.iframe || !this.iframe.contentWindow || !this.bridgeToken) return;
      try {
        this.iframe.contentWindow.postMessage(
          {
            source: 'vyp-overlay',
            bridgeToken: this.bridgeToken,
            type,
            payload
          },
          'https://www.youtube.com'
        );
      } catch {
        // Ignore cross-origin teardown.
      }
    }

    _handleBridgeMessage(event) {
      if (!this.iframe || event.source !== this.iframe.contentWindow) return;
      if (!YOUTUBE_ORIGINS.includes(event.origin)) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || msg.source !== 'vyp-yt-bridge') return;
      if (msg.type === 'BRIDGE_HELLO') {
        // El bridge no tiene token todavía: le mandamos INIT para que lo adopte.
        if (!this.bridgeReady) this._sendInit();
        return;
      }

      if (!this.bridgeToken || msg.bridgeToken !== this.bridgeToken) return;

      if (msg.type === 'BRIDGE_READY') {
        this.bridgeReady = true;
        if (this._initTimer) {
          clearInterval(this._initTimer);
          this._initTimer = null;
        }
        if (!this.playerState.paused && this.hasAudioClaim && this.playerState.mode === 'embedded') {
          this._postToBridge('PLAY');
          this._postYtApi('playVideo');
        }
        return;
      }

      if (msg.type === 'AMBIENT_FRAME') {
        if (this.hasAudioClaim && this.playerState.mode === 'embedded' && this.ambientConfig.enabled && !this.playerState.paused) {
          this.ambient.ingestFrame(msg.payload);
        }
        return;
      }

      if (msg.type === 'STATE_UPDATE' && msg.payload) {
        // Sólo la pestaña dueña del audio embebido acepta estado de su iframe, y sólo
        // si corresponde al videoId activo. Un iframe viejo/tardío no puede revertir
        // el título ni el tiempo a la pista anterior.
        if (!this.hasAudioClaim || this.playerState.mode !== 'embedded') return;
        const p = msg.payload;
        if (!p.videoId || p.videoId !== this.playerState.videoId) return;
        if (p.errorCode) {
          this._showEmbedError(p.errorCode);
        }
        if (p.ended && !p.isAd) {
          if (!this._sleepConsumeTrackEnd()) this.playNext(true);
          return;
        }
        const patch = {
          paused: Boolean(p.paused),
          currentTime: Number(p.currentTime) || 0,
          duration: Number(p.duration) || this.playerState.duration,
          volume: Number.isFinite(p.volume) ? p.volume : this.playerState.volume,
          muted: Boolean(p.muted),
          playbackRate: Number.isFinite(p.playbackRate) ? p.playbackRate : this.playerState.playbackRate
        };
        if (p.title) patch.title = p.title;
        if (p.author) patch.author = p.author;

        const pauseChanged = patch.paused !== this.playerState.paused;
        this.playerState = { ...this.playerState, ...patch };
        this._renderPlayerState();

        const stillOwner = () => this.hasAudioClaim &&
          this.playerState.mode === 'embedded' &&
          this.playerState.videoId === p.videoId;
        if (pauseChanged) {
          this._syncPlayerStateToSW(patch, { shouldCommit: stillOwner });
        } else {
          this._syncPlayerStateThrottled(patch, LIMITS.timeSaveThrottleMs, { shouldCommit: stillOwner });
        }
      }
    }

    _showEmbedError(code) {
      this.embedErrorCode = code;
      this.playerState = { ...this.playerState, paused: true };
      this._renderPlayerState();
    }

    _sendPlayerCommand(action, payload = {}) {
      if (this.playerState.mode === 'remote') {
        ext.runtime.sendMessage({
          type: 'REMOTE_COMMAND',
          action,
          payload
        }).catch(() => {});
        return;
      }
      if (this.playerState.mode === 'popout') {
        ext.runtime.sendMessage({
          type: 'POPOUT_COMMAND',
          action,
          payload
        }).catch(() => {});
        return;
      }
      this._postToBridge(action, payload);
      if (action === 'PLAY') this._postYtApi('playVideo');
    }

    async togglePlayPause() {
      if (!this.playerState.videoId && this.playerState.mode !== 'remote') {
        this._togglePanel('search');
        return;
      }
      if (this.playerState.mode === 'remote' || this.playerState.mode === 'popout') {
        const action = this.playerState.paused ? 'PLAY' : 'PAUSE';
        this._sendPlayerCommand(action);
        this._updatePlayerState({ paused: !this.playerState.paused }, true);
        return;
      }

      // Si todavía no hay iframe listo con el audio de esta pestaña, la intención del clic
      // siempre es "reproducir" (aunque playerState diga lo contrario por estar desactualizado).
      const wasLive = Boolean(this.iframe) && this.bridgeReady && this.hasAudioClaim;
      if (!this.hasAudioClaim) {
        const granted = await this._claimAudioHere(false, { autoplay: true });
        if (!granted) return;
      }
      const shouldPlay = wasLive ? this.playerState.paused : true;
      if (shouldPlay) {
        if (!this.iframe) {
          this._mountIframe(this.playerState.videoId, { autoplay: true });
        }
        this._sendPlayerCommand('PLAY');
        this._updatePlayerState({ paused: false }, true);
      } else {
        this._sendPlayerCommand('PAUSE');
        this._updatePlayerState({ paused: true }, true);
      }
    }

    _stepSpeed(direction) {
      const step = Number(this.settings.speedStep) || 0.1;
      const nextRate = clamp(
        Math.round(((Number(this.playerState.playbackRate) || 1) + direction * step) * 100) / 100,
        LIMITS.minRate,
        LIMITS.maxRate
      );
      this._sendPlayerCommand('SET_RATE', { playbackRate: nextRate });
      this._updatePlayerState({ playbackRate: nextRate }, true);
    }

    // Etapa 1: todas las escrituras de playerState pasan por el service worker (único escritor).
    async _syncPlayerStateToSW(patch, options = {}) {
      if (!patch || typeof patch !== 'object' || Object.keys(patch).length === 0) return null;
      if (typeof options.shouldCommit === 'function' && !options.shouldCommit()) return null;
      try {
        const res = await ext.runtime.sendMessage({
          type: 'SYNC_STATE',
          playerState: patch,
          baseRev: Number(this.playerState.rev) || 0,
          force: Boolean(options.force),
          userAction: Boolean(options.userAction)
        });
        if (res?.playerState) {
          const incomingRev = Number(res.playerState.rev) || 0;
          const localRev = Number(this.playerState.rev) || 0;
          if (incomingRev >= localRev) {
            this.playerState.rev = incomingRev;
            if (res.playerState.ownerTabId !== undefined) {
              this.playerState.ownerTabId = res.playerState.ownerTabId;
            }
          }
        }
        return res;
      } catch {
        return null;
      }
    }

    _syncPlayerStateThrottled(patch, delayMs = LIMITS.timeSaveThrottleMs, options = {}) {
      const entry = this._psThrottle;
      const now = Date.now();
      entry.pendingPatch = { ...entry.pendingPatch, ...patch };
      if (typeof options.shouldCommit === 'function') {
        entry.guard = options.shouldCommit;
      }
      entry.opts = {
        force: Boolean(options.force || entry.opts.force),
        userAction: Boolean(options.userAction || entry.opts.userAction)
      };

      const flush = () => {
        if (entry.timer) {
          clearTimeout(entry.timer);
          entry.timer = null;
        }
        const toWrite = entry.pendingPatch;
        const guard = entry.guard;
        const opts = entry.opts;
        entry.pendingPatch = {};
        entry.guard = null;
        entry.opts = {};
        entry.lastRun = Date.now();
        if (Object.keys(toWrite).length === 0) return Promise.resolve(null);
        return this._syncPlayerStateToSW(toWrite, {
          ...opts,
          ...(guard ? { shouldCommit: guard } : {})
        });
      };

      const elapsed = now - entry.lastRun;
      if (elapsed >= delayMs) {
        flush();
      } else if (!entry.timer) {
        entry.timer = setTimeout(flush, delayMs - elapsed);
      }
    }

    _flushPlayerStateThrottled() {
      const entry = this._psThrottle;
      if (entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = null;
      }
      const toWrite = entry.pendingPatch;
      const guard = entry.guard;
      const opts = entry.opts;
      entry.pendingPatch = {};
      entry.guard = null;
      entry.opts = {};
      entry.lastRun = Date.now();
      if (Object.keys(toWrite).length === 0) return Promise.resolve(null);
      return this._syncPlayerStateToSW(toWrite, {
        ...opts,
        ...(guard ? { shouldCommit: guard } : {})
      });
    }

    _discardPlayerStateThrottled() {
      const entry = this._psThrottle;
      if (entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = null;
      }
      entry.pendingPatch = {};
      entry.guard = null;
      entry.opts = {};
    }

    _updatePlayerState(patch, immediate = true) {
      this.playerState = { ...this.playerState, ...patch };
      this._renderPlayerState();
      if (immediate) {
        this._syncPlayerStateToSW(patch, { userAction: true });
      } else {
        this._syncPlayerStateThrottled(patch, 350, { userAction: true });
      }
    }

    _updateAmbientConfig(patch) {
      const safePatch = patch && typeof patch === 'object' ? patch : {};
      const nextLayers = safePatch.layers
        ? {
            ...DEFAULT_AMBIENT_LAYERS,
            ...(this.ambientConfig.layers || {}),
            ...safePatch.layers
          }
        : null;
      const nextConfig = {
        ...this.ambientConfig,
        ...safePatch,
        ...(nextLayers ? { layers: nextLayers } : {})
      };
      this.ambientConfig = nextConfig;
      this._applyAmbientConfig();
      // En storage las capas se guardan completas: el merge de storage es superficial.
      const storagePatch = {
        ...safePatch,
        ...(nextLayers ? { layers: { ...nextLayers } } : {})
      };
      storage.patchSection(STORAGE_KEYS.ambientConfig, storagePatch).catch(() => {});
    }

    // Bug 1: entre que esta pestaña muestra la pista nueva y logra reclamar el audio, la
    // pestaña anterior todavía puede escribir su título viejo en storage; ese eco no
    // debe pisar la UI local. Protegemos la pista nueva hasta que se persista.
    async _playTrack(track, queueItems = null, queueIndex = -1, sourceLabel = '') {
      if (!track || !track.videoId) return;
      if (this._pendingTrackTimer) {
        clearTimeout(this._pendingTrackTimer);
        this._pendingTrackTimer = null;
      }
      this._pendingTrackId = track.videoId;
      try {
        await this._playTrackInner(track, queueItems, queueIndex, sourceLabel);
      } finally {
        this._pendingTrackTimer = setTimeout(() => {
          this._pendingTrackId = null;
          this._pendingTrackTimer = null;
        }, 800);
      }
    }

    async _playTrackInner(track, queueItems = null, queueIndex = -1, sourceLabel = '') {
      if (!track || !track.videoId) return;
      this.embedErrorCode = null;

      // Al cambiar de pista, descartamos ya el throttle pendiente del tema anterior
      // (su flush diferido reescribía título/tiempo viejos y hacía parpadear el título)
      // y desmontamos su iframe para que deje de reportar estado.
      this._discardPlayerStateThrottled();
      if (this.playerState.mode !== 'popout') this._unmountIframe();
      if (track.videoId !== this.playerState.videoId) {
        this.ambient.reset();
      }

      if (Array.isArray(queueItems)) {
        this.queueState = {
          items: queueItems,
          currentIndex: queueIndex,
          sourceLabel: sourceLabel || this.queueState.sourceLabel
        };
        await storage.setSection(STORAGE_KEYS.queueState, this.queueState);
      }

      const patch = {
        videoId: track.videoId,
        title: track.title || '',
        author: track.author || '',
        thumbnailUrl: sanitizeImageUrl(track.thumbnailUrl || ''),
        currentTime: 0,
        duration: 0,
        paused: false
      };

      if (this.playerState.mode === 'popout') {
        await this._syncPlayerStateToSW(patch, { force: true, userAction: true });
        await ext.runtime.sendMessage({
          type: 'POPOUT_OPEN',
          payload: {
            videoId: track.videoId,
            playlistId: this.playerState.playlistId,
            currentTime: 0,
            forceNativeWatch: false
          }
        });
        this.playerState = { ...this.playerState, ...patch };
        this._renderPlayerState();
        this._renderQueue();
        return;
      }

      // Estado local primero: la UI y el iframe nuevo ya ven la pista nueva.
      this.playerState = { ...this.playerState, ...patch };
      this._renderPlayerState();

      // Reclamar (y esperar a que la dueña anterior suelte su iframe) antes de
      // persistir: así ninguna escritura tardía de la otra pestaña pisa el título nuevo.
      const granted = await this._claimAudioHere(true, { autoplay: true });
      if (granted) {
        const stillThisTrack = () => this.hasAudioClaim &&
          this.playerState.mode === 'embedded' &&
          this.playerState.videoId === track.videoId;
        await this._syncPlayerStateToSW(patch, { force: true, shouldCommit: stillThisTrack });
        if (!this.iframe || this.loadedVideoId !== track.videoId) {
          this._mountIframe(track.videoId, { autoplay: true });
        } else {
          this._sendPlayerCommand('SEEK', { time: 0 });
          this._sendPlayerCommand('PLAY');
        }
      }
      this._renderPlayerState();
      this._renderQueue();
    }

    playNext(fromEnded = false) {
      if (this.playerState.mode === 'remote') {
        this._sendPlayerCommand('NEXT');
        return;
      }
      const q = this.queueState;
      if (!Array.isArray(q.items) || q.items.length === 0) return;

      if (fromEnded && this.playerState.repeat === 'one') {
        this._sendPlayerCommand('SEEK', { time: 0 });
        this._sendPlayerCommand('PLAY');
        return;
      }

      // Bug 6: si currentIndex está desfasado o en -1, reconciliar con el videoId actual.
      let curIdx = q.currentIndex;
      if (this.playerState.videoId && (curIdx < 0 || curIdx >= q.items.length || q.items[curIdx]?.videoId !== this.playerState.videoId)) {
        const found = q.items.findIndex((t) => t && t.videoId === this.playerState.videoId);
        if (found !== -1) curIdx = found;
      }

      let nextIdx = curIdx;
      // Si el siguiente tema fue agregado manualmente con "+Cola", lo respetamos en orden
      // aunque el modo aleatorio esté activado.
      const nextIsManual = curIdx >= 0 && curIdx + 1 < q.items.length && Boolean(q.items[curIdx + 1]?.queuedByUser);
      if (this.playerState.shuffle && q.items.length > 1 && !nextIsManual) {
        do {
          nextIdx = Math.floor(Math.random() * q.items.length);
        } while (nextIdx === curIdx);
      } else {
        nextIdx = curIdx + 1;
        if (nextIdx >= q.items.length) {
          if (this.playerState.repeat === 'playlist' || !fromEnded) {
            nextIdx = 0;
          } else {
            this._updatePlayerState({ paused: true }, true);
            return;
          }
        }
      }
      this._playTrack(q.items[nextIdx], q.items, nextIdx, q.sourceLabel);
    }

    playPrev() {
      if (this.playerState.mode === 'remote') {
        this._sendPlayerCommand('PREV');
        return;
      }
      const q = this.queueState;
      if (!Array.isArray(q.items) || q.items.length === 0) return;
      if ((Number(this.playerState.currentTime) || 0) > 4) {
        this._sendPlayerCommand('SEEK', { time: 0 });
        this._updatePlayerState({ currentTime: 0 }, true);
        return;
      }
      let prevIdx = q.currentIndex - 1;
      if (prevIdx < 0) prevIdx = q.items.length - 1;
      this._playTrack(q.items[prevIdx], q.items, prevIdx, q.sourceLabel);
    }

    async _togglePopout() {
      if (this.playerState.mode === 'popout') {
        await ext.runtime.sendMessage({ type: 'POPOUT_CLOSE', restoreEmbedded: true });
        // El clic del usuario habilita autoplay: retomamos acá donde quedó el pop-out.
        this.playerState = { ...this.playerState, mode: 'embedded', paused: false };
        await this._syncPlayerStateToSW({ mode: 'embedded', paused: false }, { force: true });
        await this._claimAudioHere(true, { autoplay: true });
        this._syncRelayPort();
        this._renderPlayerState();
      } else {
        await this._openPopout(this.embedErrorCode !== null);
      }
    }

    async _openPopout(forceNativeWatch = false) {
      this._discardPlayerStateThrottled();
      this._unmountIframe();
      this.ambient.reset();
      this.hasAudioClaim = false;
      this.embedErrorCode = null;
      await ext.runtime.sendMessage({
        type: 'POPOUT_OPEN',
        payload: {
          videoId: this.playerState.videoId,
          playlistId: this.playerState.playlistId,
          currentTime: this.playerState.currentTime,
          forceNativeWatch
        }
      });
      this.playerState = { ...this.playerState, mode: 'popout' };
      this._syncRelayPort();
      this._renderPlayerState();
    }

    _syncRelayPort() {
      if (this.playerState.mode === 'popout' && !this.relayPort) {
        try {
          const port = ext.runtime.connect({ name: 'ambient-relay' });
          if (port) {
            port.postMessage({ role: 'overlay', type: 'REGISTER' });
            port.onMessage.addListener((msg) => {
              if (msg && msg.type === 'AMBIENT_RELAY_FRAME' && msg.frame) {
                this.ambient.ingestRelayFrame(msg.frame);
              }
            });
            port.onDisconnect.addListener(() => {
              // Etapa 4: estado compartido del temporizador para dormir.
      this._sleepState = { ...DEFAULT_SLEEP_TIMER };
      this._sleep = null;

      this.relayPort = null;
            });
            this.relayPort = port;
          }
        } catch {
          // Etapa 4: estado compartido del temporizador para dormir.
      this._sleepState = { ...DEFAULT_SLEEP_TIMER };
      this._sleep = null;

      this.relayPort = null;
        }
      } else if (this.playerState.mode !== 'popout' && this.relayPort) {
        try {
          this.relayPort.disconnect();
        } catch {
          // Ignore.
        }
        // Etapa 4: estado compartido del temporizador para dormir.
      this._sleepState = { ...DEFAULT_SLEEP_TIMER };
      this._sleep = null;

      this.relayPort = null;
      }
    }

    // Playlists UI logic
    _switchPlaylistTab(tab) {
      if (!['lists', 'items', 'queue'].includes(tab)) tab = 'lists';
      this.playlistTab = tab;
      const tabs = { lists: this.plUI.tabLists, items: this.plUI.tabItems, queue: this.plUI.tabQueue };
      for (const [name, btn] of Object.entries(tabs)) {
        const active = name === tab;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', String(active));
        btn.setAttribute('tabindex', active ? '0' : '-1');
      }
      this.plUI.tabs.setAttribute('data-tab', tab);
      const idx = { lists: 0, items: 1, queue: 2 }[tab];
      this.plUI.tabIndicator.style.transform = `translateX(${idx * 100}%)`;
      this._renderPlaylistView();
    }

    _makeThumb(url) {
      const img = document.createElement('img');
      img.className = 'vyp-item-thumb';
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      const finish = () => img.classList.add('loaded');
      img.addEventListener('load', finish, { once: true });
      img.addEventListener('error', finish, { once: true });
      const safe = sanitizeImageUrl(url);
      if (safe) img.src = safe;
      else finish();
      return img;
    }

    _renderSkeleton(container, rows = 4) {
      const list = el('div', 'vyp-skeleton-list');
      list.setAttribute('role', 'status');
      list.setAttribute('aria-label', 'Cargando contenido');
      for (let i = 0; i < rows; i += 1) {
        const row = el('div', 'vyp-skeleton-row');
        const thumb = el('div', 'vyp-skeleton-thumb');
        const lines = el('div', 'vyp-skeleton-lines');
        lines.append(el('div', 'vyp-skeleton-line'), el('div', 'vyp-skeleton-line short'));
        row.append(thumb, lines);
        list.appendChild(row);
      }
      container.appendChild(list);
    }

    _makeEmptyState(iconName, titleText, hintText, action = null) {
      const wrap = el('div', 'vyp-empty');
      const iconWrap = el('div', 'vyp-empty-icon');
      iconWrap.appendChild(makeIcon(iconName));
      wrap.append(
        iconWrap,
        el('div', 'vyp-empty-title', titleText || ''),
        hintText ? el('div', 'vyp-empty-hint', hintText) : document.createTextNode('')
      );
      if (action && typeof action.onClick === 'function') {
        const btn = el('button', 'vyp-mini-btn primary vyp-empty-retry', action.label || 'Reintentar');
        btn.type = 'button';
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          action.onClick();
        });
        wrap.appendChild(btn);
      }
      return wrap;
    }

    _describeYtError(errorCode, fallbackTitle) {
      if (errorCode === 'missing-api-key') {
        return {
          title: 'Falta YouTube Data API key',
          hint: 'Pegá una URL o ID de video/playlist, o configurá tu API key de Google Cloud desde el popup.'
        };
      }
      if (errorCode === 'not-logged-in') {
        return {
          title: 'Cuenta no conectada',
          hint: 'Conectá tu cuenta de Google en el popup (OAuth) para ver playlists privadas, o pegá una URL pública.'
        };
      }
      if (errorCode === 'offline') {
        return {
          title: 'Sin conexión',
          hint: 'Revisá tu internet y volvé a intentar.'
        };
      }
      if (errorCode === 'parse') {
        return {
          title: 'Formato no reconocido',
          hint: 'YouTube pudo haber cambiado su página. Probá reintentar o pegá la URL directa.'
        };
      }
      if (errorCode === 'http') {
        return {
          title: 'YouTube no respondió',
          hint: 'Puede ser un límite temporal. Esperá unos segundos y reintentá.'
        };
      }
      return {
        title: fallbackTitle || 'Error al cargar',
        hint: 'Revisá tu conexión o intentá de nuevo.'
      };
    }

    _setPlaylistStatus(text, isError = false) {
      if (!this.plUI) return;
      this.plUI.status.className = isError ? 'vyp-status error' : 'vyp-status';
      this.plUI.status.textContent = text || '';
      this.plUI.status.setAttribute('role', isError ? 'alert' : 'status');
    }

    async _loadUserPlaylists(forceRefresh) {
      if (!forceRefresh && this.playlistsCache !== null) {
        this._renderPlaylistView();
        return;
      }
      this.playlistLoading = true;
      this.playlistsError = null;
      this._setPlaylistStatus('Cargando tus playlists de YouTube...');
      if (this.activePanel === 'playlists' && this.playlistTab === 'lists') {
        this._renderPlaylistView();
      }
      try {
        const res = await ext.runtime.sendMessage({
          type: 'YT_GET_PLAYLISTS',
          forceRefresh: Boolean(forceRefresh)
        });
        this.playlistsCache = Array.isArray(res?.playlists) ? res.playlists : [];
        this.playlistsLoggedIn = Boolean(res?.isLoggedIn);
        if (res?.error) {
          this.playlistsError = { error: res.error, errorCode: res.errorCode || 'unknown' };
          this._setPlaylistStatus(res.error, true);
        } else if (!this.playlistsLoggedIn && this.playlistsCache.length === 0) {
          this._setPlaylistStatus('Iniciá sesión en YouTube para ver tus playlists privadas, o pegá una URL arriba.');
        } else {
          this._setPlaylistStatus(`${this.playlistsCache.length} playlists encontradas.`);
        }
      } catch (err) {
        const msg = err?.message || 'Error al cargar playlists.';
        this.playlistsError = { error: msg, errorCode: 'unknown' };
        this._setPlaylistStatus(msg, true);
      }
      this.playlistLoading = false;
      this._renderPlaylistView();
    }

    async _playDirectVideo(videoId, sourceLabel = 'Directo') {
      const id = String(videoId || '').trim();
      if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;
      let track = {
        videoId: id,
        title: `Video ${id}`,
        author: 'YouTube',
        thumbnailUrl: `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`
      };
      try {
        const meta = await ext.runtime.sendMessage({ type: 'YT_OEMBED', videoId: id });
        if (meta && meta.videoId) {
          track = { ...track, ...meta };
        }
      } catch {
        // Mantiene el fallback básico si oEmbed falla.
      }
      this._playTrack(track, [track], 0, sourceLabel);
    }

    _saveLocalPlaylists(nextList) {
      const clean = Array.isArray(nextList) ? nextList : [];
      this.localPlaylists = clean;
      storage.setSection(STORAGE_KEYS.localPlaylists, clean).catch(() => {});
    }

    _createLocalPlaylist(rawTitle) {
      const title = String(rawTitle || '').trim();
      if (!title) return;
      const id = `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      this._saveLocalPlaylists([{ id, title, items: [] }, ...this.localPlaylists]);
      this._setPlaylistStatus(`Playlist local "${title}" creada.`);
      this._renderPlaylistView();
    }

    _deleteLocalPlaylist(id) {
      const next = this.localPlaylists.filter((p) => p.id !== id);
      if (this.selectedLocalPlaylistId === id) {
        this.selectedLocalPlaylistId = null;
        this.playlistItems = [];
      }
      this._saveLocalPlaylists(next);
      this._renderPlaylistView();
    }

    _addCurrentTrackToLocalPlaylist(id) {
      const ps = this.playerState;
      if (!ps || !ps.videoId) {
        this._setPlaylistStatus('Reproducí un tema primero para guardarlo en la playlist.', true);
        return;
      }
      const track = {
        videoId: ps.videoId,
        title: ps.title || `Video ${ps.videoId}`,
        author: ps.author || 'YouTube',
        thumbnailUrl: ps.thumbnailUrl || `https://i.ytimg.com/vi/${encodeURIComponent(ps.videoId)}/hqdefault.jpg`
      };
      const next = this.localPlaylists.map((p) => {
        if (p.id !== id) return p;
        const items = Array.isArray(p.items) ? p.items : [];
        if (items.some((t) => t.videoId === track.videoId)) return p;
        return { ...p, items: [...items, track] };
      });
      this._saveLocalPlaylists(next);
      const target = next.find((p) => p.id === id);
      this._setPlaylistStatus(`Guardado en "${target?.title || 'playlist local'}".`);
      this._renderPlaylistView();
    }

    _removeTrackFromLocalPlaylist(plId, videoId) {
      const next = this.localPlaylists.map((p) => {
        if (p.id !== plId) return p;
        const items = (Array.isArray(p.items) ? p.items : []).filter((t) => t.videoId !== videoId);
        return { ...p, items };
      });
      this._saveLocalPlaylists(next);
      if (this.selectedLocalPlaylistId === plId) {
        const pl = next.find((p) => p.id === plId);
        this.playlistItems = pl ? pl.items : [];
      }
      this._renderPlaylistView();
    }

    _openLocalPlaylist(pl) {
      if (!pl) return;
      this.selectedLocalPlaylistId = pl.id;
      this.selectedPlaylistId = null;
      this.selectedPlaylistTitle = pl.title;
      this.playlistItems = Array.isArray(pl.items) ? [...pl.items] : [];
      this.playlistContinuation = null;
      this.playlistItemsError = null;
      this._switchPlaylistTab('items');
      this._setPlaylistStatus(`${pl.title} (${this.playlistItems.length} temas · local)`);
      this._renderPlaylistView();
    }

    async _openPlaylist(playlistId, title = '', forceRefresh = false) {
      this.selectedLocalPlaylistId = null;
      this.selectedPlaylistId = playlistId;
      this.selectedPlaylistTitle = title || playlistId;
      this.playlistItems = [];
      this.playlistItemsLoading = true;
      this.playlistItemsError = null;
      this.playlistContinuation = null;
      this._switchPlaylistTab('items');
      this._setPlaylistStatus('Cargando temas de la playlist...');

      let res = null;
      try {
        res = await ext.runtime.sendMessage({
          type: 'YT_GET_PLAYLIST_ITEMS',
          playlistId,
          forceRefresh: Boolean(forceRefresh)
        });
      } catch (err) {
        res = { error: err?.message || 'Error al cargar la playlist.', errorCode: 'unknown' };
      }
      this.playlistItemsLoading = false;
      if (res?.error) {
        this.playlistItemsError = { error: res.error, errorCode: res.errorCode || 'unknown' };
        this._setPlaylistStatus(res.error, true);
      } else {
        this.playlistItems = Array.isArray(res?.items) ? res.items : [];
        this.playlistContinuation = res?.continuation || null;
        if (res?.playlistTitle) this.selectedPlaylistTitle = res.playlistTitle;
        this._setPlaylistStatus(`${this.selectedPlaylistTitle} (${this.playlistItems.length} temas)`);
      }
      this._renderPlaylistView();
    }

    async _loadMorePlaylistItems() {
      if (!this.selectedPlaylistId || !this.playlistContinuation) return;
      this.plUI.loadMoreBtn.disabled = true;
      this.plUI.loadMoreBtn.textContent = 'Cargando...';
      let res = null;
      try {
        res = await ext.runtime.sendMessage({
          type: 'YT_GET_PLAYLIST_ITEMS',
          playlistId: this.selectedPlaylistId,
          continuation: this.playlistContinuation
        });
      } catch (err) {
        res = { error: err?.message || 'Error al cargar más temas.' };
      }
      this.plUI.loadMoreBtn.disabled = false;
      this.plUI.loadMoreBtn.textContent = 'Cargar más temas';
      if (res?.error) {
        this._setPlaylistStatus(res.error, true);
      } else {
        if (Array.isArray(res?.items)) {
          this.playlistItems = [...this.playlistItems, ...res.items];
        }
        this.playlistContinuation = res?.continuation || null;
        this._setPlaylistStatus(`${this.selectedPlaylistTitle} (${this.playlistItems.length} temas)`);
      }
      this._renderPlaylistView();
    }

    _addToQueue(track) {
      if (!track || !track.videoId) return;
      const curVideoId = this.playerState.videoId || null;
      let items = Array.isArray(this.queueState.items) ? [...this.queueState.items] : [];
      let curIdx = this.queueState.currentIndex;

      if (curVideoId && (curIdx < 0 || curIdx >= items.length || items[curIdx]?.videoId !== curVideoId)) {
        const found = items.findIndex((t) => t && t.videoId === curVideoId);
        if (found !== -1) curIdx = found;
      }

      // Si está sonando un tema que no figura en la cola, lo fijamos al frente para que
      // "+Cola" quede exactamente como siguiente tema.
      if (curVideoId && curIdx < 0) {
        items.unshift({
          videoId: curVideoId,
          title: this.playerState.title || `Video ${curVideoId}`,
          author: this.playerState.author || '',
          thumbnailUrl: this.playerState.thumbnailUrl || `https://i.ytimg.com/vi/${curVideoId}/hqdefault.jpg`
        });
        curIdx = 0;
      }

      // Evitar duplicados (salvo el tema actualmente en reproducción).
      const dupIdx = items.findIndex((t, i) => t && t.videoId === track.videoId && i !== curIdx);
      if (dupIdx !== -1) {
        items.splice(dupIdx, 1);
        if (dupIdx < curIdx) curIdx -= 1;
      }

      const queuedTrack = { ...track, queuedByUser: true };
      // Insertar en orden FIFO detrás del tema actual y de otros temas agregados con "+Cola".
      let insertIdx = curIdx >= 0 ? curIdx + 1 : items.length;
      while (insertIdx < items.length && items[insertIdx]?.queuedByUser) {
        insertIdx += 1;
      }
      items.splice(insertIdx, 0, queuedTrack);

      this.queueState = { ...this.queueState, items, currentIndex: curIdx };
      storage.setSection(STORAGE_KEYS.queueState, this.queueState).catch(() => {});
      this._renderQueue();
      const posText = insertIdx === curIdx + 1 ? 'sonará siguiente' : `posición ${insertIdx - curIdx + 1} en la cola`;
      this._setSearchStatus(`En cola (${posText}): ${track.title}`);
      this._announce(`Agregado a la cola: ${track.title}`);
    }

    _renderQueue() {
      if (this.plUI && this.plUI.tabQueue) {
        const count = Array.isArray(this.queueState.items) ? this.queueState.items.length : 0;
        this.plUI.tabQueue.textContent = count > 0 ? `Cola (${count})` : 'Cola';
      }
      if (this.activePanel === 'playlists' && this.playlistTab === 'queue') {
        this._renderPlaylistView();
      }
    }

    _renderPlaylistView() {
      const container = this.plUI.listContainer;
      while (container.firstChild) container.removeChild(container.firstChild);
      this.plUI.loadMoreBtn.style.display = 'none';

      if (this.playlistTab === 'lists') {
        // Bloque superior: playlists locales (funcionan sin API key ni cuenta).
        const localBox = el('div', 'vyp-local-pl-box');
        localBox.appendChild(el('div', 'vyp-section-label', 'Playlists locales (sin API key)'));
        const createRow = el('div', 'vyp-row');
        const newInput = el('input', 'vyp-input');
        newInput.type = 'text';
        newInput.placeholder = 'Nueva playlist local...';
        newInput.setAttribute('aria-label', 'Nombre de nueva playlist local');
        const createBtn = el('button', 'vyp-btn primary', '+ Crear');
        createBtn.type = 'button';
        const submitCreate = () => {
          const val = newInput.value.trim();
          if (!val) return;
          newInput.value = '';
          this._createLocalPlaylist(val);
        };
        createBtn.addEventListener('click', submitCreate);
        newInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submitCreate();
          }
        });
        createRow.append(newInput, createBtn);
        localBox.appendChild(createRow);

        for (const pl of this.localPlaylists) {
          const row = el('div', 'vyp-list-item vyp-local-pl-item');
          row.setAttribute('role', 'button');
          row.setAttribute('tabindex', '0');
          const info = el('div', 'vyp-item-info');
          const count = Array.isArray(pl.items) ? pl.items.length : 0;
          info.append(
            el('div', 'vyp-item-title', pl.title),
            el('div', 'vyp-item-sub', `${count} ${count === 1 ? 'tema' : 'temas'} · local`)
          );
          const acts = el('div', 'vyp-item-actions');
          const addCurBtn = el('button', 'vyp-mini-btn', '+Actual');
          addCurBtn.type = 'button';
          addCurBtn.title = 'Guardar el tema actual en esta playlist';
          addCurBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this._addCurrentTrackToLocalPlaylist(pl.id);
          });
          const delBtn = el('button', 'vyp-mini-btn', '×');
          delBtn.type = 'button';
          delBtn.title = 'Eliminar playlist local';
          delBtn.setAttribute('aria-label', `Eliminar playlist ${pl.title}`);
          delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this._deleteLocalPlaylist(pl.id);
          });
          acts.append(addCurBtn, delBtn);
          row.append(info, acts);
          const open = () => this._openLocalPlaylist(pl);
          row.addEventListener('click', open);
          row.addEventListener('keydown', (e) => {
            if (e.target !== row) return;
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              open();
            }
          });
          localBox.appendChild(row);
        }
        container.appendChild(localBox);

        if (this.playlistLoading) {
          this._renderSkeleton(container, 4);
          return;
        }
        const lists = this.playlistsCache || [];
        if (this.playlistsError && lists.length === 0) {
          const info = this._describeYtError(this.playlistsError.errorCode, 'No se pudieron cargar tus playlists');
          container.appendChild(this._makeEmptyState(
            'alert',
            info.title,
            info.hint,
            { label: 'Reintentar', onClick: () => this._loadUserPlaylists(true) }
          ));
          return;
        }
        if (lists.length === 0) {
          const logged = this.playlistsLoggedIn;
          container.appendChild(this._makeEmptyState(
            'playlist',
            logged ? 'Sin playlists para mostrar' : 'No iniciaste sesión en YouTube',
            logged
              ? 'Creá una playlist en YouTube o cargá una por URL o ID arriba.'
              : 'Iniciá sesión en YouTube en este navegador o pegá la URL/ID de una playlist arriba.',
            { label: 'Reintentar', onClick: () => this._loadUserPlaylists(true) }
          ));
          return;
        }
        for (const pl of lists) {
          const item = el('div', 'vyp-list-item');
          item.setAttribute('role', 'button');
          item.setAttribute('tabindex', '0');
          item.setAttribute('aria-label', `Abrir playlist ${pl.title || ''}`);
          const img = this._makeThumb(pl.thumbnailUrl);
          const info = el('div', 'vyp-item-info');
          info.append(
            el('div', 'vyp-item-title', pl.title),
            el('div', 'vyp-item-sub', [pl.countText, pl.privacy, pl.author].filter(Boolean).join(' · '))
          );
          item.append(img, info);
          const open = () => this._openPlaylist(pl.playlistId, pl.title);
          item.addEventListener('click', open);
          item.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              open();
            }
          });
          container.appendChild(item);
        }
      } else if (this.playlistTab === 'items') {
        if (this.playlistItemsLoading) {
          this._renderSkeleton(container, 5);
          return;
        }
        const items = this.playlistItems;
        if (this.playlistItemsError && items.length === 0) {
          const info = this._describeYtError(this.playlistItemsError.errorCode, 'No se pudo cargar la playlist');
          container.appendChild(this._makeEmptyState(
            'alert',
            info.title,
            info.hint,
            this.selectedPlaylistId
              ? {
                label: 'Reintentar',
                onClick: () => this._openPlaylist(this.selectedPlaylistId, this.selectedPlaylistTitle, true)
              }
              : null
          ));
          return;
        }
        if (items.length === 0) {
          container.appendChild(this._makeEmptyState(
            'music',
            'Playlist vacía',
            'Elegí otra playlist en la pestaña “Mis Playlists” o cargá una por URL.'
          ));
          return;
        }
        items.forEach((track, idx) => {
          const row = this._createTrackRow(track, track.videoId === this.playerState.videoId, () => {
            this._playTrack(track, items, idx, this.selectedPlaylistTitle);
          });
          if (this.selectedLocalPlaylistId) {
            const rmBtn = el('button', 'vyp-mini-btn', '×');
            rmBtn.type = 'button';
            rmBtn.title = 'Quitar de la playlist local';
            rmBtn.setAttribute('aria-label', `Quitar ${track.title || track.videoId}`);
            rmBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              this._removeTrackFromLocalPlaylist(this.selectedLocalPlaylistId, track.videoId);
            });
            row.appendChild(rmBtn);
          }
          container.appendChild(row);
        });
        if (this.playlistContinuation) {
          this.plUI.loadMoreBtn.style.display = 'inline-flex';
        }
      } else {
        const items = this.queueState.items || [];
        if (items.length === 0) {
          container.appendChild(this._makeEmptyState(
            'queue',
            'La cola está vacía',
            'Reproducí un tema o agregá resultados de búsqueda con “+Cola”.'
          ));
          return;
        }
        items.forEach((track, idx) => {
          const row = this._createTrackRow(track, idx === this.queueState.currentIndex, () => {
            this._playTrack(track, items, idx, this.queueState.sourceLabel);
          });
          container.appendChild(row);
        });
      }
    }

    _createTrackRow(track, isCurrent, onPlay) {
      const row = el('div', `vyp-list-item${isCurrent ? ' current' : ''}`);
      row.setAttribute('role', 'button');
      row.setAttribute('tabindex', '0');
      const title = track.title || track.videoId;
      row.setAttribute('aria-label', `${isCurrent ? 'Reproduciendo: ' : 'Reproducir: '}${title}`);
      if (isCurrent) row.setAttribute('aria-current', 'true');
      const img = this._makeThumb(track.thumbnailUrl);
      const info = el('div', 'vyp-item-info');
      info.append(
        el('div', 'vyp-item-title', title),
        el('div', 'vyp-item-sub', [track.author, track.durationText].filter(Boolean).join(' · '))
      );
      row.append(img, info);
      if (isCurrent) {
        const eq = el('span', 'vyp-eq');
        eq.setAttribute('aria-hidden', 'true');
        eq.append(el('span', 'vyp-eq-bar'), el('span', 'vyp-eq-bar'), el('span', 'vyp-eq-bar'));
        row.appendChild(eq);
      }
      row.addEventListener('click', onPlay);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          onPlay();
        }
      });
      return row;
    }

    // Search UI logic
    _renderSearchResults() {
      const list = this.searchUI.list;
      while (list.firstChild) list.removeChild(list.firstChild);
      const results = this.searchResults;
      this._setSearchStatus(
        results.length > 0
          ? `${results.length} resultados${this.searchNextPageToken ? ' (hay más)' : ''}`
          : 'Sin resultados para esta búsqueda.'
      );
      if (results.length === 0) {
        list.appendChild(this._makeEmptyState(
          'search',
          'Sin resultados',
          'Probá con otras palabras, el nombre del artista o pegá una URL de YouTube.'
        ));
        return;
      }
      for (const track of results) {
        const row = el('div', 'vyp-list-item');
        row.setAttribute('role', 'button');
        row.setAttribute('tabindex', '0');
        row.setAttribute('aria-label', `Reproducir: ${track.title || track.videoId}`);
        const img = this._makeThumb(track.thumbnailUrl);

        const info = el('div', 'vyp-item-info');
        info.append(
          el('div', 'vyp-item-title', track.title),
          el('div', 'vyp-item-sub', [track.author, track.durationText].filter(Boolean).join(' · '))
        );

        const acts = el('div', 'vyp-item-actions');
        const playNowBtn = el('button', 'vyp-mini-btn primary', 'Play');
        playNowBtn.type = 'button';
        playNowBtn.title = 'Reproducir ahora';
        playNowBtn.setAttribute('aria-label', `Reproducir ahora: ${track.title || track.videoId}`);
        playNowBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const items = [track, ...this.queueState.items.filter((t) => t.videoId !== track.videoId)];
          this._playTrack(track, items, 0, 'Búsqueda');
        });

        const addBtn = el('button', 'vyp-mini-btn', '+Cola');
        addBtn.type = 'button';
        addBtn.title = 'Agregar a la cola';
        addBtn.setAttribute('aria-label', `Agregar a la cola: ${track.title || track.videoId}`);
        addBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this._addToQueue(track);
        });

        acts.append(playNowBtn, addBtn);
        row.append(img, info, acts);
        row.addEventListener('click', () => playNowBtn.click());
        row.addEventListener('keydown', (e) => {
          if (e.target !== row) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            playNowBtn.click();
          }
        });
        list.appendChild(row);
      }

      if (this.searchNextPageToken) {
        const moreBtn = el('button', 'vyp-btn vyp-load-more', 'Cargar más resultados');
        moreBtn.type = 'button';
        moreBtn.style.marginTop = '8px';
        moreBtn.addEventListener('click', () => {
          moreBtn.disabled = true;
          moreBtn.textContent = 'Cargando...';
          this._executeSearch(this.searchQuery, { pageToken: this.searchNextPageToken });
        });
        list.appendChild(moreBtn);
      }
    }

    async _executeSearch(rawQuery, { forceRefresh = false, pageToken = null } = {}) {
      const q = String(rawQuery || '').trim();
      if (!q) return;

      // Support pasting a direct YouTube video URL/ID (usa oEmbed público para título/autor)
      const directVideoId = parseVideoIdInput(q);
      if (!pageToken && directVideoId && (q.includes('youtube.com') || q.includes('youtu.be') || q.length === 11)) {
        await this._playDirectVideo(directVideoId, 'Directo');
        return;
      }

      this.searchLoading = true;
      this.searchQuery = q;
      if (!pageToken) {
        this.searchResults = [];
        this.searchNextPageToken = null;
        this._setSearchStatus('Buscando...');
        this.searchUI.list.setAttribute('aria-busy', 'true');
        while (this.searchUI.list.firstChild) this.searchUI.list.removeChild(this.searchUI.list.firstChild);
        this._renderSkeleton(this.searchUI.list, 4);
      }

      try {
        const res = await ext.runtime.sendMessage({
          type: 'YT_SEARCH',
          query: q,
          forceRefresh: Boolean(forceRefresh),
          pageToken: pageToken || null
        });
        this.searchLoading = false;
        this.searchUI.list.setAttribute('aria-busy', 'false');

        if (res?.error) {
          this._setSearchStatus(res.error, true);
          if (!pageToken) {
            while (this.searchUI.list.firstChild) this.searchUI.list.removeChild(this.searchUI.list.firstChild);
            const info = this._describeYtError(res.errorCode, 'No se pudo completar la búsqueda');
            this.searchUI.list.appendChild(this._makeEmptyState(
              'alert',
              info.title,
              info.hint,
              { label: 'Reintentar', onClick: () => this._executeSearch(q, { forceRefresh: true }) }
            ));
          }
          return;
        }
        const incoming = Array.isArray(res?.results) ? res.results : [];
        if (pageToken) {
          const seen = new Set(this.searchResults.map((t) => t.videoId));
          for (const t of incoming) {
            if (t && t.videoId && !seen.has(t.videoId)) {
              seen.add(t.videoId);
              this.searchResults.push(t);
            }
          }
        } else {
          this.searchResults = incoming;
        }
        this.searchNextPageToken = res?.nextPageToken || null;
        this._renderSearchResults();
      } catch (err) {
        this.searchLoading = false;
        this.searchUI.list.setAttribute('aria-busy', 'false');
        this._setSearchStatus(err?.message || 'Error al buscar en YouTube.', true);
        if (!pageToken) {
          while (this.searchUI.list.firstChild) this.searchUI.list.removeChild(this.searchUI.list.firstChild);
          this.searchUI.list.appendChild(this._makeEmptyState(
            'alert',
            'Error de búsqueda',
            'No se pudo conectar con YouTube. Intentá nuevamente en unos segundos.',
            { label: 'Reintentar', onClick: () => this._executeSearch(q, { forceRefresh: true }) }
          ));
        }
      }
    }

    _setSearchStatus(text, isError = false) {
      if (!this.searchUI) return;
      this.searchUI.status.className = isError ? 'vyp-status error' : 'vyp-status';
      this.searchUI.status.textContent = text || '';
      this.searchUI.status.setAttribute('role', isError ? 'alert' : 'status');
    }

    _handleKeydown(e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const u = this.ui;
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [e.target];
      const target = path[0] || e.target;
      const tag = target && target.tagName ? String(target.tagName).toLowerCase() : '';
      const role = target && target.getAttribute ? target.getAttribute('role') : '';
      const isEditable =
        tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(target && target.isContentEditable);
      const isButtonLike = tag === 'button' || tag === 'a' || role === 'tab';

      if (e.key === 'Escape') {
        if (this.activePanel) {
          e.preventDefault();
          e.stopPropagation();
          const trigger = {
            playlists: u.playlistsBtn,
            search: u.searchBtn,
            ambient: u.ambientBtn
          }[this.activePanel];
          this._togglePanel(null);
          if (trigger) trigger.focus({ preventScroll: true });
          return;
        }
        if (!u.volPopover.classList.contains('hidden')) {
          e.preventDefault();
          e.stopPropagation();
          u.volPopover.classList.add('hidden');
          u.volBtn.setAttribute('aria-expanded', 'false');
          u.volBtn.focus({ preventScroll: true });
        }
        return;
      }

      // Inputs, selects y editables conservan su comportamiento propio.
      if (isEditable) return;
      // Sobre botones/enlaces, Espacio mantiene la activación nativa del control;
      // el resto de atajos (K, M, flechas, N/P/O, ?) siguen disponibles.
      if (isButtonLike && e.key === ' ') return;

      const key = e.key;
      const lower = key.length === 1 ? key.toLowerCase() : key;

      if (key === ' ' || lower === 'k') {
        e.preventDefault();
        this.togglePlayPause();
        return;
      }
      if (lower === 'm') {
        e.preventDefault();
        const nextMuted = !this.playerState.muted;
        this._sendPlayerCommand('SET_MUTED', { muted: nextMuted });
        this._updatePlayerState({ muted: nextMuted }, true);
        this._announce(nextMuted ? 'Silenciado' : 'Sonido activado');
        return;
      }
      if (lower === 'n' || key === 'PageDown') {
        e.preventDefault();
        this.playNext(false);
        return;
      }
      if (lower === 'p' || key === 'PageUp') {
        e.preventDefault();
        this.playPrev();
        return;
      }
      if (lower === 'o') {
        e.preventDefault();
        this._toggleVbar();
        return;
      }
      if (lower === 't') {
        e.preventDefault();
        this._cycleSleepTimer();
        return;
      }
      if (key === 'ArrowRight' || key === 'ArrowLeft') {
        const dur = Number(this.playerState.duration) || 0;
        if (dur <= 0) return;
        e.preventDefault();
        const cur = Number(this.playerState.currentTime) || 0;
        const delta = (e.shiftKey ? 15 : 5) * (key === 'ArrowRight' ? 1 : -1);
        const targetTime = clamp(cur + delta, 0, dur);
        this._sendPlayerCommand('SEEK', { time: targetTime });
        this._updatePlayerState({ currentTime: targetTime }, true);
        this._announce(`${formatTime(targetTime)} de ${formatTime(dur)}`);
        return;
      }
      if (key === 'ArrowUp' || key === 'ArrowDown') {
        e.preventDefault();
        const current = clamp(Number(this.playerState.volume) || 0, 0, 1);
        const delta = (e.shiftKey ? 0.1 : 0.05) * (key === 'ArrowUp' ? 1 : -1);
        const vol = clamp(Math.round((current + delta) * 100) / 100, 0, 1);
        this._sendPlayerCommand('SET_VOLUME', { volume: vol });
        if (this.playerState.muted && vol > 0) {
          this._sendPlayerCommand('SET_MUTED', { muted: false });
        }
        this._updatePlayerState({ volume: vol, muted: vol === 0 }, false);
        this._announce(`Volumen ${Math.round(vol * 100)}%`);
        return;
      }
      if (key === '?') {
        e.preventDefault();
        this._announce(
          'Atajos: Espacio o K reproducir y pausar. Flechas izquierda y derecha: avanzar o retroceder 5 segundos; con Shift, 15. Flechas arriba y abajo: volumen. N siguiente, P anterior, M silenciar, O opciones, T temporizador, Escape cerrar.'
        );
      }
    }

    _handleStorageChanges(changes) {
      if (changes[STORAGE_KEYS.settings]?.newValue) {
        this.settings = { ...DEFAULT_SETTINGS, ...changes[STORAGE_KEYS.settings].newValue };
        this._applySettings();
      }
      if (changes[STORAGE_KEYS.localPlaylists]?.newValue) {
        this.localPlaylists = Array.isArray(changes[STORAGE_KEYS.localPlaylists].newValue)
          ? changes[STORAGE_KEYS.localPlaylists].newValue
          : [];
        if (this.activePanel === 'playlists' && this.playlistTab === 'lists') {
          this._renderPlaylistView();
        }
      }
      if (changes[STORAGE_KEYS.sleepTimer]?.newValue) {
        const incoming = { ...DEFAULT_SLEEP_TIMER, ...changes[STORAGE_KEYS.sleepTimer].newValue };
        this._sleepState = incoming;
        if (incoming.step === null) {
          this._stopLocalSleep(true);
        } else if (this._isSleepOwner()) {
          this._syncSleepWithClaim();
        }
        this._renderSleep();
      }
      if (changes[STORAGE_KEYS.ambientConfig]?.newValue) {
        const incoming = changes[STORAGE_KEYS.ambientConfig].newValue;
        this.ambientConfig = {
          ...DEFAULT_AMBIENT_CONFIG,
          ...this.ambientConfig,
          ...incoming,
          layers: { ...DEFAULT_AMBIENT_LAYERS, ...(incoming.layers || {}) }
        };
        this._applyAmbientConfig();
      }
      if (changes[STORAGE_KEYS.playerState]?.newValue) {
        const nextPs = { ...DEFAULT_PLAYER_STATE, ...changes[STORAGE_KEYS.playerState].newValue };
        const incomingRev = Number(nextPs.rev) || 0;
        const localRev = Number(this.playerState.rev) || 0;
        // Etapa 1: descartar cualquier eco con revisión estrictamente anterior.
        if (incomingRev > 0 && localRev > 0 && incomingRev < localRev) {
          // Nada que hacer: ya tenemos un estado más nuevo.
        } else {
          const ownsEmbedded = this.hasAudioClaim &&
            this.playerState.mode === 'embedded' &&
            Boolean(this.playerState.videoId);
          // Mientras somos dueños del audio embebido, nuestro iframe manda sobre la pista.
          // Un eco/escritura tardía de otra pestaña con otro videoId no debe cambiar el
          // título ni el tiempo (si otra pestaña realmente tomó el audio, llegará
          // VYP_AUDIO_RELEASED y recién ahí sincronizamos el estado ajeno).
          const conflictsOwnedTrack = ownsEmbedded &&
            Boolean(nextPs.videoId) &&
            nextPs.videoId !== this.playerState.videoId;
          const conflictsPendingTrack = Boolean(this._pendingTrackId) &&
            nextPs.videoId !== this._pendingTrackId;
          if (!conflictsOwnedTrack && !conflictsPendingTrack) {
            const modeChanged = nextPs.mode !== this.playerState.mode;
            this.playerState = nextPs;
            if (modeChanged) {
              this._syncAudioRole().then(() => {
                this._syncIframeForState();
                this._syncRelayPort();
                this._renderPlayerState();
              });
            } else {
              this._renderPlayerState();
            }
          }
        }
      }
      if (changes[STORAGE_KEYS.queueState]?.newValue) {
        this.queueState = { ...DEFAULT_QUEUE_STATE, ...changes[STORAGE_KEYS.queueState].newValue };
        this._renderQueue();
      }
    }

    _handleVisibilityChange() {
      const hidden = document.visibilityState === 'hidden';
      if (hidden) {
        // Dejamos todo apagado de antemano: si el navegador congela esta pestaña, el
        // primer frame al volver no puede mostrar un estado viejo (overlay/ambient).
        this._settingsStale = true;
        this._applyRootVisibility();
        this.ambient.setHidden(true);
        this._sendPlayerCommand('SET_AMBIENT_ENABLED', { enabled: false });
        this._flushPlayerStateThrottled();
        this.lastFrameTs = null;
        return;
      }
      this._revalidateSettings();
    }

    // Relee los ajustes desde storage antes de volver a mostrar nada.
    async _revalidateSettings() {
      try {
        this.settings = await storage.getSection(STORAGE_KEYS.settings);
      } catch {
        // Si falla la lectura seguimos con los ajustes en memoria.
      }
      if (document.visibilityState === 'hidden') return;
      this._settingsStale = false;
      this._applySettings();
      this._sendPlayerCommand('SET_AMBIENT_ENABLED', {
        enabled: this.ambientConfig.enabled && !this._ambientSuppressed()
      });
      this._syncAmbientActive();
    }

    // Exact JS rotation loop (RF-01): stops instantly on pause without snapping.
    _startRotationLoop() {
      if (this.rotationRafId !== null) return;
      const tick = (ts) => {
        if (this.destroyed) return;
        this.rotationRafId = requestAnimationFrame(tick);

        if (this.playerState.paused || document.visibilityState === 'hidden' || this._shouldBeHidden() || this.settings.discStowed) {
          this.lastFrameTs = null;
          return;
        }
        if (this.lastFrameTs === null) {
          this.lastFrameTs = ts;
          return;
        }
        const dt = Math.min(0.1, (ts - this.lastFrameTs) / 1000);
        this.lastFrameTs = ts;
        const rate = clamp(this.playerState.playbackRate, LIMITS.minRate, LIMITS.maxRate);
        this.angle = (this.angle + dt * LIMITS.degPerSecond * rate) % 360;
        this.ui.disc.style.transform = `rotate(${this.angle.toFixed(2)}deg)`;
        this.ambient.setDiscAngle(this.angle);
      };
      this.rotationRafId = requestAnimationFrame(tick);
    }
  }

  const app = new VinylOverlayApp();
  app.init().catch((err) => {
    console.error('[Groove Spinner] Error al inicializar:', err);
  });
})();
