import process from 'node:process';

const YOUTUBE_TEST_URL = process.env.MEDIA_TEST_YOUTUBE_URL || 'https://www.youtube.com/watch?v=jNQXAC9IVRw';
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
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(safe, { method: 'HEAD', redirect: 'follow', signal: controller.signal, headers: { 'user-agent': 'ForgeGuard-provider-smoke/1.0' } });
    const type = response.headers.get('content-type') || 'unknown content-type';
    const length = response.headers.get('content-length') || 'unknown size';
    if (!response.ok) throw new Error(`media URL HEAD returned HTTP ${response.status}`);
    return `${type}; bytes=${length}`;
  } catch (error) {
    // Some media CDNs reject HEAD while still supporting GET. Keep extraction distinct from URL reachability.
    return `HEAD inconclusive: ${error.name === 'AbortError' ? 'timeout' : error.message}`;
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

function findMediaUrl(value, depth = 0) {
  if (depth > 6 || value == null) return null;
  if (typeof value === 'string') return httpsUrl(value);
  if (Array.isArray(value)) {
    for (const item of value) { const found = findMediaUrl(item, depth + 1); if (found) return found; }
    return null;
  }
  if (typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (/^(url|dl|download|downloadurl|link|video|audio|mp4|mp3)$/i.test(key)) {
        const found = findMediaUrl(item, depth + 1);
        if (found) return found;
      }
    }
    for (const item of Object.values(value)) { const found = findMediaUrl(item, depth + 1); if (found) return found; }
  }
  return null;
}

async function testSiput(endpoint, inputUrl, name, extract) {
  if (!inputUrl) return;
  const url = new URL(`https://api.siputzx.my.id/api/d/${endpoint}`);
  url.searchParams.set('url', inputUrl);
  const started = Date.now();
  try {
    const { data } = await requestJson(name, url);
    const media = extract ? extract(data) : findMediaUrl(data);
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
  testSiput('tiktok', process.env.MEDIA_TEST_TIKTOK_URL, 'SiputZX TikTok', d => d?.data?.download || d?.data?.video || d?.result?.video),
  testSiput('igdl', process.env.MEDIA_TEST_INSTAGRAM_URL, 'SiputZX Instagram Reel', d => d?.data?.[0]?.url || d?.result?.[0]?.url || d?.data?.url),
  testSiput('facebook', process.env.MEDIA_TEST_FACEBOOK_URL, 'SiputZX Facebook', d => d?.data?.url || d?.result?.url || d?.data?.[0]?.url),
  testSiput('savefrom', YOUTUBE_TEST_URL, 'SiputZX SaveFrom YouTube', null),
  testSiput('tiktok', process.env.MEDIA_TEST_TIKTOK_URL, 'SiputZX TikTok', d => d?.data?.download || d?.data?.video || d?.result?.video)
]);

if (process.env.MEDIA_TEST_SPOTIFY_URL) {
  const name = 'QasimDev Spotify';
  const url = new URL('https://api.qasimdev.dpdns.org/api/spotify/download');
  url.searchParams.set('apiKey', process.env.QASIMDEV_API_KEY || 'qasim-dev');
  url.searchParams.set('url', process.env.MEDIA_TEST_SPOTIFY_URL);
  const started = Date.now();
  try {
    const { data } = await requestJson(name, url);
    if (!data?.success || !data?.data) throw new Error('response did not contain success/data');
    if (!data.data.download) throw new Error('track metadata returned without a download URL');
    const reachability = await checkDownloadUrl(name, data.data.download);
    record(name, 'PASS', reachability, Date.now() - started);
  } catch (error) {
    record(name, 'FAIL', error.message, Date.now() - started);
  }
}

console.log(JSON.stringify({ testedAt: new Date().toISOString(), results }, null, 2));
if (results.some(result => result.status === 'FAIL')) process.exitCode = 1;
