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
export async function addRestrictedCreator(actorId, targetId) {
    if (!isRootCreator(actorId)) throw new Error('Only a protected root creator can manage restricted creator roles.');
    await initializeRestrictedCreatorRegistry();
    const number = cleanNumber(targetId);
    if (!/^\d{8,15}$/.test(number)) throw new Error('Invalid WhatsApp number.');
    if (isRootCreator(number)) return { added: false, reason: 'protected-root' };
    if (restrictedCreators.has(number)) return { added: false, reason: 'exists' };
    const next = new Set(restrictedCreators);
    next.add(number);
    await persist(next);
    return { added: true, number };
}
export async function removeRestrictedCreator(actorId, targetId) {
    if (!isRootCreator(actorId)) throw new Error('Only a protected root creator can manage restricted creator roles.');
    await initializeRestrictedCreatorRegistry();
    const number = cleanNumber(targetId);
    if (isRootCreator(number)) return { removed: false, reason: 'protected-root' };
    if (!restrictedCreators.has(number)) return { removed: false, reason: 'missing' };
    const next = new Set(restrictedCreators);
    next.delete(number);
    await persist(next);
    return { removed: true, number };
}
