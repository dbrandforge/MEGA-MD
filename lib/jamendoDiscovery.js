import axios from 'axios';
import { getJamendoClientId } from './jamendoMusic.js';

const API_BASE = 'https://api.jamendo.com/v3.0';
const LIMIT = 6;

const clean = (value, max = 100) => String(value || '')
    .replace(/[\\x00-\\x1F\\x7F]/g, ' ')
    .replace(/\\s+/g, ' ')
    .trim()
    .slice(0, max);

async function request(endpoint, params = {}) {
    const clientId = getJamendoClientId();
    if (!clientId) throw new Error('Jamendo is not configured yet. Add JAMENDO_CLIENT_ID to the service environment.');
    const { data } = await axios.get(`${API_BASE}/${endpoint.replace(/^\\/+|\\/+$/g, '')}/`, {
        params: { client_id: clientId, format: 'json', ...params },
        timeout: 12000,
        maxContentLength: 2 * 1024 * 1024,
    });
    if (data?.headers?.status === 'failed' || data?.headers?.error_message) {
        throw new Error(clean(data.headers.error_message || 'Jamendo API request failed.', 160));
    }
    return Array.isArray(data?.results) ? data.results : [];
}

function trackLine(track, index) {
    const title = clean(track?.name, 90) || 'Untitled track';
    const artist = clean(track?.artist_name, 70) || 'Unknown artist';
    const url = /^https:\\/\\/\\/(?:www\\.)?jamendo\\.com\\//i.test(String(track?.shareurl || ''))
        ? track.shareurl : '';
    return `${index + 1}. *${title}* — ${artist}${url ? `\\n${url}` : ''}`;
}

function sendError(sock, chatId, message, error) {
    console.warn('[Jamendo] catalogue request failed:', clean(error?.message, 180));
    return sock.sendMessage(chatId, {
        text: '❌ Jamendo music discovery is temporarily unavailable. Please try again shortly.'
    }, { quoted: message });
}

async function sendTracks(sock, chatId, message, title, tracks, note = '') {
    if (!tracks.length) {
        return sock.sendMessage(chatId, {
            text: 'No matching Jamendo results were found. Try a broader search term.'
        }, { quoted: message });
    }
    const lines = tracks.slice(0, LIMIT).map(trackLine);
    return sock.sendMessage(chatId, {
        text: `🎧 *${title}*\\n\\n${lines.join('\\n\\n')}${note ? `\\n\\n_${note}_` : ''}\\n\\nUse *.play <song or artist>* to check whether a track is available for download.`
    }, { quoted: message });
}

export const JAMENDO_MOODS = Object.freeze([
    'happy', 'sad', 'romance', 'emotional', 'energetic', 'chillout',
    'ambient', 'relaxing', 'dance', 'soundtrack', 'acoustic', 'classical',
    'electronic', 'folk', 'funk', 'hiphop', 'jazz', 'metal', 'pop',
    'punk', 'reggae', 'rock', 'rnb', 'world', 'country', 'blues', 'house'
]);

export async function getJamendoDiscoverTracks() {
    return request('tracks', { order: 'popularity_month', limit: LIMIT, audioformat: 'mp32' });
}

export async function getJamendoTopTracks(tag = '') {
    const params = { limit: LIMIT, ...(tag ? { tag } : {}) };
    const chart = await request('charts/track', params);
    const ids = chart.map(item => String(item?.id || '')).filter(id => /^\\d+$/.test(id)).slice(0, LIMIT);
    if (!ids.length) return [];
    const tracks = await request('tracks', { id: ids.join('+'), limit: ids.length, audioformat: 'mp32' });
    const byId = new Map(tracks.map(track => [String(track.id), track]));
    return ids.map(id => byId.get(id)).filter(Boolean);
}

export async function searchJamendoArtists(query) {
    const term = clean(query, 100);
    if (term.length < 2) return [];
    return request('artists', { namesearch: term, limit: LIMIT, imagesize: 100 });
}

export async function searchJamendoPlaylists(query) {
    const term = clean(query, 100);
    if (term.length < 2) return [];
    return request('playlists', { namesearch: term, limit: LIMIT });
}

export async function searchJamendoSimilar(query) {
    const term = clean(query, 100);
    if (term.length < 2) return [];
    const seeds = await request('tracks', { search: term, limit: 1, audioformat: 'mp32' });
    const seed = seeds[0];
    if (!seed?.id) return [];
    return request('tracks/similar', { id: seed.id, limit: LIMIT, audioformat: 'mp32' });
}

export async function searchJamendoMood(mood) {
    const tag = clean(mood, 40).toLowerCase();
    if (!JAMENDO_MOODS.includes(tag)) return null;
    return request('tracks', { fuzzytags: tag, limit: LIMIT, audioformat: 'mp32' });
}

export async function getJamendoRadios() {
    return request('radios', { limit: 40, imagesize: 150 });
}

export function createJamendoDiscoveryHandler(action) {
    return async function jamendoDiscoveryHandler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const input = clean(args.join(' '), 100);
        try {
            if (action === 'discover') {
                const tracks = input
                    ? await searchJamendoMood(input.toLowerCase())
                    : await getJamendoDiscoverTracks();
                if (tracks === null) {
                    return sock.sendMessage(chatId, {
                        text: `Choose a supported mood or genre: ${JAMENDO_MOODS.join(', ')}`
                    }, { quoted: message });
                }
                return sendTracks(sock, chatId, message, input ? `Jamendo picks for ${input}` : 'Discover independent music', tracks);
            }
            if (action === 'topmusic') {
                const tracks = await getJamendoTopTracks(input.toLowerCase());
                return sendTracks(sock, chatId, message, input ? `Trending ${input} tracks` : 'Jamendo trending tracks', tracks);
            }
            if (action === 'mood') {
                if (!input) {
                    return sock.sendMessage(chatId, {
                        text: `🎭 *Music by mood*\\n\\nSupported moods and genres: ${JAMENDO_MOODS.join(', ')}\\n\\nExample: *.mood romantic* or *.mood jazz*`
                    }, { quoted: message });
                }
                const tracks = await searchJamendoMood(input.toLowerCase());
                if (tracks === null) {
                    return sock.sendMessage(chatId, {
                        text: `I don't recognise that mood or genre. Try: ${JAMENDO_MOODS.join(', ')}`
                    }, { quoted: message });
                }
                return sendTracks(sock, chatId, message, `Music for ${input}`, tracks);
            }
            if (action === 'artist') {
                if (!input) return sock.sendMessage(chatId, { text: 'Usage: *.artist <artist name>*' }, { quoted: message });
                const artists = await searchJamendoArtists(input);
                if (!artists.length) return sock.sendMessage(chatId, { text: 'No matching Jamendo artists found.' }, { quoted: message });
                const lines = artists.map((artist, index) => {
                    const name = clean(artist.name, 80) || 'Unknown artist';
                    const url = /^https:\\/\\/\\/(?:www\\.)?jamendo\\.com\\//i.test(String(artist.shareurl || '')) ? artist.shareurl : '';
                    return `${index + 1}. *${name}*${url ? `\\n${url}` : ''}`;
                });
                return sock.sendMessage(chatId, { text: `🎤 *Jamendo artists*\\n\\n${lines.join('\\n\\n')}` }, { quoted: message });
            }
            if (action === 'playlist') {
                if (!input) return sock.sendMessage(chatId, { text: 'Usage: *.playlist <playlist name or keyword>*' }, { quoted: message });
                const playlists = await searchJamendoPlaylists(input);
                if (!playlists.length) return sock.sendMessage(chatId, { text: 'No matching public Jamendo playlists found.' }, { quoted: message });
                const lines = playlists.map((playlist, index) => {
                    const name = clean(playlist.name, 80) || 'Untitled playlist';
                    const owner = clean(playlist.user_name, 50);
                    const url = /^https:\\/\\/\\/(?:www\\.)?jamendo\\.com\\//i.test(String(playlist.shareurl || '')) ? playlist.shareurl : '';
                    return `${index + 1}. *${name}*${owner ? ` — ${owner}` : ''}${url ? `\\n${url}` : ''}`;
                });
                return sock.sendMessage(chatId, { text: `📚 *Public Jamendo playlists*\\n\\n${lines.join('\\n\\n')}` }, { quoted: message });
            }
            if (action === 'similar') {
                if (!input) return sock.sendMessage(chatId, { text: 'Usage: *.similar <song title or artist>*' }, { quoted: message });
                const tracks = await searchJamendoSimilar(input);
                return sendTracks(sock, chatId, message, `Similar to ${input}`, tracks);
            }
            if (action === 'radio') {
                const radios = await getJamendoRadios();
                const filtered = input
                    ? radios.filter(radio => `${radio.name || ''} ${radio.dispname || ''}`.toLowerCase().includes(input.toLowerCase()))
                    : radios;
                if (!filtered.length) return sock.sendMessage(chatId, { text: 'No matching Jamendo radio stations found.' }, { quoted: message });
                const lines = filtered.slice(0, 12).map((radio, index) => `${index + 1}. *${clean(radio.dispname || radio.name, 70)}*`);
                return sock.sendMessage(chatId, {
                    text: `📻 *Jamendo radio stations*\\n\\n${lines.join('\\n')}\\n\\nBrowse stations: https://www.jamendo.com/radios\\n\\nNote: Jamendo currently documents its radio stream endpoint as non-working, so Forge Guard lists stations rather than claiming to start a live stream.`
                }, { quoted: message });
            }
        } catch (error) {
            return sendError(sock, chatId, message, error);
        }
    };
}
