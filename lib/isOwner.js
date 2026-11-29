import { isSudo } from './index.js';
import { measureSlowOperation } from './diagnosticTiming.js';
import { isCreatorAccount, isRootCreator } from './creatorRegistry.js';
function cleanJid(jid) {
    if (!jid)
        return '';
    return jid.split(':')[0].split('@')[0];
}
const GROUP_METADATA_CACHE_TTL_MS = 300_000;
const GROUP_METADATA_CACHE_MAX = 150;
const GROUP_METADATA_RATE_LIMIT_BACKOFF_MS = 60_000;
const GROUP_METADATA_ERROR_BACKOFF_MS = 10_000;
const groupMetadataCache = new Map();
const rootIdentityIndexCache = new WeakMap();

export async function isRootCreatorIdentity(senderId, sock = null, chatId = null, alternateIds = []) {
    const candidates = [senderId, ...(Array.isArray(alternateIds) ? alternateIds : [alternateIds])].filter(Boolean);
    if (candidates.some(isRootCreator)) return true;
    if (!sock || !chatId?.endsWith('@g.us') || !String(senderId || '').includes('@lid')) return false;
    try {
        const metadata = await getCachedGroupMetadata(sock, chatId);
        let index = rootIdentityIndexCache.get(metadata);
        if (!index) {
            index = new Map();
            for (const participant of metadata.participants || []) {
                const phone = cleanJid(participant.phoneNumber || participant.id);
                if (!phone) continue;
                for (const alias of [participant.id, participant.lid, participant.phoneNumber]) {
                    const normalized = cleanJid(alias);
                    if (normalized) index.set(normalized, phone);
                }
            }
            rootIdentityIndexCache.set(metadata, index);
        }
        const resolved = index.get(cleanJid(senderId));
        return Boolean(resolved && isRootCreator(resolved));
    } catch {
        return false;
    }
}

export async function isCreatorIdentity(senderId, sock = null, chatId = null, alternateIds = []) {
    const candidates = [senderId, ...(Array.isArray(alternateIds) ? alternateIds : [alternateIds])].filter(Boolean);
    if (candidates.some(isCreatorAccount)) return true;
    if (!sock || !chatId?.endsWith('@g.us') || !String(senderId || '').includes('@lid')) return false;
    try {
        const metadata = await getCachedGroupMetadata(sock, chatId);
        let index = rootIdentityIndexCache.get(metadata);
        if (!index) {
            index = new Map();
            for (const participant of metadata.participants || []) {
                const phone = cleanJid(participant.phoneNumber || participant.id);
                if (!phone) continue;
                for (const alias of [participant.id, participant.lid, participant.phoneNumber]) {
                    const normalized = cleanJid(alias);
                    if (normalized) index.set(normalized, phone);
                }
            }
            rootIdentityIndexCache.set(metadata, index);
        }
        const resolved = index.get(cleanJid(senderId));
        return Boolean(resolved && isCreatorAccount(resolved));
    } catch {
        return false;
    }
}

export async function getCachedGroupMetadata(sock, chatId) {
    const now = Date.now();
    const cached = groupMetadataCache.get(chatId);
    if (cached && cached.sock === sock) {
        if (cached.error && now < cached.retryAfter) {
            throw cached.error;
        }
        if (!cached.error && cached.promise && now - cached.cachedAt < GROUP_METADATA_CACHE_TTL_MS) {
            return cached.promise;
        }
    }

    const entry = {
        sock,
        cachedAt: now,
        promise: measureSlowOperation('whatsapp.group_metadata.shared_fetch', () => sock.groupMetadata(chatId), { cache: 'miss' }),
        error: null,
        retryAfter: 0
    };
    groupMetadataCache.set(chatId, entry);
    if (groupMetadataCache.size > GROUP_METADATA_CACHE_MAX) {
        const oldestKey = groupMetadataCache.keys().next().value;
        if (oldestKey !== undefined) groupMetadataCache.delete(oldestKey);
    }
    try {
        return await entry.promise;
    } catch (error) {
        if (groupMetadataCache.get(chatId) === entry) {
            const rateLimited = error?.data === 429
                || error?.output?.statusCode === 429
                || String(error?.message || '').includes('rate-overlimit');
            entry.error = error;
            entry.cachedAt = Date.now();
            entry.retryAfter = entry.cachedAt + (rateLimited
                ? GROUP_METADATA_RATE_LIMIT_BACKOFF_MS
                : GROUP_METADATA_ERROR_BACKOFF_MS);
        }
        throw error;
    }
}

export function invalidateGroupMetadataCache(chatId) {
    if (chatId) groupMetadataCache.delete(chatId);
}

function isConfiguredOwner(senderId) {
    return isRootCreator(senderId);
}

/**
 * Check if user is owner or sudo
 */
async function isOwnerOrSudo(senderId, sock = null, chatId = null) {
    if (isConfiguredOwner(senderId) || isCreatorAccount(senderId)) {
        return true;
    }
    const isSudoUser = await isSudo(senderId);
    if (isSudoUser) {
        return true;
    }
    if (sock && chatId && chatId.endsWith('@g.us') && senderId.includes('@lid')) {
        try {
            const metadata = await getCachedGroupMetadata(sock, chatId);
            const participants = metadata.participants || [];
            const participant = participants.find((p) => p.lid === senderId || p.id === senderId);
            if (participant) {
                if (isConfiguredOwner(participant.id) || isCreatorAccount(participant.id) || await isSudo(participant.id)) {
                    return true;
                }
            }
        }
        catch (e) {
        }
    }
    return false;
}
/**
 * Check if user is ONLY owner
 */
function isOwnerOnly(senderId) {
    return isConfiguredOwner(senderId) || isCreatorAccount(senderId);
}
/**
 * Helper for commands to show clean names/numbers
 * Usage: getCleanName(jid, sock)
 */
async function getCleanName(jid, sock) {
    if (!jid)
        return 'Unknown';
    const cleanNumber = cleanJid(jid);
    try {
        if (sock) {
            const contact = await sock.onWhatsApp(jid);
            if (contact && contact[0] && contact[0].exists) {
                return cleanNumber;
            }
        }
    }
    catch (e) { }
    return cleanNumber;
}
export default isOwnerOrSudo;
export { isOwnerOnly };
export { cleanJid, isConfiguredOwner };
export { getCleanName };
