const pendingBotKickRemovals = new Map();
const BOT_KICK_MARKER_TTL_MS = 90 * 1000;
const MAX_PENDING_BOT_KICKS = 500;

function normalizeIdentity(value) {
    return String(value || '').trim().replace(/:\\d+(?=@)/, '').toLowerCase();
}

function pruneExpiredMarkers(now = Date.now()) {
    for (const [key, marker] of pendingBotKickRemovals) {
        if (marker.expiresAt <= now) pendingBotKickRemovals.delete(key);
    }
}

export function markBotKickRemoval(chatId, identities = [], reason = '') {
    const now = Date.now();
    pruneExpiredMarkers(now);
    const marker = { expiresAt: now + BOT_KICK_MARKER_TTL_MS, reason: String(reason || '').slice(0, 240) };
    for (const identity of identities.filter(Boolean)) {
        pendingBotKickRemovals.set(`${chatId}:${normalizeIdentity(identity)}`, marker);
    }
    while (pendingBotKickRemovals.size > MAX_PENDING_BOT_KICKS) {
        pendingBotKickRemovals.delete(pendingBotKickRemovals.keys().next().value);
    }
}

export function clearBotKickRemoval(chatId, identities = []) {
    for (const identity of identities.filter(Boolean)) {
        pendingBotKickRemovals.delete(`${chatId}:${normalizeIdentity(identity)}`);
    }
}

export function consumeBotKickRemoval(chatId, identities = []) {
    pruneExpiredMarkers();
    for (const identity of identities) {
        const marker = pendingBotKickRemovals.get(`${chatId}:${normalizeIdentity(identity)}`);
        if (!marker) continue;
        for (const alias of identities) {
            pendingBotKickRemovals.delete(`${chatId}:${normalizeIdentity(alias)}`);
        }
        return marker;
    }
    return null;
}
