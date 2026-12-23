// Official YouTube Data API v3 client (Store build — Etapa 10, Variante A).
// Sin scraping de HTML, sin cookies de sesión y sin credenciales internas (InnerTube).

import '../shared/browser_polyfill.js';
import '../shared/constants.js';
import '../shared/storage.js';

const { ext, constants, storage, utils } = globalThis.VYP;
const { STORAGE_KEYS } = constants;
const { sanitizeImageUrl } = utils;

const API_BASE = 'https://www.googleapis.com/youtube/v3';
const OAUTH_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';

// Caché corto en memoria para ahorrar cuota diaria de la API.
const CACHE_TTL = {
  search: 90 * 1000,
  playlists: 60 * 1000,
  playlistItems: 90 * 1000
};
const MAX_SEARCH_CACHE = 30;
const MAX_PLAYLIST_ITEMS_CACHE = 20;

const searchCache = new Map();
const playlistItemsCache = new Map();
let playlistsCacheEntry = null;

// Token OAuth en memoria (no se persiste en storage.local).
let oauthToken = null;
let oauthExpiresAt = 0;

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

// Metadata básica vía oEmbed público oficial de YouTube (sin API key, sin cookies, sin scraping).
export async function getVideoOEmbed(videoId) {
  const id = String(videoId || '').trim();
  const fallback = {
    videoId: id,
    title: `Video ${id}`,
    author: 'YouTube',
    thumbnailUrl: id ? `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg` : ''
  };
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return fallback;
  try {
    const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
    const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`, {
      method: 'GET'
    });
    if (!res.ok) return fallback;
    const json = await res.json();
    return {
      videoId: id,
      title: String(json?.title || fallback.title),
      author: String(json?.author_name || fallback.author),
      thumbnailUrl: sanitizeImageUrl(json?.thumbnail_url || '') || fallback.thumbnailUrl
    };
  } catch {
    return fallback;
  }
}

function hasValidToken() {
  return Boolean(oauthToken && Date.now() < oauthExpiresAt - 30000);
}

export function getAuthStatus() {
  return { isLoggedIn: hasValidToken() };
}

export async function signOutOAuth() {
  oauthToken = null;
  oauthExpiresAt = 0;
  playlistsCacheEntry = null;
  return { ok: true, isLoggedIn: false };
}

export async function signInOAuth() {
  const cfg = await storage.getSection(STORAGE_KEYS.apiConfig);
  const clientId = String(cfg?.oauthClientId || '').trim();
  if (!clientId) {
    return {
      ok: false,
      isLoggedIn: false,
      errorCode: 'missing-oauth',
      error: 'Configurá tu OAuth Client ID en el popup para conectar tu cuenta.'
    };
  }
  const redirectUri = ext.identity.getRedirectURL('oauth2');
  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('response_type', 'token');
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('scope', OAUTH_SCOPE);
  authUrl.searchParams.set('prompt', 'consent');

  try {
    const responseUrl = await ext.identity.launchWebAuthFlow({
      url: authUrl.toString(),
      interactive: true
    });
    if (!responseUrl) {
      throw new Error('Autenticación cancelada.');
    }
    const hash = responseUrl.includes('#') ? responseUrl.split('#')[1] : '';
    const params = new URLSearchParams(hash);
    const token = params.get('access_token');
    const expiresIn = Number(params.get('expires_in')) || 3600;
    if (!token) {
      throw new Error('Google no devolvió un token de acceso válido.');
    }
    oauthToken = token;
    oauthExpiresAt = Date.now() + expiresIn * 1000;
    playlistsCacheEntry = null;
    return { ok: true, isLoggedIn: true };
  } catch (err) {
    return {
      ok: false,
      isLoggedIn: false,
      errorCode: 'oauth-failed',
      error: err?.message || 'No se pudo iniciar sesión con Google.'
    };
  }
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
      error: 'No se pudo conectar con YouTube Data API. Revisá tu conexión.'
    };
  }
  return {
    errorCode: 'unknown',
    error: msg || fallbackMsg
  };
}

function pickApiThumbnail(thumbnails, fallbackVideoId = '') {
  const t = thumbnails || {};
  const candidate = t.maxres?.url || t.standard?.url || t.high?.url || t.medium?.url || t.default?.url || '';
  const safe = sanitizeImageUrl(candidate);
  if (safe) return safe;
  if (fallbackVideoId) {
    return `https://i.ytimg.com/vi/${encodeURIComponent(fallbackVideoId)}/hqdefault.jpg`;
  }
  return '';
}

function formatIsoDuration(iso) {
  if (!iso || typeof iso !== 'string') return '';
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return '';
  const hrs = Number(m[1] || 0);
  const mins = Number(m[2] || 0);
  const secs = Number(m[3] || 0);
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

async function callDataApi(endpoint, params = {}, { requireAuth = false } = {}) {
  const cfg = await storage.getSection(STORAGE_KEYS.apiConfig);
  const apiKey = String(cfg?.apiKey || '').trim();
  const useAuth = hasValidToken();

  if (requireAuth && !useAuth) {
    const err = new Error('Conectá tu cuenta de Google en el popup para ver tus playlists privadas.');
    err.errorCode = 'not-logged-in';
    throw err;
  }
  if (!useAuth && !apiKey) {
    const err = new Error('Configurá una YouTube Data API v3 key en el popup, o pegá directamente una URL/ID de YouTube.');
    err.errorCode = 'missing-api-key';
    throw err;
  }

  const url = new URL(`${API_BASE}/${endpoint}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  const headers = {};
  if (useAuth) {
    headers.Authorization = `Bearer ${oauthToken}`;
  } else {
    url.searchParams.set('key', apiKey);
  }

  const res = await fetch(url.toString(), { method: 'GET', headers });
  if (!res.ok) {
    let apiMsg = '';
    try {
      const json = await res.json();
      apiMsg = json?.error?.message || '';
    } catch {
      // Ignore parse errors.
    }
    if (res.status === 401) {
      oauthToken = null;
      oauthExpiresAt = 0;
      const err = new Error('La sesión OAuth venció. Volvé a conectar tu cuenta en el popup.');
      err.errorCode = 'not-logged-in';
      throw err;
    }
    const err = new Error(apiMsg ? `YouTube API (${res.status}): ${apiMsg}` : `YouTube API respondió HTTP ${res.status}.`);
    err.errorCode = 'http';
    throw err;
  }
  return res.json();
}

// Consulta contentDetails + status para obtener duración y verificar "Made for Kids" / embeddable (Etapa 10b).
async function fetchVideoMetadata(videoIds) {
  const unique = Array.from(new Set(videoIds.filter(Boolean))).slice(0, 50);
  if (unique.length === 0) return new Map();
  try {
    const data = await callDataApi('videos', {
      part: 'contentDetails,status',
      id: unique.join(',')
    });
    const map = new Map();
    for (const item of data.items || []) {
      map.set(item.id, {
        durationText: formatIsoDuration(item.contentDetails?.duration || ''),
        embeddable: item.status?.embeddable !== false,
        madeForKids: Boolean(item.status?.madeForKids)
      });
    }
    return map;
  } catch {
    return new Map();
  }
}

export async function searchYouTube(query, { forceRefresh = false, pageToken = null } = {}) {
  const q = String(query || '').trim();
  if (!q) return { results: [], nextPageToken: null };

  const cacheKey = `${q.toLowerCase()}::${pageToken || ''}`;
  if (!forceRefresh) {
    const cached = getFresh(searchCache, cacheKey, CACHE_TTL.search);
    if (cached) return { ...cached, cached: true };
  }

  try {
    const data = await callDataApi('search', {
      part: 'snippet',
      type: 'video',
      videoEmbeddable: 'true',
      maxResults: 50,
      pageToken: pageToken || undefined,
      q
    });
    const rawItems = Array.isArray(data.items) ? data.items : [];
    const videoIds = rawItems.map((it) => it.id?.videoId).filter(Boolean);
    const metaMap = await fetchVideoMetadata(videoIds);

    const results = [];
    for (const it of rawItems) {
      const videoId = it.id?.videoId;
      if (!videoId) continue;
      const meta = metaMap.get(videoId);
      if (meta && (!meta.embeddable || meta.madeForKids)) continue;
      const sn = it.snippet || {};
      results.push({
        videoId,
        title: sn.title || 'Sin título',
        author: sn.channelTitle || '',
        durationText: meta?.durationText || '',
        thumbnailUrl: pickApiThumbnail(sn.thumbnails, videoId)
      });
    }

    const value = {
      results,
      nextPageToken: data.nextPageToken || null,
      source: 'data-api-v3'
    };
    if (results.length > 0) setBounded(searchCache, cacheKey, value, MAX_SEARCH_CACHE);
    return value;
  } catch (err) {
    return { results: [], nextPageToken: null, ...classifyError(err, 'Error al buscar en YouTube Data API v3.') };
  }
}

export async function getUserPlaylists({ forceRefresh = false } = {}) {
  if (!hasValidToken()) {
    return {
      playlists: [],
      isLoggedIn: false,
      errorCode: 'not-logged-in',
      error: 'Conectá tu cuenta de Google en el popup para listar tus playlists privadas, o pegá una URL/ID pública.'
    };
  }
  if (!forceRefresh && playlistsCacheEntry && Date.now() - playlistsCacheEntry.ts <= CACHE_TTL.playlists) {
    return { ...playlistsCacheEntry.value, cached: true };
  }

  try {
    const data = await callDataApi('playlists', {
      part: 'snippet,contentDetails,status',
      mine: 'true',
      maxResults: 50
    }, { requireAuth: true });
    const playlists = (data.items || []).map((pl) => ({
      playlistId: pl.id,
      title: pl.snippet?.title || 'Playlist sin título',
      author: pl.snippet?.channelTitle || '',
      countText: typeof pl.contentDetails?.itemCount === 'number' ? `${pl.contentDetails.itemCount} videos` : '',
      thumbnailUrl: pickApiThumbnail(pl.snippet?.thumbnails),
      privacy: pl.status?.privacyStatus || ''
    }));
    const value = { playlists, isLoggedIn: true };
    playlistsCacheEntry = { ts: Date.now(), value };
    return value;
  } catch (err) {
    return {
      playlists: [],
      isLoggedIn: hasValidToken(),
      ...classifyError(err, 'No se pudieron obtener tus playlists.')
    };
  }
}

export async function getPlaylistItems(playlistId, pageToken = null, { forceRefresh = false } = {}) {
  const id = String(playlistId || '').trim();
  if (!id) {
    return { items: [], continuation: null, errorCode: 'unknown', error: 'ID de playlist inválido.' };
  }
  if (!pageToken && !forceRefresh) {
    const cached = getFresh(playlistItemsCache, id, CACHE_TTL.playlistItems);
    if (cached) return { ...cached, cached: true };
  }

  try {
    const data = await callDataApi('playlistItems', {
      part: 'snippet,contentDetails,status',
      playlistId: id,
      maxResults: 50,
      pageToken: pageToken || undefined
    });
    const rawItems = Array.isArray(data.items) ? data.items : [];
    const videoIds = rawItems.map((it) => it.contentDetails?.videoId || it.snippet?.resourceId?.videoId).filter(Boolean);
    const metaMap = await fetchVideoMetadata(videoIds);

    const items = [];
    for (const it of rawItems) {
      const videoId = it.contentDetails?.videoId || it.snippet?.resourceId?.videoId;
      if (!videoId) continue;
      const sn = it.snippet || {};
      const meta = metaMap.get(videoId);
      const privacy = it.status?.privacyStatus || '';
      const isPlayable = privacy !== 'private' && (!meta || (meta.embeddable && !meta.madeForKids));
      items.push({
        videoId,
        title: sn.title || 'Video sin título',
        author: sn.videoOwnerChannelTitle || sn.channelTitle || '',
        durationText: meta?.durationText || '',
        thumbnailUrl: pickApiThumbnail(sn.thumbnails, videoId),
        isPlayable
      });
    }

    const value = {
      items,
      continuation: data.nextPageToken || null,
      playlistTitle: ''
    };
    if (!pageToken && items.length > 0) {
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
