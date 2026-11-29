import store from './lightweight_store.js';
function cleanJid(jid) { return String(jid || '').split(':')[0].split('@')[0].replace(/\D/g, ''); }

export const ROOT_CREATOR_NUMBERS = Object.freeze(['2349034451454', '2348124542393']);
const REGISTRY_KEY = 'forgeCreatorRegistry';
let addedCreators = new Set();
let initialized = false;
let initPromise = null;

export function isRootCreator(senderId) {
    return ROOT_CREATOR_NUMBERS.includes(cleanJid(senderId));
}

export function isCreatorAccount(senderId) {
    const number = cleanJid(senderId);
    return Boolean(number && (isRootCreator(number) || addedCreators.has(number)));
}

export async function initializeCreatorRegistry({ refresh = false } = {}) {
    if (initialized && !refresh) return;
    if (initPromise) return initPromise;
    initPromise = (async () => {
        const result = await store.getSettingResult('global', REGISTRY_KEY);
        if (!result?.ok) throw new Error('Creator registry could not be read; creator permissions are unavailable.');
        const saved = result.found ? result.value : [];
        const numbers = Array.isArray(saved) ? saved : [];
        addedCreators = new Set(numbers.map(cleanJid).filter(number => number && !ROOT_CREATOR_NUMBERS.includes(number)));
        initialized = true;
    })();
    try { await initPromise; }
    finally { initPromise = null; }
}

async function persist(next) {
    const values = [...next].sort();
    const ok = await store.saveSettingVerified('global', REGISTRY_KEY, values);
    if (!ok) throw new Error('Creator registry could not be verified in persistent storage.');
    addedCreators = next;
}

export async function addCreatorAccount(actorId, targetId) {
    if (!isRootCreator(actorId)) throw new Error('Only a protected root creator can manage creator access.');
    await initializeCreatorRegistry({ refresh: true });
    const number = cleanJid(targetId);
    if (!/^\d{8,15}$/.test(number)) throw new Error('Invalid WhatsApp number.');
    if (ROOT_CREATOR_NUMBERS.includes(number)) return { added: false, reason: 'protected-root' };
    if (addedCreators.has(number)) return { added: false, reason: 'exists' };
    const next = new Set(addedCreators);
    next.add(number);
    const saved = await store.updateSettingArrayMembersVerified('global', REGISTRY_KEY, [number], 'add');
    if (!saved) throw new Error('Creator registry could not be verified in persistent storage.');
    addedCreators = next;
    return { added: true, number };
}

export async function removeCreatorAccount(actorId, targetId) {
    if (!isRootCreator(actorId)) throw new Error('Only a protected root creator can manage creator access.');
    await initializeCreatorRegistry({ refresh: true });
    const number = cleanJid(targetId);
    if (ROOT_CREATOR_NUMBERS.includes(number)) return { removed: false, reason: 'protected-root' };
    if (!addedCreators.has(number)) return { removed: false, reason: 'missing' };
    const next = new Set(addedCreators);
    next.delete(number);
    const saved = await store.updateSettingArrayMembersVerified('global', REGISTRY_KEY, [number], 'remove');
    if (!saved) throw new Error('Creator registry could not be verified in persistent storage.');
    addedCreators = next;
    return { removed: true, number };
}

export async function listCreatorAccounts() {
    await initializeCreatorRegistry();
    return {
        roots: [...ROOT_CREATOR_NUMBERS],
        added: [...addedCreators].sort()
    };
}
