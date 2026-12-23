// Isolated YouTube HTML / ytInitialData / InnerTube parsers.
// Keeping all YouTube schema traversal here makes future maintenance straightforward.

import '../shared/constants.js';

const { sanitizeImageUrl } = globalThis.VYP.utils;

/**
 * Extracts a balanced JSON object literal starting right after a marker regex match.
 */
function extractJsonObjectAfter(html, markerRegex) {
  const match = markerRegex.exec(html);
  if (!match) return null;
  let start = match.index + match[0].length;
  while (start < html.length && html[start] !== '{') {
    start += 1;
  }
  if (start >= html.length) return null;

  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < html.length; i += 1) {
    const ch = html[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        const rawJson = html.slice(start, i + 1);
        try {
          return JSON.parse(rawJson);
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export function extractYtInitialData(html) {
  if (!html || typeof html !== 'string') return null;
  const markers = [
    /var\s+ytInitialData\s*=\s*/,
    /window\[\s*["']ytInitialData["']\s*\]\s*=\s*/,
    /ytInitialData\s*=\s*/
  ];
  for (const regex of markers) {
    const parsed = extractJsonObjectAfter(html, regex);
    if (parsed && typeof parsed === 'object') return parsed;
  }
  return null;
}

export function extractYtCfg(html) {
  const cfg = {
    apiKey: null,
    clientVersion: '2.20250101.00.00',
    visitorData: null
  };
  if (!html || typeof html !== 'string') return cfg;

  const keyMatch = html.match(/"INNERTUBE_API_KEY"\s*:\s*"([^"]+)"/);
  if (keyMatch) cfg.apiKey = keyMatch[1];

  const verMatch =
    html.match(/"INNERTUBE_CLIENT_VERSION"\s*:\s*"([^"]+)"/) ||
    html.match(/"clientVersion"\s*:\s*"([^"]+)"/);
  if (verMatch) cfg.clientVersion = verMatch[1];

  const visMatch = html.match(/"VISITOR_DATA"\s*:\s*"([^"]+)"/);
  if (visMatch) cfg.visitorData = visMatch[1];

  return cfg;
}

function getText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (typeof node.simpleText === 'string') return node.simpleText;
  if (typeof node.content === 'string') return node.content;
  if (Array.isArray(node.runs)) {
    return node.runs.map((r) => r?.text || '').join('');
  }
  return '';
}

function pickThumbnail(thumbnails, fallbackVideoId = '') {
  if (Array.isArray(thumbnails) && thumbnails.length > 0) {
    const sorted = [...thumbnails].sort((a, b) => (b.width || 0) - (a.width || 0));
    const url = sanitizeImageUrl(sorted[0]?.url || '');
    if (url) return url;
  }
  if (fallbackVideoId) {
    return `https://i.ytimg.com/vi/${encodeURIComponent(fallbackVideoId)}/hqdefault.jpg`;
  }
  return '';
}

function walkObjects(root, visitor, maxNodes = 25000) {
  const stack = [root];
  let count = 0;
  while (stack.length > 0 && count < maxNodes) {
    const node = stack.pop();
    count += 1;
    if (!node || typeof node !== 'object') continue;
    visitor(node);
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i -= 1) {
        if (node[i] && typeof node[i] === 'object') stack.push(node[i]);
      }
    } else {
      const keys = Object.keys(node);
      for (let i = keys.length - 1; i >= 0; i -= 1) {
        const val = node[keys[i]];
        if (val && typeof val === 'object') stack.push(val);
      }
    }
  }
}

export function detectLoggedIn(initialData, html = '') {
  if (html && /"LOGGED_IN"\s*:\s*true/i.test(html)) return true;
  if (html && /"LOGGED_IN"\s*:\s*false/i.test(html)) return false;

  const topbar = initialData?.topbar?.desktopTopbarRenderer?.topbarButtons;
  if (Array.isArray(topbar)) {
    for (const btn of topbar) {
      if (btn?.topbarMenuButtonRenderer?.avatar) return true;
    }
  }
  return false;
}

export function parseUserPlaylists(initialData) {
  const byId = new Map();
  if (!initialData || typeof initialData !== 'object') return [];

  const addPlaylist = (item) => {
    if (!item || !item.playlistId) return;
    if (byId.has(item.playlistId)) return;
    byId.set(item.playlistId, {
      playlistId: item.playlistId,
      title: item.title || 'Playlist sin título',
      author: item.author || '',
      countText: item.countText || '',
      thumbnailUrl: sanitizeImageUrl(item.thumbnailUrl || ''),
      privacy: item.privacy || ''
    });
  };

  walkObjects(initialData, (node) => {
    // Classic playlistRenderer / gridPlaylistRenderer
    const pr = node.playlistRenderer || node.gridPlaylistRenderer;
    if (pr && pr.playlistId) {
      const thumbs = pr.thumbnails?.[0]?.thumbnails || pr.thumbnail?.thumbnails || [];
      addPlaylist({
        playlistId: pr.playlistId,
        title: getText(pr.title),
        author: getText(pr.shortBylineText) || getText(pr.longBylineText),
        countText: getText(pr.videoCountShortText) || getText(pr.videoCountText) || (pr.videoCount ? `${pr.videoCount} videos` : ''),
        thumbnailUrl: pickThumbnail(thumbs)
      });
    }

    // Modern lockupViewModel format
    const lvm = node.lockupViewModel;
    if (lvm && (lvm.contentType === 'LOCKUP_CONTENT_TYPE_PLAYLIST' || lvm.contentId)) {
      const playlistId =
        lvm.contentId ||
        lvm.rendererContext?.commandContext?.onTap?.innertubeCommand?.watchEndpoint?.playlistId ||
        lvm.rendererContext?.commandContext?.onTap?.innertubeCommand?.browseEndpoint?.browseId?.replace(/^VL/, '');
      if (!playlistId || playlistId.length < 2) return;

      const meta = lvm.metadata?.lockupMetadataViewModel;
      const title = getText(meta?.title);
      const rows = meta?.metadata?.contentMetadataViewModel?.metadataRows || [];
      let author = '';
      let privacy = '';
      let countText = '';
      for (const row of rows) {
        const parts = row?.metadataParts || [];
        for (const part of parts) {
          const text = getText(part?.text);
          if (!text) continue;
          if (/private|privad|unlisted|no listad|ocult|public|públic/i.test(text)) {
            privacy = text;
          } else if (/video|tema|cancion/i.test(text)) {
            countText = text;
          } else if (!author && !/ver playlist|view full/i.test(text)) {
            author = text;
          }
        }
      }

      const thumbSources =
        lvm.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image?.sources ||
        lvm.contentImage?.thumbnailViewModel?.image?.sources ||
        [];

      const overlays =
        lvm.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.overlays ||
        [];
      if (!countText) {
        for (const ov of overlays) {
          const badgeText = ov?.thumbnailOverlayBadgeViewModel?.thumbnailBadges?.[0]?.thumbnailBadgeViewModel?.text;
          if (badgeText) {
            countText = badgeText;
            break;
          }
        }
      }

      addPlaylist({
        playlistId,
        title,
        author,
        countText,
        privacy,
        thumbnailUrl: pickThumbnail(thumbSources)
      });
    }
  });

  return Array.from(byId.values());
}

export function parsePlaylistItemsResponse(data) {
  const items = [];
  const seen = new Set();
  let continuation = null;
  let playlistTitle = '';

  if (!data || typeof data !== 'object') {
    return { items, continuation, playlistTitle };
  }

  if (data.metadata?.playlistMetadataRenderer?.title) {
    playlistTitle = data.metadata.playlistMetadataRenderer.title;
  }

  const pushVideoRenderer = (vr) => {
    if (!vr || !vr.videoId || seen.has(vr.videoId)) return;
    seen.add(vr.videoId);
    const title = getText(vr.title) || 'Video sin título';
    const author = getText(vr.shortBylineText) || getText(vr.longBylineText) || '';
    const durationText = getText(vr.lengthText) || '';
    const thumbs = vr.thumbnail?.thumbnails || [];
    items.push({
      videoId: vr.videoId,
      title,
      author,
      durationText,
      thumbnailUrl: pickThumbnail(thumbs, vr.videoId),
      isPlayable: vr.isPlayable !== false
    });
  };

  // Initial page path: playlistVideoListRenderer
  const foundLists = [];
  walkObjects(data, (node) => {
    if (node.playlistVideoListRenderer && Array.isArray(node.playlistVideoListRenderer.contents)) {
      foundLists.push(node.playlistVideoListRenderer.contents);
    }
  });

  // InnerTube continuation path: onResponseReceivedActions
  const actionLists = data.onResponseReceivedActions || data.onResponseReceivedEndpoints || [];
  for (const action of actionLists) {
    const appended =
      action?.appendContinuationItemsAction?.continuationItems ||
      action?.reloadContinuationItemsCommand?.continuationItems;
    if (Array.isArray(appended)) foundLists.push(appended);
  }

  for (const list of foundLists) {
    for (const entry of list) {
      if (entry?.playlistVideoRenderer) {
        pushVideoRenderer(entry.playlistVideoRenderer);
      } else if (entry?.continuationItemRenderer) {
        const token =
          entry.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token ||
          entry.continuationItemRenderer?.continuationEndpoint?.commandExecutorCommand?.commands?.find(
            (c) => c?.continuationCommand?.token
          )?.continuationCommand?.token;
        if (token) continuation = token;
      }
    }
  }

  // Fallback walk if no structured list matched
  if (items.length === 0) {
    walkObjects(data, (node) => {
      if (node.playlistVideoRenderer) {
        pushVideoRenderer(node.playlistVideoRenderer);
      }
    });
  }

  return { items, continuation, playlistTitle };
}

export function parseSearchResults(initialData, limit = 20) {
  const results = [];
  const seen = new Set();
  if (!initialData || typeof initialData !== 'object') return results;

  walkObjects(initialData, (node) => {
    if (results.length >= limit) return;
    const vr = node.videoRenderer;
    if (!vr || !vr.videoId || seen.has(vr.videoId)) return;
    seen.add(vr.videoId);

    const title = getText(vr.title) || 'Sin título';
    const author = getText(vr.ownerText) || getText(vr.shortBylineText) || getText(vr.longBylineText) || '';
    const durationText = getText(vr.lengthText) || '';
    const thumbs = vr.thumbnail?.thumbnails || [];

    results.push({
      videoId: vr.videoId,
      title,
      author,
      durationText,
      thumbnailUrl: pickThumbnail(thumbs, vr.videoId)
    });
  });

  return results;
}
