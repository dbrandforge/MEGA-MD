import fs from 'fs';
import path from 'path';
import { dataFile } from '../lib/paths.js';
import store from '../lib/lightweight_store.js';
import { classifyIntent, pickSubstantiveReply, pickLibraryReply } from '../data/chatbotResponseLibrary.js';
import { pickPersonalityReply } from '../data/forgeBotPersonalityBank.js';
import { pickDualReply } from '../data/chatDual/dualBankSelector.js';
import { getUserGender } from './gender.js';
import { printLog } from '../lib/print.js';
import { PRIMARY_FEATURE_GROUP } from '../lib/featureGroups.js';
import { resolveIdentity, getIdentityReply, getIdentityGreeting, getIdentityAcknowledgement, getIdentityConversationContext } from '../lib/identity.js';
import { isRootCreator } from '../lib/creatorRegistry.js';
import { getIdentityClaimReply, buildGenderInteractionContext, buildTaggedPeopleContext } from '../lib/chatbotConversationEnhancements.js';
import { getDMChatbotPermission, migrateDMChatbotDefault } from '../lib/dmAccess.js';
import { isExplicitlyAddressedInGroup, hasActiveGroupFollowup, jidMatchesAnyBotIdentity, isBotNameTrigger, stripBotNameTrigger } from '../lib/chatbotAccess.js';
import { createKeyedSerialExecutor, getCachedConversationHistory, getConversationMemoryKey, setCachedConversationHistory, selectConversationContext } from '../lib/chatbotConversationMemory.js';
import { createConversationMemoryBatchWriter } from '../lib/chatbotMemoryBatchWriter.js';
import { updateUserProfileFromMessage, buildUserProfileContext, buildUserIdentityReply } from '../lib/chatbotUserProfile.js';
import { buildForgeKnowledgeContext, buildGroupConversationModeContext, getForgeKnowledgeReply } from '../lib/forgeKnowledge.js';
import { getChatbotFailureFallback } from '../lib/chatbotFailureFallback.js';
import { askFastAI, sanitizeAIResponse, sanitizeChatbotReply, isFalseVoiceCapabilityClaim, shouldUseAutomaticAI, shouldUseLiveSearchForMessage } from '../lib/aiService.js';
import { evaluateArithmetic, evaluateArithmeticFollowup, formatArithmeticAnswer } from '../lib/arithmetic.js';
import { detectMessageLanguage, getLocalizedAnswerPrefix, getLocalizedSourceSummaryFailure } from '../lib/chatbotLanguage.js';
import { isTimeSensitiveQuestion, searchLiveKnowledge, buildLiveKnowledgeContext, formatLiveKnowledgeSources, formatLiveKnowledgeEvidenceSummary, formatLiveKnowledgeUnavailable, resolveContextualBusinessFollowup } from '../lib/liveKnowledge.js';
import { isForgeGuardReplicationRequest, FORGE_GUARD_REPLICATION_REPLY } from '../lib/botProtection.js';
import { isMessageTooOld, isMessageRevoked } from '../lib/messageEventPolicy.js';
import { runWithOutboundGuard } from '../lib/messageScopedSocket.js';
import { getPickYourSinMessageContext } from '../lib/pickYourSinResponse.js';
import { shouldReplyWithVoice, isSingingRequest, extractUserLyrics, buildSongLyricsPrompt, buildSingsongFallbackText, canSendVoiceReply, generateVoiceReply } from '../lib/voiceReplies.js';
import { generateMusicTrack } from '../lib/musicGeneration.js';
import { withMediaJobLock } from '../lib/mediaJobGate.js';
import { saveGeneratedSong } from '../lib/musicLibrary.js';
import { getMusicDailyLimit, isGroupAdminParticipant, resolveMusicQuotaIdentity } from '../lib/musicQuota.js';
import { getChatbotMediaModes, reserveMediaSlot, releaseMediaSlot } from '../lib/chatbotMediaSettings.js';

const CHATBOT_AI_ENABLED = process.env.CHATBOT_AI_ENABLED === 'true';


async function sendSingsongVoiceFallback(sock, chatId, message, lyrics, senderId, reason = 'music quota unavailable', { mediaLockHeld = false } = {}) {
    const rootCreatorVoiceBypass = isRootCreator(senderId);
    const voiceSlotReserved = await reserveMediaSlot(chatId, senderId, 'singingFallback', { rootCreator: rootCreatorVoiceBypass });
    if (!voiceSlotReserved) {
        printLog('warning', '[Chatbot Music Fallback] Separate sing-song fallback allowance is exhausted.');
        return null;
    }
    const send = async () => {
        const spoken = await generateVoiceReply(buildSingsongFallbackText(lyrics), { singing: true });
        return sock.sendMessage(chatId, {
            audio: spoken.audio,
            mimetype: spoken.mimetype || 'audio/wav',
            ptt: true
        }, { quoted: message }).then(sent => {
            if (sent?.key?.id) {
                printLog('info', `[Chatbot Music Fallback] sent provider=${spoken.provider || 'groq'} mode=singsong reason=${reason} id=${sent.key.id}`);
            } else {
                printLog('warning', '[Chatbot Music Fallback] WhatsApp send resolved without a message ID; delivery is unconfirmed.');
            }
            return sent;
        });
    };
    try {
        return mediaLockHeld ? await send() : await withMediaJobLock(senderId, send);
    } catch (error) {
        if (!rootCreatorVoiceBypass) await releaseMediaSlot(chatId, senderId, 'singingFallback');
        printLog('warning', `[Chatbot Music Fallback] Orpheus singsong fallback failed: ${String(error?.message || error).slice(0, 160)}`);
        return null;
    }
}

const MONGO_URL = process.env.MONGO_URL;
const POSTGRES_URL = process.env.POSTGRES_URL;
const MYSQL_URL = process.env.MYSQL_URL;
const SQLITE_URL = process.env.DB_URL;
const HAS_DB = !!(MONGO_URL || POSTGRES_URL || MYSQL_URL || SQLITE_URL);
const USER_GROUP_DATA = dataFile('userGroupData.json');
const CHAT_MEMORY_FILE = dataFile('chatbotConversationMemory.json');
const USER_GROUP_DATA_CACHE_TTL_MS = 3000;
const MAX_CACHED_CONVERSATIONS = 1000;
let userGroupDataCache = null;
let userGroupDataCacheAt = 0;
let userGroupDataLoadPromise = null;

function cloneCachedData(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
}

// Each participant gets an independent transcript per chat. Group transcripts are never shared.
const chatMemory = { messages: new Map(), loaded: new Set() };
global.__forgeChatbotCacheStats = () => ({ histories: chatMemory.messages.size, loaded: chatMemory.loaded.size });
const runConversationSerial = createKeyedSerialExecutor();
const runLocalMemoryWriteSerial = createKeyedSerialExecutor();
const memoryBatchWriter = createConversationMemoryBatchWriter({
    intervalMs: 5 * 60 * 1000,
    safetyFlushMs: 15 * 60 * 1000,
    quietStartHour: 1,
    quietEndHour: 5,
    maxPending: MAX_CACHED_CONVERSATIONS,
    concurrency: 2,
    onError: error => console.warn('[Chatbot Memory] batch persistence deferred:', String(error?.message || error).slice(0, 160)),
    flushRecord: async (memoryKey, fresh) => {
        if (HAS_DB) {
            if (!await store.saveSettingVerified(memoryKey, MEMORY_SETTING, fresh)) {
                throw new Error('Persistent conversation memory could not be verified after batch save.');
            }
            return;
        }
        await runLocalMemoryWriteSerial('chatbot-memory-file', async () => {
            const dir = path.dirname(CHAT_MEMORY_FILE);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            let allGroups = {};
            try {
                if (fs.existsSync(CHAT_MEMORY_FILE)) {
                    const parsed = JSON.parse(fs.readFileSync(CHAT_MEMORY_FILE, 'utf8'));
                    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) allGroups = parsed;
                }
            } catch (readError) {
                throw new Error(`Existing conversation memory file could not be read safely: ${readError.message}`);
            }
            allGroups[memoryKey] = fresh;
            const tempFile = CHAT_MEMORY_FILE + '.tmp';
            fs.writeFileSync(tempFile, JSON.stringify(allGroups));
            fs.renameSync(tempFile, CHAT_MEMORY_FILE);
        });
    }
});
const MEMORY_SETTING = 'chatbotConversationMemory';
const MAX_HISTORY_MESSAGES = 16;
const MAX_HISTORY_AGE_MS = 7 * 24 * 60 * 60 * 1000;
// A participant may continue their own group conversation without re-tagging for 10 minutes.
const GROUP_FOLLOWUP_WINDOW_MS = 10 * 60 * 1000;

export function getLagosClockContext(now = new Date()) {
    const date = new Intl.DateTimeFormat('en-NG', {
        timeZone: 'Africa/Lagos', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    }).format(now);
    const time = new Intl.DateTimeFormat('en-NG', {
        timeZone: 'Africa/Lagos', hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true
    }).format(now);
    return `AUTHORITATIVE CURRENT LOCAL TIME: ${date}, ${time} WAT (UTC+1), Africa/Lagos. Use this timestamp for all relative time references and greetings. Never infer the weekday or time from conversation history. If the user says a different time, treat their statement as their local context rather than replacing this system clock.`;
}

export function getLagosClockReply(query, now = new Date(), language = 'english') {
    const text = String(query || '').toLowerCase();
    const asksDate = /\b(today'?s date|date today|current date|what date is it|wetin be today's date)\b/.test(text) || /ọjọ́ mélòó ni/i.test(text);
    const asksTime = /\b(current time|time now|what time is it|time in lagos|time for lagos|wetin be the time|clock)\b/.test(text) || /àkókò mélòó|àkókò ni/i.test(text);
    if (!asksDate && !asksTime) return null;
    const date = new Intl.DateTimeFormat(language === 'yoruba' ? 'yo-NG' : 'en-NG', {
        timeZone: 'Africa/Lagos', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    }).format(now);
    const time = new Intl.DateTimeFormat('en-NG', {
        timeZone: 'Africa/Lagos', hour: 'numeric', minute: '2-digit', hour12: true
    }).format(now);
    if (language === 'pidgin') {
        if (asksDate && asksTime) return 'Today na *' + date + '*. Time for Lagos now na *' + time + ' WAT (UTC+1)*.';
        if (asksDate) return 'Today na *' + date + '*.';
        return 'Time for Lagos, Nigeria now na *' + time + ' WAT (UTC+1)*.';
    }
    if (language === 'yoruba') {
        if (asksDate && asksTime) return 'Òní ni *' + date + '*. Àkókò ní Èkó báyìí ni *' + time + ' WAT (UTC+1)*.';
        if (asksDate) return 'Òní ni *' + date + '*.';
        return 'Àkókò ní Èkó, Nàìjíríà báyìí ni *' + time + ' WAT (UTC+1)*.';
    }
    if (asksDate && asksTime) return 'Today is *' + date + '*. The current time in Lagos is *' + time + ' WAT (UTC+1)*.';
    if (asksDate) return 'Today is *' + date + '*.';
    return 'The current time in Lagos, Nigeria is *' + time + ' WAT (UTC+1)*.';
}

export async function loadUserGroupData() {
    const now = Date.now();
    if (userGroupDataCache && now - userGroupDataCacheAt < USER_GROUP_DATA_CACHE_TTL_MS) {
        return cloneCachedData(userGroupDataCache);
    }
    if (userGroupDataLoadPromise) return cloneCachedData(await userGroupDataLoadPromise);
    userGroupDataLoadPromise = (async () => {
        let data;
        if (HAS_DB) {
            const result = await store.getSettingResult('global', 'userGroupData');
            if (!result?.ok) throw new Error('Chatbot access registry could not be read; refusing to replace it with defaults.');
            data = result.found ? result.value : null;
        } else {
            try {
                data = JSON.parse(fs.readFileSync(USER_GROUP_DATA, 'utf-8'));
            } catch (error) {
                if (error.code !== 'ENOENT') throw error;
                data = null;
            }
        }
        if (!data || typeof data !== 'object') data = { chatbot: {} };
        if (!data.chatbot || typeof data.chatbot !== 'object') data.chatbot = {};
        if (!data.chatbotDM || typeof data.chatbotDM !== 'object') data.chatbotDM = {};
        if (migrateDMChatbotDefault(data) && !await saveUserGroupData(data)) {
            console.warn('[Chatbot] Could not persist the new DM-default-off migration.');
        }
        userGroupDataCache = cloneCachedData(data);
        userGroupDataCacheAt = Date.now();
        return data;
    })();
    try {
        return cloneCachedData(await userGroupDataLoadPromise);
    } finally {
        userGroupDataLoadPromise = null;
    }
}

export async function saveUserGroupData(data) {
    try {
        let saved = false;
        if (HAS_DB) {
            saved = await store.saveSettingVerified('global', 'userGroupData', data);
        } else {
            const dir = path.dirname(USER_GROUP_DATA);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(USER_GROUP_DATA, JSON.stringify(data, null, 2));
            saved = true;
        }
        if (saved) {
            userGroupDataCache = cloneCachedData(data);
            userGroupDataCacheAt = Date.now();
        } else {
            userGroupDataCache = null;
            userGroupDataCacheAt = 0;
        }
        return saved;
    } catch (error) {
        userGroupDataCache = null;
        userGroupDataCacheAt = 0;
        console.error('[Chatbot] Could not save user/group settings:', error.message);
        return false;
    }
}

export async function isChatbotEnabledForMessage(chatId, senderId) {
    const data = await loadUserGroupData();
    if (!data.chatbot || typeof data.chatbot !== 'object') data.chatbot = {};
    if (String(chatId || '').endsWith('@g.us')) {
        const TARGET = PRIMARY_FEATURE_GROUP;
        if (chatId === TARGET && data.chatbot[chatId] === undefined) {
            data.chatbot[chatId] = true;
            await saveUserGroupData(data);
        }
        return data.chatbot[chatId] === true;
    }
    return getDMChatbotPermission(data, senderId, chatId);
}


async function loadChatHistory(memoryKey, legacyDirectChatId = null, allowPersistentMemory = true) {
    if (!allowPersistentMemory) {
        setCachedConversationHistory(chatMemory.messages, chatMemory.loaded, memoryKey, [], MAX_CACHED_CONVERSATIONS);
        return [];
    }
    const cachedHistory = getCachedConversationHistory(chatMemory.messages, chatMemory.loaded, memoryKey);
    if (cachedHistory !== undefined) return cachedHistory;
    let history = [];
    if (HAS_DB) {
        const saved = await store.getSettingOrThrow(memoryKey, MEMORY_SETTING);
        history = Array.isArray(saved) ? saved : (Array.isArray(saved?.[memoryKey]) ? saved[memoryKey] : []);
        // A one-to-one DM has an unambiguous legacy owner, so it can be migrated.
        // Old group transcripts mixed several participants and must never be imported.
        if (!history.length && legacyDirectChatId) {
            const legacyDirect = await store.getSettingOrThrow(legacyDirectChatId, MEMORY_SETTING);
            history = Array.isArray(legacyDirect) ? legacyDirect
                : (Array.isArray(legacyDirect?.[legacyDirectChatId]) ? legacyDirect[legacyDirectChatId] : []);
            if (!history.length) {
                const legacyGlobal = await store.getSettingOrThrow('global', MEMORY_SETTING);
                if (Array.isArray(legacyGlobal?.[legacyDirectChatId])) history = legacyGlobal[legacyDirectChatId];
            }
        }
    } else if (fs.existsSync(CHAT_MEMORY_FILE)) {
        const saved = JSON.parse(fs.readFileSync(CHAT_MEMORY_FILE, 'utf8'));
        history = Array.isArray(saved?.[memoryKey]) ? saved[memoryKey]
            : (legacyDirectChatId && Array.isArray(saved?.[legacyDirectChatId]) ? saved[legacyDirectChatId] : []);
    }
    const fresh = history
        .filter(item => item && typeof item.text === 'string' &&
            (Number.isFinite(Number(item.at)) && Number(item.at) > 0 &&
            Date.now() - Number(item.at) >= -60_000 && Date.now() - Number(item.at) <= MAX_HISTORY_AGE_MS))
        .slice(-MAX_HISTORY_MESSAGES);
    setCachedConversationHistory(chatMemory.messages, chatMemory.loaded, memoryKey, fresh, MAX_CACHED_CONVERSATIONS);
    return fresh;
}

async function saveChatHistory(memoryKey, history, allowPersistentMemory = true) {
    if (!allowPersistentMemory) {
        setCachedConversationHistory(chatMemory.messages, chatMemory.loaded, memoryKey, [], MAX_CACHED_CONVERSATIONS);
        return;
    }
    const fresh = history
        .filter(item => item && typeof item.text === 'string' &&
            (!item.at || Date.now() - item.at <= MAX_HISTORY_AGE_MS))
        .slice(-MAX_HISTORY_MESSAGES);
    // Keep the newest per-person snapshot in a bounded RAM queue. Persistence
    // is coalesced and flushed in batches instead of writing on every turn.
    memoryBatchWriter.enqueue(memoryKey, fresh);
    setCachedConversationHistory(chatMemory.messages, chatMemory.loaded, memoryKey, fresh, MAX_CACHED_CONVERSATIONS);
}

// Serialize turns per person/chat. Different group members remain fully independent.
export async function handleChatbotResponse(sock, chatId, message, userMessage, senderId) {
    const isGroup = String(chatId || '').endsWith('@g.us');
    const participantId = senderId || message?.key?.participant || (!isGroup ? chatId : '');
    const memoryKey = getConversationMemoryKey({ chatId, senderId: participantId, isGroup });
    if (!memoryKey) {
        console.warn('[Chatbot] Skipping group response because the sender identity could not be resolved.');
        return;
    }
    return runConversationSerial(memoryKey, () =>
        handleChatbotResponseForConversation(sock, chatId, message, userMessage, participantId, memoryKey)
    );
}

// Live replies are selected locally from the curated personality bank.
async function handleChatbotResponseForConversation(sock, chatId, message, userMessage, senderId, memoryKey) {
    if (isMessageTooOld(message) || isMessageRevoked(message)) {
        printLog('info', '[Chatbot] Skipped expired or revoked queued turn before context generation.');
        return;
    }
    const data = await loadUserGroupData();
    const isGroup = chatId.endsWith('@g.us');
    if (!data.chatbot) data.chatbot = {};
    if (!data.chatbotDM) data.chatbotDM = {};
    const identity = resolveIdentity(senderId);
    if (isGroup) {
        const TARGET = '120363405434471171@g.us';
        if (chatId === TARGET && data.chatbot[chatId] === undefined) {
            data.chatbot[chatId] = true;
            await saveUserGroupData(data);
        }
        if (data.chatbot[chatId] !== true) return;
    } else if (!getDMChatbotPermission(data, senderId, chatId)) {
        return;
    }

    try {
        const botId = sock.user?.id || '';
        const botNumber = botId.split(':')[0];
        const botLid = sock.user?.lid || '';
        const botJids = [botId, `${botNumber}@s.whatsapp.net`, botLid].filter(Boolean);

        const contextInfo = getPickYourSinMessageContext(message);
        const mentioned = contextInfo.mentionedJid || [];
        let isMention = false;
        for (const mentionedJid of mentioned) {
            if (await jidMatchesAnyBotIdentity(mentionedJid, botJids, sock)) {
                isMention = true;
                break;
            }
        }
        if (!isMention && botNumber) isMention = userMessage.includes(`@${botNumber}`);
        const nameTrigger = isBotNameTrigger(userMessage);

        // Record normal messages as well, so a later mention can refer to the group discussion.
        const originalText = message.message?.conversation
            || message.message?.extendedTextMessage?.text
            || message.message?.imageMessage?.caption
            || message.message?.videoMessage?.caption
            || '';
        const cleanForHistory = stripBotNameTrigger(originalText
            .replace(botNumber ? new RegExp(`@${botNumber}`, 'g') : /$^/, '')
            .trim());

        const quotedMessage = contextInfo.quotedMessage || {};
        const quotedText = quotedMessage.conversation
            || quotedMessage.extendedTextMessage?.text
            || quotedMessage.imageMessage?.caption
            || quotedMessage.videoMessage?.caption
            || '';
        const mediaContext = String(message?.mediaContext || '').trim().slice(0, 1200);
        const isStickerMedia = message?.mediaType === 'sticker';
        const chatbotQuery = mediaContext
            ? `${cleanForHistory}\n${mediaContext}`
            : (quotedText && /^(answer this|answer|explain this|tell me about this|what about this|help me with this)[.!?\s👇]*$/i.test(cleanForHistory)
                ? `The user is asking you to answer the following quoted message: "${String(quotedText).slice(0, 1500)}". Their instruction: ${cleanForHistory}`
                : cleanForHistory);
        const musicRequested = isSingingRequest(cleanForHistory);
        const voiceRequested = !musicRequested && shouldReplyWithVoice(cleanForHistory, message?.mediaType);
        const userLyrics = musicRequested ? extractUserLyrics(cleanForHistory) : '';
        const responseQuery = musicRequested
            ? buildSongLyricsPrompt(cleanForHistory, userLyrics)
            : voiceRequested
                ? `Answer the user's request in clear, natural standard English only. Do not use Nigerian Pidgin, slang, Yoruba, Igbo, or code-switching. Keep it concise and suitable for speech, under 700 characters. Request: ${chatbotQuery}`
                : chatbotQuery;

        if (!cleanForHistory) return;
        // Decide whether a group message is actually part of a Forge Guard conversation
        // before loading or mutating any persistent memory. Ordinary group chatter must
        // not create profiles, roster snapshots, or database reads/writes.
        const quotedParticipant = contextInfo.participant || contextInfo.participantAlt || '';
        const quotedParticipants = [contextInfo.participant, contextInfo.participantAlt].filter(Boolean);
        let isReplyToBot = false;
        if (isGroup) {
            for (const quotedJid of quotedParticipants) {
                if (await jidMatchesAnyBotIdentity(quotedJid, botJids, sock)) {
                    isReplyToBot = true;
                    break;
                }
            }
        }
        const explicitlyAddressed = isGroup && isExplicitlyAddressedInGroup({
            isMention: isMention || nameTrigger,
            isReplyToBot,
            quotedParticipant,
            botJids
        });

        let history;
        let activeFollowup = false;
        if (isGroup && !explicitlyAddressed) {
            // Only an already-loaded, recently active transcript can qualify for a
            // follow-up. Never hit MongoDB just to inspect every unaddressed group post.
            const cachedHistory = getCachedConversationHistory(chatMemory.messages, chatMemory.loaded, memoryKey);
            if (!cachedHistory || !hasActiveGroupFollowup(cachedHistory, Date.now(), GROUP_FOLLOWUP_WINDOW_MS, cleanForHistory)) {
                return;
            }
            history = cachedHistory;
            activeFollowup = true;
        } else {
            // Explicitly addressed messages and enabled DMs may load their own transcript.
            // Group history remains isolated by (group, participant).
            history = await loadChatHistory(memoryKey, isGroup ? null : chatId, true);
        }

        if (isGroup) {
            console.info(`[Chatbot Group] accepted mention=${isMention} name_trigger=${nameTrigger} reply_to_bot=${isReplyToBot} followup=${activeFollowup}`);
        }

        // Profile facts and group continuity are captured only for people actively
        // conversing with Forge Guard, never for every member's ordinary group chatter.
        const profileLanguage = detectMessageLanguage(cleanForHistory, history);
        const profileSourceText = [
            cleanForHistory,
            ...history.filter(item => item.name !== 'Forge Bot').map(item => item.text)
        ].join(String.fromCharCode(10));
        const userProfile = (!identity || message.key.fromMe) ? null
            : await updateUserProfileFromMessage(senderId, profileSourceText, { language: profileLanguage, scopeChatId: isGroup ? chatId : null });
        const userProfileContext = buildUserProfileContext(userProfile);

        // Keep ownership/build inquiries about this specific bot out of the AI
        // context in both DMs and addressed group conversations.
        if (isForgeGuardReplicationRequest(chatbotQuery)) {
            if (isMessageTooOld(message) || isMessageRevoked(message)) {
                printLog('warning', '[Chatbot] Suppressed expired or revoked reply before send.');
                return;
            }
            await sock.sendMessage(chatId, { text: FORGE_GUARD_REPLICATION_REPLY }, { quoted: message });
            history.push({ name: message.pushName || 'You', text: cleanForHistory.slice(0, 500), at: Date.now() });
            history.push({ name: 'Forge Bot', text: FORGE_GUARD_REPLICATION_REPLY, at: Date.now() });
            if (history.length > MAX_HISTORY_MESSAGES) history.splice(0, history.length - MAX_HISTORY_MESSAGES);
            await saveChatHistory(memoryKey, history, true);
            console.info('[Chatbot Protection] handled Forge Guard replication inquiry.');
            return;
        }

        const groupContinuityContext = '';
        const groupProfile = isGroup ? await store.getSettingOrThrow(chatId, 'forgeGuardGroupProfile').catch(() => null) : null;
        const conversationModeContext = buildGroupConversationModeContext(groupProfile, chatId);
        const forgeKnowledgeContext = buildForgeKnowledgeContext(chatbotQuery, identity);
        let registeredGender = null;
        try { registeredGender = await getUserGender(senderId); } catch {}
        const genderInteractionContext = buildGenderInteractionContext(registeredGender);
        const taggedPeopleContext = buildTaggedPeopleContext(mentioned, sock.store?.contacts, senderId, botJids);
        const identityConversationContext = getIdentityConversationContext(identity);
        const combinedProfileContext = [userProfileContext, groupContinuityContext, conversationModeContext, forgeKnowledgeContext, genderInteractionContext, taggedPeopleContext, identityConversationContext].filter(Boolean).join(String.fromCharCode(10, 10));
        if (!message.key.fromMe) {
            history.push({
                name: message.pushName || 'You',
                text: cleanForHistory.slice(0, 500),
                at: Date.now()
            });
            if (history.length > MAX_HISTORY_MESSAGES) history.splice(0, history.length - MAX_HISTORY_MESSAGES);
        }

        const languageInput = quotedText && /^(answer this|answer|explain this|tell me about this|what about this|help me with this)[.!?\s👇]*$/i.test(cleanForHistory) ? quotedText : cleanForHistory;
        const priorTurns = history.slice(0, -1).slice(-8);
        const contextualPriorTurns = selectConversationContext(cleanForHistory, priorTurns, {
            isGroup,
            explicitlyAddressed,
            activeFollowup,
            mediaType: message?.mediaType,
            now: Date.now()
        });
        const responseLanguage = musicRequested ? 'english' : detectMessageLanguage(languageInput, contextualPriorTurns);
        const arithmeticValue = evaluateArithmetic(chatbotQuery) ?? evaluateArithmeticFollowup(chatbotQuery, contextualPriorTurns);
        const arithmeticReply = arithmeticValue === null ? null : getLocalizedAnswerPrefix(responseLanguage) + ' *' + formatArithmeticAnswer(arithmeticValue) + '*.';
        const clockReply = getLagosClockReply(chatbotQuery, new Date(), responseLanguage);
        const identityReply = responseLanguage === 'english' ? getIdentityReply(cleanForHistory, undefined, identity) : null;
        // Creator/Queen arrival greetings are for a fresh direct call, not every follow-up turn.
        const identityGreeting = responseLanguage === 'english' ? getIdentityGreeting(cleanForHistory, identity) : null;

        // Identity-specific replies take priority over the general personality bank.
        // Creator/VIP recognition never grants permissions; authorization remains in the command handler.
        const previousBotTurn = [...history].reverse().find(item => item.name === 'Forge Bot') || null;
        const previousBotReply = previousBotTurn?.text || '';
        const rawDisplayName = String(message.pushName || sock.store?.contacts?.[senderId]?.name || '').trim().slice(0, 60);
        const rememberedBusinesses = (userProfile?.businesses || []).map(item => String(item?.value || item?.name || item).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
        const normalizedDisplayName = rawDisplayName.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        const displayName = userProfile?.preferredName || (normalizedDisplayName && rememberedBusinesses.includes(normalizedDisplayName) ? '' : rawDisplayName);
        const asksWhoAmI = /\bwho am i\b|\bwhat do you know about me\b|\bdescribe me\b/i.test(cleanForHistory);
        const profileIdentityReply = asksWhoAmI && !identity ? buildUserIdentityReply(userProfile, displayName) : null;
        const forgeKnowledgeReply = getForgeKnowledgeReply(chatbotQuery);
        const identityClaimReply = getIdentityClaimReply(cleanForHistory, identity);
        let response = musicRequested ? null : identityClaimReply || arithmeticReply || clockReply || identityReply || identityGreeting || profileIdentityReply || forgeKnowledgeReply;
        if (!response) {
            // Current facts must be grounded in fresh search evidence, never a dated local answer bank.
            const contextualLiveQuery = resolveContextualBusinessFollowup(chatbotQuery, contextualPriorTurns);
            if (shouldUseLiveSearchForMessage(message) && CHATBOT_AI_ENABLED && (isTimeSensitiveQuestion(chatbotQuery) || contextualLiveQuery)) {
                const liveStartedAt = Date.now();
                const liveResult = await searchLiveKnowledge(contextualLiveQuery || chatbotQuery, { timeoutMs: 5000 });
                if (!liveResult.ok) {
                    response = formatLiveKnowledgeUnavailable(contextualLiveQuery || chatbotQuery, responseLanguage);
                    console.info(`[Chatbot Live] outcome=unavailable reason=${liveResult.reason} latency_ms=${Date.now() - liveStartedAt}`);
                } else {
                    try {
                        const liveReply = await askFastAI(responseQuery, {
                            timeoutMs: 7500,
                            history: contextualPriorTurns,
                            liveContext: [getLagosClockContext(new Date()), buildLiveKnowledgeContext(liveResult), combinedProfileContext].filter(Boolean).join(String.fromCharCode(10, 10)),
                            language: responseLanguage,
                            responseMode: voiceRequested ? 'voice' : 'conversation',
                            creatorMode: isRootCreator(senderId)
                        });
                        response = sanitizeAIResponse(liveReply, responseQuery) + formatLiveKnowledgeSources(liveResult, new Date(), responseLanguage);
                        console.info(`[Chatbot Live] outcome=success sources=${liveResult.results.length} cached=${liveResult.cached} latency_ms=${Date.now() - liveStartedAt}`);
                    } catch (error) {
                        response = formatLiveKnowledgeEvidenceSummary(liveResult, responseLanguage) || getLocalizedSourceSummaryFailure(responseLanguage);
                        response += formatLiveKnowledgeSources(liveResult, new Date(), responseLanguage);
                        const reason = String(error?.code || error?.message || 'unknown').slice(0, 80).replaceAll(String.fromCharCode(10), ' ').replaceAll(String.fromCharCode(13), ' ');
                        console.warn(`[Chatbot Live] outcome=summary_fallback reason=${reason} latency_ms=${Date.now() - liveStartedAt}`);
                    }
                }
            } else {
            const intent = classifyIntent(chatbotQuery);
            const substantiveReply = pickSubstantiveReply(chatbotQuery, contextualPriorTurns.map(item => item.text));
            // Exact knowledge-bank matches outrank broad topic banks and contextual suggestions.
            // This prevents a new definition or financial question inheriting an old topic.
            const libraryReply = pickLibraryReply(chatbotQuery, contextualPriorTurns.length ? previousBotReply : '');
            // ChatDual handles relevant advice-shaped/contextual intents; personality bank remains the fallback.
            // Gemini is the primary conversation engine while enabled. The system prompt
            // preserves Forge Guard's personality; curated banks remain available
            // as the non-AI fallback and never intercept an active Gemini turn.
            const needsKnowledgeAnswer = CHATBOT_AI_ENABLED || shouldUseAutomaticAI(chatbotQuery, intent, contextualPriorTurns);

            // Never let a deterministic topic/personality bank replace a genuine
            // question. This keeps the AI path general-purpose rather than sample-specific.
            const dualResponse = needsKnowledgeAnswer ? null
                : (substantiveReply || libraryReply || pickDualReply(chatbotQuery, {
                    chatId: memoryKey,
                    previousReply: previousBotReply,
                    intent,
                    context: history.slice(-8).map(item => item.text),
                    responseMode: 'reasoned'
                }));
            response = needsKnowledgeAnswer ? null : (dualResponse || pickPersonalityReply(chatbotQuery, {
                chatId: memoryKey,
                previousReply: previousBotReply,
                gender: registeredGender,
                identityRole: identity?.role,
                history
            }));

            if (needsKnowledgeAnswer) {
                if (CHATBOT_AI_ENABLED) {
                    const aiStartedAt = Date.now();
                    try {
                        response = sanitizeAIResponse(await askFastAI(responseQuery, {
                            timeoutMs: 7500,
                            history: contextualPriorTurns,
                            liveContext: [getLagosClockContext(new Date()), combinedProfileContext].filter(Boolean).join(String.fromCharCode(10, 10)),
                            language: responseLanguage,
                            responseMode: isStickerMedia ? 'sticker' : voiceRequested ? 'voice' : 'conversation',
                            creatorMode: isRootCreator(senderId)
                        }), responseQuery);
                        console.info(`[Chatbot AI] outcome=success latency_ms=${Date.now() - aiStartedAt}`);
                    } catch (error) {
                        response = getChatbotFailureFallback(chatbotQuery, { language: responseLanguage, intent, chatId, previousReply: contextualPriorTurns.length ? previousBotTurn?.text : '', gender: registeredGender, identityRole: identity?.role });
                        const reason = String(error?.code || error?.message || 'unknown').slice(0, 100).replaceAll(String.fromCharCode(10), ' ').replaceAll(String.fromCharCode(13), ' ');
                        console.warn(`[Chatbot AI] outcome=unavailable latency_ms=${Date.now() - aiStartedAt} reason=${reason}`);
                    }
                } else {
                    response = getChatbotFailureFallback(chatbotQuery, { language: responseLanguage, intent, chatId, previousReply: contextualPriorTurns.length ? previousBotTurn?.text : '', gender: registeredGender, identityRole: identity?.role });
                }
            }

            // Identity acknowledgement is limited to neutral social exchanges.
            // It must never override teasing, substantive questions, or contextual follow-ups.
            if (identity && !needsKnowledgeAnswer && ['greeting', 'wellbeing', 'thanks', 'agreement'].includes(intent) && Math.random() < 0.12) {
                response = getIdentityAcknowledgement(identity) + response;
            }
            }
        }
        if (voiceRequested && isFalseVoiceCapabilityClaim(response) && CHATBOT_AI_ENABLED) {
            const correctionPrompt = responseQuery + String.fromCharCode(10, 10) + 'CAPABILITY CORRECTION: Forge Guard can send WhatsApp voice notes. Do not discuss or deny this capability. Answer the user original request directly in concise, natural English, ready to be spoken.';
            try {
                response = sanitizeAIResponse(await askFastAI(correctionPrompt, {
                    timeoutMs: 7500,
                    history: contextualPriorTurns,
                    liveContext: [getLagosClockContext(new Date()), combinedProfileContext].filter(Boolean).join(String.fromCharCode(10, 10)),
                    language: responseLanguage,
                    responseMode: 'voice',
                    creatorMode: isRootCreator(senderId)
                }), correctionPrompt);
                console.info('[Chatbot Voice] corrected a false text-only capability claim before TTS delivery.');
            } catch (voiceCorrectionError) {
                printLog('warning', '[Chatbot Voice] capability correction retry failed: ' + String(voiceCorrectionError?.message || voiceCorrectionError).slice(0, 120));
            }
        }
        // Enforce clean output for every chatbot source: AI, curated banks and identity replies.
        response = sanitizeChatbotReply(response);
        // Keep media allowances visible but unobtrusive, attached to the actual reply.
        if (message?.mediaType === 'sticker') response += '\n\n🖼️ Daily sticker allowance: 30 per person per day across all chats.';
        if (message?.mediaType === 'voice' && !voiceRequested) response += '\n\n🎙️ Daily voice-note allowance: 20 per person per day across all chats.';
        const freshBotSession = !previousBotTurn || (previousBotTurn.at && Date.now() - previousBotTurn.at > GROUP_FOLLOWUP_WINDOW_MS);
        if ((isMention || nameTrigger) && freshBotSession && !identity) {
            const greeting = displayName ? `${displayName}, you’re live. Welcome aboard.` : 'You’re live. Welcome aboard.';
            response = sanitizeChatbotReply(`${greeting} ${response}`);
        }
        console.info(`[Chatbot] Reply (intent: ${classifyIntent(cleanForHistory)}, identity: ${identity?.role || 'standard'}, gender: ${registeredGender || 'unregistered'}).`);

        // AI/search/database work can outlive the inbound-message window. Recheck
        // the original WhatsApp timestamp immediately before sending, not just
        // when the message entered the queue.
        if (isMessageTooOld(message) || isMessageRevoked(message)) {
            printLog('warning', '[Chatbot] Suppressed expired or revoked reply after response generation.');
            return;
        }
        printLog('info', `[Chatbot DM] Attempting reply via destinationType=${chatId.endsWith('@lid') ? 'LID' : 'PN_or_group'}`);
        const responseChars = Array.from(response).length;
        const replacementChars = (response.match(/\uFFFD/g) || []).length;
        const controlChars = Array.from(response).filter(char => /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(char)).length;
        console.info(`[Chatbot Output Integrity] chars=${responseChars} replacement_chars=${replacementChars} control_chars=${controlChars} destination=group_or_dm`);
        const sendStartedAt = Date.now();
        let voiceReplyEnabled = voiceRequested && canSendVoiceReply({ mediaType: message?.mediaType, identityRole: identity?.role });
        if (voiceRequested) {
            try {
                const mediaModes = await getChatbotMediaModes(chatId);
                // Incoming voice notes and verified Creator requests retain spoken replies;
                // other text-originated requests obey the chat's explicit voice-mode toggle.
                voiceReplyEnabled = canSendVoiceReply({
                    mediaType: message?.mediaType,
                    aiVoiceReplies: mediaModes.aiVoiceReplies === true,
                    identityRole: identity?.role
                });
            } catch (modeError) {
                printLog('warning', `[Chatbot Voice] Could not verify voice-reply mode: ${String(modeError?.message || modeError).slice(0, 140)}`);
            }
        }
        let sentMessage;
        if (musicRequested) {
            let musicDailyLimit = null;
            let musicQuotaSenderId = senderId;
            let isGroupAdmin = false;
            if (isGroup) {
                try {
                    const groupMetadata = await sock.groupMetadata(chatId);
                    isGroupAdmin = isGroupAdminParticipant(groupMetadata, senderId);
                    musicQuotaSenderId = resolveMusicQuotaIdentity(groupMetadata, senderId) || senderId;
                } catch (metadataError) {
                    printLog('warning', `[Chatbot Music] Could not verify group role or canonical phone identity; applying member allowance: ${String(metadataError?.message || metadataError).slice(0, 120)}`);
                }
            }
            musicDailyLimit = await getMusicDailyLimit(musicQuotaSenderId, { isGroupAdmin });
            const quotaReserved = await reserveMediaSlot(chatId, musicQuotaSenderId, 'music', { senderLimit: musicDailyLimit });
            if (!quotaReserved) {
                sentMessage = await runWithOutboundGuard(sock, () => !isMessageRevoked(message), async () => {
                    let fallbackSent = await sendSingsongVoiceFallback(
                        sock, chatId, message, response, senderId,
                        musicDailyLimit === null ? 'music generator busy' : 'daily full-song allowance exhausted'
                    );
                    if (!fallbackSent) {
                        fallbackSent = await sock.sendMessage(chatId, {
                            text: response + '\n\n🎵 The full-song allowance is used or the generator is busy, and the separate Orpheus sing-song voice-note allowance is also unavailable. Here are the lyrics in text.'
                        }, { quoted: message });
                    }
                    return fallbackSent;
                });
            } else {
                let musicGenerated = false;
                let musicRequestStarted = false;
                let musicQuotaReleased = false;
                try {
                    // Hold the shared media lock through generation, archive and WhatsApp
                    // delivery. This keeps a 50 MB .play transfer from overlapping a song upload.
                    await withMediaJobLock(senderId, async () => {
                        await sock.sendMessage(chatId, {
                            text: '🎵 I’m producing an original song with vocals and instrumental backing now. This may take a little while.'
                        }, { quoted: message });
                        // Full-song jobs may take longer than the normal 180-second inbound
                        // reply window. Detach only this job's outbound sends from that age
                        // check, while still fencing socket replacement and message revocation.
                        sentMessage = await runWithOutboundGuard(sock, () => !isMessageRevoked(message), async () => {
                            try {
                                const music = await generateMusicTrack({
                                    prompt: String(cleanForHistory || 'Original Nigerian pop love song').slice(0, 900),
                                    lyrics: response,
                                    instrumental: false
                                });
                                musicGenerated = true;
                                let archivedSong = null;
                                try {
                                    archivedSong = await saveGeneratedSong({
                                        ownerId: musicQuotaSenderId,
                                        chatId,
                                        title: String(cleanForHistory || 'Original Forge Guard song').slice(0, 140),
                                        prompt: String(cleanForHistory || 'Original Nigerian pop love song').slice(0, 900),
                                        lyrics: response,
                                        provider: music.provider,
                                        audio: music.audio,
                                        mimetype: music.mimetype || 'audio/mpeg',
                                        fileName: music.fileName || 'forge-guard-original-song.mp3'
                                    });
                                    printLog('info', '[Chatbot Music] archived song id=' + archivedSong.shortId + ' bytes=' + music.audio.length);
                                } catch (archiveError) {
                                    printLog('warning', '[Chatbot Music] generated audio could not be archived: ' + String(archiveError?.message || archiveError).slice(0, 160));
                                }
                                sentMessage = await sock.sendMessage(chatId, {
                                    audio: music.audio,
                                    mimetype: music.mimetype || 'audio/mpeg',
                                    fileName: music.fileName || 'forge-guard-original-song.mp3',
                                    ptt: false,
                                    ...(archivedSong ? {
                                        caption: '🎵 Saved to your Forge Guard song library. ID: ' + archivedSong.shortId + '\\nUse .mysongs to view it or .mysongs ' + archivedSong.shortId + ' to replay it.'
                                    } : {})
                                }, { quoted: message });
                                if (sentMessage?.key?.id) {
                                    printLog('info', `[Chatbot Music] sent provider=${music.provider} bytes=${music.audio.length} id=${sentMessage.key.id}`);
                                } else {
                                    printLog('warning', '[Chatbot Music] WhatsApp audio send resolved without a message ID; delivery is unconfirmed.');
                                }
                                return sentMessage;
                            } catch (musicError) {
                                if (musicError?.providerRequestStarted) musicRequestStarted = true;
                                if (!musicGenerated && !musicRequestStarted) {
                                    await releaseMediaSlot(chatId, musicQuotaSenderId, 'music');
                                    musicQuotaReleased = true;
                                }
                                printLog('warning', `[Chatbot Music] full-song generation or delivery failed; trying Orpheus sing-song fallback: ${String(musicError?.message || musicError).slice(0, 180)}`);
                                sentMessage = await sendSingsongVoiceFallback(
                                    sock, chatId, message, response, senderId,
                                    musicGenerated ? 'full-song generated but delivery failed' : 'full-song providers failed',
                                    { mediaLockHeld: true }
                                );
                                if (!sentMessage) {
                                    sentMessage = await sock.sendMessage(chatId, {
                                        text: response + '\n\n🎵 I could not deliver a full song or create the separate sing-song voice note this time. Here are the written lyrics.'
                                    }, { quoted: message });
                                }
                                return sentMessage;
                            }
                        });
                    });
                } catch (mediaLockError) {
                    if (!musicGenerated && !musicRequestStarted && !musicQuotaReleased) {
                        await releaseMediaSlot(chatId, musicQuotaSenderId, 'music');
                    }
                    const mediaBusy = /another media job is already processing|already have a download processing/i.test(String(mediaLockError?.message || ''));
                    printLog('warning', '[Chatbot Music] media job could not start: ' + String(mediaLockError?.message || mediaLockError).slice(0, 160));
                    sentMessage = await sock.sendMessage(chatId, {
                        text: mediaBusy
                            ? '⏳ Another audio or download job is already processing. Your request has not been queued; please try again shortly.'
                            : '❌ The audio task could not start safely. Your request was not queued; please try again shortly.'
                    }, { quoted: message });
                }
            }
        } else if (voiceRequested && voiceReplyEnabled) {
            const rootCreatorVoiceBypass = isRootCreator(senderId);
            const quotaReserved = await reserveMediaSlot(chatId, senderId, 'voiceReply', { rootCreator: rootCreatorVoiceBypass });
            if (!quotaReserved) {
                sentMessage = await sock.sendMessage(chatId, {
                    text: response + '\n\n🎙️ The daily voice-note allowance has been reached (20 per person, 30 per chat and 45 across the bot). Here is the written reply instead.'
                }, { quoted: message });
            } else {
                try {
                    await withMediaJobLock(senderId, async () => {
                        const spoken = await generateVoiceReply(response);
                        sentMessage = await sock.sendMessage(chatId, {
                            audio: spoken.audio,
                            mimetype: spoken.mimetype || 'audio/wav',
                            ptt: true
                        }, { quoted: message });
                        printLog('info', `[Chatbot Voice] sent provider=${spoken.provider || 'groq'} gender=${spoken.gender} segments=${spoken.segments}`);
                    });
                } catch (voiceError) {
                    if (!rootCreatorVoiceBypass) await releaseMediaSlot(chatId, senderId, 'voiceReply');
                    printLog('warning', `[Chatbot Voice] generation failed; falling back to text: ${String(voiceError?.message || voiceError).slice(0, 180)}`);
                    sentMessage = await sock.sendMessage(chatId, {
                        text: response + '\n\n🎙️ I could not generate the voice note this time, so here is the written reply.'
                    }, { quoted: message });
                }
            }
        } else {
            const textReply = voiceRequested
                ? response + '\n\n🎙️ Voice replies are OFF in this chat. An admin can enable them with .aivoicemode on.'
                : response;
            sentMessage = await sock.sendMessage(chatId, { text: textReply }, { quoted: message });
        }
        const sendLatencyMs = Date.now() - sendStartedAt;
        if (sentMessage?.key?.id) {
            printLog('info', `[Chatbot DM] sendMessage confirmed latency_ms=${sendLatencyMs} id=${sentMessage.key.id} destinationType=${sentMessage.key.remoteJid?.endsWith('@lid') ? 'LID' : 'other'}`);
        } else {
            printLog('warning', `[Chatbot DM] sendMessage resolved without a message ID; delivery is unconfirmed latency_ms=${sendLatencyMs} requestedDestinationType=${chatId.endsWith('@lid') ? 'LID' : 'PN_or_group'}`);
        }
        if (isGroup && sendLatencyMs >= 5000) {
            printLog('warning', `[Chatbot Group Send] slow outbound send latency_ms=${sendLatencyMs} destination=group`);
        }

        history.push({ name: 'Forge Bot', text: response.slice(0, 500), at: Date.now() });
        if (history.length > MAX_HISTORY_MESSAGES) history.splice(0, history.length - MAX_HISTORY_MESSAGES);
        await saveChatHistory(memoryKey, history, true);

    } catch (e) {
        printLog('error', `[Chatbot DM] Reply failed: ${String(e?.message || e).slice(0, 400)}`);
    }
}

export default {
    command: 'chatbot',
    aliases: ['bot', 'ai', 'achat'],
    category: 'admin',
    description: 'Enable or disable chatbot in groups and personal DMs',
    usage: '.chatbot on/off | .chatbot group on/off | .chatbot dm on/off | .chatbot status',
    adminOnly: true,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const isGroup = context.isGroup ?? chatId.endsWith('@g.us');
        const senderId = context.senderId || message.key.participant || chatId;
        const data = await loadUserGroupData();
        if (!data.chatbot) data.chatbot = {};
        if (!data.chatbotDM) data.chatbotDM = {};

        // DM controls are deliberately restricted to the bot owner/sudo account.
        if (!isGroup && !context.isOwnerOrSudoCheck) {
            return sock.sendMessage(chatId, { text: '🔒 Only the bot owner can change personal DM chatbot settings.' }, { quoted: message });
        }

        const parts = args.join(' ').toLowerCase().trim().split(/\s+/).filter(Boolean);
        let scope = parts[0];
        let action = parts[1];
        if (['on', 'off', 'status'].includes(scope || '')) {
            action = scope;
            scope = isGroup ? 'group' : 'dm';
        }
        if (!scope) scope = isGroup ? 'group' : 'dm';
        if (!action) action = 'status';

        if (scope === 'group') {
            if (!isGroup) {
                return sock.sendMessage(chatId, { text: 'ℹ️ Group controls must be used inside the group: .chatbot group on/off' }, { quoted: message });
            }
            if (action === 'on' || action === 'off') {
                data.chatbot[chatId] = action === 'on';
                if (!await saveUserGroupData(data)) return sock.sendMessage(chatId, { text: '❌ Could not save the group chatbot setting.' }, { quoted: message });
                return sock.sendMessage(chatId, { text: action === 'on' ? '✅ Group chatbot is ON. Tag me or reply to my message.' : '⏸️ Group chatbot is OFF.' }, { quoted: message });
            }
            if (action === 'status') {
                const enabled = data.chatbot[chatId] === true;
                return sock.sendMessage(chatId, { text: `Group chatbot: ${enabled ? '🟢 ON' : '🔴 OFF'}\nUse .chatbot group on/off.` }, { quoted: message });
            }
        }

        if (scope === 'dm') {
            if (!context.isCreatorOrBot) {
                return sock.sendMessage(chatId, { text: '🔒 Only the creator or bot number can change the universal DM chatbot switch.' }, { quoted: message });
            }
            if (action === 'on' || action === 'off') {
                // This is a global inbound-DM switch, controlled by the bot owner.
                // Do not key it by the owner senderId: incoming messages arrive under each external sender's JID.
                data.chatbotDMEnabled = action === 'on';
                if (!await saveUserGroupData(data)) return sock.sendMessage(chatId, { text: '❌ Could not save the universal DM chatbot setting.' }, { quoted: message });
                return sock.sendMessage(chatId, { text: action === 'on' ? '✅ Incoming DM chatbot is ON. I can now reply to private messages from other users.' : '⏸️ Incoming DM chatbot is OFF.' }, { quoted: message });
            }
            if (action === 'status') {
                const enabled = data.chatbotDMEnabled === true;
                return sock.sendMessage(chatId, { text: `Incoming DM chatbot: ${enabled ? '🟢 ON' : '🔴 OFF'}\nUse .chatbot dm on/off.` }, { quoted: message });
            }
        }

        return sock.sendMessage(chatId, {
            text: '*Forge Bot Controls*\n.chatbot on/off — toggle this chat\n.chatbot group on/off — group replies\n.chatbot dm on/off — personal DM replies\n.chatbot status — show current status',
        }, { quoted: message });
    },
    handleChatbotResponse
};
