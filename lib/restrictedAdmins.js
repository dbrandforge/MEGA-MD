import store from './lightweight_store.js';
import { getCachedGroupMetadata } from './isOwner.js';
const SETTING_KEY = 'forgeRestrictedAdmins';
const MAX_CACHE_GROUPS = 500;
const cache = new Map();
const pendingReads = new Map();

function cleanJid(value) {
    return String(value || '').split(':')[0].split('@')[0].replace(/\D/g, '');
}

function normalizeIds(values) {
    return [...new Set((Array.isArray(values) ? values : [values])
        .map(cleanJid).filter(value => /^\d{8,20}$/.test(value)))];
}

async function readGroupIds(groupId) {
    const cached = cache.get(groupId);
    if (cached) { cache.delete(groupId); cache.set(groupId, cached); return [...cached.ids]; }
    if (pendingReads.has(groupId)) return [...await pendingReads.get(groupId)];
    const pending = (async () => {
        const saved = await store.getSetting(groupId, SETTING_KEY);
        const ids = normalizeIds(saved);
        cache.set(groupId, { ids });
        while (cache.size > MAX_CACHE_GROUPS) cache.delete(cache.keys().next().value);
        return ids;
    })();
    pendingReads.set(groupId, pending);
    try { return [...await pending]; }
    finally { pendingReads.delete(groupId); }
}

export async function expandRestrictedAdminIdentifiers(sock, groupId, identifiers) {
    const expanded = [...(Array.isArray(identifiers) ? identifiers : [identifiers])];
    try {
        const metadata = await getCachedGroupMetadata(sock, groupId);
        for (const target of expanded.slice()) {
            const participant = (metadata.participants || []).find(item =>
                item.id === target || item.lid === target ||
                cleanJid(item.id) === cleanJid(target) ||
                cleanJid(item.lid) === cleanJid(target)
            );
            if (participant?.id) expanded.push(participant.id);
            if (participant?.lid) expanded.push(participant.lid);
        }
    } catch {
        // The originally supplied JID remains a usable fallback identifier.
    }
    return [...new Set(expanded.filter(Boolean))];
}

export async function addRestrictedAdmin(groupId, identifiers) {
    if (!groupId?.endsWith('@g.us')) throw new Error('Restricted admins can only be assigned in a group.');
    const current = await readGroupIds(groupId);
    const next = [...new Set([...current, ...normalizeIds(identifiers)])];
    const ok = await store.saveSettingVerified(groupId, SETTING_KEY, next);
    if (!ok) throw new Error('Restricted-admin permission could not be verified in persistent storage; promotion cancelled.');
    cache.set(groupId, { ids: next });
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
    cache.set(groupId, { ids: next });
    return true;
}

export async function isRestrictedAdmin(groupId, senderId) {
    if (!groupId?.endsWith('@g.us')) return false;
    const ids = await readGroupIds(groupId);
    if (!ids.length) return false;
    const candidates = normalizeIds(senderId);
    return candidates.length > 0 && ids.some(id => candidates.includes(id));
}
export function invalidateRestrictedAdminCache(groupId) {
    if (groupId) cache.delete(groupId);
}
