import fs from 'fs';
import path from 'path';
import { dataFile } from '../lib/paths.js';
import store from '../lib/lightweight_store.js';
import { FEATURE_GROUPS, loadFeatureGroups } from '../lib/featureGroups.js';
import { hasMaturedMindedFeatures } from '../lib/groupFeatureAccess.js';
import { checkBirthdayGreetings } from '../lib/birthdayService.js';
import { createOneShotTimerRegistry } from '../lib/oneShotTimerRegistry.js';
import { partitionScheduledMessages } from '../lib/scheduledMessagePolicy.js';
import { withGroupControlLock } from '../lib/groupControlQueue.js';
import { sendGroupAll } from '../lib/groupMentions.js';

const MONGO_URL = process.env.MONGO_URL;
const POSTGRES_URL = process.env.POSTGRES_URL;
const MYSQL_URL = process.env.MYSQL_URL;
const SQLITE_URL = process.env.DB_URL;
const HAS_DB = !!(MONGO_URL || POSTGRES_URL || MYSQL_URL || SQLITE_URL);
const configPath = dataFile('schedules.json');

async function loadSchedules() {
    if (HAS_DB) {
        const result = await store.getSettingResult('global', 'schedules');
        if (!result?.ok) throw new Error('Scheduled-message queue could not be read; refusing to replace it with an empty queue.');
        if (!result.found) return [];
        if (!Array.isArray(result.value)) throw new Error('Scheduled-message queue has an invalid stored format.');
        return result.value;
    }
    if (!fs.existsSync(configPath)) {
        const dataDir = path.dirname(configPath);
        if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
        fs.writeFileSync(configPath, JSON.stringify([], null, 2));
        return [];
    }
    const data = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    if (!Array.isArray(data)) throw new Error('Scheduled-message queue has an invalid stored format.');
    return data;
}

async function saveSchedules(data) {
    if (HAS_DB) {
        if (!await store.saveSettingVerified('global', 'schedules', data)) throw new Error('Scheduled-message queue could not be persisted.');
    } else {
        fs.writeFileSync(configPath, JSON.stringify(data, null, 2));
    }
}

function generateId() {
    return Math.random().toString(36).substring(2, 7).toUpperCase();
}

function parseTime(input) {
    const now = new Date();
    const relativeMatch = input.match(/^(?:(\d+)h)?(?:(\d+)m)?$/i);
    if (relativeMatch && (relativeMatch[1] || relativeMatch[2])) {
        const hours = parseInt(relativeMatch[1] || '0', 10);
        const minutes = parseInt(relativeMatch[2] || '0', 10);
        if (hours === 0 && minutes === 0) return null;
        return new Date(now.getTime() + (hours * 60 + minutes) * 60 * 1000);
    }
    const clockMatch = input.match(/^(\d{1,2}):(\d{2})(am|pm)?$/i);
    if (clockMatch) {
        let hour = parseInt(clockMatch[1], 10);
        const minute = parseInt(clockMatch[2], 10);
        const meridiem = clockMatch[3]?.toLowerCase();
        if (minute > 59 || (meridiem && (hour < 1 || hour > 12)) || (!meridiem && hour > 23)) return null;
        if (meridiem === 'pm' && hour < 12) hour += 12;
        if (meridiem === 'am' && hour === 12) hour = 0;
        // Clock-form schedules are interpreted in the bot's canonical
        // Africa/Lagos timezone, independent of the Render host timezone.
        const lagosNow = new Date(now.getTime() + 60 * 60 * 1000);
        const targetLagos = new Date(lagosNow);
        targetLagos.setUTCHours(hour, minute, 0, 0);
        if (targetLagos.getTime() <= lagosNow.getTime()) {
            targetLagos.setUTCDate(targetLagos.getUTCDate() + 1);
        }
        return new Date(targetLagos.getTime() - 60 * 60 * 1000);
    }
    return null;
}

function formatTimeLeft(ms) {
    if (ms <= 0) return 'now';
    const totalSec = Math.floor(ms / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    const parts = [];
    if (h) parts.push(`${h}h`);
    if (m) parts.push(`${m}m`);
    if (s || parts.length === 0) parts.push(`${s}s`);
    return parts.join(' ');
}

// ── Scheduler Engine ───────────────────────────────────────────────────────
let _engineStarted = false;
let _engineTimer = null;
let _lastBirthdayCheckMinute = null;
let _birthdayCheckInProgress = false;
let _activeSocket = null;
let _trackedGroups = new Set();
let _trackedGroupsLoaded = false;
let _trackedGroupsLoadPromise = null;
let _softMuteTimersRestored = false;
let _softMuteRestorePromise = null;
const TRACKED_GROUPS_KEY = 'forgeGuardTrackedGroups';

async function loadTrackedGroupsOnce() {
    if (_trackedGroupsLoaded) return;
    if (!_trackedGroupsLoadPromise) {
        _trackedGroupsLoadPromise = (async () => {
            const result = await store.getSettingResult('global', TRACKED_GROUPS_KEY);
            if (!result?.ok) throw new Error('Tracked-group registry could not be read.');
            const persistedGroups = result.found ? result.value : [];
            if (Array.isArray(persistedGroups)) {
                persistedGroups.forEach(id => {
                    if (id?.endsWith('@g.us')) _trackedGroups.add(id);
                });
            }
            _trackedGroupsLoaded = true;
        })().finally(() => { _trackedGroupsLoadPromise = null; });
    }
    await _trackedGroupsLoadPromise;
}

const TIMED_GROUP_MUTE_KEY = 'timedGroupMute';
const timedMuteNoticeTimers = createOneShotTimerRegistry({
    onError: (error, key) => console.error(`[SCHEDULE] Timed-mute notice failed for ${key}:`, error.message)
});
const timedGroupMuteTimers = createOneShotTimerRegistry({
    onError: (error, key) => console.error(`[SCHEDULE] Timed group mute timer failed for ${key}:`, error.message)
});
const timedGroupMuteDeadlines = new Map();

export async function trackGroup(chatId) {
    if (!chatId?.endsWith('@g.us')) return false;
    try {
        await loadTrackedGroupsOnce();
        if (_trackedGroups.has(chatId)) return true;
        _trackedGroups.add(chatId);
        const persisted = await store.saveSettingVerified('global', TRACKED_GROUPS_KEY, [..._trackedGroups]);
        if (!persisted) throw new Error('Tracked group list verification failed.');
        return true;
    } catch (error) {
        _trackedGroups.delete(chatId);
        console.error('[SCHEDULE] Could not persist tracked group:', error.message);
        return false;
    }
}

export async function supersedeTimedMuteExpiryNotice(chatId) {
    const result = await store.getSettingResult(chatId, TIMED_MUTE_NOTICE_KEY);
    if (!result?.ok) throw new Error('Timed-mute notice state could not be read.');
    if (result.found && result.value?.status !== 'delivered') {
        await store.saveSettingVerified(chatId, TIMED_MUTE_NOTICE_KEY, { ...result.value, status:'superseded', supersededAt:Date.now() });
    }
    timedMuteNoticeTimers.cancel('timed-mute-notice:' + chatId);
    return true;
}

export async function clearTimedGroupMuteForManualUnlock(chatId) {
    const result = await store.getSettingResult(chatId, TIMED_GROUP_MUTE_KEY);
    if (!result?.ok) throw new Error('Timed group mute state could not be read.');
    const previous = result.found ? result.value : null;
    if (!previous || previous.active === false) { cancelTimedGroupMuteTimer(chatId); return previous; }
    const cleared = { active:false, until:null, clearedAt:Date.now(), clearedBy:'manual-group-unlock' };
    if (!await store.saveSettingVerified(chatId, TIMED_GROUP_MUTE_KEY, cleared)) {
        throw new Error('Timed group mute could not be cancelled for manual unlock.');
    }
    cancelTimedGroupMuteTimer(chatId);
    return previous;
}

export async function restoreTimedGroupMuteAfterFailedUnlock(sock, chatId, previous) {
    if (!previous || previous.active === false) return false;
    if (!await store.saveSettingVerified(chatId, TIMED_GROUP_MUTE_KEY, previous)) {
        throw new Error('Timed group mute state could not be restored.');
    }
    if (Number(previous.until) > 0) scheduleTimedGroupMuteExpiry(sock, chatId, previous);
    return true;
}

export function cancelTimedGroupMuteTimer(chatId) {
    timedGroupMuteDeadlines.delete(chatId);
    return timedGroupMuteTimers.cancel(chatId);
}

export function scheduleTimedGroupMuteExpiry(sock, chatId, mute) {
    if (!chatId?.endsWith('@g.us') || mute?.active === false || !Number.isFinite(Number(mute?.until)) || Number(mute.until) <= 0) {
        cancelTimedGroupMuteTimer(chatId);
        return false;
    }
    _activeSocket = sock || _activeSocket;
    const expectedUntil = Number(mute.until);
    if (timedGroupMuteDeadlines.get(chatId) === expectedUntil && timedGroupMuteTimers.has(chatId)) return true;
    timedGroupMuteDeadlines.set(chatId, expectedUntil);
    const wakeAt = expectedUntil > Date.now() ? expectedUntil : Date.now() + 30000;
    timedGroupMuteTimers.schedule(chatId, wakeAt, async () => {
        timedGroupMuteDeadlines.delete(chatId);
        const activeSocket = global.__forgeSock || _activeSocket;
        if (!activeSocket) throw new Error('No active WhatsApp socket for timed group mute expiry.');
        await expireTimedGroupMute(activeSocket, chatId, expectedUntil);
    });
    return true;
}

const TIMED_MUTE_NOTICE_KEY = 'timedGroupMuteExpiryNotice';

function scheduleTimedMuteNoticeRetry(sock, chatId, noticeId, delayMs = 30000) {
    const key = 'timed-mute-notice:' + chatId;
    timedMuteNoticeTimers.schedule(key, Date.now() + delayMs, async () => {
        const activeSocket = global.__forgeSock || sock || _activeSocket;
        if (!activeSocket) throw new Error('No active WhatsApp socket for timed-mute notice retry.');
        await deliverTimedMuteExpiryNotice(activeSocket, chatId, noticeId);
    });
}

async function deliverTimedMuteExpiryNotice(sock, chatId, noticeId) {
    try {
        const read = await store.getSettingResult(chatId, TIMED_MUTE_NOTICE_KEY);
        if (!read?.ok) throw new Error('Timed-mute notice state could not be read.');
        const notice = read.found ? read.value : null;
        if (!notice || String(notice.id) !== String(noticeId) || ['delivered','superseded'].includes(notice.status)) {
            timedMuteNoticeTimers.cancel('timed-mute-notice:' + chatId);
            return false;
        }
        const attempts = Number(notice.attempts || 0) + 1;
        if (!await store.saveSettingVerified(chatId, TIMED_MUTE_NOTICE_KEY, { ...notice, status:'sending', attempts, lastAttemptAt:Date.now() })) {
            throw new Error('Timed-mute notice attempt could not be recorded.');
        }
        await sendGroupAll(sock, chatId, notice.text);
        if (!await store.saveSettingVerified(chatId, TIMED_MUTE_NOTICE_KEY, { ...notice, status:'delivered', attempts, deliveredAt:Date.now() })) {
            throw new Error('Timed-mute notice delivery could not be recorded.');
        }
        timedMuteNoticeTimers.cancel('timed-mute-notice:' + chatId);
        return true;
    } catch (error) {
        console.error(`[SCHEDULE] Timed-mute expiry notice pending for ${chatId}: ${error.message}`);
        scheduleTimedMuteNoticeRetry(sock,chatId,noticeId);
        return false;
    }
}

async function expireTimedGroupMute(sock, chatId, expectedUntil) {
    return withGroupControlLock(chatId, async () => {
        const muteRead = await store.getSettingResult(chatId, TIMED_GROUP_MUTE_KEY);
        if (!muteRead?.ok) throw new Error('Timed group mute state could not be read.');
        const mute = muteRead.found ? muteRead.value : null;
        if (mute?.active === false || !mute?.until || Number(mute.until) !== Number(expectedUntil)) return false;
        if (Date.now() < Number(mute.until)) {
            scheduleTimedGroupMuteExpiry(sock, chatId, mute);
            return false;
        }

        let lifecycleLocked = false;
        if (await hasMaturedMindedFeatures(chatId)) {
            const [lockRead, quickRead] = await Promise.all([
                store.getSettingResult(chatId, 'groupLockState'),
                store.getSettingResult(chatId, 'groupQuickLock_v1')
            ]);
            if (!lockRead?.ok || !quickRead?.ok) throw new Error('Group lifecycle precedence could not be verified.');
            const daily = lockRead.found ? lockRead.value : null;
            const quick = quickRead.found ? quickRead.value : null;
            lifecycleLocked = Boolean(daily?.locked || (quick?.status === 'locked' && Number(quick.endAt) > Date.now()));
        }

        // Do not clear the durable expiry until the WhatsApp transition succeeds.
        if (!lifecycleLocked) {
            await sock.groupSettingUpdate(chatId, 'not_announcement');
        }
        const noticeId = String(expectedUntil);
        const noticeRead = await store.getSettingResult(chatId, TIMED_MUTE_NOTICE_KEY);
        if (!noticeRead?.ok) throw new Error('Timed-mute expiry notice state could not be read.');
        const existingNotice = noticeRead.found ? noticeRead.value : null;
        const notice = existingNotice && String(existingNotice.id) === noticeId
            ? existingNotice
            : { id:noticeId, status:'pending', attempts:0, text:lifecycleLocked
                ? '🔒 *The timed group mute expired, but an active group lock remains in place.*'
                : '🔊 *Timed group mute expired.* Members can send messages again.', createdAt:Date.now() };
        if (!await store.saveSettingVerified(chatId, TIMED_MUTE_NOTICE_KEY, notice)) {
            throw new Error('Timed-mute expiry notice could not be persisted.');
        }
        const cleared = { active: false, until: null, clearedAt: Date.now(), expiredUntil: Number(expectedUntil) };
        if (!await store.saveSettingVerified(chatId, TIMED_GROUP_MUTE_KEY, cleared)) {
            throw new Error('Timed group mute expiry could not be persisted.');
        }
        cancelTimedGroupMuteTimer(chatId);
        if (lifecycleLocked) console.log(`[SCHEDULE] Timed group mute expired; preserving an active group lock for ${chatId}`);
        else console.log(`[SCHEDULE] Timed group mute expired for ${chatId}`);
        await deliverTimedMuteExpiryNotice(sock,chatId,noticeId);
        return true;
    }).catch(error => {
        console.error(`[SCHEDULE] Timed group mute expiry failed for ${chatId}; retrying:`, error.message);
        timedGroupMuteDeadlines.set(chatId, expectedUntil);
        timedGroupMuteTimers.schedule(chatId, Date.now() + 30000, async () => {
            timedGroupMuteDeadlines.delete(chatId);
            const activeSocket = global.__forgeSock || _activeSocket;
            if (!activeSocket) throw new Error('No active WhatsApp socket for timed group mute retry.');
            const latest = await store.getSettingResult(chatId, TIMED_GROUP_MUTE_KEY);
            if (latest?.ok && latest.found && Number(latest.value?.until) === Number(expectedUntil)) {
                await expireTimedGroupMute(activeSocket, chatId, expectedUntil);
            }
        });
        return false;
    });
}

async function restoreTimedGroupMuteTimers(sock, chatIds = []) {
    const groups = [...new Set(chatIds.filter(id => id?.endsWith('@g.us')))];
    let restored = 0;
    for (const chatId of groups) {
        const result = await store.getSettingResult(chatId, TIMED_GROUP_MUTE_KEY);
        if (!result?.ok) throw new Error(`Timed group mute recovery failed for ${chatId}.`);
        if (result.found && result.value?.active !== false && Number(result.value?.until) > 0) {
            scheduleTimedGroupMuteExpiry(sock, chatId, result.value);
            restored++;
        }
        const noticeRead = await store.getSettingResult(chatId, TIMED_MUTE_NOTICE_KEY);
        if (!noticeRead?.ok) throw new Error(`Timed-mute notice recovery failed for ${chatId}.`);
        if (noticeRead.found && ['pending','sending'].includes(noticeRead.value?.status) && noticeRead.value?.id) {
            scheduleTimedMuteNoticeRetry(sock,chatId,String(noticeRead.value.id),1000);
        }
    }
    if (restored) console.log(`[SCHEDULE] Restored ${restored} timed group mute timer(s)`);
    return restored;
}
const schedulerLaneBusy = new Set();
const schedulerLaneTimers = new Map();

async function runSchedulerLane(name, operation) {
    if (schedulerLaneBusy.has(name)) return false;
    schedulerLaneBusy.add(name);
    try { await operation(); return true; }
    catch (error) {
        console.error(`[SCHEDULE] ${name} lane failed:`, error.stack || error.message);
        return false;
    } finally { schedulerLaneBusy.delete(name); }
}

async function forEachBounded(items, limit, operation) {
    let cursor = 0;
    const workers = Array.from({ length: Math.min(Math.max(1, limit), items.length) }, async () => {
        while (cursor < items.length) {
            const index = cursor++;
            try { await operation(items[index]); }
            catch (error) { console.error('[SCHEDULE] Bounded task failed:', error.stack || error.message); }
        }
    });
    await Promise.all(workers);
}

async function runBirthdayLane(sock) {
    const minute = Math.floor(Date.now() / 60000);
    if (_lastBirthdayCheckMinute === minute || _birthdayCheckInProgress) return;
    _lastBirthdayCheckMinute = minute;
    _birthdayCheckInProgress = true;
    try {
        const result = await checkBirthdayGreetings(sock);
        if (result?.groupsSent || result?.dmsSent) {
            console.log(`[BIRTHDAY] Delivered ${result.groupsSent || 0} group greeting(s) and ${result.dmsSent || 0} private greeting(s)`);
        }
    } finally { _birthdayCheckInProgress = false; }
}

async function runScheduledMessagesLane(sock) {
    const now = Date.now();
    const schedules = await loadSchedules();
    if (!schedules.length) return;

    // Never replay a backlog of missed scheduled messages after an outage.
    // Only deliver items that became due recently, and at most one per tick.
    const { due, expired, remaining } = partitionScheduledMessages(schedules, now, {
        maxLatenessMs: 3 * 60 * 1000,
        maxPerTick: 1
    });
    if (!due.length && !expired.length) return;

    const failed = [];
    for (const item of due) {
        try {
            await sock.sendMessage(item.chatId, { text: item.message });
            console.log(`[SCHEDULE] Sent message ID:${item.id}`);
        } catch (error) {
            failed.push(item);
            console.error(`[SCHEDULE] Failed ID:${item.id}; retaining for retry: ${error.message}`);
        }
    }

    await saveSchedules(remaining.concat(failed));
    if (expired.length) {
        console.warn(`[SCHEDULE] Discarded ${expired.length} expired scheduled message(s); late deliveries are capped at 3 minutes.`);
    }
}

async function runGroupLifecycleLane(sock) {
    await loadFeatureGroups();
    await loadTrackedGroupsOnce();
    const groups = [...new Set([..._trackedGroups, ...FEATURE_GROUPS])];
    await forEachBounded(groups, 3, async chatId => {
        const { checkGroupLockSchedule } = await import('./grouplock.js');
        try { await checkGroupLockSchedule(sock, chatId); }
        catch (error) { console.error(`[SCHEDULE] Group-lock lifecycle failed for ${chatId}:`, error.message); }
        const { checkTodTimeouts } = await import('./tod.js');
        try { await checkTodTimeouts(sock, chatId); }
        catch (error) { console.error(`[SCHEDULE] TOD timeout failed for ${chatId}:`, error.message); }
    });
}

export function startSchedulerEngine(sock) {
    // Reconnects replace the socket used by all lanes and one-shot callbacks.
    if (sock) _activeSocket = sock;
    loadFeatureGroups().catch(error => console.error('[SCHEDULE] Feature-group registry load failed:', error.message));
    loadTrackedGroupsOnce().then(async () => {
        if (_softMuteTimersRestored || _softMuteRestorePromise) return _softMuteRestorePromise;
        _softMuteRestorePromise = (async () => {
            await loadFeatureGroups();
            const groups = [..._trackedGroups, ...FEATURE_GROUPS];
            const { restoreSoftMuteTimers } = await import('./softmute.js');
            await restoreSoftMuteTimers(_activeSocket, groups);
            await restoreTimedGroupMuteTimers(_activeSocket, groups);
            const { restoreQuickLockTimers } = await import('./grouplock.js');
            await restoreQuickLockTimers(_activeSocket, groups);
            const { restorePartyGameTimers } = await import('../lib/partyGames.js');
            await restorePartyGameTimers(_activeSocket, groups);
            _softMuteTimersRestored = true;
        })();
        try { await _softMuteRestorePromise; }
        catch (error) { console.error('[SCHEDULE] Timer restoration failed:', error.message); }
        finally { _softMuteRestorePromise = null; }
    }).catch(error => console.error('[SCHEDULE] Tracked-group registry load failed:', error.message));

    if (_engineStarted) return;
    _engineStarted = true;
    console.log('[SCHEDULE] Engine started with isolated message, birthday and group-lifecycle lanes');

    const scheduleLane = () => runSchedulerLane('scheduled-messages', async () => {
        if (_activeSocket) await runScheduledMessagesLane(_activeSocket);
    });
    const birthdayLane = () => runSchedulerLane('birthdays', async () => {
        if (_activeSocket) await runBirthdayLane(_activeSocket);
    });
    const groupLane = () => runSchedulerLane('group-lifecycle', async () => {
        if (_activeSocket) await runGroupLifecycleLane(_activeSocket);
    });

    const addLane = (name, callback, intervalMs) => {
        const timer = setInterval(callback, intervalMs);
        timer.unref?.();
        schedulerLaneTimers.set(name, timer);
    };
    addLane('scheduled-messages', scheduleLane, 30000);
    addLane('birthdays', birthdayLane, 60000);
    addLane('group-lifecycle', groupLane, 30000);
    _engineTimer = schedulerLaneTimers.get('group-lifecycle');
}
export { loadSchedules, saveSchedules, generateId, parseTime, formatTimeLeft };

export default {
    command: 'schedule',
    aliases: ['sched', 'remind', 'remindme'],
    category: 'utility',
    description: 'Schedule a message to be sent later in this chat',
    usage: '.schedule <time> <message>',
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const senderId = context.senderId || message.key.remoteJid;
        const channelInfo = context.channelInfo || {};

        startSchedulerEngine(sock);
        trackGroup(chatId);

        if (!args || args.length < 2) {
            return await sock.sendMessage(chatId, {
                text: `*⏰ SCHEDULE A MESSAGE*\n\n` +
                    `*Usage:*\n".schedule <time> <message>"\n\n` +
                    `*Time formats:*\n` +
                    `• 10m → in 10 minutes\n` +
                    `• 2h → in 2 hours\n` +
                    `• 1h30m → in 1 hour 30 minutes\n` +
                    `• 14:30 → today at 2:30 PM\n` +
                    `• 10:30am → today at 10:30 AM`,
                ...channelInfo
            }, { quoted: message });
        }

        const timeInput = args[0];
        const msgText = args.slice(1).join(' ').trim();

        if (!msgText) {
            return await sock.sendMessage(chatId, {
                text: '❌ Please provide a message after the time.',
                ...channelInfo
            }, { quoted: message });
        }

        const targetDate = parseTime(timeInput);
        if (!targetDate) {
            return await sock.sendMessage(chatId, {
                text: `❌ Invalid time format: *${timeInput}*`,
                ...channelInfo
            }, { quoted: message });
        }

        const schedules = await loadSchedules();
        const newItem = {
            id: generateId(),
            chatId,
            senderId,
            message: msgText,
            sendAt: targetDate.getTime(),
            createdAt: Date.now()
        };
        schedules.push(newItem);
        await saveSchedules(schedules);

        const timeLeft = formatTimeLeft(targetDate.getTime() - Date.now());
        const timeStr = targetDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        await sock.sendMessage(chatId, {
            text: `✅ *Message Scheduled!*\n\n` +
                `📌 *ID:* ${newItem.id}\n` +
                `⏳ *Sends in:* ${timeLeft} (at ${timeStr})\n` +
                `💬 *Message:* ${msgText}`,
            ...channelInfo
        }, { quoted: message });
    }
};
