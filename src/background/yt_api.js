// YouTube fetch layer running strictly in the background worker using browser cookies (no API key).

import {
  extractYtInitialData,
  extractYtCfg,
  detectLoggedIn,
  parseUserPlaylists,
  parsePlaylistItemsResponse,
  parseSearchResults
} from './yt_parsers.js';

const BASE_HEADERS = {
  'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8'
};

// Caché corto en memoria para evitar peticiones repetidas en la misma sesión.
const CACHE_TTL = {
  search: 90 * 1000,
  playlists: 60 * 1000,
  playlistItems: 90 * 1000
};
const MAX_SEARCH_CACHE = 30;
const MAX_PLAYLIST_ITEMS_CACHE = 20;

const searchCache = new Map(); // normalizedQuery -> { ts, value }
const playlistItemsCache = new Map(); // playlistId -> { ts, value }
let playlistsCacheEntry = null; // { ts, value }

function getFresh(map, key, ttlMs) {
  const entry = map.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > ttlMs) {
    map.delete(key);
    return null;
  }
  return entry.value;
}

function setBounded(map, key, value, maxSize) {
  if (map.has(key)) map.delete(key);
  map.set(key, { ts: Date.now(), value });
  while (map.size > maxSize) {
    const oldestKey = map.keys().next().value;
    map.delete(oldestKey);
  }
}

export function clearYouTubeCache() {
  searchCache.clear();
  playlistItemsCache.clear();
  playlistsCacheEntry = null;
}

// Lightweight cache for InnerTube credentials discovered during fetches.
const cfgCache = {
  apiKey: null,
  clientVersion: '2.20250101.00.00',
  visitorData: null
};

function updateCfg(cfg) {
  if (!cfg) return;
  if (cfg.apiKey) cfgCache.apiKey = cfg.apiKey;
  if (cfg.clientVersion) cfgCache.clientVersion = cfg.clientVersion;
  if (cfg.visitorData) cfgCache.visitorData = cfg.visitorData;
}

function classifyError(err, fallbackMsg) {
  if (err && err.errorCode) {
    return { errorCode: err.errorCode, error: err.message || fallbackMsg };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      errorCode: 'offline',
      error: 'Sin conexión a internet. Revisá tu red y reintentá.'
    };
  }
  const msg = String(err?.message || '');
  if (/failed to fetch|networkerror|load failed|err_internet|err_name_not_resolved/i.test(msg)) {
    return {
      errorCode: 'offline',
      error: 'No se pudo conectar con YouTube. Revisá tu conexión y reintentá.'
    };
  }
  if (/HTTP\s+\d{3}/i.test(msg)) {
    return {
      errorCode: 'http',
      error: msg
    };
  }
  return {
    errorCode: 'unknown',
    error: msg || fallbackMsg
  };
}

async function fetchHtml(url) {
  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include',
    headers: BASE_HEADERS
  });
  if (!response.ok) {
    const err = new Error(`YouTube respondió HTTP ${response.status}. Intentá de nuevo en unos segundos.`);
    err.errorCode = 'http';
    throw err;
  }
  return response.text();
}

async function postInnerTube(endpoint, payload) {
  if (!cfgCache.apiKey) {
    const err = new Error('Falta INNERTUBE_API_KEY para consultar YouTube.');
    err.errorCode = 'parse';
    throw err;
  }
  const headers = {
    ...BASE_HEADERS,
    'Content-Type': 'application/json'
  };
  if (cfgCache.visitorData) {
    headers['X-Goog-Visitor-Id'] = cfgCache.visitorData;
  }
  const body = {
    context: {
      client: {
        clientName: 'WEB',
        clientVersion: cfgCache.clientVersion,
        hl: 'es',
        gl: 'US'
      }
    },
    ...payload
  };
  const res = await fetch(
    `https://www.youtube.com/youtubei/v1/${endpoint}?key=${encodeURIComponent(cfgCache.apiKey)}`,
    {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(body)
    }
  );
  if (!res.ok) {
    const err = new Error(`YouTube respondió HTTP ${res.status} en InnerTube.`);
    err.errorCode = 'http';
    throw err;
  }
  return res.json();
}

async function searchViaInnerTube(query) {
  const json = await postInnerTube('search', { query });
  return parseSearchResults(json, 20);
}

export async function searchYouTube(query, { forceRefresh = false } = {}) {
  const q = String(query || '').trim();
  if (!q) return { results: [] };

  const cacheKey = q.toLowerCase();
  if (!forceRefresh) {
    const cached = getFresh(searchCache, cacheKey, CACHE_TTL.search);
    if (cached) return { ...cached, cached: true };
  }

  try {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
    const html = await fetchHtml(url);
    updateCfg(extractYtCfg(html));
    const initialData = extractYtInitialData(html);

    if (initialData) {
      const results = parseSearchResults(initialData, 20);
      if (results.length > 0) {
        const value = { results, source: 'html' };
        setBounded(searchCache, cacheKey, value, MAX_SEARCH_CACHE);
        return value;
      }
    }

    // Fallback a InnerTube si ytInitialData falló o no devolvió resultados parseables.
    if (cfgCache.apiKey) {
      try {
        const fallbackResults = await searchViaInnerTube(q);
        const value = { results: fallbackResults, source: 'innertube' };
        if (fallbackResults.length > 0) {
          setBounded(searchCache, cacheKey, value, MAX_SEARCH_CACHE);
        }
        return value;
      } catch (innerErr) {
        if (!initialData) {
          return { results: [], ...classifyError(innerErr, 'No se pudo leer la respuesta de búsqueda de YouTube.') };
        }
      }
    }

    if (!initialData) {
      return {
        results: [],
        errorCode: 'parse',
        error: 'Cambió el formato de búsqueda de YouTube o no se pudo leer la respuesta.'
      };
    }

    return { results: [], source: 'html' };
  } catch (err) {
    return { results: [], ...classifyError(err, 'Error de red al buscar en YouTube.') };
  }
}

export async function getUserPlaylists({ forceRefresh = false } = {}) {
  if (!forceRefresh && playlistsCacheEntry && Date.now() - playlistsCacheEntry.ts <= CACHE_TTL.playlists) {
    return { ...playlistsCacheEntry.value, cached: true };
  }

  try {
    const html = await fetchHtml('https://www.youtube.com/feed/playlists');
    updateCfg(extractYtCfg(html));
    const initialData = extractYtInitialData(html);
    if (!initialData) {
      return {
        playlists: [],
        isLoggedIn: false,
        errorCode: 'parse',
        error: 'No se pudo leer el formato de tus playlists de YouTube.'
      };
    }
    const isLoggedIn = detectLoggedIn(initialData, html);
    const playlists = parseUserPlaylists(initialData);
    const value = { playlists, isLoggedIn };
    if (isLoggedIn || playlists.length > 0) {
      playlistsCacheEntry = { ts: Date.now(), value };
    }
    return value;
  } catch (err) {
    return {
      playlists: [],
      isLoggedIn: false,
      ...classifyError(err, 'Error de red al obtener playlists.')
    };
  }
}

export async function getPlaylistItems(playlistId, continuation = null, { forceRefresh = false } = {}) {
  const id = String(playlistId || '').trim();
  if (!id && !continuation) {
    return { items: [], continuation: null, errorCode: 'unknown', error: 'ID de playlist inválido.' };
  }

  if (!continuation && !forceRefresh) {
    const cached = getFresh(playlistItemsCache, id, CACHE_TTL.playlistItems);
    if (cached) return { ...cached, cached: true };
  }

  try {
    if (continuation) {
      // If we don't have an apiKey cached (e.g. SW restarted), fetch the playlist HTML header first.
      if (!cfgCache.apiKey && id) {
        const html = await fetchHtml(`https://www.youtube.com/playlist?list=${encodeURIComponent(id)}`);
        updateCfg(extractYtCfg(html));
      }
      if (!cfgCache.apiKey) {
        return {
          items: [],
          continuation: null,
          errorCode: 'parse',
          error: 'Falta INNERTUBE_API_KEY para paginar la playlist.'
        };
      }

      const json = await postInnerTube('browse', { continuation });
      const parsed = parsePlaylistItemsResponse(json);
      return {
        items: parsed.items,
        continuation: parsed.continuation || null,
        playlistTitle: parsed.playlistTitle || ''
      };
    }

    const html = await fetchHtml(`https://www.youtube.com/playlist?list=${encodeURIComponent(id)}`);
    updateCfg(extractYtCfg(html));
    const initialData = extractYtInitialData(html);
    if (!initialData) {
      return {
        items: [],
        continuation: null,
        errorCode: 'parse',
        error: 'No se pudo leer la playlist. Verificá que exista, tengas acceso o si cambió el formato.'
      };
    }
    const parsed = parsePlaylistItemsResponse(initialData);
    const value = {
      items: parsed.items,
      continuation: parsed.continuation || null,
      playlistTitle: parsed.playlistTitle || ''
    };
    if (value.items.length > 0) {
      setBounded(playlistItemsCache, id, value, MAX_PLAYLIST_ITEMS_CACHE);
    }
    return value;
  } catch (err) {
    return {
      items: [],
      continuation: null,
      ...classifyError(err, 'Error al cargar los temas de la playlist.')
    };
  }
}
