import { URL } from 'node:url';

const SUPPORTED_HOSTS = [
    'youtube.com', 'youtu.be', 'tiktok.com', 'instagram.com', 'facebook.com',
    'fb.watch', 'x.com', 'twitter.com', 'soundcloud.com', 'reddit.com',
    'pinterest.com', 'snapchat.com', 'vimeo.com', 'twitch.tv', 'streamable.com',
    'bsky.app', 'dailymotion.com', 'tumblr.com', 'bilibili.com', 'vk.com'
];

const isHostAllowed = (hostname) => SUPPORTED_HOSTS.some(
    host => hostname === host || hostname.endsWith('.' + host)
);

export function validateMediaUrl(rawUrl) {
    let parsed;
    try {
        parsed = new URL(String(rawUrl || '').trim());
    } catch {
        throw new Error('Send a valid public media URL.');
    }

    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) {
        throw new Error('Only public HTTPS media links are accepted.');
    }

    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (!isHostAllowed(host)) {
        throw new Error('That platform is not currently supported.');
    }

    // YouTube automated downloading is not enabled. YouTube terms restrict
    // downloading outside an expressly provided feature or rights-holder permission.
    if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be') {
        throw new Error('YouTube links can be searched and shared, but automated extraction is disabled. Use YouTube’s official download options or provide a source that explicitly permits downloads.');
    }

    return parsed.toString();
}

export async function requestCobaltDownload(rawUrl, mode = 'auto') {
    const url = validateMediaUrl(rawUrl);
    const baseUrl = String(process.env.COBALT_API_URL || '').trim().replace(/\/+$/, '');
    if (!baseUrl) {
        throw new Error('The media worker is not connected yet. Cobalt API configuration is still pending.');
    }

    let endpoint;
    try {
        endpoint = new URL(baseUrl);
    } catch {
        throw new Error('Media worker URL is invalid.');
    }
    if (endpoint.protocol !== 'https:' && endpoint.hostname !== 'localhost') {
        throw new Error('Media worker must use HTTPS.');
    }

    const headers = {
        Accept: 'application/json',
        'Content-Type': 'application/json'
    };
    const apiKey = String(process.env.COBALT_API_KEY || '').trim();
    if (apiKey) headers.Authorization = `Api-Key ${apiKey}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    try {
        const response = await fetch(baseUrl + '/', {
            method: 'POST',
            headers,
            body: JSON.stringify({
                url,
                downloadMode: mode === 'audio' ? 'audio' : 'auto',
                audioFormat: 'mp3',
                audioBitrate: '128',
                videoQuality: '720',
                filenameStyle: 'pretty',
                localProcessing: 'disabled'
            }),
            signal: controller.signal
        });

        let data;
        try { data = await response.json(); } catch { data = null; }
        if (!response.ok) {
            const status = response.status === 429 ? 'The media worker is busy. Try again shortly.' : 'The media service rejected this request.';
            throw new Error(status);
        }
        if (data?.status === 'error') {
            const code = data.error?.code || 'unknown';
            throw new Error(`The platform could not provide this media (${code}).`);
        }
        if (data?.status === 'picker') {
            return {
                status: 'picker',
                items: (data.picker || []).slice(0, 5).map(item => ({
                    type: item.type,
                    url: item.url,
                    filename: item.filename
                }))
            };
        }
        if (!['tunnel', 'redirect'].includes(data?.status) || !data?.url) {
            throw new Error('The media service returned an unsupported response.');
        }
        return {
            status: data.status,
            url: data.url,
            filename: data.filename || 'media',
            mode: mode === 'audio' ? 'audio' : 'video'
        };
    } catch (error) {
        if (error.name === 'AbortError') throw new Error('The media service timed out. Try again.');
        throw error;
    } finally {
        clearTimeout(timeout);
    }
}
