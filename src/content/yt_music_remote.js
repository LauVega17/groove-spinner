// Adaptador liviano de Control Remoto para YouTube Music (music.youtube.com).
// Sin API keys, sin cookies de backend y sin scraping de HTML: lee únicamente
// Media Session / barra de reproducción local y el elemento <video>.
(() => {
  'use strict';

  if (globalThis.__VYP_YTM_REMOTE_LOADED__) return;
  globalThis.__VYP_YTM_REMOTE_LOADED__ = true;

  const { ext } = globalThis.VYP;

  let isAttached = false;
  let lastPushTs = 0;
  let lastTrackKey = '';
  let lastPaused = null;
  let pollId = null;

  function getVideo() {
    return document.querySelector('video');
  }

  function clickSelector(selectors) {
    for (const sel of selectors) {
      const btn = document.querySelector(sel);
      if (btn && typeof btn.click === 'function') {
        btn.click();
        return true;
      }
    }
    return false;
  }

  function pickArtworkUrl(artworkList) {
    if (!Array.isArray(artworkList) || artworkList.length === 0) return '';
    const sorted = [...artworkList].sort((a, b) => {
      const aw = parseInt(String(a?.sizes || '').split('x')[0], 10) || 0;
      const bw = parseInt(String(b?.sizes || '').split('x')[0], 10) || 0;
      return bw - aw;
    });
    return String(sorted[0]?.src || '');
  }

  function readState() {
    const video = getVideo();
    const meta = navigator.mediaSession?.metadata || null;
    const barTitle = document.querySelector('ytmusic-player-bar .title')?.textContent?.trim() || '';
    const barSub = document.querySelector('ytmusic-player-bar .byline')?.textContent?.trim() || '';
    const barImg = document.querySelector('ytmusic-player-bar .image')?.src || '';

    const title = String(meta?.title || barTitle || '');
    const author = String(meta?.artist || barSub.split('•')[0]?.trim() || '');
    const thumbnailUrl = pickArtworkUrl(meta?.artwork) || barImg || '';
    const currentTime = video && Number.isFinite(video.currentTime) ? video.currentTime : 0;
    const duration = video && Number.isFinite(video.duration) ? video.duration : 0;
    const paused = video ? Boolean(video.paused) : true;
    const volume = video && Number.isFinite(video.volume) ? video.volume : 0.8;
    const muted = video ? Boolean(video.muted) : false;

    const syntheticId = title ? `ytm_${title.slice(0, 32)}_${author.slice(0, 16)}`.replace(/\s+/g, '_') : null;

    return {
      mode: 'remote',
      videoId: syntheticId,
      title,
      author,
      thumbnailUrl,
      currentTime,
      duration,
      paused,
      volume,
      muted
    };
  }

  function pushState(force = false) {
    if (!isAttached) return;
    const state = readState();
    if (!state.title) return;
    const now = Date.now();
    const trackKey = `${state.title}|${state.author}`;
    const changed = trackKey !== lastTrackKey || state.paused !== lastPaused;
    if (!force && !changed && now - lastPushTs < 1000) return;

    lastTrackKey = trackKey;
    lastPaused = state.paused;
    lastPushTs = now;
    ext.runtime.sendMessage({
      type: 'REMOTE_STATE_UPDATE',
      state
    }).catch(() => {});
  }

  function startPolling() {
    if (pollId !== null) return;
    pollId = setInterval(() => pushState(false), 750);
  }

  function stopPolling() {
    if (pollId !== null) {
      clearInterval(pollId);
      pollId = null;
    }
  }

  function handleCommand(action, payload = {}) {
    const video = getVideo();
    switch (action) {
      case 'PLAY':
        if (video && video.paused) {
          video.play().catch(() => clickSelector(['#play-pause-button', 'ytmusic-player-bar .play-pause-button']));
        }
        break;
      case 'PAUSE':
        if (video && !video.paused) {
          video.pause();
        } else {
          clickSelector(['#play-pause-button', 'ytmusic-player-bar .play-pause-button']);
        }
        break;
      case 'TOGGLE':
        clickSelector(['#play-pause-button', 'ytmusic-player-bar .play-pause-button']);
        break;
      case 'NEXT':
        clickSelector(['.next-button', 'ytmusic-player-bar tp-yt-paper-icon-button.next-button']);
        break;
      case 'PREV':
        clickSelector(['.previous-button', 'ytmusic-player-bar tp-yt-paper-icon-button.previous-button']);
        break;
      case 'SEEK':
        if (video && Number.isFinite(Number(payload.time))) {
          video.currentTime = Math.max(0, Number(payload.time));
        }
        break;
      case 'SET_VOLUME':
        if (video && Number.isFinite(Number(payload.volume))) {
          video.volume = Math.min(1, Math.max(0, Number(payload.volume)));
        }
        break;
      case 'SET_MUTED':
        if (video && typeof payload.muted === 'boolean') {
          video.muted = payload.muted;
        }
        break;
      default:
        break;
    }
    setTimeout(() => pushState(true), 120);
  }

  if (ext.runtime.onMessage) {
    ext.runtime.onMessage.addListener((msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'VYP_REMOTE_ATTACH') {
        isAttached = true;
        startPolling();
        pushState(true);
      } else if (msg.type === 'VYP_REMOTE_DETACH') {
        isAttached = false;
        stopPolling();
      } else if (msg.type === 'VYP_REMOTE_CMD' && msg.action) {
        if (!isAttached) {
          isAttached = true;
          startPolling();
        }
        handleCommand(msg.action, msg.payload || {});
      }
    });
  }

  // Si ya era la pestaña remota antes de un refresh, reenganche suave.
  ext.runtime.sendMessage({ type: 'REMOTE_STATUS' }).then((res) => {
    if (res?.isThisTabRemote) {
      isAttached = true;
      startPolling();
      pushState(true);
    }
  }).catch(() => {});
})();
