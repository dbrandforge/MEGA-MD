import { initializeCreatorRegistry, isCreatorAccount, isRootCreator } from './creatorRegistry.js';

function normalizeParticipantId(value) {
    return String(value || '').split(':')[0].trim();
}

function participantMatches(candidate, senderId) {
    const left = normalizeParticipantId(candidate);
    const right = normalizeParticipantId(senderId);
    if (!left || !right) return false;
    if (left === right) return true;
    const leftNumber = left.split('@')[0].replace(/\\D/g, '');
    const rightNumber = right.split('@')[0].replace(/\\D/g, '');
    return Boolean(leftNumber && rightNumber && leftNumber === rightNumber);
}

export function isGroupAdminParticipant(metadata, senderId) {
    const participant = metadata?.participants?.find(item =>
        [item?.id, item?.jid, item?.phoneNumber, item?.lid].some(candidate => participantMatches(candidate, senderId))
    );
    return participant?.admin === 'admin' || participant?.admin === 'superadmin';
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
