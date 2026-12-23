(() => {
  'use strict';

  const { ext, constants } = globalThis.VYP;
  const {
    DEFAULT_SETTINGS,
    DEFAULT_AMBIENT_CONFIG,
    DEFAULT_PLAYER_STATE,
    DEFAULT_QUEUE_STATE,
    DEFAULT_SLEEP_TIMER,
    DEFAULT_API_CONFIG,
    DEFAULT_LOCAL_PLAYLISTS,
    DEFAULT_TRACK_POSITIONS,
    STORAGE_KEYS,
    LIMITS
  } = constants;

  const DEFAULTS_MAP = {
    [STORAGE_KEYS.settings]: DEFAULT_SETTINGS,
    [STORAGE_KEYS.ambientConfig]: DEFAULT_AMBIENT_CONFIG,
    [STORAGE_KEYS.playerState]: DEFAULT_PLAYER_STATE,
    [STORAGE_KEYS.queueState]: DEFAULT_QUEUE_STATE,
    [STORAGE_KEYS.sleepTimer]: DEFAULT_SLEEP_TIMER,
    [STORAGE_KEYS.apiConfig]: DEFAULT_API_CONFIG,
    [STORAGE_KEYS.localPlaylists]: DEFAULT_LOCAL_PLAYLISTS,
    [STORAGE_KEYS.trackPositions]: DEFAULT_TRACK_POSITIONS
  };

  function mergeWithDefaults(key, value) {
    const def = DEFAULTS_MAP[key];
    if (!def) return value;
    if (Array.isArray(def)) {
      return Array.isArray(value) ? [...value] : [...def];
    }
    if (!value || typeof value !== 'object') {
      return { ...def };
    }
    return { ...def, ...value };
  }

  async function getSection(key) {
    const data = await ext.storage.local.get(key);
    return mergeWithDefaults(key, data ? data[key] : undefined);
  }

  async function getAll() {
    const keys = Object.keys(DEFAULTS_MAP);
    const data = await ext.storage.local.get(keys);
    const result = {};
    for (const key of keys) {
      result[key] = mergeWithDefaults(key, data ? data[key] : undefined);
    }
    return result;
  }

  // Cola de escrituras por clave: evita que dos read-modify-write concurrentes
  // (p. ej. el throttle de currentTime y un cambio de pista) se pisen entre sí.
  const writeQueues = new Map();

  function enqueueWrite(key, task) {
    const prev = writeQueues.get(key) || Promise.resolve();
    const run = prev.catch(() => {}).then(task);
    writeQueues.set(key, run.catch(() => {}));
    return run;
  }

  function setSection(key, value) {
    return enqueueWrite(key, async () => {
      await ext.storage.local.set({ [key]: value });
      return value;
    });
  }

  // Permite leer, transformar y escribir dentro de la misma cola serializada.
  // Si updater devuelve null/undefined, se aborta la escritura.
  function updateSection(key, updater) {
    return enqueueWrite(key, async () => {
      const current = await getSection(key);
      const next = await updater(current);
      if (next === null || next === undefined) return current;
      await ext.storage.local.set({ [key]: next });
      return next;
    });
  }

  // options.shouldCommit (opcional): se evalúa después de leer el estado actual y
  // antes de escribir. Si devuelve false, se aborta la escritura (útil para que
  // una pestaña que perdió el audio no pise el estado de la nueva dueña).
  function patchSection(key, patch, options = {}) {
    const shouldCommit = options && typeof options.shouldCommit === 'function'
      ? options.shouldCommit
      : null;
    return enqueueWrite(key, async () => {
      const current = await getSection(key);
      if (shouldCommit && !shouldCommit()) return current;
      const next = { ...current, ...patch };
      await ext.storage.local.set({ [key]: next });
      return next;
    });
  }

  // Throttled writer per key (used for currentTime every 2s).
  const throttleState = new Map();

  function patchSectionThrottled(key, patch, delayMs = LIMITS.timeSaveThrottleMs, options = {}) {
    const now = Date.now();
    let entry = throttleState.get(key);
    if (!entry) {
      entry = { lastRun: 0, timer: null, pendingPatch: {}, guard: null };
      throttleState.set(key, entry);
    }
    entry.pendingPatch = { ...entry.pendingPatch, ...patch };
    if (options && typeof options.shouldCommit === 'function') {
      entry.guard = options.shouldCommit;
    }

    const flush = () => {
      if (entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = null;
      }
      const toWrite = entry.pendingPatch;
      const guard = entry.guard;
      entry.pendingPatch = {};
      entry.guard = null;
      entry.lastRun = Date.now();
      if (Object.keys(toWrite).length === 0) return Promise.resolve();
      return patchSection(key, toWrite, guard ? { shouldCommit: guard } : undefined).catch(() => {});
    };

    const elapsed = now - entry.lastRun;
    if (elapsed >= delayMs) {
      flush();
    } else if (!entry.timer) {
      entry.timer = setTimeout(flush, delayMs - elapsed);
    }
  }

  function flushThrottled(key) {
    const entry = throttleState.get(key);
    if (!entry) return Promise.resolve();
    if (entry.timer) {
      clearTimeout(entry.timer);
      entry.timer = null;
    }
    const toWrite = entry.pendingPatch;
    const guard = entry.guard;
    entry.pendingPatch = {};
    entry.guard = null;
    entry.lastRun = Date.now();
    if (Object.keys(toWrite).length === 0) return Promise.resolve();
    return patchSection(key, toWrite, guard ? { shouldCommit: guard } : undefined);
  }

  // Descarta escrituras diferidas pendientes (p. ej. al perder la propiedad del
  // audio): evita que un currentTime/título viejo se cuele después del cambio.
  function discardThrottled(key) {
    const entry = throttleState.get(key);
    if (!entry) return;
    if (entry.timer) {
      clearTimeout(entry.timer);
      entry.timer = null;
    }
    entry.pendingPatch = {};
    entry.guard = null;
  }

  function subscribe(callback) {
    if (!ext.storage.onChanged) return () => {};
    const listener = (changes, areaName) => {
      if (areaName !== 'local') return;
      callback(changes);
    };
    ext.storage.onChanged.addListener(listener);
    return () => {
      try {
        ext.storage.onChanged.removeListener(listener);
      } catch {
        // Ignore teardown errors.
      }
    };
  }

  async function ensureDefaults() {
    const keys = Object.keys(DEFAULTS_MAP);
    const data = await ext.storage.local.get(keys);
    const updates = {};
    for (const key of keys) {
      if (!data || data[key] === undefined) {
        updates[key] = Array.isArray(DEFAULTS_MAP[key]) ? [...DEFAULTS_MAP[key]] : { ...DEFAULTS_MAP[key] };
      } else {
        const merged = mergeWithDefaults(key, data[key]);
        // Etapa 3.5: una ambientConfig guardada antes de la proyección de video no tiene
        // `lightSource`. Subimos su fps (antes 12) para que aproveche el nuevo motor; el
        // resto de sus ajustes se respeta tal cual.
        if (key === STORAGE_KEYS.ambientConfig && data[key] && data[key].lightSource === undefined) {
          merged.fps = Math.max(Number(merged.fps) || 0, 20);
        }
        if (JSON.stringify(merged) !== JSON.stringify(data[key])) {
          updates[key] = merged;
        }
      }
    }
    if (Object.keys(updates).length > 0) {
      await ext.storage.local.set(updates);
    }
  }

  globalThis.VYP = globalThis.VYP || {};
  globalThis.VYP.storage = {
    getSection,
    getAll,
    setSection,
    patchSection,
    updateSection,
    patchSectionThrottled,
    flushThrottled,
    discardThrottled,
    subscribe,
    ensureDefaults,
    mergeWithDefaults
  };
})();
