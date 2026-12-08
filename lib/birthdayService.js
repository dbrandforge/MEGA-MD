import store from './lightweight_store.js';

export const BIRTHDAY_KEY = 'forgeBirthdayRegistry';
export const BIRTHDAY_TIME_ZONE = 'Africa/Lagos';
export const BIRTHDAY_HOUR = 8;
const RETRY_AFTER_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 3;
export const BIRTHDAY_DAILY_CACHE_KEY = 'forgeBirthdayDailyCache';
const DAILY_CACHE_KEY = BIRTHDAY_DAILY_CACHE_KEY;
const PRELOAD_HOUR = 5;
const PRELOAD_MINUTE = 55;
const SENDING_STALE_MS = 5 * 60 * 1000;
let dailyBirthdayCache = null;

export function normalizeBirthdayUserId(jid) {
    return String(jid || '').split(':')[0].split('@')[0].trim();
}

export function parseBirthdayDate(input) {
    const match = String(input || '').trim().match(/^(\d{1,2})[/.\-](\d{1,2})$/);
    if (!match) return null;
    const day = Number(match[1]);
    const month = Number(match[2]);
    const daysInMonth = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (month < 1 || month > 12 || day < 1 || day > daysInMonth[month - 1]) return null;
    return { day, month };
}

export function formatBirthdayDate(date) {
    if (!date?.day || !date?.month) return '';
    return `${String(date.day).padStart(2, '0')}/${String(date.month).padStart(2, '0')}`;
}

export function getLagosDateParts(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: BIRTHDAY_TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return {
        year: Number(values.year),
        month: Number(values.month),
        day: Number(values.day),
        hour: Number(values.hour),
        minute: Number(values.minute)
    };
}

export async function loadBirthdayRegistry() {
    const saved = await store.getSetting('global', BIRTHDAY_KEY);
    if (saved && typeof saved === 'object' && !Array.isArray(saved) && saved.users && typeof saved.users === 'object') {
        return saved;
    }
    return { users: {} };
}

export async function saveBirthdayRegistry(registry) {
    const saved = await store.saveSettingVerified('global', BIRTHDAY_KEY, registry);
    if (!saved) throw new Error('Birthday registration could not be saved safely. Please try again.');
    return true;
}

function deliveryState(record, year, channel, destination) {
    if (!record.deliveries) record.deliveries = {};
    if (!record.deliveries[year]) record.deliveries[year] = { groups: {}, dm: {} };
    if (!record.deliveries[year][channel]) record.deliveries[year][channel] = {};
    return record.deliveries[year][channel][destination] || null;
}

function canAttempt(state, now) {
    if (!state) return true;
    if (state.status === 'sent') return false;
    if (state.status === 'sending' && now - Number(state.lastAttemptAt || 0) < SENDING_STALE_MS) return false;
    return !state.lastAttemptAt || now - state.lastAttemptAt >= RETRY_AFTER_MS;
}

function getOrCreateDeliveryState(record, year, channel, destination) {
    const existing = deliveryState(record, year, channel, destination);
    if (existing) return existing;
    const created = { status: 'pending', attempts: 0 };
    record.deliveries[year][channel][destination] = created;
    return created;
}

function birthdayText(name, mentionJid = null) {
    const safeName = String(name || 'our celebrant').replace(/[\r\n@]/g, ' ').trim().slice(0, 50) || 'our celebrant';
    const greetingName = mentionJid ? `@${mentionJid.split('@')[0].split(':')[0]}` : safeName.toUpperCase();
    return `🎉🎂 *HAPPY BIRTHDAY, ${greetingName}!* 🥳❤️

Today, we celebrate you! May this new chapter bring greater opportunities, genuine happiness, beautiful wins and plenty of reasons to smile.

Keep growing, keep shining and keep giving us reasons to celebrate you. ✨

Have an amazing birthday! And please, don't forget to share the cake. Forge Guard is watching. 👀😂

🎊🎁 *HAPPY BIRTHDAY!* `;
}

function normalizeBirthdayJid(value) {
    let jid = String(value || '').trim().replace(/:\d+(?=@)/, '').toLowerCase();
    if (jid.endsWith('@c.us')) jid = jid.slice(0, -'@c.us'.length) + '@s.whatsapp.net';
    return jid;
}

async function expandBirthdayIdentities(sock, values) {
    const aliases = new Set((values || []).map(normalizeBirthdayJid).filter(Boolean));
    const mapping = sock?.signalRepository?.lidMapping;
    for (const jid of [...aliases]) {
        try {
            if (jid.endsWith('@lid') && typeof mapping?.getPNForLID === 'function') {
                const pn = await mapping.getPNForLID(jid);
                if (pn) aliases.add(normalizeBirthdayJid(pn));
            } else if (jid.endsWith('@s.whatsapp.net') && typeof mapping?.getLIDForPN === 'function') {
                const lid = await mapping.getLIDForPN(jid);
                if (lid) aliases.add(normalizeBirthdayJid(lid));
            }
        } catch {}
    }
    return aliases;
}

export async function findBirthdayRecordKey(sock, registry, jid) {
    const targetAliases = await expandBirthdayIdentities(sock, [jid]);
    for (const [key, record] of Object.entries(registry?.users || {})) {
        const recordValues = [record?.jid, record?.dm?.jid, key + '@s.whatsapp.net'].filter(Boolean);
        const recordAliases = await expandBirthdayIdentities(sock, recordValues);
        if ([...recordAliases].some(value => targetAliases.has(value))) return key;
    }
    return normalizeBirthdayUserId(jid);
}

async function discoverBirthdayGroups(sock, jid, legacyGroups = {}, preloadedGroups = undefined) {
    let groups = preloadedGroups;
    if (preloadedGroups === undefined && typeof sock?.groupFetchAllParticipating === 'function') {
        try {
            groups = Object.entries(await sock.groupFetchAllParticipating() || {});
        } catch (error) {
            console.error('[BIRTHDAY] Group roster lookup failed; using saved group associations:', error.message);
        }
    }
    if (groups === null || groups === undefined) {
        return Object.entries(legacyGroups || {})
            .filter(([chatId, memberJid]) => chatId.endsWith('@g.us') && memberJid)
            .map(([chatId, mentionJid]) => ({ chatId, mentionJid }));
    }
    const userAliases = await expandBirthdayIdentities(sock, [jid]);
    const matches = [];
    for (const [chatId, metadata] of groups) {
        if (!chatId.endsWith('@g.us')) continue;
        for (const participant of metadata?.participants || []) {
            const values = typeof participant === 'string'
                ? [participant]
                : [participant?.id, participant?.jid, participant?.phoneNumber, participant?.lid].filter(Boolean);
            const aliases = await expandBirthdayIdentities(sock, values);
            if (![...aliases].some(value => userAliases.has(value))) continue;
            const mentionJid = typeof participant === 'string'
                ? participant
                : (participant?.id || participant?.phoneNumber || participant?.lid || participant?.jid);
            if (mentionJid) matches.push({ chatId, mentionJid });
            break;
        }
    }
    return [...new Map(matches.map(item => [item.chatId, item])).values()];
}
function birthdayDateKey(local) {
    return String(local.year) + '-' + String(local.month).padStart(2, '0') + '-' + String(local.day).padStart(2, '0');
}

async function persistDailyBirthdayCache(cache) {
    if (!await store.saveSettingVerified('global', DAILY_CACHE_KEY, cache)) {
        throw new Error('Daily birthday cache could not be persisted.');
    }
    dailyBirthdayCache = cache;
    return cache;
}

export async function refreshBirthdayCache(sock, now = new Date()) {
    const local = getLagosDateParts(now);
    const dateKey = birthdayDateKey(local);
    const previousCache = dailyBirthdayCache?.dateKey === dateKey
        ? dailyBirthdayCache
        : await store.getSetting('global', DAILY_CACHE_KEY);
    const completedUserIds = previousCache?.dateKey === dateKey && Array.isArray(previousCache.completedUserIds)
        ? [...previousCache.completedUserIds]
        : [];
    const completedSet = new Set(completedUserIds);
    const registry = await loadBirthdayRegistry();
    const dueEntries = Object.entries(registry.users || {})
        .filter(([, record]) => record?.birthday?.day === local.day && record?.birthday?.month === local.month);
    const dueIds = dueEntries.map(([userId]) => userId).filter(userId => !completedSet.has(userId));
    const dueUsers = {};
    let participatingGroups;
    if (typeof sock?.groupFetchAllParticipating === 'function') {
        try { participatingGroups = Object.entries(await sock.groupFetchAllParticipating() || {}); }
        catch (error) { participatingGroups = null; console.error('[BIRTHDAY] Daily group roster preload failed:', error.message); }
    }
    for (const [userId, record] of dueEntries) {
        if (completedSet.has(userId)) continue;
        const previousRecord = previousCache?.dateKey === dateKey ? previousCache.users?.[userId] : null;
        if (previousRecord?.deliveries) record.deliveries = previousRecord.deliveries;
        const jid = record.jid || record.dm?.jid || Object.values(record.groups || {})[0] || (userId + '@s.whatsapp.net');
        const legacyGroups = record.groups || {};
        record.jid = jid;
        record.dm = { ...(record.dm || {}), enabled: true, jid };
        const groups = await discoverBirthdayGroups(sock, jid, legacyGroups, participatingGroups);
        record.groups = {};
        for (const group of groups) record.groups[group.chatId] = group.mentionJid;
        dueUsers[userId] = record;
    }
    const cache = {
        dateKey,
        preparedAt: now.getTime(),
        users: dueUsers,
        pendingUserIds: dueIds,
        completedUserIds
    };
    await persistDailyBirthdayCache(cache);
    console.log('[BIRTHDAY] Prepared daily cache date=' + dateKey + ' due=' + dueIds.length);
    return cache;
}

async function loadOrPrepareBirthdayCache(sock, now) {
    const local = getLagosDateParts(now);
    if (local.hour < PRELOAD_HOUR || (local.hour === PRELOAD_HOUR && local.minute < PRELOAD_MINUTE)) {
        return { skipped: 'before-preload-window' };
    }
    const dateKey = birthdayDateKey(local);
    if (dailyBirthdayCache?.dateKey === dateKey) return dailyBirthdayCache;
    const saved = await store.getSetting('global', DAILY_CACHE_KEY);
    if (saved?.dateKey === dateKey && saved.users && Array.isArray(saved.pendingUserIds)) {
        dailyBirthdayCache = saved;
        return saved;
    }
    return refreshBirthdayCache(sock, now);
}

async function sendBirthdayDestination(sock, cache, destination, target, payload, now) {
    if (!destination || destination.status === 'sent' || destination.status === 'skipped') return false;
    if (destination.status === 'sending' && now - Number(destination.lastAttemptAt || 0) < SENDING_STALE_MS) return false;
    if (Number(destination.retryAfterAt || 0) > now) return false;
    destination.status = 'sending';
    destination.attempts = Number(destination.attempts || 0) + 1;
    destination.lastAttemptAt = now;
    delete destination.lastError;
    await persistDailyBirthdayCache(cache);
    try {
        const sent = await sock.sendMessage(target, payload);
        destination.status = 'sent';
        destination.sentAt = Date.now();
        destination.messageId = sent?.key?.id || null;
        delete destination.retryAfterAt;
        await persistDailyBirthdayCache(cache);
        return true;
    } catch (error) {
        destination.status = 'failed';
        destination.lastError = String(error?.message || 'send failed').slice(0, 180);
        destination.retryAfterAt = now + RETRY_AFTER_MS;
        await persistDailyBirthdayCache(cache);
        console.error('[BIRTHDAY] Delivery failed for ' + target + ': ' + destination.lastError);
        return false;
    }
}

export async function checkBirthdayGreetings(sock, now = new Date()) {
    const local = getLagosDateParts(now);
    const cache = await loadOrPrepareBirthdayCache(sock, now);
    if (cache?.skipped) return cache;
    if (local.hour < BIRTHDAY_HOUR) return { prepared: true, due: cache.pendingUserIds.length };
    let groupsSent = 0;
    let dmsSent = 0;
    for (const userId of [...cache.pendingUserIds]) {
        const record = cache.users[userId];
        if (!record?.birthday) {
            cache.pendingUserIds = cache.pendingUserIds.filter(id => id !== userId);
            cache.completedUserIds.push(userId);
            delete cache.users[userId];
            await persistDailyBirthdayCache(cache);
            continue;
        }
        const yearKey = String(local.year);
        const dmState = getOrCreateDeliveryState(record, yearKey, 'dm', userId);
        const dm = record.dm?.jid || record.jid;
        if (dm) {
            if (await sendBirthdayDestination(sock, cache, dmState, dm, { text: birthdayText(record.name) }, now.getTime())) dmsSent++;
        }
        for (const [chatId, mentionJid] of Object.entries(record.groups || {})) {
            if (!chatId.endsWith('@g.us') || !mentionJid) continue;
            const groupState = getOrCreateDeliveryState(record, yearKey, 'groups', chatId);
            const text = birthdayText(record.name, mentionJid);
            if (await sendBirthdayDestination(sock, cache, groupState, chatId, { text, mentions: [mentionJid] }, now.getTime())) groupsSent++;
        }
        const allGroupsSent = Object.keys(record.groups || {}).every(chatId =>
            record.groups[chatId] && deliveryState(record, yearKey, 'groups', chatId)?.status === 'sent'
        );
        const dmSent = !dm || deliveryState(record, yearKey, 'dm', userId)?.status === 'sent';
        if (dmSent && allGroupsSent) {
            cache.pendingUserIds = cache.pendingUserIds.filter(id => id !== userId);
            cache.completedUserIds.push(userId);
            delete cache.users[userId];
            await persistDailyBirthdayCache(cache);
        } else {
            await persistDailyBirthdayCache(cache);
        }
    }
    return {
        groupsSent,
        dmsSent,
        due: cache.pendingUserIds.length + cache.completedUserIds.length,
        pending: cache.pendingUserIds.length
    };
}

export async function sendBirthdayGreetingsToUser(sock, jid, name = 'Member', { groupId = null, test = false } = {}) {
    const registry = await loadBirthdayRegistry();
    const recordKey = await findBirthdayRecordKey(sock, registry, jid);
    const record = registry.users[recordKey];
    const groups = groupId
        ? [{ chatId: groupId, mentionJid: jid }]
        : await discoverBirthdayGroups(sock, jid, record?.groups || {});
    const prefix = test ? '🧪 *BIRTHDAY TEST*\n\n' : '';
    const results = { groupsSent: 0, dmsSent: 0, failed: 0, sentGroupIds: [] };
    for (const group of groups) {
        try {
            await sock.sendMessage(group.chatId, {
                text: prefix + birthdayText(name, group.mentionJid),
                mentions: [group.mentionJid]
            });
            results.groupsSent++;
            results.sentGroupIds.push(group.chatId);
        } catch (error) {
            results.failed++;
            console.error('[BIRTHDAY] Manual group greeting failed for ' + group.chatId + ': ' + error.message);
        }
    }
    try {
        await sock.sendMessage(jid, { text: prefix + birthdayText(name) });
        results.dmsSent++;
    } catch (error) {
        results.failed++;
        console.error('[BIRTHDAY] Manual DM greeting failed for ' + jid + ': ' + error.message);
    }

    if (!test && record?.birthday) {
        const now = new Date();
        const local = getLagosDateParts(now);
        if (record.birthday.day === local.day && record.birthday.month === local.month) {
            const cache = await refreshBirthdayCache(sock, now);
            const cachedRecord = cache.users[recordKey];
            const yearKey = String(local.year);
            if (results.dmsSent) {
                const dmState = getOrCreateDeliveryState(cachedRecord, yearKey, 'dm', recordKey);
                dmState.status = 'sent';
                dmState.sentAt = now.getTime();
                dmState.manual = true;
            }
            for (const chatId of results.sentGroupIds) {
                const groupState = getOrCreateDeliveryState(cachedRecord, yearKey, 'groups', chatId);
                groupState.status = 'sent';
                groupState.sentAt = now.getTime();
                groupState.manual = true;
            }
            const allGroupsSent = Object.keys(cachedRecord.groups || {}).every(chatId =>
                deliveryState(cachedRecord, yearKey, 'groups', chatId)?.status === 'sent'
            );
            const dmSent = deliveryState(cachedRecord, yearKey, 'dm', recordKey)?.status === 'sent';
            if (dmSent && allGroupsSent) {
                cache.pendingUserIds = cache.pendingUserIds.filter(id => id !== recordKey);
                delete cache.users[recordKey];
                if (!cache.completedUserIds.includes(recordKey)) {
                    cache.completedUserIds.push(recordKey);
                }
            }
            await persistDailyBirthdayCache(cache);
        }
    }
    delete results.sentGroupIds;
    return results;
}
