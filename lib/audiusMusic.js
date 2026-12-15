import axios from 'axios';
import { reserveMediaDownloadQuota, releaseMediaDownloadQuota } from './mediaQuota.js';
import { withMediaJobLock } from './mediaJobGate.js';
import { isRootCreator } from './creatorRegistry.js';
import { isJamendoEnabled, searchJamendoTracks, downloadJamendoTrack } from './jamendoMusic.js';

const API_BASE = 'https://api.audius.co/v1';
const SEARCH_LIMIT = 5;
const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const MAX_TRACK_SECONDS = 12 * 60;
const SESSION_TTL_MS = 5 * 60 * 1000;
const selections = new Map();

const cleanText = (value, max = 80) => String(value || '')
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const safeFilename = (value) => cleanText(value, 90)
    .replace(/[<>:"/\\|?*]/g, '')
    .replace(/\s+/g, '_') || 'forge-guard-track';

export function normalizeAudiusTrack(track) {
    if (!track || track.is_downloadable !== true || !track.id) return null;
    // A track can be flagged downloadable yet still be gated (followers/purchase),
    // which makes /download answer 403. Skip it when Audius says access is denied.
    if (track.access && track.access.download === false) return null;
    const duration = Number(track.duration || 0);
    if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_TRACK_SECONDS) return null;
    return {
        source: 'audius',
        id: String(track.id),
        title: cleanText(track.title, 100) || 'Untitled track',
        artist: cleanText(track.user?.name || track.user?.handle, 70) || 'Unknown artist',
        duration,
        permalink: typeof track.permalink === 'string' ? track.permalink : '',
    };
}

export async function searchAudiusTracks(query) {
    const normalizedQuery = cleanText(query, 120);
    if (normalizedQuery.length < 2) throw new Error('Enter at least two characters to search.');
    const { data } = await axios.get(`${API_BASE}/tracks/search`, {
        params: { query: normalizedQuery, limit: 15, app_name: 'ForgeGuard' },
        timeout: 12000,
        maxContentLength: 2 * 1024 * 1024,
    });
    const tracks = Array.isArray(data?.data) ? data.data : [];
    return tracks.map(normalizeAudiusTrack).filter(Boolean).slice(0, SEARCH_LIMIT);
}

export async function downloadAudiusTrack(track) {
    if (!track?.id) throw new Error('Invalid music selection.');
    const response = await axios.get(API_BASE + '/tracks/' + encodeURIComponent(track.id) + '/download', {
        params: { app_name: 'ForgeGuard' },
        responseType: 'arraybuffer',
        timeout: 60000,
        maxContentLength: MAX_AUDIO_BYTES,
        maxBodyLength: MAX_AUDIO_BYTES,
    });
    const buffer = Buffer.from(response.data);
    if (!buffer.length || buffer.length > MAX_AUDIO_BYTES) {
        throw new Error('This track exceeds the bot audio size limit.');
    }
    const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
    if (contentType && !contentType.startsWith('audio/') && !contentType.includes('octet-stream')) {
        throw new Error('The music provider returned an unsupported file type.');
    }
    const mimetype = contentType.startsWith('audio/') ? contentType.split(';')[0] : 'audio/mpeg';
    const extension = mimetype === 'audio/mp4' ? 'm4a' : mimetype === 'audio/ogg' ? 'ogg' : 'mp3';
    return {
        buffer,
        mimetype,
        fileName: safeFilename(track.title) + '.' + extension,
    };
}

export function createAudiusMusicHandler() {
    return async function audiusMusicHandler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const senderId = context.senderId || message.key.participant || message.key.remoteJid;
        const sessionKey = `${chatId}:${senderId}`;
        const input = args.join(' ').trim();

        if (!input) {
            return sock.sendMessage(chatId, {
                text: '🎵 *Forge Guard Music*\n.play <song or artist>\n.play <number> to download a result\n\nOnly tracks marked downloadable by the artist are offered. Downloads: 2/day and 5/week (West Africa Time), with a 2-minute cooldown for ordinary accounts.'
            }, { quoted: message });
        }

        if (/^\d+$/.test(input)) {
            const selection = Number(input);
            const session = selections.get(sessionKey);
            if (!session || Date.now() - session.createdAt > SESSION_TTL_MS) {
                selections.delete(sessionKey);
                return sock.sendMessage(chatId, {
                    text: '⌛ That music selection has expired. Search again with .play <song or artist>.'
                }, { quoted: message });
            }
            const track = session.tracks[selection - 1];
            if (!track) {
                return sock.sendMessage(chatId, {
                    text: `Choose a number from 1 to ${session.tracks.length}.`
                }, { quoted: message });
            }

            let quotaReservation = null;
            try {
                await withMediaJobLock(senderId, async () => {
                    const quota = await reserveMediaDownloadQuota(senderId, {
                        rootCreator: context.senderIsRootCreator === true || isRootCreator(senderId),
                    });
                    if (!quota.allowed) {
                        selections.delete(sessionKey);
                        await sock.sendMessage(chatId, {
                            text: '⛔ ' + quota.message
                        }, { quoted: message });
                        return;
                    }
                    quotaReservation = quota;
                    selections.delete(sessionKey);
                    await sock.sendMessage(chatId, {
                        text: `⬇️ Downloading *${track.title}* — ${track.artist}...`
                    }, { quoted: message });
                    try {
                        const audio = track.source === 'jamendo' ? await downloadJamendoTrack(track) : await downloadAudiusTrack(track);
                        await sock.sendMessage(chatId, {
                            audio: audio.buffer,
                            mimetype: audio.mimetype,
                            fileName: audio.fileName,
                            ptt: false,
                        }, { quoted: message });
                        quotaReservation = null;
                    } catch (error) {
                        if (quotaReservation) await releaseMediaDownloadQuota(senderId, quotaReservation);
                        quotaReservation = null;
                        console.error('[music] Audius download failed:', error.message);
                        await sock.sendMessage(chatId, {
                            text: `❌ Could not retrieve that track. ${/maxContentLength|exceed/i.test(String(error.message)) ? 'The file is larger than the 50 MB limit. Try another result.' : cleanText(error.message, 140)}`
                        }, { quoted: message });
                    }
                });
            } catch (error) {
                if (quotaReservation) await releaseMediaDownloadQuota(senderId, quotaReservation);
                await sock.sendMessage(chatId, {
                    text: '⏳ ' + cleanText(error.message || 'Another media job is processing.', 140)
                }, { quoted: message });
            }
            return;
        }

        let isYouTubeLink = false;
        try {
            const hostname = new URL(input).hostname.toLowerCase();
            isYouTubeLink = hostname === 'youtu.be' || hostname === 'youtube.com' || hostname.endsWith('.youtube.com');
        } catch {}
        if (isYouTubeLink) {
            return sock.sendMessage(chatId, {
                text: 'YouTube links can be opened or searched, but Forge Guard does not extract audio from YouTube. Use the creator’s authorized download option, or search for the track in the licensed music catalogue with .play <song name>.'
            }, { quoted: message });
        }

        try {
            await sock.sendMessage(chatId, {
                text: '🔎 Searching the open music catalogue...'
            }, { quoted: message });
            const settled = await Promise.allSettled([
                searchAudiusTracks(input),
                isJamendoEnabled() ? searchJamendoTracks(input) : Promise.resolve([]),
            ]);
            const tracks = [];
            const [audiusRes, jamendoRes] = settled;
            const audiusTracks = audiusRes.status === 'fulfilled' ? audiusRes.value : [];
            const jamendoTracks = jamendoRes.status === 'fulfilled' ? jamendoRes.value : [];
            // Interleave so a failing or gated source never hides the other.
            for (let i = 0; i < Math.max(audiusTracks.length, jamendoTracks.length) && tracks.length < SEARCH_LIMIT; i++) {
                if (jamendoTracks[i]) tracks.push(jamendoTracks[i]);
                if (audiusTracks[i] && tracks.length < SEARCH_LIMIT) tracks.push(audiusTracks[i]);
            }
            if (!tracks.length && settled.every(r => r.status === 'rejected')) {
                throw settled[0].reason || new Error('All music catalogues failed.');
            }
            if (!tracks.length) {
                return sock.sendMessage(chatId, {
                    text: 'No downloadable tracks found for that search. Try the artist name or a shorter title.'
                }, { quoted: message });
            }
            const now = Date.now();
            for (const [key, value] of selections) {
                if (now - value.createdAt > SESSION_TTL_MS) selections.delete(key);
            }
            while (selections.size >= 500) selections.delete(selections.keys().next().value);
            selections.set(sessionKey, { tracks, createdAt: now });
            const lines = tracks.map((track, index) => {
                const minutes = Math.floor(track.duration / 60);
                const seconds = String(Math.floor(track.duration % 60)).padStart(2, '0');
                const preview = track.permalink ? `\n${track.permalink}` : '';
                return `${index + 1}. *${track.title}* — ${track.artist} (${minutes}:${seconds}) _[${track.source === 'jamendo' ? 'Jamendo' : 'Audius'}]_${preview}`;
            });
            return sock.sendMessage(chatId, {
                text: `🎧 *Available tracks*\n\n${lines.join('\n')}\n\nReply with *.play 1* to download your choice.\n_Results are limited to tracks the uploader marks downloadable._`
            }, { quoted: message });
        } catch (error) {
            console.error('[music] Audius search failed:', error.message);
            return sock.sendMessage(chatId, {
                text: '❌ Music search is temporarily unavailable. Try again shortly.'
            }, { quoted: message });
        }
    };
}
