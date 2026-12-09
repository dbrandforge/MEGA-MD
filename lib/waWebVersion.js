const DEFAULT_HEADERS = Object.freeze({
    accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
    'accept-language': 'en-US,en;q=0.9',
    'cache-control': 'max-age=0',
    'sec-ch-prefers-color-scheme': 'dark',
    'sec-fetch-dest': 'document',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-site': 'none',
    'upgrade-insecure-requests': '1',
    'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
});

function isValidVersion(version) {
    return Array.isArray(version)
        && version.length === 3
        && version.every(value => Number.isInteger(value) && value >= 0);
}

/**
 * Resolve a WhatsApp Web revision without turning a transient sw.js 429 into
 * a permanent startup failure. Baileys returns its bundled revision in
 * result.version when the live lookup fails (isLatest=false); we may attempt
 * that revision, but refresh it after a short cooldown and back off on 405.
 */
export function createWaWebVersionResolver({
    fetchVersion,
    log = () => {},
    now = Date.now,
    cooldownMs = 60000
} = {}) {
    if (typeof fetchVersion !== 'function') throw new TypeError('fetchVersion must be a function');
    let cachedVersion = null;
    let cachedAt = 0;

    return async function resolveWaWebVersion() {
        const currentTime = now();
        if (cachedVersion && currentTime - cachedAt < cooldownMs) {
            log('info', `[WhatsApp Version] Reusing cached revision ${cachedVersion.join('.')} during lookup cooldown.`);
            return [...cachedVersion];
        }

        let result;
        try {
            result = await fetchVersion({ headers: DEFAULT_HEADERS });
        } catch (error) {
            if (cachedVersion) {
                log('warning', `[WhatsApp Version] Live lookup threw ${error?.name || 'an error'}; reusing cached revision ${cachedVersion.join('.')}.`);
                cachedAt = currentTime;
                return [...cachedVersion];
            }
            throw error;
        }

        if (isValidVersion(result?.version)) {
            cachedVersion = [...result.version];
            cachedAt = currentTime;
            if (result.isLatest === true) {
                log('info', `[WhatsApp Version] Using live WhatsApp Web revision ${cachedVersion.join('.')}.`);
            } else {
                const reason = result.error?.message || 'live revision unavailable';
                log('warning', `[WhatsApp Version] Live lookup unavailable (${reason}); attempting Baileys bundled fallback revision ${cachedVersion.join('.')} and will refresh after cooldown.`);
            }
            return [...cachedVersion];
        }

        if (cachedVersion) {
            cachedAt = currentTime;
            log('warning', `[WhatsApp Version] Invalid lookup response; reusing cached revision ${cachedVersion.join('.')}.`);
            return [...cachedVersion];
        }
        throw new Error('WhatsApp Web version lookup returned no valid revision');
    };
}
