import store from './lightweight_store.js';
import { isRootCreator } from './creatorRegistry.js';

const SETTING_KEY = 'forgeRestrictedCreators';
let restrictedCreators = new Set();
let initialized = false;
let initPromise = null;

function cleanNumber(value) {
    return String(value || '').split(':')[0].split('@')[0].replace(/\D/g, '');
}
export function isRestrictedCreator(senderId) {
    const number = cleanNumber(senderId);
    return Boolean(number && !isRootCreator(number) && restrictedCreators.has(number));
}
export async function initializeRestrictedCreatorRegistry() {
    if (initialized) return;
    if (initPromise) return initPromise;
    initPromise = (async () => {
        const saved = await store.getSetting('global', SETTING_KEY);
        restrictedCreators = new Set((Array.isArray(saved) ? saved : [])
            .map(cleanNumber).filter(number => /^\d{8,15}$/.test(number) && !isRootCreator(number)));
        initialized = true;
    })();
    try { await initPromise; } finally { initPromise = null; }
}
async function persist(next) {
    const values = [...next].sort();
    const saved = await store.saveSettingVerified('global', SETTING_KEY, values);
    if (!saved) throw new Error('Restricted creator access could not be verified in persistent storage.');
    restrictedCreators = next;
}
export async function addRestrictedCreator(actorId, targetIds) {
    if (!isRootCreator(actorId)) throw new Error('Only a protected root creator can manage restricted creator roles.');
    await initializeRestrictedCreatorRegistry();
    const numbers = [...new Set((Array.isArray(targetIds) ? targetIds : [targetIds]).map(cleanNumber).filter(number => /^\d{8,15}$/.test(number)))];
    if (!numbers.length) throw new Error('Invalid WhatsApp number.');
    const eligible = numbers.filter(number => !isRootCreator(number));
    if (!eligible.length) return { added: false, reason: 'protected-root' };
    const next = new Set(restrictedCreators);
    for (const number of eligible) next.add(number);
    const added = eligible.filter(number => !restrictedCreators.has(number));
    if (added.length) await persist(next);
    return { added: added.length > 0, numbers: added };
}
export async function removeRestrictedCreator(actorId, targetIds) {
    if (!isRootCreator(actorId)) throw new Error('Only a protected root creator can manage restricted creator roles.');
    await initializeRestrictedCreatorRegistry();
    const numbers = [...new Set((Array.isArray(targetIds) ? targetIds : [targetIds]).map(cleanNumber).filter(number => /^\d{8,15}$/.test(number)))];
    const next = new Set(restrictedCreators);
    const removed = numbers.filter(number => !isRootCreator(number) && next.delete(number));
    if (removed.length) await persist(next);
    return { removed: removed.length > 0, numbers: removed };
}
