import process from 'node:process';

const YOUTUBE_TEST_URL = process.env.MEDIA_TEST_YOUTUBE_URL || 'https://www.youtube.com/watch?v=jNQXAC9IVRw';
const TIKTOK_TEST_URL = process.env.MEDIA_TEST_TIKTOK_URL || 'https://www.tiktok.com/@scout2015/video/6718335390845095173';
const SPOTIFY_TEST_URL = process.env.MEDIA_TEST_SPOTIFY_URL || 'https://open.spotify.com/track/2Foc5Q5nNiosCNqttzHof';
const INSTAGRAM_TEST_URL = process.env.MEDIA_TEST_INSTAGRAM_URL || 'https://www.instagram.com/reel/DUNYuFajOrR/';
const FACEBOOK_TEST_URL = process.env.MEDIA_TEST_FACEBOOK_URL || '';
const TWITTER_TEST_URL = process.env.MEDIA_TEST_TWITTER_URL || 'https://x.com/i/status/2018122906304118948';
const TWITTER_TEST_URL_SECOND = 'https://x.com/i/status/2002054360428167305';
const LOLHUMAN_API_KEY = process.env.MEDIA_LOLHUMAN_API_KEY || '';
const DISCARD_API_KEY = process.env.MEDIA_DISCARD_API_KEY || '';
const TIMEOUT_MS = 65000;
const results = [];

function record(name, status, detail, ms) {
  results.push({ name, status, detail, ms });
  console.log(`[${status}] ${name} — ${detail} (${ms}ms)`);
}

async function requestJson(name, url, options = {}) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeout || TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { 'user-agent': 'ForgeGuard-provider-smoke/1.0' } });
    const text = await response.text();
    let data;
    try { data = JSON.parse(text); } catch { throw new Error(`non-JSON response (HTTP ${response.status})`); }
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${text.slice(0, 180)}`);
    return { data, ms: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

function httpsUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch { return null; }
}

async function checkDownloadUrl(name, value) {
  const safe = httpsUrl(value);
  if (!safe) throw new Error('provider did not return a valid HTTPS media URL');
  const started = Date.now();
  const headers = { 'user-agent': 'ForgeGuard-provider-smoke/1.0' };

  // HEAD is useful when supported, but a successful HEAD alone is not sufficient:
  // some providers return an HTML landing page instead of media.
  try {
    const headController = new AbortController();
    const headTimer = setTimeout(() => headController.abort(), 8000);
    let head;
    try {
      head = await fetch(safe, { method: 'HEAD', redirect: 'follow', signal: headController.signal, headers });
    } finally {
      clearTimeout(headTimer);
    }
    const type = (head.headers.get('content-type') || '').toLowerCase();
    const length = head.headers.get('content-length') || 'unknown';
    if (head.ok && (type.startsWith('audio/') || type.startsWith('video/') || type.startsWith('image/') || type.startsWith('application/octet-stream'))) {
      // Record HEAD metadata, but still require a real ranged GET below.
      console.log(`[INFO] ${name} HEAD candidate: ${type}; bytes=${length}`);
    }
  } catch {
    // Continue with a bounded GET because many CDNs reject HEAD.
  }

  // Verify the actual media response without downloading the full file.
  const getController = new AbortController();
  const getTimer = setTimeout(() => getController.abort(), 12000);
  try {
    const response = await fetch(safe, {
      method: 'GET',
      redirect: 'follow',
      signal: getController.signal,
      headers: { ...headers, range: 'bytes=0-0' }
    });
    const type = (response.headers.get('content-type') || '').toLowerCase();
    const length = response.headers.get('content-length') || 'unknown';
    const mediaType = type.startsWith('audio/') || type.startsWith('video/') || type.startsWith('image/') || type.startsWith('application/octet-stream');
    if (!response.ok || !mediaType) {
      await response.body?.cancel().catch(() => {});
      throw new Error(`media GET not verified: HTTP ${response.status}, content-type=${type || 'missing'}`);
    }
    await response.body?.cancel().catch(() => {});
    return `verified by ranged GET: ${type}; bytes=${length}; ${Date.now() - started}ms`;
  } finally {
    clearTimeout(getTimer);
  }
}


async function checkFullMediaDownload(name, value) {
  const safe = httpsUrl(value);
  if (!safe) throw new Error('provider did not return a valid HTTPS media URL');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(safe, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'user-agent': 'ForgeGuard-provider-smoke/1.0' }
    });
    const type = (response.headers.get('content-type') || '').toLowerCase();
    const declared = Number(response.headers.get('content-length') || 0);
    const maxBytes = 18 * 1024 * 1024;
    if (!response.ok || !(type.startsWith('video/') || type.startsWith('audio/') || type.startsWith('image/') || type.startsWith('application/octet-stream'))) {
      await response.body?.cancel().catch(() => {});
      throw new Error(`full download rejected: HTTP ${response.status}, content-type=${type || 'missing'}`);
    }
    if (declared > maxBytes) {
      await response.body?.cancel().catch(() => {});
      throw new Error(`media exceeds 18 MiB ceiling: ${declared} bytes`);
    }
    const reader = response.body?.getReader();
    if (!reader) throw new Error('media response has no readable body');
    let total = 0;
    const prefix = [];
    while (true) {
      const { done, value: chunk } = await reader.read();
      if (done) break;
      total += chunk.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error('media exceeded 18 MiB ceiling during transfer');
      }
      if (prefix.length < 16) prefix.push(...chunk.slice(0, 16 - prefix.length));
    }
    if (!total) throw new Error('media body was empty');
    const signature = String.fromCharCode(...prefix.slice(4, 8));
    if (type.includes('mp4') && signature !== 'ftyp') throw new Error('MP4 signature missing from downloaded bytes');
    if (type.includes('jpeg') && (prefix[0] !== 0xff || prefix[1] !== 0xd8)) throw new Error('JPEG signature missing from downloaded bytes');
    return `full body verified: ${type}; bytes=${total}; within 18 MiB ceiling`;
  } finally {
    clearTimeout(timer);
  }
}

async function testQasim(format) {
  const name = `QasimDev YouTube ${format.toUpperCase()}`;
  const url = new URL('https://api.qasimdev.dpdns.org/api/loaderto/download');
  url.searchParams.set('apiKey', process.env.QASIMDEV_API_KEY || 'qasim-dev');
  url.searchParams.set('format', format);
  url.searchParams.set('url', YOUTUBE_TEST_URL);
  const started = Date.now();
  try {
    const { data } = await requestJson(name, url);
    const media = data?.data?.downloadUrl || data?.data?.download || data?.result?.downloadUrl;
    if (!media) throw new Error(`missing download URL; response keys: ${Object.keys(data || {}).join(',')}`);
    const reachability = await checkDownloadUrl(name, media);
    record(name, 'PASS', reachability, Date.now() - started);
  } catch (error) {
    record(name, 'FAIL', error.message, Date.now() - started);
  }
}


function describeShape(value, depth = 0) {
  if (depth > 5) return 'max-depth';
  if (Array.isArray(value)) return { type: 'array', length: value.length, sample: value.length ? describeShape(value[0], depth + 1) : null };
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, describeShape(item, depth + 1)]));
  if (typeof value === 'string') return value.startsWith('https://') ? 'https-url' : 'string(' + value.length + ')';
  return typeof value;
}

function findMediaUrl(value, depth = 0) {
  if (depth > 6 || value == null) return null;
  if (typeof value === 'string') return httpsUrl(value);
  if (Array.isArray(value)) {
    for (const item of value) { const found = findMediaUrl(item, depth + 1); if (found) return found; }
    return null;
  }
  if (typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (/thumbnail|avatar|cover|poster|profile|image|photo|preview/i.test(key)) continue;
      if (/^(url|dl|download|downloadurl|link|video|videoUrl|audio|audioUrl|mp4|mp3|play|hd|sd|nowm)$/i.test(key)) {
        const found = findMediaUrl(item, depth + 1);
        if (found) return found;
      }
    }
    for (const item of Object.values(value)) { const found = findMediaUrl(item, depth + 1); if (found) return found; }
  }
  return null;
}

async function testSiput(endpoint, inputUrl, name) {
  if (!inputUrl) return;
  const url = new URL(`https://api.siputzx.my.id/api/d/${endpoint}`);
  url.searchParams.set('url', inputUrl);
  const started = Date.now();
  try {
    const { data } = await requestJson(name, url);
    const media = findMediaUrl(data);
    if (!media) throw new Error(`missing media URL; response keys: ${Object.keys(data || {}).join(',')}`);
    const reachability = await checkDownloadUrl(name, media);
    record(name, 'PASS', reachability, Date.now() - started);
  } catch (error) {
    record(name, 'FAIL', error.message, Date.now() - started);
  }
}

async function testQasimPlatform(endpoint, inputUrl, name) {
  const url = new URL(`https://api.qasimdev.dpdns.org${endpoint}`);
  url.searchParams.set('apiKey', process.env.QASIMDEV_API_KEY || 'qasim-dev');
  url.searchParams.set('url', inputUrl);
  const started = Date.now();
  try {
    const { data } = await requestJson(name, url);
    if (name.includes('QasimDev X/Twitter')) console.log('[INFO] ' + name + ' response shape: ' + JSON.stringify(describeShape(data)));
    const media = findMediaUrl(data);
    if (!media) throw new Error(`missing media URL; response keys: ${Object.keys(data || {}).join(',')}`);
    const reachability = await checkDownloadUrl(name, media);
    const full = name.includes('X/Twitter') ? await checkFullMediaDownload(name, media) : null;
    record(name, 'PASS', [reachability, full].filter(Boolean).join('; '), Date.now() - started);
  } catch (error) {
    record(name, 'FAIL', error.message, Date.now() - started);
  }
}


async function testSipPost(endpoint, inputUrl, name) {
  if (!inputUrl) return;
  const url = `https://api.siputzx.my.id/api/d/${endpoint}`;
  const started = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response, data;
    try {
      response = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'content-type': 'application/json', 'user-agent': 'ForgeGuard-provider-smoke/1.0' },
        body: JSON.stringify({ url: inputUrl })
      });
      const raw = await response.text();
      try { data = JSON.parse(raw); } catch { throw new Error(`non-JSON response (HTTP ${response.status})`); }
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${raw.slice(0,180)}`);
    } finally { clearTimeout(timer); }
    const media = findMediaUrl(data);
    if (!media) throw new Error(`missing media URL; response keys: ${Object.keys(data || {}).join(',')}`);
    const reachability = await checkDownloadUrl(name, media);
    record(name, 'PASS', reachability, Date.now() - started);
  } catch (error) {
    record(name, 'FAIL', error.message, Date.now() - started);
  }
}


async function testExistingGet(name, endpoint, params) {
  if (params.apikey === '__required__' && !LOLHUMAN_API_KEY) { record(name, 'SKIP', 'MEDIA_LOLHUMAN_API_KEY not configured', 0); return; }
  if (params.apikey === '__discard__' && !DISCARD_API_KEY) { record(name, 'SKIP', 'MEDIA_DISCARD_API_KEY not configured', 0); return; }
  if (params.apikey === '__required__') params.apikey = LOLHUMAN_API_KEY;
  if (params.apikey === '__discard__') params.apikey = DISCARD_API_KEY;
  const url = new URL(endpoint);
  for (const [key, value] of Object.entries(params)) if (value) url.searchParams.set(key, value);
  const started = Date.now();
  try {
    const { data } = await requestJson(name, url);
    const media = findMediaUrl(data);
    if (!media) throw new Error(`missing media URL; response keys: ${Object.keys(data || {}).join(',')}`);
    const reachability = await checkDownloadUrl(name, media);
    record(name, 'PASS', reachability, Date.now() - started);
  } catch (error) {
    record(name, 'FAIL', error.message, Date.now() - started);
  }
}

await Promise.all([
  testQasim('mp3'),
  testQasim('mp4'),
  testQasimPlatform('/api/tiktok/download', TIKTOK_TEST_URL, 'QasimDev TikTok'),
  testQasimPlatform('/api/spotify/download', SPOTIFY_TEST_URL, 'QasimDev Spotify'),
  testQasimPlatform('/api/instagram/download', INSTAGRAM_TEST_URL, 'QasimDev Instagram'),
  testQasimPlatform('/api/twitter/download', TWITTER_TEST_URL, 'QasimDev X/Twitter SDK fixture'),
  testQasimPlatform('/api/twitter/download', TWITTER_TEST_URL_SECOND, 'QasimDev X/Twitter plugin example'),
  testExistingGet('Current Discard X/Twitter', 'https://discardapi.dpdns.org/api/dl/twitter', { apikey: '__discard__', url: TWITTER_TEST_URL }),
  testExistingGet('Current SiputZX Instagram igdl', 'https://api.siputzx.my.id/api/d/igdl', { url: INSTAGRAM_TEST_URL }),
  testExistingGet('Current LoL Human Instagram', 'https://api.lolhuman.xyz/api/instagram', { apikey: '__required__', url: INSTAGRAM_TEST_URL }),
  testExistingGet('Current Akuari Instagram', 'https://api.akuari.my.id/downloader/igdl2', { link: INSTAGRAM_TEST_URL }),
  testExistingGet('Current LoL Human TikTok', 'https://api.lolhuman.xyz/api/tiktok', { apikey: '__required__', url: TIKTOK_TEST_URL }),
  testExistingGet('Current Akuari TikTok', 'https://api.akuari.my.id/downloader/tiktok', { link: TIKTOK_TEST_URL }),
  testExistingGet('Current LoL Human YouTube MP3', 'https://api.lolhuman.xyz/api/ytaudio2', { apikey: '__required__', url: YOUTUBE_TEST_URL }),
  testExistingGet('Current Akuari YouTube MP3', 'https://api.akuari.my.id/downloader/youtube', { link: YOUTUBE_TEST_URL }),
  testExistingGet('Current LoL Human YouTube MP4', 'https://api.lolhuman.xyz/api/ytvideo2', { apikey: '__required__', url: YOUTUBE_TEST_URL }),
  testSiput('tiktok', TIKTOK_TEST_URL, 'SiputZX TikTok'),
  testSiput('spotify', SPOTIFY_TEST_URL, 'SiputZX Spotify'),
  testSiput('savefrom', YOUTUBE_TEST_URL, 'SiputZX SaveFrom YouTube'),
  testSiput('igram', INSTAGRAM_TEST_URL, 'SiputZX Instagram igram'),
  testSiput('fastdl', INSTAGRAM_TEST_URL, 'SiputZX Instagram fastdl'),
  testSiput('sssinstagram', INSTAGRAM_TEST_URL, 'SiputZX Instagram sssinstagram'),
  testSiput('facebook', FACEBOOK_TEST_URL, 'SiputZX Facebook Reel'),
  testSiput('twitter', TWITTER_TEST_URL, 'SiputZX X/Twitter')
]);

console.log(JSON.stringify({ testedAt: new Date().toISOString(), results }, null, 2));
if (results.some(result => result.status === 'FAIL')) process.exitCode = 1;
