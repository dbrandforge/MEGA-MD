import store from './lightweight_store.js';
import { getCachedGroupMetadata } from './isOwner.js';
import { isRootCreator, isCreatorAccount } from './creatorRegistry.js';
const SETTING_KEY = 'forgeRestrictedAdmins';
const MAX_CACHE_GROUPS = 500;
const cache = new Map();
const pendingReads = new Map();
const metadataAliasCache = new WeakMap();

function cleanJid(value) {
    return String(value || '').split(':')[0].split('@')[0].replace(/\D/g, '');
}

function normalizeIds(values) {
    return [...new Set((Array.isArray(values) ? values : [values])
        .map(cleanJid).filter(value => /^\d{8,20}$/.test(value)))];
}

async function readGroupIds(groupId, { refresh = false } = {}) {
    const cached = cache.get(groupId);
    if (!refresh && cached) { cache.delete(groupId); cache.set(groupId, cached); return [...cached.ids]; }
    if (pendingReads.has(groupId)) return [...await pendingReads.get(groupId)];
    const pending = (async () => {
        const result = await store.getSettingResult(groupId, SETTING_KEY);
        if (!result?.ok) {
            throw new Error('Restricted-admin permissions could not be read. Access is denied until storage is available.');
        }
        const ids = normalizeIds(result.found ? result.value : []);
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
    const unresolvedLids = expanded.filter(value => String(value).includes('@lid'));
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
            if (String(target).includes('@lid') && !participant) {
                throw new Error('The target LID could not be matched to a current group participant.');
            }
        }
    } catch (error) {
        if (unresolvedLids.length) {
            throw new Error(`Restricted-admin LID identity could not be verified: ${error.message}`);
        }
        // A supplied phone-number JID remains a usable canonical fallback.
    }
    return [...new Set(expanded.filter(Boolean))];
}

export async function addRestrictedAdmin(groupId, identifiers) {
    if (!groupId?.endsWith('@g.us')) throw new Error('Restricted admins can only be assigned in a group.');
    const incoming = normalizeIds(identifiers);
    if (incoming.some(isRootCreator)) throw new Error('Protected root creators cannot be assigned restricted-admin status.');
    if (incoming.some(isCreatorAccount)) throw new Error('Creator accounts cannot be assigned restricted-admin status.');
    const current = await readGroupIds(groupId, { refresh: true });
    const added = incoming.filter(id => !current.includes(id));
    if (!added.length) return { added: false, ids: current };
    const ok = await store.updateSettingArrayMembersVerified(groupId, SETTING_KEY, added, 'add');
    if (!ok) throw new Error('Restricted-admin permission could not be verified in persistent storage; promotion cancelled.');
    const next = [...current, ...added];
    cache.set(groupId, { ids: next });
    return { added: true, ids: next };
}

export async function removeRestrictedAdmin(groupId, identifiers) {
    if (!groupId?.endsWith('@g.us')) return false;
    const current = await readGroupIds(groupId, { refresh: true });
    const remove = new Set(normalizeIds(identifiers));
    const removed = current.filter(id => remove.has(id));
    if (!removed.length) return false;
    const saved = await store.updateSettingArrayMembersVerified(groupId, SETTING_KEY, removed, 'remove');
    if (!saved) throw new Error('Restricted-admin permission update could not be verified.');
    const next = current.filter(id => !remove.has(id));
    cache.set(groupId, { ids: next });
    return true;
}

function getMetadataAliasIndex(metadata) {
    if (!metadata || typeof metadata !== 'object') return new Map();
    const cached = metadataAliasCache.get(metadata);
    if (cached) return cached;
    const index = new Map();
    for (const participant of metadata.participants || []) {
        const aliases = [...new Set([participant?.id, participant?.lid, participant?.phoneNumber]
            .map(cleanJid).filter(value => /^\d{8,20}$/.test(value)))];
        for (const alias of aliases) index.set(alias, aliases);
    }
    metadataAliasCache.set(metadata, index);
    return index;
}

export async function isRestrictedAdmin(groupId, senderId, sock = null) {
    if (!groupId?.endsWith('@g.us')) return false;
    const ids = await readGroupIds(groupId);
    if (!ids.length) return false;
    const candidates = normalizeIds(senderId);
    if (candidates.some(id => ids.includes(id))) return true;
    // Resolve both PN and LID aliases against the shared five-minute group
    // metadata cache. This also protects older records that stored only a LID.
    if (!sock) throw new Error('Restricted-admin identity cannot be verified without group metadata.');
    try {
        const metadata = await getCachedGroupMetadata(sock, groupId);
        if (!Array.isArray(metadata?.participants) || metadata.participants.length === 0) {
            throw new Error('Group participant metadata is incomplete.');
        }
        const aliases = getMetadataAliasIndex(metadata).get(cleanJid(senderId)) || [];
        if (!aliases.length) throw new Error('Sender identity is missing from verified group participant metadata.');
        return aliases.some(alias => ids.includes(alias));
    } catch (error) {
        throw new Error(`Restricted-admin identity could not be verified: ${error.message}`);
    }
}
export function invalidateRestrictedAdminCache(groupId) {
    if (groupId) cache.delete(groupId);
}
