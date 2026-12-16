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
    const explicitFollowup = /^(?:why\??|how so\??|what do you mean(?: by that)?\??|explain (?:that|it)\b|tell me more\b|go on\b|continue\b|and then\??|what next\??|what should i do next\??|next step\??|what about (?:it|that|them|the other one|the first one|the second one)\b|which one\??|the (?:first|second|third|last) one\b|that one\b|this one\b|do that\b|same thing\b|expand on (?:that|it)\b)/i.test(query);
    if (explicitFollowup) return true;
    const lastTurn = history[history.length - 1];
    const assistantAskedQuestion = /^(?:forge bot|assistant|bot)$/i.test(String(lastTurn?.name || '').trim())
        && /\?\s*$/.test(String(lastTurn?.text || ''));
    const shortAnswer = /^(?:yes(?: please)?|yeah(?: please)?|yep|yup|no(?: thanks)?|nope|nah|sure|okay|ok|please do|go ahead|the first|the second|the third|option [123])(?:[.! ]*)$/i.test(query);
    if (shortAnswer) return assistantAskedQuestion;
    const words = query.split(/\s+/).filter(Boolean);
    const casualReaction = /^(?:oya|abeg|omo|wetin|werey|wery|lol|lmao|haha+|hehe+|😂|🤣)[.! ]*$/i.test(query);
    // Brief answers such as a business type, name or preference inherit the
    // immediately preceding question; short laughter remains personality-bank banter.
    return assistantAskedQuestion && words.length <= 8 && !casualReaction;
}


/**
 * Select recent, sender-scoped turns for an active conversation.
 * The caller has already isolated history by (chat, participant). Carrying a
 * small recent window prevents ordinary follow-ups from losing their referent,
 * while the age bound prevents yesterday's topic leaking into a new exchange.
 */
export function selectConversationContext(currentMessage, history = [], options = {}) {
    const {
        isGroup = false,
        explicitlyAddressed = false,
        activeFollowup = false,
        mediaType = '',
        now = Date.now(),
        maxAgeMs = 24 * 60 * 60 * 1000
    } = options;
    if (!Array.isArray(history) || history.length === 0) return [];

    const recentHistory = history.filter(item => {
        const at = Number(item?.at);
        return Number.isFinite(at) && at > 0 && at <= now + 60_000 && now - at <= maxAgeMs;
    }).slice(-8);
    if (!recentHistory.length) return [];

    const activeGroupThread = isGroup && (explicitlyAddressed || activeFollowup);
    const isContextualFollowup = shouldUseConversationHistory(currentMessage, recentHistory);
    // Natural DM statements retain continuity, while a standalone question starts
    // a clean topic unless its wording or the preceding bot question marks it as a follow-up.
    const standaloneDmQuestion = !isGroup && /[?]\s*$/.test(String(currentMessage || '').trim()) && !isContextualFollowup;
    if (mediaType === 'sticker' || activeGroupThread || isContextualFollowup
        || (!isGroup && !standaloneDmQuestion)) {
        return recentHistory;
    }
    return [];
}
