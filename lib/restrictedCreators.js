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
export async function initializeRestrictedCreatorRegistry({ refresh = false } = {}) {
    if (initialized && !refresh) return;
    if (initPromise) return initPromise;
    initPromise = (async () => {
        const result = await store.getSettingResult('global', SETTING_KEY);
        if (!result?.ok) {
            throw new Error('Restricted-creator permissions could not be read. Access is denied until storage is available.');
        }
        const saved = result.found ? result.value : [];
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
    await initializeRestrictedCreatorRegistry({ refresh: true });
    const numbers = [...new Set((Array.isArray(targetIds) ? targetIds : [targetIds]).map(cleanNumber).filter(number => /^\d{8,15}$/.test(number)))];
    if (!numbers.length) throw new Error('Invalid WhatsApp number.');
    if (numbers.some(isRootCreator)) return { added: false, reason: 'protected-root' };
    const eligible = numbers;
    const next = new Set(restrictedCreators);
    for (const number of eligible) next.add(number);
    const added = eligible.filter(number => !restrictedCreators.has(number));
    if (added.length) {
        const saved = await store.updateSettingArrayMembersVerified('global', SETTING_KEY, added, 'add');
        if (!saved) throw new Error('Restricted creator access could not be verified in persistent storage.');
        restrictedCreators = next;
    }
    return { added: added.length > 0, numbers: added };
}
export async function removeRestrictedCreator(actorId, targetIds) {
    if (!isRootCreator(actorId)) throw new Error('Only a protected root creator can manage restricted creator roles.');
    await initializeRestrictedCreatorRegistry({ refresh: true });
    const numbers = [...new Set((Array.isArray(targetIds) ? targetIds : [targetIds]).map(cleanNumber).filter(number => /^\d{8,15}$/.test(number)))];
    const next = new Set(restrictedCreators);
    const removed = numbers.filter(number => !isRootCreator(number) && next.delete(number));
    if (removed.length) {
        const saved = await store.updateSettingArrayMembersVerified('global', SETTING_KEY, removed, 'remove');
        if (!saved) throw new Error('Restricted creator access could not be verified in persistent storage.');
        restrictedCreators = next;
    }
    return { removed: removed.length > 0, numbers: removed };
}
