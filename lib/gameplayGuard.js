import store from './lightweight_store.js';
import config from '../config.js';

const GAME_INACTIVITY_MS = 15 * 60 * 1000;

// These checks run only for explicitly addressed AI requests or game media,
// so ordinary group traffic does not create extra game-session reads.
const GAME_KEYS = Object.freeze({
    math: 'mathGame',
    trivia: 'triviaArenaV2',
    legacyTrivia: 'triviaGame',
    hangman: 'hangmanGame',
    hotseat: 'hotseatSession',
    wyr: 'wouldYouRatherSessions',
    tod: 'todSessions',
    soloTod: 'soloTruthDareSessions',
    basket: 'devilsBasketSessions',
    sudoku: 'sudokuSessions',
    chess: 'chessSessions',
    checkers: 'checkersSessions',
    pickYourSin: 'pickYourSinSessions',
    scrabble: 'scrabbleSessions',
    identify: 'partyGame_identify'
});

function activityTimestamp(session) {
    for (const key of ['lastActivityAt', 'lastActivity', 'updatedAt', 'lastMoveAt', 'lastAttemptAt', 'startedAt', 'createdAt']) {
        const value = Number(session?.[key]);
        if (Number.isFinite(value) && value > 0) return value;
    }
    return 0;
}

function isFresh(timestamp, windowMs, now) {
    const value = Number(timestamp);
    return Number.isFinite(value) && value > 0 && value <= now && now - value <= windowMs;
}

function hasRecentActivity(session, now, windowMs = GAME_INACTIVITY_MS) {
    return isFresh(activityTimestamp(session), windowMs, now);
}

function hasFutureExpiry(session, now) {
    return ['expiresAt', 'matchExpiresAt'].some(key => {
        const value = Number(session?.[key]);
        return Number.isFinite(value) && value > now;
    });
}

export function hasActiveGameplayState(states, now = Date.now()) {
    const math = states?.math;
    if (math?.active && hasFutureExpiry(math, now)
        && (!activityTimestamp(math) || hasRecentActivity(math, now))) return true;

    const trivia = states?.trivia?.active ? states.trivia : states?.legacyTrivia;
    if (trivia?.active && hasFutureExpiry(trivia, now)
        && (!activityTimestamp(trivia) || hasRecentActivity(trivia, now))) return true;

    const hangman = states?.hangman;
    if (hangman?.status === 'active' && hasFutureExpiry(hangman, now)
        && (!activityTimestamp(hangman) || hasRecentActivity(hangman, now))) return true;

    const hotseat = states?.hotseat;
    if (hotseat?.status === 'active' && hasRecentActivity(hotseat, now)) return true;

    if (Object.values(states?.wyr || {}).some(session =>
        hasFutureExpiry(session, now) && hasRecentActivity(session, now))) return true;

    if (Object.values(states?.tod || {}).some(session =>
        session?.status === 'active' && hasRecentActivity(session, now))) return true;

    if (Object.values(states?.soloTod || {}).some(session =>
        session && hasRecentActivity(session, now))) return true;

    if (Object.values(states?.basket || {}).some(session =>
        session?.questionMessageId && session?.currentDare && hasRecentActivity(session, now))) return true;

    if (Object.values(states?.sudoku || {}).some(session =>
        session?.status === 'active' && hasRecentActivity(session, now))) return true;

    if (Object.values(states?.pickYourSin || {}).some(session =>
        session?.status === 'active' && hasRecentActivity(session, now))) return true;

    if (Object.values(states?.scrabble || {}).some(session =>
        session?.status === 'active' && hasRecentActivity(session, now))) return true;

    const identify = states?.identify;
    if (identify?.status === 'active' && hasRecentActivity(identify, now)) return true;

    if (['chess', 'checkers'].some(game => Object.values(states?.[game] || {}).some(session =>
        Object.values(session?.matches || {}).some(match =>
            match?.status === 'active' && hasRecentActivity(match, now)
        )
    ))) return true;

    return false;
}

export async function isGroupGameplayActive(chatId, hasTicTacToe = false, { failClosed = true } = {}) {
    if (!String(chatId || '').endsWith('@g.us')) return false;
    if (hasTicTacToe) return true;
    try {
        const entries = Object.entries(GAME_KEYS);
        const states = {};
        const batchSize = 3;
        const pauseBetweenBatchesMs = 75;
        for (let offset = 0; offset < entries.length; offset += batchSize) {
            const batch = entries.slice(offset, offset + batchSize);
            const values = await Promise.all(batch.map(([, settingKey]) =>
                store.getSettingOrThrow(chatId, settingKey)
            ));
            for (let index = 0; index < batch.length; index += 1) {
                states[batch[index][0]] = values[index];
            }
            if (offset + batchSize < entries.length) {
                await new Promise(resolve => setTimeout(resolve, pauseBetweenBatchesMs));
            }
        }
        return hasActiveGameplayState(states) || Boolean(hasTicTacToe);
    } catch {
        // AI protection fails closed; optional media validation fails open when
        // a game cannot be confirmed, avoiding false "active game" rejections.
        return Boolean(failClosed);
    }
}

export function isExplicitAIRequest({ text = '', message = {}, sock = {}, isAICommand = false } = {}) {
    if (isAICommand) return true;
    const body = String(text || '').trim();
    if (!body) return false;
    const context = message.message?.extendedTextMessage?.contextInfo
        || message.message?.imageMessage?.contextInfo
        || message.message?.videoMessage?.contextInfo
        || {};
    const botIds = [sock.user?.id, sock.user?.lid].filter(Boolean).map(value =>
        String(value).split(':')[0].split('@')[0]
    );
    const addressed = (context.mentionedJid || []).some(jid =>
        botIds.includes(String(jid || '').split(':')[0].split('@')[0])
    ) || (context.participant && botIds.includes(
        String(context.participant).split(':')[0].split('@')[0]
    )) || botIds.some(number => number && body.includes('@' + number));

    if (!addressed) return false;
    return /\?|\b(chatgpt|use ai|ask ai|answer this|help me answer|solve this|explain this|tell me about|define)\b|^(who|what|when|where|why|how|which|can you|could you|please explain|please tell)\b/i.test(body);
}

export function pickGameplayCheatReply() {
    const replies = [
        'Brooo, you want to cheat? 😂 The game is live. Use that brain you brought from home.',
        'Omo, so you want to outsource your answer? We see you. Play the game! 😭',
        'You created me, abi? Now you want me to help you steal points? Behave. 😂',
        'ChatGPT during gameplay? My friend, face your question. No external assistance! 🤣',
        'Ah ah! Is this a competition or an AI consultation? Answer by yourself, boss. 😭',
        'Nice try, professor. The answer must come from your head, not my server. 😂'
    ];
    return replies[Math.floor(Math.random() * replies.length)];
}
