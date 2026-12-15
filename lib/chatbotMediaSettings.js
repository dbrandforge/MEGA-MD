import store from './lightweight_store.js';

const SETTINGS_KEY = 'chatbotMediaModes';

export async function getChatbotMediaModes(chatId) {
    const allModes = await store.getSetting('global', SETTINGS_KEY);
    const saved = allModes && typeof allModes === 'object' ? allModes[chatId] : null;
    return {
        stickers: saved?.stickers === true,
        voiceNotes: saved?.voiceNotes === true,
        images: saved?.images === true,
        aiVoiceReplies: saved?.aiVoiceReplies === true
    };
}

export async function setChatbotMediaMode(chatId, feature, enabled) {
    if (!['stickers', 'voiceNotes', 'images', 'aiVoiceReplies'].includes(feature)) return false;
    const allModes = await store.getSetting('global', SETTINGS_KEY);
    const modes = allModes && typeof allModes === 'object' && !Array.isArray(allModes) ? allModes : {};
    const current = modes[chatId] && typeof modes[chatId] === 'object' ? modes[chatId] : {};
    const updated = { ...current, [feature]: Boolean(enabled) };
    await store.saveSettingVerified('global', SETTINGS_KEY, { ...modes, [chatId]: updated });
    const persisted = await getChatbotMediaModes(chatId);
    return persisted[feature] === Boolean(enabled);
}


const USAGE_KEY = 'chatbotMediaUsage';
const MEDIA_COOLDOWN_MS = 12_000;
const MAX_VOICE_NOTES_PER_SENDER_PER_DAY = 20;
const MAX_VOICE_NOTES_PER_CHAT_PER_DAY = 30;
const MAX_VOICE_NOTES_GLOBAL_PER_DAY = 45;
// The music-failure sing-song fallback has its own small budget. It must not
// consume the normal Gemini voice-note allowance or be blocked by it.
const MAX_SINGING_FALLBACK_PER_SENDER_PER_DAY = 20;
const MAX_SINGING_FALLBACK_PER_CHAT_PER_DAY = 50;
const MAX_SINGING_FALLBACK_GLOBAL_PER_DAY = 100;
const rateLimits = new Map();
let usageWriteQueue = Promise.resolve();

function getWATDay(now = Date.now()) {
    return new Date(now + 60 * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * Normal voice replies share the incoming voice-note allowance. The separate
 * music-failure singing fallback is tracked under its own usage key and caps.
 */
export async function reserveMediaSlot(chatId, senderId, type, options = {}) {
    // The protected root creator may always request a spoken reply; this bypasses
    // daily voice caps without writing a false reservation into shared counters.
    if (['voiceReply', 'singingFallback'].includes(type) && options.rootCreator === true) return true;
    const operation = usageWriteQueue.then(async () => {
        const now = Date.now();
        const day = getWATDay(now);
        const isVoice = type === 'voice' || type === 'voiceReply';
        const caps = isVoice
            ? { sender: MAX_VOICE_NOTES_PER_SENDER_PER_DAY, chat: MAX_VOICE_NOTES_PER_CHAT_PER_DAY, global: MAX_VOICE_NOTES_GLOBAL_PER_DAY }
            : type === 'image'
                ? { sender: 10, chat: 20, global: 30 }
                : type === 'music'
                    ? {
                        sender: options.senderLimit === null
                            ? Infinity
                            : (Number.isFinite(options.senderLimit) ? Math.max(1, Math.floor(options.senderLimit)) : 1),
                        chat: Infinity,
                        global: Infinity
                    }
                    : type === 'singingFallback'
                        ? {
                            sender: MAX_SINGING_FALLBACK_PER_SENDER_PER_DAY,
                            chat: MAX_SINGING_FALLBACK_PER_CHAT_PER_DAY,
                            global: MAX_SINGING_FALLBACK_GLOBAL_PER_DAY
                        }
                        : { sender: 30, chat: 45, global: 75 };
        const senderKey = String(senderId || 'unknown');
        const cooldownKey = type === 'music' ? `music:${senderKey}` : `${chatId}:${senderKey}:${isVoice ? 'voice' : type}`;
        const cooldown = rateLimits.get(cooldownKey);
        if (cooldown?.day === day && now - cooldown.lastAt < MEDIA_COOLDOWN_MS) return false;

        const stored = await store.getSetting('global', USAGE_KEY);
        const usage = stored?.day === day ? stored : { day, global: {}, chats: {}, senders: {} };
        if (!usage.global || typeof usage.global !== 'object') usage.global = {};
        if (!usage.chats || typeof usage.chats !== 'object') usage.chats = {};
        if (!usage.senders || typeof usage.senders !== 'object') usage.senders = {};
        if (!usage.chats[chatId] || typeof usage.chats[chatId] !== 'object') usage.chats[chatId] = {};
        if (!usage.senders[senderKey] || typeof usage.senders[senderKey] !== 'object') {
            const legacy = Object.entries(usage.senders)
                .filter(([key, value]) => key.endsWith(`:${senderKey}`) && value && typeof value === 'object')
                .map(([, value]) => value);
            usage.senders[senderKey] = legacy.reduce((totals, item) => {
                for (const [key, count] of Object.entries(item)) totals[key] = Number(totals[key] || 0) + Number(count || 0);
                return totals;
            }, {});
        }

        const usageType = isVoice ? 'voice' : type;
        const senderCount = Number(usage.senders[senderKey][usageType] || 0);
        const chatCount = Number(usage.chats[chatId][usageType] || 0);
        const globalCount = Number(usage.global[usageType] || 0);
        if ((Number.isFinite(caps.sender) && senderCount >= caps.sender)
            || (Number.isFinite(caps.chat) && chatCount >= caps.chat)
            || (Number.isFinite(caps.global) && globalCount >= caps.global)) return false;

        usage.senders[senderKey][usageType] = senderCount + 1;
        usage.chats[chatId][usageType] = chatCount + 1;
        usage.global[usageType] = globalCount + 1;
        if (!await store.saveSettingVerified('global', USAGE_KEY, usage)) return false;
        rateLimits.set(cooldownKey, { day, lastAt: now });
        return true;
    });
    usageWriteQueue = operation.catch(() => false);
    return operation;
}

export async function releaseMediaSlot(chatId, senderId, type) {
    const operation = usageWriteQueue.then(async () => {
        const day = getWATDay();
        const senderKey = String(senderId || 'unknown');
        const usageType = type === 'voiceReply' ? 'voice' : type;
        const stored = await store.getSetting('global', USAGE_KEY);
        if (!stored || stored.day !== day) return false;
        const senderCount = Number(stored.senders?.[senderKey]?.[usageType] || 0);
        const chatCount = Number(stored.chats?.[chatId]?.[usageType] || 0);
        const globalCount = Number(stored.global?.[usageType] || 0);
        if (!senderCount || !chatCount || !globalCount) return false;
        stored.senders[senderKey][usageType] = senderCount - 1;
        stored.chats[chatId][usageType] = chatCount - 1;
        stored.global[usageType] = globalCount - 1;
        const saved = await store.saveSettingVerified('global', USAGE_KEY, stored);
        if (saved) rateLimits.delete(type === 'music' ? `music:${senderKey}` : `${chatId}:${senderKey}:${type === 'voiceReply' ? 'voice' : type}`);
        return Boolean(saved);
    });
    usageWriteQueue = operation.catch(() => false);
    return operation;
}
