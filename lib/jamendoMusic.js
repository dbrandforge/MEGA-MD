import axios from 'axios';

const API_BASE = 'https://api.jamendo.com/v3.0';
const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const MAX_TRACK_SECONDS = 12 * 60;

const cleanText = (value, max = 80) => String(value || '')
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

export const getJamendoClientId = () => String(process.env.JAMENDO_CLIENT_ID || '').trim();
export const isJamendoEnabled = () => Boolean(getJamendoClientId());

/** Keep only tracks Jamendo says the app may offer for download. */
export function normalizeJamendoTrack(track) {
    if (!track || !track.id) return null;
    if (track.audiodownload_allowed !== true || !/^https:\/\//i.test(String(track.audiodownload || ''))) return null;
    const duration = Number(track.duration || 0);
    if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_TRACK_SECONDS) return null;
    return {
        source: 'jamendo',
        id: String(track.id),
        title: cleanText(track.name, 100) || 'Untitled track',
        artist: cleanText(track.artist_name, 70) || 'Unknown artist',
        duration,
        permalink: typeof track.shareurl === 'string' ? track.shareurl : '',
        downloadUrl: String(track.audiodownload),
    };
}

export async function searchJamendoTracks(query, limit = 5) {
    const clientId = getJamendoClientId();
    if (!clientId) return [];
    const search = cleanText(query, 120);
    if (search.length < 2) return [];
    const { data } = await axios.get(`${API_BASE}/tracks/`, {
        params: { client_id: clientId, format: 'json', search, limit: 15, audioformat: 'mp32', order: 'relevance' },
        timeout: 12000,
        maxContentLength: 2 * 1024 * 1024,
    });
    const results = Array.isArray(data?.results) ? data.results : [];
    return results.map(normalizeJamendoTrack).filter(Boolean).slice(0, limit);
}

export async function downloadJamendoTrack(track) {
    if (!track?.downloadUrl) throw new Error('Invalid music selection.');
    const url = new URL(track.downloadUrl);
    if (url.protocol !== 'https:' || !/(^|\.)jamendo\.com$/i.test(url.hostname)) {
        throw new Error('Untrusted Jamendo download address.');
    }
    const response = await axios.get(url.toString(), {
        responseType: 'arraybuffer',
        timeout: 60000,
        maxContentLength: MAX_AUDIO_BYTES,
        maxBodyLength: MAX_AUDIO_BYTES,
        maxRedirects: 3,
    });
    const buffer = Buffer.from(response.data);
    if (!buffer.length || buffer.length > MAX_AUDIO_BYTES) throw new Error('This track exceeds the bot audio size limit.');
    const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
    if (contentType && !contentType.startsWith('audio/') && !contentType.includes('octet-stream')) {
        throw new Error('The music provider returned an unsupported file type.');
    }
    const fileBase = cleanText(track.title, 90).replace(/[<>:"/\\|?*]/g, '').replace(/\s+/g, '_') || 'forge-guard-track';
    return { buffer, mimetype: 'audio/mpeg', fileName: fileBase + '.mp3' };
}
