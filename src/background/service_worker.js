// Background Service Worker (Chromium) / Module Background Script (Firefox)
// Coordinates message routing, single-audio-tab exclusivity, Pop-out window, and ambient-relay Port.

import '../shared/browser_polyfill.js';
import '../shared/constants.js';
import '../shared/storage.js';
import {
  searchYouTube,
  getUserPlaylists,
  getPlaylistItems,
  signInOAuth,
  signOutOAuth,
  getAuthStatus,
  clearYouTubeCache,
  getVideoOEmbed
} from './yt_api.js';

const { ext, constants, storage } = globalThis.VYP;
const { SESSION_KEYS, STORAGE_KEYS } = constants;

// In-memory maps for live Port connections (rebuilt automatically when pages reconnect).
const overlayPorts = new Map(); // tabId -> Set<Port>
let popoutAmbientPort = null;

function swLog(...args) {
  try {
    console.info('[VYP SW]', ...args);
  } catch {
    // Ignore.
  }
}

function swWarn(...args) {
  try {
    console.warn('[VYP SW]', ...args);
  } catch {
    // Ignore.
  }
}

// Limpia sesiones de pop-out huérfanas si la ventana/pestaña dejó de existir.
async function verifyPopoutAlive() {
  const popoutTabId = await getSessionValue(SESSION_KEYS.popoutTabId);
  if (typeof popoutTabId !== 'number') return null;
  try {
    await ext.tabs.get(popoutTabId);
    return popoutTabId;
  } catch {
    swWarn('Sesión de pop-out huérfana detectada y limpiada:', popoutTabId);
    await clearPopoutSession(true);
    return null;
  }
}

async function getSessionValue(key) {
  const data = await ext.storage.session.get(key);
  return data ? data[key] ?? null : null;
}

async function setSessionValues(obj) {
  await ext.storage.session.set(obj);
}

async function getActiveTabId() {
  try {
    const tabs = await ext.tabs.query({ active: true, lastFocusedWindow: true });
    if (tabs && tabs[0] && typeof tabs[0].id === 'number') {
      return tabs[0].id;
    }
    const anyActive = await ext.tabs.query({ active: true });
    return anyActive?.[0]?.id ?? null;
  } catch {
    return null;
  }
}

const PLAYBACK_FIELDS = new Set([
  'videoId', 'playlistId', 'title', 'author', 'thumbnailUrl',
  'currentTime', 'duration', 'paused', 'volume', 'muted',
  'playbackRate', 'preservesPitch', 'mode'
]);
const PREF_FIELDS = new Set(['shuffle', 'repeat']);

function sanitizePlayerPatch(rawPatch, allowMode = true) {
  if (!rawPatch || typeof rawPatch !== 'object') return {};
  const clean = {};
  for (const [k, v] of Object.entries(rawPatch)) {
    if (v === undefined) continue;
    if (k === 'mode' && !allowMode) continue;
    if (PLAYBACK_FIELDS.has(k) || PREF_FIELDS.has(k)) {
      clean[k] = v;
    }
  }
  return clean;
}

// Único escritor serializado de playerState. Incrementa `rev` en cada cambio
// confirmado y descarta actualizaciones viejas o de una pestaña sin ownership.
async function commitPlayerState(rawPatch, {
  source = 'overlay',
  senderTabId = null,
  baseRev = null,
  force = false,
  userAction = false,
  setOwnerTabId = undefined
} = {}) {
  const cleanPatch = sanitizePlayerPatch(rawPatch, source === 'system' || force || userAction);
  if (Object.keys(cleanPatch).length === 0 && setOwnerTabId === undefined) {
    const current = await storage.getSection(STORAGE_KEYS.playerState);
    return { ok: true, accepted: false, reason: 'empty', playerState: current };
  }

  let outcome = { ok: true, accepted: false, reason: 'unknown', playerState: null };

  const updated = await storage.updateSection(STORAGE_KEYS.playerState, async (current) => {
    const curRev = Number(current.rev) || 0;
    const activeAudioTabId = await getSessionValue(SESSION_KEYS.activeAudioTabId);
    const popoutTabId = await getSessionValue(SESSION_KEYS.popoutTabId);
    const popoutMode = await getSessionValue(SESSION_KEYS.popoutMode);

    if (source === 'popout') {
      if (!popoutMode || current.mode !== 'popout') {
        outcome = { ok: true, accepted: false, reason: 'popout-inactive', playerState: current };
        return null;
      }
      if (popoutTabId !== null && senderTabId !== null && senderTabId !== popoutTabId) {
        outcome = { ok: true, accepted: false, reason: 'wrong-popout-tab', playerState: current };
        return null;
      }
    } else if (source === 'remote') {
      const remoteTabId = await getSessionValue(SESSION_KEYS.remoteTabId);
      if (remoteTabId === null || (senderTabId !== null && senderTabId !== remoteTabId)) {
        outcome = { ok: true, accepted: false, reason: 'remote-inactive', playerState: current };
        return null;
      }
    } else if (source === 'overlay' && !force) {
      const keys = Object.keys(cleanPatch);
      const onlyPrefs = keys.every((k) => PREF_FIELDS.has(k));

      if (!onlyPrefs) {
        if (popoutTabId !== null) {
          // En modo pop-out sólo pasan acciones explícitas del usuario desde el overlay.
          if (!userAction) {
            outcome = { ok: true, accepted: false, reason: 'popout-active', playerState: current };
            return null;
          }
        } else if (activeAudioTabId !== null && senderTabId !== null && senderTabId !== activeAudioTabId) {
          // Otra pestaña tiene el audio: descartamos para no alternar títulos ni tiempos.
          outcome = { ok: true, accepted: false, reason: 'not-owner', playerState: current };
          return null;
        }
      }

      if (
        typeof baseRev === 'number' &&
        baseRev < curRev &&
        cleanPatch.videoId !== undefined &&
        cleanPatch.videoId !== current.videoId
      ) {
        outcome = { ok: true, accepted: false, reason: 'stale-rev', playerState: current };
        return null;
      }
    }

    const next = {
      ...current,
      ...cleanPatch,
      rev: curRev + 1
    };
    if (setOwnerTabId !== undefined) {
      next.ownerTabId = setOwnerTabId;
    } else if (source === 'popout' && popoutTabId !== null) {
      next.ownerTabId = popoutTabId;
    } else if (source === 'overlay' && force && senderTabId !== null && next.mode === 'embedded') {
      next.ownerTabId = senderTabId;
    }

    outcome = { ok: true, accepted: true, reason: null, playerState: next };
    return next;
  });

  if (!outcome.playerState) outcome.playerState = updated;
  return outcome;
}

async function clearPopoutSession(restoreEmbedded = false) {
  await setSessionValues({
    [SESSION_KEYS.popoutTabId]: null,
    [SESSION_KEYS.popoutWindowId]: null,
    [SESSION_KEYS.popoutMode]: null
  });
  popoutAmbientPort = null;
  if (restoreEmbedded) {
    // Al cerrarse el pop-out ya nada está sonando: marcamos pausa para que la UI no quede
    // "reproduciendo" sin iframe (el primer clic en el vinilo tiene que ser PLAY, no PAUSE).
    await commitPlayerState(
      { mode: 'embedded', paused: true },
      { source: 'system', force: true, setOwnerTabId: null }
    );
  }
}

async function closePopoutWindow({ restoreEmbedded = true } = {}) {
  const windowId = await getSessionValue(SESSION_KEYS.popoutWindowId);
  const tabId = await getSessionValue(SESSION_KEYS.popoutTabId);

  if (typeof windowId === 'number') {
    try {
      await ext.windows.remove(windowId);
    } catch {
      // Window may already be closed.
    }
  } else if (typeof tabId === 'number') {
    try {
      await ext.tabs.remove(tabId);
    } catch {
      // Tab may already be closed.
    }
  }
  await clearPopoutSession(restoreEmbedded);
  return { ok: true };
}

async function openPopoutWindow({ videoId, playlistId, currentTime, forceNativeWatch = false } = {}) {
  const currentState = await storage.getSection(STORAGE_KEYS.playerState);
  const targetVideoId = videoId || currentState.videoId;
  const targetPlaylistId = playlistId !== undefined ? playlistId : currentState.playlistId;
  const targetTime = Math.max(0, Math.floor(Number(currentTime ?? currentState.currentTime) || 0));

  // Release any active embedded audio tab to avoid duplicate sound and notify it.
  const previousAudioTabId = await getSessionValue(SESSION_KEYS.activeAudioTabId);
  await setSessionValues({ [SESSION_KEYS.activeAudioTabId]: null });
  if (typeof previousAudioTabId === 'number') {
    try {
      await ext.tabs.sendMessage(previousAudioTabId, {
        type: 'VYP_AUDIO_RELEASED',
        activeAudioTabId: null
      });
    } catch {
      // The previous tab is gone or has no content script.
    }
  }

  // Close existing popout window if open.
  const existingWinId = await getSessionValue(SESSION_KEYS.popoutWindowId);
  if (typeof existingWinId === 'number') {
    // Limpiamos la sesión ANTES de cerrar: así windows.onRemoved / tabs.onRemoved no lo toman
    // como "el usuario cerró el pop-out" y no pisan mode:'popout' con 'embedded'.
    await setSessionValues({
      [SESSION_KEYS.popoutTabId]: null,
      [SESSION_KEYS.popoutWindowId]: null,
      [SESSION_KEYS.popoutMode]: null
    });
    try {
      await ext.windows.remove(existingWinId);
    } catch {
      // Already closed.
    }
  }

  let url;
  if (forceNativeWatch && targetVideoId) {
    const params = new URLSearchParams({ v: targetVideoId });
    if (targetPlaylistId) params.set('list', targetPlaylistId);
    if (targetTime > 0) params.set('t', `${targetTime}s`);
    url = `https://www.youtube.com/watch?${params.toString()}#vyp-popout=1`;
  } else {
    const params = new URLSearchParams();
    if (targetVideoId) params.set('v', targetVideoId);
    if (targetPlaylistId) params.set('list', targetPlaylistId);
    if (targetTime > 0) params.set('t', String(targetTime));
    url = ext.runtime.getURL(`src/popout/player.html?${params.toString()}`);
  }

  await commitPlayerState(
    {
      mode: 'popout',
      videoId: targetVideoId || null,
      playlistId: targetPlaylistId || null,
      currentTime: targetTime
    },
    { source: 'system', force: true, setOwnerTabId: null }
  );

  const win = await ext.windows.create({
    url,
    type: 'popup',
    width: 420,
    height: 320,
    focused: true
  });

  const popoutTabId = win?.tabs?.[0]?.id ?? null;
  const popoutWindowId = win?.id ?? null;

  await setSessionValues({
    [SESSION_KEYS.popoutTabId]: popoutTabId,
    [SESSION_KEYS.popoutWindowId]: popoutWindowId,
    [SESSION_KEYS.popoutMode]: forceNativeWatch ? 'native' : 'player'
  });

  if (typeof popoutTabId === 'number') {
    await commitPlayerState({}, { source: 'system', force: true, setOwnerTabId: popoutTabId });
  }

  return { ok: true, popoutTabId, popoutWindowId, mode: forceNativeWatch ? 'native' : 'player' };
}

async function handleMessage(message, sender) {
  if (!message || typeof message !== 'object') return { ok: false, error: 'Mensaje inválido' };
  const { type, payload } = message;
  const senderTabId = sender?.tab?.id ?? null;

  switch (type) {
    case 'YT_SEARCH': {
      return searchYouTube(message.query ?? payload?.query ?? '', {
        forceRefresh: Boolean(message.forceRefresh ?? payload?.forceRefresh),
        pageToken: message.pageToken ?? payload?.pageToken ?? null
      });
    }

    case 'YT_GET_PLAYLISTS': {
      return getUserPlaylists({
        forceRefresh: Boolean(message.forceRefresh ?? payload?.forceRefresh)
      });
    }

    case 'YT_GET_PLAYLIST_ITEMS': {
      return getPlaylistItems(
        message.playlistId ?? payload?.playlistId ?? '',
        message.continuation ?? payload?.continuation ?? null,
        { forceRefresh: Boolean(message.forceRefresh ?? payload?.forceRefresh) }
      );
    }

    case 'AUTH_LOGIN': {
      return signInOAuth();
    }

    case 'AUTH_LOGOUT': {
      return signOutOAuth();
    }

    case 'AUTH_STATUS': {
      return getAuthStatus();
    }

    case 'YT_CLEAR_CACHE': {
      clearYouTubeCache();
      return { ok: true };
    }

    case 'YT_OEMBED': {
      return getVideoOEmbed(message.videoId ?? payload?.videoId ?? '');
    }

    case 'REMOTE_STATUS': {
      const remoteTabId = await getSessionValue(SESSION_KEYS.remoteTabId);
      return {
        ok: true,
        remoteTabId,
        active: typeof remoteTabId === 'number',
        isThisTabRemote: senderTabId !== null && remoteTabId === senderTabId
      };
    }

    case 'REMOTE_REGISTER': {
      const targetTabId = message.tabId ?? senderTabId;
      if (typeof targetTabId !== 'number') {
        return { ok: false, error: 'Pestaña remota inválida.' };
      }
      await setSessionValues({
        [SESSION_KEYS.remoteTabId]: targetTabId,
        [SESSION_KEYS.activeAudioTabId]: null
      });
      await commitPlayerState(
        { mode: 'remote' },
        { source: 'system', force: true, setOwnerTabId: targetTabId }
      );
      ext.tabs.sendMessage(targetTabId, { type: 'VYP_REMOTE_ATTACH' }).catch(() => {});
      swLog('REMOTE_REGISTER: conectado a YouTube Music', { targetTabId });
      return { ok: true, remoteTabId: targetTabId };
    }

    case 'REMOTE_DETACH': {
      const remoteTabId = await getSessionValue(SESSION_KEYS.remoteTabId);
      await setSessionValues({ [SESSION_KEYS.remoteTabId]: null });
      if (typeof remoteTabId === 'number') {
        ext.tabs.sendMessage(remoteTabId, { type: 'VYP_REMOTE_DETACH' }).catch(() => {});
      }
      await commitPlayerState(
        { mode: 'embedded', paused: true },
        { source: 'system', force: true, setOwnerTabId: null }
      );
      swLog('REMOTE_DETACH: modo remoto desconectado');
      return { ok: true };
    }

    case 'REMOTE_STATE_UPDATE': {
      const statePatch = message.state ?? payload ?? {};
      return commitPlayerState(
        { ...statePatch, mode: 'remote' },
        { source: 'remote', senderTabId, force: true }
      );
    }

    case 'REMOTE_COMMAND': {
      const remoteTabId = await getSessionValue(SESSION_KEYS.remoteTabId);
      if (typeof remoteTabId !== 'number') {
        return { ok: false, error: 'No hay pestaña de YouTube Music conectada.' };
      }
      try {
        await ext.tabs.sendMessage(remoteTabId, {
          type: 'VYP_REMOTE_CMD',
          action: message.action ?? payload?.action,
          payload: message.payload ?? payload ?? {}
        });
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err?.message || 'No se pudo enviar comando remoto.' };
      }
    }

    case 'CLAIM_AUDIO_TAB': {
      const targetId = senderTabId ?? message.tabId ?? null;
      const force = Boolean(message.force ?? payload?.force);
      const current = await getSessionValue(SESSION_KEYS.activeAudioTabId);
      const popoutTabId = await verifyPopoutAlive();

      if (popoutTabId !== null && !force) {
        swLog('CLAIM_AUDIO_TAB denegado (popout-active)', { targetId, popoutTabId });
        return { granted: false, activeAudioTabId: current, reason: 'popout-active' };
      }

      if (current === null || current === targetId || force) {
        await setSessionValues({ [SESSION_KEYS.activeAudioTabId]: targetId });
        await commitPlayerState({}, { source: 'system', force: true, setOwnerTabId: targetId });
        swLog('CLAIM_AUDIO_TAB concedido', { targetId, prevOwner: current, force });
        // Avisar (y esperar) a la pestaña que tenía el audio para que desmonte su
        // iframe y deje de escribir playerState antes de devolver el claim: si no,
        // dos pestañas pelean por el título y se alternan viejo/nuevo.
        if (current !== null && current !== targetId) {
          try {
            await ext.tabs.sendMessage(current, {
              type: 'VYP_AUDIO_RELEASED',
              activeAudioTabId: targetId
            });
          } catch {
            // La pestaña anterior ya no existe o no tiene content script.
          }
        }
        return { granted: true, activeAudioTabId: targetId };
      }

      // Verify whether the previous tab still exists.
      try {
        await ext.tabs.get(current);
        swLog('CLAIM_AUDIO_TAB denegado (other-tab-active)', { targetId, current });
        return { granted: false, activeAudioTabId: current, reason: 'other-tab-active' };
      } catch {
        await setSessionValues({ [SESSION_KEYS.activeAudioTabId]: targetId });
        await commitPlayerState({}, { source: 'system', force: true, setOwnerTabId: targetId });
        swLog('CLAIM_AUDIO_TAB concedido (dueña anterior inexistente)', { targetId, prevOwner: current });
        return { granted: true, activeAudioTabId: targetId };
      }
    }

    case 'RELEASE_AUDIO_TAB': {
      const current = await getSessionValue(SESSION_KEYS.activeAudioTabId);
      if (senderTabId !== null && current === senderTabId) {
        await setSessionValues({ [SESSION_KEYS.activeAudioTabId]: null });
        const pauseOnRelease = message.pause !== false;
        await commitPlayerState(
          pauseOnRelease ? { paused: true } : {},
          { source: 'system', force: true, setOwnerTabId: null }
        );
        swLog('RELEASE_AUDIO_TAB', { senderTabId, pauseOnRelease });
      }
      return { ok: true };
    }

    case 'GET_AUDIO_STATUS': {
      const activeAudioTabId = await getSessionValue(SESSION_KEYS.activeAudioTabId);
      const popoutTabId = await verifyPopoutAlive();
      return {
        activeAudioTabId,
        popoutTabId,
        isThisTabAudio: senderTabId !== null && activeAudioTabId === senderTabId,
        isPopoutActive: popoutTabId !== null,
        tabId: senderTabId
      };
    }

    case 'GET_TAB_ROLE': {
      const popoutTabId = await getSessionValue(SESSION_KEYS.popoutTabId);
      const popoutMode = await getSessionValue(SESSION_KEYS.popoutMode);
      const isPopout = senderTabId !== null && popoutTabId !== null && senderTabId === popoutTabId;
      return {
        isPopout,
        popoutMode: isPopout ? popoutMode : null,
        tabId: senderTabId
      };
    }

    case 'POPOUT_OPEN': {
      return openPopoutWindow(message.payload ?? message);
    }

    case 'POPOUT_CLOSE': {
      const restoreEmbedded = message.restoreEmbedded ?? message.payload?.restoreEmbedded ?? true;
      return closePopoutWindow({ restoreEmbedded });
    }

    case 'POPOUT_COMMAND': {
      const popoutTabId = await getSessionValue(SESSION_KEYS.popoutTabId);
      if (typeof popoutTabId !== 'number') {
        return { ok: false, error: 'Pop-out no está activo.' };
      }
      const action = message.action ?? payload?.action;
      const cmdPayload = message.payload?.payload ?? message.payload ?? {};
      try {
        await ext.tabs.sendMessage(popoutTabId, {
          type: 'VYP_POPOUT_COMMAND',
          action,
          payload: cmdPayload
        });
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err?.message || 'No se pudo enviar comando al pop-out.' };
      }
    }

    case 'POPOUT_STATE_UPDATE': {
      const statePatch = message.state ?? payload ?? {};
      const result = await commitPlayerState(statePatch, {
        source: 'popout',
        senderTabId,
        baseRev: typeof message.baseRev === 'number' ? message.baseRev : null
      });
      if (!result.accepted && result.reason === 'popout-inactive') {
        return { ok: true, ignored: true };
      }
      if (statePatch.ended || statePatch.errorCode) {
        const activeTabId = await getActiveTabId();
        if (typeof activeTabId === 'number') {
          ext.tabs.sendMessage(activeTabId, {
            type: 'VYP_POPOUT_EVENT',
            event: statePatch
          }).catch(() => {});
        }
      }
      return result;
    }

    case 'SYNC_STATE': {
      let playerResult = null;
      if (message.playerState && typeof message.playerState === 'object') {
        playerResult = await commitPlayerState(message.playerState, {
          source: 'overlay',
          senderTabId,
          baseRev: typeof message.baseRev === 'number' ? message.baseRev : null,
          force: Boolean(message.force),
          userAction: Boolean(message.userAction)
        });
      }
      if (message.queueState && typeof message.queueState === 'object') {
        await storage.patchSection(STORAGE_KEYS.queueState, message.queueState);
      }
      if (message.settings && typeof message.settings === 'object') {
        await storage.patchSection(STORAGE_KEYS.settings, message.settings);
      }
      if (message.ambientConfig && typeof message.ambientConfig === 'object') {
        await storage.patchSection(STORAGE_KEYS.ambientConfig, message.ambientConfig);
      }
      return playerResult || { ok: true };
    }

    default:
      return { ok: false, error: `Tipo de mensaje desconocido: ${String(type)}` };
  }
}

// Persistent port strictly for relaying lightweight Ambient Light frames in Pop-out mode.
if (ext.runtime.onConnect) {
  ext.runtime.onConnect.addListener((port) => {
    if (port.name !== 'ambient-relay') return;
    const tabId = port.sender?.tab?.id ?? null;

    port.onMessage.addListener(async (msg) => {
      if (!msg || typeof msg !== 'object') return;

      if (msg.role === 'overlay' && typeof tabId === 'number') {
        let set = overlayPorts.get(tabId);
        if (!set) {
          set = new Set();
          overlayPorts.set(tabId, set);
        }
        set.add(port);
        return;
      }

      if (msg.role === 'popout') {
        popoutAmbientPort = port;
        if (msg.type === 'AMBIENT_RELAY_FRAME' && msg.frame) {
          const activeTabId = await getActiveTabId();
          if (typeof activeTabId === 'number') {
            const targets = overlayPorts.get(activeTabId);
            if (targets && targets.size > 0) {
              for (const targetPort of targets) {
                try {
                  targetPort.postMessage({
                    type: 'AMBIENT_RELAY_FRAME',
                    frame: msg.frame
                  });
                } catch {
                  targets.delete(targetPort);
                }
              }
            }
          }
        }
      }
    });

    port.onDisconnect.addListener(() => {
      if (popoutAmbientPort === port) {
        popoutAmbientPort = null;
      }
      if (typeof tabId === 'number') {
        const set = overlayPorts.get(tabId);
        if (set) {
          set.delete(port);
          if (set.size === 0) overlayPorts.delete(tabId);
        }
      }
    });
  });
}

if (ext.runtime.onMessage) {
  ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
    handleMessage(message, sender)
      .then((response) => sendResponse(response))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  });
}

if (ext.tabs.onRemoved) {
  ext.tabs.onRemoved.addListener(async (tabId) => {
    overlayPorts.delete(tabId);
    const activeAudioTabId = await getSessionValue(SESSION_KEYS.activeAudioTabId);
    if (activeAudioTabId === tabId) {
      await setSessionValues({ [SESSION_KEYS.activeAudioTabId]: null });
      // Etapa 3.7 (opción D): al cerrarse la pestaña dueña del audio, marcamos paused:true
      // conservando videoId, currentTime y cola para que la siguiente pestaña quede lista.
      await commitPlayerState(
        { paused: true },
        { source: 'system', force: true, setOwnerTabId: null }
      );
      swLog('tabs.onRemoved: pestaña dueña cerrada, estado pausado', { tabId });
    }
    const popoutTabId = await getSessionValue(SESSION_KEYS.popoutTabId);
    if (popoutTabId === tabId) {
      await clearPopoutSession(true);
    }
    const remoteTabId = await getSessionValue(SESSION_KEYS.remoteTabId);
    if (remoteTabId === tabId) {
      await setSessionValues({ [SESSION_KEYS.remoteTabId]: null });
      await commitPlayerState(
        { mode: 'embedded', paused: true },
        { source: 'system', force: true, setOwnerTabId: null }
      );
      swLog('tabs.onRemoved: pestaña remota cerrada, volviendo a embedded pausado', { tabId });
    }
  });
}

if (ext.windows.onRemoved) {
  ext.windows.onRemoved.addListener(async (windowId) => {
    const popoutWindowId = await getSessionValue(SESSION_KEYS.popoutWindowId);
    if (popoutWindowId === windowId) {
      await clearPopoutSession(true);
    }
  });
}

if (ext.runtime.onInstalled) {
  ext.runtime.onInstalled.addListener(() => {
    storage.ensureDefaults().catch(() => {});
  });
}

if (ext.runtime.onStartup) {
  ext.runtime.onStartup.addListener(() => {
    storage.ensureDefaults().catch(() => {});
  });
}

// Etapa 7g: atajos globales configurables vía manifest commands.
if (ext.raw?.commands?.onCommand) {
  ext.raw.commands.onCommand.addListener(async (command) => {
    const activeAudioTabId = await getSessionValue(SESSION_KEYS.activeAudioTabId);
    const targetTabId = typeof activeAudioTabId === 'number' ? activeAudioTabId : await getActiveTabId();
    if (typeof targetTabId !== 'number') return;
    ext.tabs.sendMessage(targetTabId, {
      type: 'VYP_COMMAND',
      command
    }).catch(() => {});
  });
}
