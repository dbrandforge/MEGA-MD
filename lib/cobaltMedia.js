import axios from 'axios';
import net from 'node:net';
import https from 'node:https';
import dns from 'node:dns';
import { lookup as lookupAsync } from 'node:dns/promises';
import { reserveMediaDownloadQuota, releaseMediaDownloadQuota } from './mediaQuota.js';
import { withMediaJobLock } from './mediaJobGate.js';
import { isRootCreator } from './creatorRegistry.js';

const MAX_MEDIA_BYTES = 18 * 1024 * 1024;
const MAX_ITEMS = 1;
const REQUEST_TIMEOUT_MS = 45000;

const SUPPORTED_HOSTS = [
    'instagram.com', 'instagr.am', 'facebook.com', 'fb.watch',
    'tiktok.com', 'x.com', 'twitter.com', 't.co', 'snapchat.com',
    'reddit.com', 'redd.it', 'pinterest.com', 'pin.it', 'soundcloud.com',
    'vimeo.com', 'twitch.tv', 'streamable.com', 'dailymotion.com',
    'tumblr.com', 'bsky.app', 'bilibili.com', 'b23.tv',
];
const YOUTUBE_HOSTS = ['youtube.com', 'youtu.be', 'youtube-nocookie.com'];

const matchesDomain = (hostname, domain) => hostname === domain || hostname.endsWith('.' + domain);

const blockedAddressRanges = new net.BlockList();
[
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
    ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
    ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
    ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
].forEach(([address, prefix]) => blockedAddressRanges.addSubnet(address, prefix, 'ipv4'));
[
    ['::', 128], ['::1', 128], ['64:ff9b:1::', 48],
    ['100::', 64], ['2001:db8::', 32], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
].forEach(([address, prefix]) => blockedAddressRanges.addSubnet(address, prefix, 'ipv6'));

function isUnsafeHostname(hostname) {
    const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
    if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true;
    const family = net.isIP(host);
    if (!family) return false;
    if (family === 6 && host.startsWith('::ffff:')) {
        let mappedIpv4 = host.slice('::ffff:'.length);
        if (net.isIP(mappedIpv4) !== 4) {
            const groups = mappedIpv4.split(':');
            if (groups.length !== 2 || groups.some(group => !/^[a-f0-9]{1,4}$/i.test(group))) return true;
            const high = parseInt(groups[0], 16);
            const low = parseInt(groups[1], 16);
            mappedIpv4 = [high >> 8, high & 255, low >> 8, low & 255].join('.');
        }
        return blockedAddressRanges.check(mappedIpv4, 'ipv4');
    }
    return blockedAddressRanges.check(host, family === 4 ? 'ipv4' : 'ipv6');
}

async function resolvePublicMediaHost(hostname) {
    if (isUnsafeHostname(hostname)) throw new Error('The media provider returned a non-public host.');
    let timer;
    let addresses;
    try {
        addresses = await Promise.race([
            lookupAsync(hostname, { all: true, verbatim: true }),
            new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error('Media host DNS lookup timed out.')), 5000);
                timer.unref?.();
            }),
        ]);
    } finally {
        if (timer) clearTimeout(timer);
    }
    if (!addresses.length || addresses.some(entry => isUnsafeHostname(entry.address))) {
        throw new Error('The media provider returned a non-public host.');
    }
    return addresses;
}

function createPinnedHttpsAgent(expectedHostname, addresses) {
    return new https.Agent({
        keepAlive: false,
        lookup(hostname, options, callback) {
            if (typeof options === 'function') { callback = options; options = {}; }
            if (String(hostname).toLowerCase() !== expectedHostname.toLowerCase()) {
                return dns.lookup(hostname, options, callback);
            }
            const resolved = addresses.map(entry => ({ address: entry.address, family: entry.family }));
            if (options?.all) return callback(null, resolved);
            const preferred = resolved.find(entry => entry.family === 4) || resolved[0];
            return callback(null, preferred.address, preferred.family);
        },
    });
}

export function classifyMediaUrl(value) {
    let parsed;
    try { parsed = new URL(value); } catch { throw new Error('That does not look like a valid media URL.'); }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port || isUnsafeHostname(parsed.hostname)) {
        throw new Error('Only public HTTPS media links are supported.');
    }
    const host = parsed.hostname.toLowerCase();
    if (YOUTUBE_HOSTS.some(domain => matchesDomain(host, domain))) return 'youtube';
    const platform = SUPPORTED_HOSTS.find(domain => matchesDomain(host, domain));
    if (!platform) throw new Error('That platform is not currently supported by the media worker.');
    return platform;
}

export function normalizeQasimTwitterResponse(response) {
    const media = response?.success === true && Array.isArray(response?.data?.media)
        ? response.data.media.slice(0, MAX_ITEMS)
        : [];
    if (!media.length) throw new Error('QasimDev returned no downloadable X/Twitter media.');
    return media.map(item => {
        const value = String(item?.url || '').trim();
        let parsed;
        try { parsed = new URL(value); } catch { throw new Error('QasimDev returned an invalid media URL.'); }
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port || isUnsafeHostname(parsed.hostname) ||
            !['pbs.twimg.com', 'video.twimg.com'].some(domain => matchesDomain(parsed.hostname.toLowerCase(), domain))) {
            throw new Error('QasimDev returned an unsafe or untrusted media URL.');
        }
        const type = String(item?.type || '').toLowerCase();
        if (type !== 'video' && type !== 'image') throw new Error('QasimDev returned an unsupported X/Twitter media type.');
        return {
            url: parsed.toString(),
            filename: type === 'image' ? 'x-twitter-image.jpg' : 'x-twitter-video.mp4',
            expectedType: type,
        };
    });
}

async function requestQasimTwitter(url) {
    const response = await axios.get('https://api.qasimdev.dpdns.org/api/twitter/download', {
        params: { apiKey: process.env.QASIMDEV_API_KEY || 'qasim-dev', url },
        headers: { Accept: 'application/json', 'User-Agent': 'ForgeGuard/1.0' },
        timeout: 15000,
        maxContentLength: 1024 * 1024,
        maxRedirects: 0,
    });
    return normalizeQasimTwitterResponse(response.data);
}

async function fetchSafeMedia(url, expectedType = '', filename = '') {
    let current = url;
    for (let hop = 0; hop <= 3; hop++) {
        let parsed;
        try { parsed = new URL(current); } catch { throw new Error('The media provider returned an invalid file URL.'); }
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port || isUnsafeHostname(parsed.hostname)) {
            throw new Error('The media provider returned an unsafe file URL.');
        }
        const addresses = await resolvePublicMediaHost(parsed.hostname);
        const response = await axios.get(current, {
            httpsAgent: createPinnedHttpsAgent(parsed.hostname, addresses),
            responseType: 'arraybuffer',
            timeout: REQUEST_TIMEOUT_MS,
            maxContentLength: MAX_MEDIA_BYTES,
            maxBodyLength: MAX_MEDIA_BYTES,
            maxRedirects: 0,
            validateStatus: status => (status >= 200 && status < 300) || (status >= 300 && status < 400),
        });
        if (response.status >= 300 && response.status < 400) {
            const location = response.headers?.location;
            if (!location || hop === 3) throw new Error('The media file redirected too many times.');
            current = new URL(location, current).toString();
            continue;
        }
        const buffer = Buffer.from(response.data);
        if (!buffer.length || buffer.length > MAX_MEDIA_BYTES) throw new Error('The media file exceeds the 18 MB delivery limit.');
        const mime = String(response.headers?.['content-type'] || '').split(';')[0].toLowerCase();
        const urlPath = new URL(current).pathname;
        const lastSegment = urlPath.split('/').pop() || '';
        const urlExt = lastSegment.includes('.') ? lastSegment.split('.').pop().toLowerCase() : '';
        const filenameValue = String(filename).split('?')[0];
        const filenameExt = filenameValue.includes('.') ? filenameValue.split('.').pop().toLowerCase() : '';
        const ext = urlExt || filenameExt;
        const detectedType = mime.startsWith('audio/') ? 'audio' :
            mime.startsWith('image/') ? 'image' :
            mime.startsWith('video/') ? 'video' :
            ['mp3', 'm4a', 'ogg', 'opus', 'wav'].includes(ext) ? 'audio' :
            ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext) ? 'image' :
            ['mp4', 'mov', 'webm', 'mkv'].includes(ext) ? 'video' : '';
        const type = detectedType || (['audio', 'image', 'video'].includes(expectedType) ? expectedType : '');
        if (!type) throw new Error('The returned file is not a supported audio, video, or image format.');
        const fallbackMime = type === 'audio' ? 'audio/mpeg' : type === 'image' ? 'image/jpeg' : 'video/mp4';
        return { buffer, type, mime: mime.startsWith('audio/') || mime.startsWith('image/') || mime.startsWith('video/') ? mime : fallbackMime };
    }
    throw new Error('Unable to retrieve the media file.');
}

export async function resolveQasimMedia(url) {
    const platform = classifyMediaUrl(url);
    if (platform === 'youtube') throw new Error('YouTube downloads are disabled; share the official link instead.');
    if (!['x.com', 'twitter.com', 't.co'].includes(platform)) {
        throw new Error('The verified QasimDev downloader currently supports public X/Twitter posts only.');
    }
    const source = new URL(url);
    await resolvePublicMediaHost(source.hostname);
    const items = await requestQasimTwitter(url);
    const resolved = [];
    for (const item of items.slice(0, MAX_ITEMS)) {
        if (!item.url) continue;
        const media = await fetchSafeMedia(item.url, item.expectedType, item.filename);
        resolved.push({ ...media, filename: item.filename || 'forge-guard-media' });
    }
    if (!resolved.length) throw new Error('No usable X/Twitter media file was returned.');
    return resolved;
}

export function createQasimMediaHandler() {
    return async function qasimMediaHandler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const senderId = context.senderId || message.key.participant || message.key.remoteJid;
        const values = [...args];
        const hasRightsConfirmation = values.includes('--rights');
        const url = values.find(value => /^https:\/\//i.test(value));
        if (!url) return sock.sendMessage(chatId, {
            text: '*Forge Guard X/Twitter Media*\n.media <public X/Twitter link> --rights\n.twitter <public X/Twitter link> --rights\n\nVerified provider: QasimDev for public X/Twitter images and videos only. YouTube extraction is disabled. Other social-platform routes remain separate until their providers pass full retrieval tests.\nOrdinary accounts: 2 downloads/day, 5/week (Africa/Lagos), with a 2-minute cooldown. Root creators are exempt.'
        }, { quoted: message });
        if (values[0]?.toLowerCase() === 'audio') return sock.sendMessage(chatId, {
            text: 'Audio-only extraction is not supported by the verified X/Twitter provider.'
        }, { quoted: message });
        if (!hasRightsConfirmation) return sock.sendMessage(chatId, {
            text: 'Before downloading, confirm that you own this media or have permission to save and share it. Retry with --rights only when that is true.'
        }, { quoted: message });
        let quotaReservation = null;
        try {
            const platform = classifyMediaUrl(url);
            if (platform === 'youtube') return sock.sendMessage(chatId, {
                text: 'YouTube downloading is disabled. Forge Guard can share the official YouTube link.'
            }, { quoted: message });
            if (!['x.com', 'twitter.com', 't.co'].includes(platform)) return sock.sendMessage(chatId, {
                text: 'This unified downloader currently supports verified public X/Twitter posts only. Other platform commands remain separate pending provider verification.'
            }, { quoted: message });
            await withMediaJobLock(senderId, async () => {
                const quota = await reserveMediaDownloadQuota(senderId, {
                    rootCreator: context.senderIsRootCreator === true || isRootCreator(senderId),
                });
                if (!quota.allowed) {
                    await sock.sendMessage(chatId, { text: '⛔ ' + quota.message }, { quoted: message });
                    return;
                }
                quotaReservation = quota;
                await sock.sendMessage(chatId, { text: '⏬ Preparing your X/Twitter media...' }, { quoted: message });
                const mediaItems = await resolveQasimMedia(url);
                for (const item of mediaItems.slice(0, MAX_ITEMS)) {
                    const caption = 'Downloaded with Forge Guard';
                    if (item.type === 'image') await sock.sendMessage(chatId, {
                        image: item.buffer, mimetype: item.mime, caption,
                    }, { quoted: message });
                    else if (item.type === 'video') await sock.sendMessage(chatId, {
                        video: item.buffer, mimetype: item.mime, caption,
                    }, { quoted: message });
                    else throw new Error('The verified X/Twitter provider returned an unsupported media type.');
                }
                quotaReservation = null;
            });
        } catch (error) {
            if (quotaReservation) await releaseMediaDownloadQuota(senderId, quotaReservation);
            console.error('[media] X/Twitter download failed:', error.message);
            await sock.sendMessage(chatId, {
                text: '❌ X/Twitter download failed. ' + String(error.message || 'Try again later.').slice(0, 180)
            }, { quoted: message });
        }
    };
}

export const resolveCobaltMedia = resolveQasimMedia;
export const createCobaltMediaHandler = createQasimMediaHandler;
