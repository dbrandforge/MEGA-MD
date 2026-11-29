import fs from 'fs';
import path from 'path';
import { dataFile } from '../lib/paths.js';
import store from '../lib/lightweight_store.js';
import { channelInfo } from '../lib/messageConfig.js';
import { softMuteUser } from './softmute.js';
import { getCachedGroupMetadata, invalidateGroupMetadataCache } from '../lib/isOwner.js';
const MONGO_URL = process.env.MONGO_URL;
const POSTGRES_URL = process.env.POSTGRES_URL;
const MYSQL_URL = process.env.MYSQL_URL;
const SQLITE_URL = process.env.DB_URL;
const HAS_DB = !!(MONGO_URL || POSTGRES_URL || MYSQL_URL || SQLITE_URL);
const configPath = dataFile('antispam.json');
// ── In-memory flood tracker ────────────────────────────────────────────────
const tracker = new Map();
const metaCache = new Map();
const META_TTL_MS = 5 * 60 * 1000;
const TRACKER_IDLE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_TRACKED_SENDERS_PER_GROUP = 5000;
const trackerCleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [chatId, groupTracker] of tracker) {
        for (const [senderId, userData] of groupTracker) {
            const lastSeenAt = Number(userData.lastSeenAt || userData.firstMessageTime || 0);
            if (now - lastSeenAt > TRACKER_IDLE_TTL_MS) groupTracker.delete(senderId);
        }
        if (!groupTracker.size) tracker.delete(chatId);
    }
}, 10 * 60 * 1000);
trackerCleanupTimer.unref?.();
// Group flood state is bounded and inactive senders expire after 24 hours.
async function getParticipants(sock, chatId) {
    const cached = metaCache.get(chatId);
    if (cached && (Date.now() - cached.fetchedAt) < META_TTL_MS) {
        return cached.participants;
    }
    try {
        const metadata = await getCachedGroupMetadata(sock, chatId);
        const participants = metadata?.participants || [];
        metaCache.set(chatId, { participants, fetchedAt: Date.now() });
        return participants;
    }
    catch (error) {
        // Never apply destructive anti-spam actions using stale or unverified roles.
        console.error('[ANTISPAM] Group roles could not be verified:', error.message);
        throw error;
    }
}
function isParticipantAdmin(participants, jid) {
    if (!jid)
        return false;
    const num = jid.split('@')[0].split(':')[0];
    return participants.some((p) => {
        if (p.admin !== 'admin' && p.admin !== 'superadmin')
            return false;
        const pId = (p.id || '');
        const pLid = (p.lid || '');
        const pNum = pId.split('@')[0].split(':')[0];
        const pLidNum = pLid.split('@')[0].split(':')[0];
        const pPhone = p.phoneNumber ? p.phoneNumber.split('@')[0] : '';
        return (pId === jid ||
            pLid === jid ||
            pNum === num ||
            pLidNum === num ||
            pPhone === num);
    });
}
function getBotAdminStatus(participants, sock) {
    const botId = sock.user?.id || '';
    const botLid = sock.user?.lid || '';
    const botNum = botId.split('@')[0].split(':')[0];
    const botLidNum = botLid.split('@')[0].split(':')[0];
    return participants.some((p) => {
        if (p.admin !== 'admin' && p.admin !== 'superadmin')
            return false;
        const pId = (p.id || '');
        const pLid = (p.lid || '');
        const pNum = pId.split('@')[0].split(':')[0];
        const pLidNum = pLid.split('@')[0].split(':')[0];
        const pPhone = p.phoneNumber ? p.phoneNumber.split('@')[0] : '';
        return (pId === botId ||
            pId === botLid ||
            pLid === botLid ||
            pLid === botId ||
            pNum === botNum ||
            pLidNum === botLidNum ||
            pNum === botLidNum ||
            pLidNum === botNum ||
            pPhone === botNum);
    });
}
const DEFAULT_GROUP_CONFIG = {
    enabled: false,
    maxMessages: 5,
    windowSeconds: 5,
    action: 'warn',
    warnCount: 3
};
let cachedConfig = null;
let cachedConfigAt = 0;
let configLoadPromise = null;
const CONFIG_CACHE_TTL_MS = 120000;
async function loadConfig() {
    if (cachedConfig && Date.now() - cachedConfigAt < CONFIG_CACHE_TTL_MS) return cachedConfig;
    if (configLoadPromise) return configLoadPromise;
    configLoadPromise = (async () => {
        let data;
        try {
            if (HAS_DB) {
                const result = await store.getSettingResult('global', 'antispam');
                if (!result?.ok) throw new Error('Anti-spam configuration could not be read.');
                data = result.found ? result.value : null;
            } else {
                if (!fs.existsSync(configPath)) {
                    const dataDir = path.dirname(configPath);
                    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
                    fs.writeFileSync(configPath, JSON.stringify({ groups: {} }, null, 2));
                }
                data = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
            }
        } catch (error) {
            console.error('[ANTISPAM] Configuration read failed; existing settings were not replaced:', error.message);
            throw error;
        }
        cachedConfig = data || { groups: {} };
        cachedConfigAt = Date.now();
        return cachedConfig;
    })();
    try {
        return await configLoadPromise;
    } finally {
        configLoadPromise = null;
    }
}
async function saveConfig(config) {
    if (HAS_DB) {
        if (!await store.saveSettingVerified('global', 'antispam', config)) throw new Error('Anti-spam configuration could not be persisted.');
    } else {
        fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
    }
    cachedConfig = config;
    cachedConfigAt = Date.now();
}
// ── Named export hooked into messageHandler.ts ────────────────────────────
export async function handleAntiSpam(sock, chatId, message, senderId, senderIsOwnerOrSudo) {
    try {
        if (message.key.fromMe || senderIsOwnerOrSudo)
            return false;
        const config = await loadConfig();
        const groupConfig = config.groups[chatId];
        if (!groupConfig || !groupConfig.enabled)
            return false;
        // Use TTL-cached participants — no live API call unless cache expired
        const participants = await getParticipants(sock, chatId);
        const isBotAdmin = getBotAdminStatus(participants, sock);
        const isSenderAdmin = isParticipantAdmin(participants, senderId);
        // Never spam-check group admins
        if (isSenderAdmin)
            return false;
        const now = Date.now();
        const windowMs = groupConfig.windowSeconds * 1000;
        if (!tracker.has(chatId))
            tracker.set(chatId, new Map());
        const groupTracker = tracker.get(chatId);
        if (!groupTracker.has(senderId)) {
            // Bound per-group sender state during large or long-lived group traffic.
            if (groupTracker.size >= MAX_TRACKED_SENDERS_PER_GROUP) {
                groupTracker.delete(groupTracker.keys().next().value);
            }
            groupTracker.set(senderId, { count: 1, firstMessageTime: now, lastSeenAt: now, warns: 0 });
            return false;
        }
        const userData = groupTracker.get(senderId);
        userData.lastSeenAt = now;
        // Refresh insertion order so the size cap evicts the least recently active sender.
        groupTracker.delete(senderId);
        groupTracker.set(senderId, userData);
        // Reset window if expired
        if (now - userData.firstMessageTime > windowMs) {
            userData.count = 1;
            userData.firstMessageTime = now;
            return false;
        }
        userData.count++;
        if (userData.count <= groupConfig.maxMessages)
            return false;
        // ── SPAM DETECTED ──────────────────────────────────────────────────
        // Reset counter immediately so we don't fire multiple times
        userData.count = 0;
        userData.firstMessageTime = now;
        if (groupConfig.action === 'warn') {
            userData.warns++;
            const warnsLeft = groupConfig.warnCount - userData.warns;
            try {
                if (warnsLeft > 0) {
                    await sock.sendMessage(chatId, {
                        text: `⚠️ @${senderId.split('@')[0]} *Stop spamming!*\n_Warning ${userData.warns}/${groupConfig.warnCount}. ${warnsLeft} more warn(s) before removal._`,
                        mentions: [senderId],
                        ...channelInfo
                    });
                }
                else {
                    userData.warns = 0;
                    if (!isBotAdmin) {
                        await sock.sendMessage(chatId, {
                            text: `⚠️ @${senderId.split('@')[0]} reached max warnings but bot needs admin rights to remove them.`,
                            mentions: [senderId],
                            ...channelInfo
                        });
                    }
                    else {
                        await sock.sendMessage(chatId, {
                            text: `🚫 @${senderId.split('@')[0]} has been *removed* for repeated spamming.`,
                            mentions: [senderId],
                            ...channelInfo
                        });
                        await new Promise(r => setTimeout(r, 500));
                        await sock.groupParticipantsUpdate(chatId, [senderId], 'remove');
                    }
                }
            }
            catch (sendErr) {
                console.error('[ANTISPAM] Failed to send warning:', sendErr.message);
            }
            return true;
        }
        if (groupConfig.action === 'kick') {
            if (!isBotAdmin) {
                await sock.sendMessage(chatId, {
                    text: `⚠️ Spam from @${senderId.split('@')[0]} — bot needs admin to kick.`,
                    mentions: [senderId],
                    ...channelInfo
                });
            }
            else {
                await sock.sendMessage(chatId, {
                    text: `🚫 @${senderId.split('@')[0]} removed for spamming.`,
                    mentions: [senderId],
                    ...channelInfo
                });
                await sock.groupParticipantsUpdate(chatId, [senderId], 'remove');
            }
            return true;
        }
        if (groupConfig.action === 'mute') {
            try {
                const durationHours = 10;
                await softMuteUser(sock, chatId, senderId, durationHours);
                await sock.sendMessage(chatId, {
                    text: `🔇 @${senderId.split('@')[0]} has been *soft-muted for ${durationHours} hours* for repeated spamming. Their messages will be deleted automatically.`,
                    mentions: [senderId],
                    ...channelInfo
                });
            } catch (muteError) {
                console.error('[ANTISPAM] Failed to soft-mute spammer:', muteError.message);
                await sock.sendMessage(chatId, {
                    text: `⚠️ Could not soft-mute @${senderId.split('@')[0]} for spam. Please check bot storage and permissions.`,
                    mentions: [senderId],
                    ...channelInfo
                });
            }
            return true;
        }
        return false;
    }
    catch (e) {
        console.error('[ANTISPAM] Error; group message processing blocked because anti-spam state could not be verified:', e.message);
        return true;
    }
}
// Invalidate cache when group participants change (call this on group-participants.update)
export function invalidateGroupCache(chatId) {
    metaCache.delete(chatId);
    invalidateGroupMetadataCache(chatId);
    tracker.delete(chatId);
}
export { loadConfig, saveConfig, DEFAULT_GROUP_CONFIG };
export default {
    command: 'antispam',
    aliases: ['floodprotect', 'antiflood'],
    category: 'admin',
    description: 'Configure anti-spam flood protection for the group',
    usage: '.antispam on/off | .antispam set <msgs> <seconds> | .antispam action <warn/kick/mute> | .antispam warns <n>',
    groupOnly: true,
    adminOnly: true,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const channelInfo = context.channelInfo || {};
        const isBotAdmin = context.isBotAdmin || false;
        const config = await loadConfig();
        if (!config.groups[chatId])
            config.groups[chatId] = { ...DEFAULT_GROUP_CONFIG };
        const groupConfig = config.groups[chatId];
        const action = args[0]?.toLowerCase();
        if (!action || action === 'status') {
            return await sock.sendMessage(chatId, {
                text: `*🛡️ ANTI-SPAM STATUS*\n\n` +
                    `*Status:* ${groupConfig.enabled ? '✅ Enabled' : '❌ Disabled'}\n` +
                    `*Limit:* ${groupConfig.maxMessages} messages in ${groupConfig.windowSeconds}s\n` +
                    `*Action:* ${groupConfig.action.toUpperCase()}\n` +
                    `*Warn limit:* ${groupConfig.warnCount} warns before kick\n` +
                    `*Bot is admin:* ${isBotAdmin ? '✅ Yes' : '❌ No (needed for kick/mute)'}\n\n` +
                    `*Commands:*\n` +
                    `• \`.antispam on/off\`\n` +
                    `• \`.antispam set 5 10\` — 5 msgs in 10s\n` +
                    `• \`.antispam action warn/kick/mute\`\n` +
                    `• \`.antispam warns 3\` — warns before kick`,
                ...channelInfo
            }, { quoted: message });
        }
        if (action === 'on' || action === 'enable') {
            if (groupConfig.enabled)
                return await sock.sendMessage(chatId, { text: '⚠️ Anti-spam already enabled.', ...channelInfo }, { quoted: message });
            if (!isBotAdmin && groupConfig.action !== 'warn') {
                await sock.sendMessage(chatId, { text: `⚠️ Bot is not admin — kick/mute won't work until bot is made admin.`, ...channelInfo }, { quoted: message });
            }
            groupConfig.enabled = true;
            await saveConfig(config);
            return await sock.sendMessage(chatId, {
                text: `✅ *Anti-spam enabled!*\nLimit: ${groupConfig.maxMessages} msgs in ${groupConfig.windowSeconds}s | Action: ${groupConfig.action.toUpperCase()}`,
                ...channelInfo
            }, { quoted: message });
        }
        if (action === 'off' || action === 'disable') {
            if (!groupConfig.enabled)
                return await sock.sendMessage(chatId, { text: '⚠️ Anti-spam already disabled.', ...channelInfo }, { quoted: message });
            groupConfig.enabled = false;
            await saveConfig(config);
            return await sock.sendMessage(chatId, { text: '❌ *Anti-spam disabled.*', ...channelInfo }, { quoted: message });
        }
        if (action === 'set') {
            const maxMsgs = parseInt(args[1], 10);
            const windowSec = parseInt(args[2], 10);
            if (isNaN(maxMsgs) || isNaN(windowSec) || maxMsgs < 2 || windowSec < 1) {
                return await sock.sendMessage(chatId, { text: '❌ Usage: `.antispam set <messages> <seconds>`\nExample: `.antispam set 5 10`', ...channelInfo }, { quoted: message });
            }
            groupConfig.maxMessages = maxMsgs;
            groupConfig.windowSeconds = windowSec;
            await saveConfig(config);
            return await sock.sendMessage(chatId, { text: `✅ Limit: *${maxMsgs} msgs* in *${windowSec}s*`, ...channelInfo }, { quoted: message });
        }
        if (action === 'action') {
            const newAction = args[1]?.toLowerCase();
            if (!['warn', 'kick', 'mute'].includes(newAction)) {
                return await sock.sendMessage(chatId, { text: '❌ Choose: `warn`, `kick`, or `mute`', ...channelInfo }, { quoted: message });
            }
            if (newAction !== 'warn' && !isBotAdmin) {
                await sock.sendMessage(chatId, { text: `⚠️ Action set to *${newAction.toUpperCase()}* but bot needs admin rights to execute it.`, ...channelInfo }, { quoted: message });
            }
            groupConfig.action = newAction;
            await saveConfig(config);
            return await sock.sendMessage(chatId, { text: `✅ Action: *${newAction.toUpperCase()}*`, ...channelInfo }, { quoted: message });
        }
        if (action === 'warns') {
            const count = parseInt(args[1], 10);
            if (isNaN(count) || count < 1)
                return await sock.sendMessage(chatId, { text: '❌ Example: `.antispam warns 3`', ...channelInfo }, { quoted: message });
            groupConfig.warnCount = count;
            await saveConfig(config);
            return await sock.sendMessage(chatId, { text: `✅ Warn limit: *${count}* before action.`, ...channelInfo }, { quoted: message });
        }
        return await sock.sendMessage(chatId, { text: '❌ Unknown option. Use `.antispam status`', ...channelInfo }, { quoted: message });
    },
    handleAntiSpam,
    invalidateGroupCache
};
