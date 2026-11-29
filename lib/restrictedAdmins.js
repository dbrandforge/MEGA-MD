import store from './lightweight_store.js';
import { getCachedGroupMetadata } from './isOwner.js';

const SETTING_KEY = 'forgeRestrictedAdmins';
const CACHE_TTL_MS = 10_000;
const cache = new Map();

function cleanJid(value) {
    return String(value || '').split(':')[0].split('@')[0].replace(/\\D/g, '');
}

function normalizeIds(values) {
    return [...new Set((Array.isArray(values) ? values : [values])
        .map(cleanJid).filter(value => /^\\d{8,20}$/.test(value)))];
}

async function readGroupIds(groupId) {
    const cached = cache.get(groupId);
    if (cached && cached.expiresAt > Date.now()) return [...cached.ids];
    const saved = await store.getSetting(groupId, SETTING_KEY);
    const ids = normalizeIds(saved);
    cache.set(groupId, { ids, expiresAt: Date.now() + CACHE_TTL_MS });
    return [...ids];
}

export async function addRestrictedAdmin(groupId, identifiers) {
    if (!groupId?.endsWith('@g.us')) throw new Error('Restricted admins can only be assigned in a group.');
    const current = await readGroupIds(groupId);
    const next = [...new Set([...current, ...normalizeIds(identifiers)])];
    const ok = await store.saveSettingVerified(groupId, SETTING_KEY, next);
    if (!ok) throw new Error('Restricted-admin permission could not be verified in persistent storage; promotion cancelled.');
    cache.set(groupId, { ids: next, expiresAt: Date.now() + CACHE_TTL_MS });
    return { added: next.length > current.length, ids: next };
}

export async function removeRestrictedAdmin(groupId, identifiers) {
    if (!groupId?.endsWith('@g.us')) return false;
    const current = await readGroupIds(groupId);
    const remove = new Set(normalizeIds(identifiers));
    const next = current.filter(id => !remove.has(id));
    if (next.length === current.length) return false;
    const ok = await store.saveSettingVerified(groupId, SETTING_KEY, next);
    if (!ok) throw new Error('Restricted-admin permission update could not be verified.');
    cache.set(groupId, { ids: next, expiresAt: Date.now() + CACHE_TTL_MS });
    return true;
}

export async function isRestrictedAdmin(groupId, senderId, sock = null) {
    if (!groupId?.endsWith('@g.us')) return false;
    const ids = await readGroupIds(groupId);
    if (!ids.length) return false;
    const candidates = new Set(normalizeIds(senderId));
    if (candidates.size && ids.some(id => candidates.has(id))) return true;
    if (!sock) return false;
    try {
        const metadata = await getCachedGroupMetadata(sock, groupId);
        const participant = (metadata.participants || []).find(item =>
            item.id === senderId || item.lid === senderId ||
            cleanJid(item.id) === cleanJid(senderId) ||
            cleanJid(item.lid) === cleanJid(senderId)
        );
        if (!participant) return false;
        const aliases = normalizeIds([participant.id, participant.lid]);
        return ids.some(id => aliases.includes(id));
    } catch {
        // Fail closed: if role identity cannot be resolved, do not grant command access.
        return true;
    }
}

export function invalidateRestrictedAdminCache(groupId) {
    if (groupId) cache.delete(groupId);
}
