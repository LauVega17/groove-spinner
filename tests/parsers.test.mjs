// Tests unitarios sin librerías externas para yt_parsers.js.
// Ejecutar con: node tests/parsers.test.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  extractYtInitialData,
  extractYtCfg,
  detectLoggedIn,
  parseUserPlaylists,
  parsePlaylistItemsResponse,
  parseSearchResults
} from '../src/background/yt_parsers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

const searchHtml = fixture('search_sample.html');
const playlistsJson = JSON.parse(fixture('playlists_sample.json'));
const playlistItemsJson = JSON.parse(fixture('playlist_items_sample.json'));
const playlistContJson = JSON.parse(fixture('playlist_continuation_sample.json'));

test('extractYtInitialData lee var ytInitialData', () => {
  const data = extractYtInitialData(searchHtml);
  assert.ok(data && typeof data === 'object');
  assert.ok(data.contents?.twoColumnSearchResultsRenderer);
});

test('extractYtInitialData soporta window["ytInitialData"] y maneja HTML inválido', () => {
  const html = '<script>window["ytInitialData"] = {"ok":true,"nested":{"a":1}};</script>';
  assert.deepEqual(extractYtInitialData(html), { ok: true, nested: { a: 1 } });
  assert.equal(extractYtInitialData('<html>sin datos</html>'), null);
  assert.equal(extractYtInitialData(null), null);
});

test('extractYtCfg extrae apiKey, clientVersion y visitorData', () => {
  const cfg = extractYtCfg(searchHtml);
  assert.equal(cfg.apiKey, 'AIzaSyTEST_KEY_123456');
  assert.equal(cfg.clientVersion, '2.20261201.00.00');
  assert.equal(cfg.visitorData, 'CgtTEST_VISITOR');
});

test('detectLoggedIn detecta LOGGED_IN y avatar en topbar', () => {
  assert.equal(detectLoggedIn({}, searchHtml), true);
  assert.equal(detectLoggedIn({}, '"LOGGED_IN": false'), false);
  assert.equal(detectLoggedIn(playlistsJson, ''), true);
  assert.equal(detectLoggedIn({}, ''), false);
});

test('parseSearchResults deduplica, elige mejor thumbnail y sanitiza hosts', () => {
  const data = extractYtInitialData(searchHtml);
  const results = parseSearchResults(data, 10);
  assert.equal(results.length, 2);

  assert.equal(results[0].videoId, 'abcDEF12345');
  assert.equal(results[0].title, 'Tema de Prueba 1');
  assert.equal(results[0].author, 'Artista Uno');
  assert.equal(results[0].durationText, '3:45');
  assert.equal(results[0].thumbnailUrl, 'https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg');

  // El host inválido evilytimg.com debe descartarse y caer al fallback oficial.
  assert.equal(results[1].videoId, 'xyz98765432');
  assert.equal(results[1].thumbnailUrl, 'https://i.ytimg.com/vi/xyz98765432/hqdefault.jpg');
});

test('parseUserPlaylists soporta formato clásico y lockupViewModel sin duplicados', () => {
  const lists = parseUserPlaylists(playlistsJson);
  assert.equal(lists.length, 2);

  assert.equal(lists[0].playlistId, 'PLclassic12345');
  assert.equal(lists[0].title, 'Clásicos Nocturnos');
  assert.equal(lists[0].author, 'Lau');
  assert.equal(lists[0].countText, '12');

  assert.equal(lists[1].playlistId, 'PLmodern67890');
  assert.equal(lists[1].title, 'Wired OST');
  assert.equal(lists[1].privacy, 'Privada');
  assert.equal(lists[1].countText, '24 videos');
  assert.equal(lists[1].author, 'Canal X');
  assert.equal(lists[1].thumbnailUrl, 'https://lh3.googleusercontent.com/test=w480');
});

test('parsePlaylistItemsResponse extrae título, items, isPlayable y continuation', () => {
  const parsed = parsePlaylistItemsResponse(playlistItemsJson);
  assert.equal(parsed.playlistTitle, 'Mix de Prueba');
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].videoId, 'vid00000001');
  assert.equal(parsed.items[0].isPlayable, true);
  assert.equal(parsed.items[1].videoId, 'vid00000002');
  assert.equal(parsed.items[1].isPlayable, false);
  assert.equal(parsed.continuation, 'TOKEN_PAGE_2');
});

test('parsePlaylistItemsResponse soporta continuación InnerTube (commandExecutorCommand)', () => {
  const parsed = parsePlaylistItemsResponse(playlistContJson);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].videoId, 'vid00000003');
  assert.equal(parsed.items[0].author, 'Banda C');
  assert.equal(parsed.continuation, 'TOKEN_PAGE_3');
});

console.log(`\nOK: ${passed} tests de parsers superados.`);
