import { initializeCreatorRegistry, isCreatorAccount, isRootCreator } from './creatorRegistry.js';

function normalizeParticipantId(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const [localPart, server] = raw.split('@');
    const user = localPart.split(':')[0];
    return server ? `${user}@${server}` : user;
}

function participantMatches(candidate, senderId) {
    const left = normalizeParticipantId(candidate);
    const right = normalizeParticipantId(senderId);
    if (!left || !right) return false;
    if (left === right) return true;
    const leftNumber = left.split('@')[0].replace(/\D/g, '');
    const rightNumber = right.split('@')[0].replace(/\D/g, '');
    return Boolean(leftNumber && rightNumber && leftNumber === rightNumber);
}

function findGroupParticipant(metadata, senderId) {
    return metadata?.participants?.find(item =>
        [item?.id, item?.jid, item?.phoneNumber, item?.lid].some(candidate => participantMatches(candidate, senderId))
    ) || null;
}

export function isGroupAdminParticipant(metadata, senderId) {
    const participant = findGroupParticipant(metadata, senderId);
    return participant?.admin === 'admin' || participant?.admin === 'superadmin';
}

export function resolveMusicQuotaIdentity(metadata, senderId) {
    const participant = findGroupParticipant(metadata, senderId);
    return normalizeParticipantId(participant?.phoneNumber || participant?.jid || participant?.id || senderId);
}

/**
 * Returns null for unlimited root creators, otherwise the daily music allowance.
 * Registry read failures fail closed to the lower verified role.
 */
export async function getMusicDailyLimit(senderId, { isGroupAdmin = false } = {}) {
    if (isRootCreator(senderId)) return null;
    try {
        await initializeCreatorRegistry();
        if (isCreatorAccount(senderId)) return 3;
    } catch (error) {
        console.warn('[Music Quota] Creator registry unavailable; applying the lower verified role:', String(error?.message || error).slice(0, 120));
    }
    return isGroupAdmin ? 2 : 1;
}
