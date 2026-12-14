export function normalizeConversationParticipant(senderId) {
    return String(senderId || '').trim().replace(/:\d+(?=@)/, '');
}

export function getConversationMemoryKey({ chatId, senderId, isGroup }) {
    const chat = String(chatId || '').trim();
    const participant = normalizeConversationParticipant(senderId);
    if (!chat) return null;
    if (isGroup) return participant ? `group:${chat}:user:${participant}` : null;
    return `dm:${participant || chat}`;
}

export function createKeyedSerialExecutor() {
    const pending = new Map();
    return async function run(key, task) {
        const scope = String(key || '');
        if (!scope) throw new Error('A conversation scope key is required');
        const previous = pending.get(scope) || Promise.resolve();
        let release;
        const current = new Promise(resolve => { release = resolve; });
        pending.set(scope, current);
        await previous.catch(() => {});
        try {
            return await task();
        } finally {
            release();
            if (pending.get(scope) === current) pending.delete(scope);
        }
    };
}


export function getCachedConversationHistory(messages, loaded, key) {
    if (!loaded.has(key) || !messages.has(key)) return undefined;
    const history = messages.get(key);
    messages.delete(key);
    messages.set(key, history);
    loaded.delete(key);
    loaded.add(key);
    return history;
}

export function setCachedConversationHistory(messages, loaded, key, history, maxEntries = 1000) {
    messages.delete(key);
    messages.set(key, history);
    loaded.delete(key);
    loaded.add(key);
    while (messages.size > maxEntries || loaded.size > maxEntries) {
        const oldestKey = loaded.values().next().value;
        if (oldestKey === undefined) break;
        loaded.delete(oldestKey);
        messages.delete(oldestKey);
    }
    return history;
}

/**
 * Carry history only for clear follow-ups. Standalone questions and tasks
 * start with a clean context so an older topic cannot displace the new message.
 */
export function shouldUseConversationHistory(currentMessage, history = []) {
    const query = String(currentMessage || '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (!query || !Array.isArray(history) || history.length === 0) return false;
    const explicitFollowup = /^(?:why\??|how so\??|what do you mean(?: by that)?\??|explain (?:that|it)\b|tell me more\b|go on\b|continue\b|and then\??|what about (?:it|that|them|the other one|the first one|the second one)\b|which one\??|the (?:first|second|third|last) one\b|that one\b|this one\b|do that\b|same thing\b|expand on (?:that|it)\b)/i.test(query);
    if (explicitFollowup) return true;
    const shortAnswer = /^(?:yes(?: please)?|yeah(?: please)?|yep|yup|no(?: thanks)?|nope|nah|sure|okay|ok|please do|go ahead|the first|the second|the third|option [123])(?:[.! ]*)$/i.test(query);
    if (!shortAnswer) return false;
    const lastAssistantTurn = [...history].reverse().find(item => /^(?:forge bot|assistant|bot)$/i.test(String(item?.name || '').trim()));
    return /\?\s*$/.test(String(lastAssistantTurn?.text || ''));
}
