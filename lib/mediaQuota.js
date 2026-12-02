import mongoose from 'mongoose';

const MONGO_URL = process.env.MONGO_URL || '';
const DAILY_LIMIT = 2;
const WEEKLY_LIMIT = 5;
const COOLDOWN_MS = 2 * 60 * 1000;
const MAX_CONFIGURED_LIMIT = 1000;
const AUDIT_COLLECTION = 'forge_media_quota_audit';
const TIME_ZONE = 'Africa/Lagos';

let connection = null;
let model = null;
let connecting = null;

function normalizeJid(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const at = raw.lastIndexOf('@');
    if (at < 1) return '';
    const user = raw.slice(0, at).replace(/:\d+$/, '');
    const server = raw.slice(at + 1).toLowerCase();
    if (!user || !['s.whatsapp.net', 'lid'].includes(server)) return '';
    return user + '@' + server;
}

function getWATDateParts(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(date);
    return Object.fromEntries(parts.filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
}

export function getMediaQuotaWindows(date = new Date()) {
    const { year, month, day } = getWATDateParts(date);
    const dailyWindow = year + '-' + month + '-' + day;
    const localDate = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    const weekday = localDate.getUTCDay(); // Sunday=0; Monday is the weekly boundary.
    const daysSinceMonday = (weekday + 6) % 7;
    localDate.setUTCDate(localDate.getUTCDate() - daysSinceMonday);
    const weeklyWindow = localDate.getUTCFullYear() + '-' +
        String(localDate.getUTCMonth() + 1).padStart(2, '0') + '-' +
        String(localDate.getUTCDate()).padStart(2, '0');
    return { dailyWindow, weeklyWindow };
}

export function normalizeMediaQuotaJid(value) {
    return normalizeJid(value);
}

async function getQuotaModel() {
    if (!MONGO_URL) throw new Error('Persistent download quotas require MONGO_URL.');
    if (model) return model;
    if (!connecting) {
        connecting = (async () => {
            connection = mongoose.createConnection(MONGO_URL, {
                maxPoolSize: 2,
                minPoolSize: 0,
                maxIdleTimeMS: 60000,
                connectTimeoutMS: 5000,
                serverSelectionTimeoutMS: 5000,
            });
            connection.on('error', error => {
                console.error('[media-quota] MongoDB connection error:', error.message);
            });
            try {
                await connection.asPromise();
            } catch (error) {
                await connection.close().catch(() => {});
                connection = null;
                throw error;
            }
            const schema = new mongoose.Schema({
                _id: { type: String, required: true },
                dailyWindow: String,
                dailyCount: { type: Number, default: 0 },
                weeklyWindow: String,
                weeklyCount: { type: Number, default: 0 },
                dailyLimit: { type: Number, min: 0, max: MAX_CONFIGURED_LIMIT },
                weeklyLimit: { type: Number, min: 0, max: MAX_CONFIGURED_LIMIT },
                lastRequestAt: Date,
                updatedAt: Date,
            }, { versionKey: false, strict: true });
            model = connection.model('ForgeMediaDownloadQuota', schema, 'forge_media_download_quotas');
            return model;
        })();
    }
    try {
        return await connecting;
    } finally {
        connecting = null;
    }
}

function quotaMessage(document, windows, now) {
    const dailyLimit = Number.isInteger(document?.dailyLimit) ? document.dailyLimit : DAILY_LIMIT;
    const weeklyLimit = Number.isInteger(document?.weeklyLimit) ? document.weeklyLimit : WEEKLY_LIMIT;
    const dailyCount = document?.dailyWindow === windows.dailyWindow ? Number(document.dailyCount || 0) : 0;
    const weeklyCount = document?.weeklyWindow === windows.weeklyWindow ? Number(document.weeklyCount || 0) : 0;
    const lastRequestAt = document?.lastRequestAt ? new Date(document.lastRequestAt).getTime() : 0;
    if (dailyCount >= dailyLimit) {
        return 'Daily download limit reached (' + dailyCount + '/' + dailyLimit + '). Your allowance resets at midnight West Africa Time.';
    }
    if (weeklyCount >= weeklyLimit) {
        return 'Weekly download limit reached (' + weeklyCount + '/' + weeklyLimit + '). Your allowance resets Monday at midnight West Africa Time.';
    }
    if (lastRequestAt && now.getTime() - lastRequestAt < COOLDOWN_MS) {
        const seconds = Math.ceil((COOLDOWN_MS - (now.getTime() - lastRequestAt)) / 1000);
        return 'Download cooldown active. Try again in ' + seconds + ' seconds.';
    }
    return 'Your download could not be authorized. Please retry shortly.';
}

/**
 * Atomically counts a download request against both WAT windows.
 * Root creators bypass quotas and cooldowns; all other callers fail closed
 * when MongoDB is unavailable so restarts or concurrent requests cannot reset usage.
 */
export async function reserveMediaDownloadQuota(senderJid, { rootCreator = false, now = new Date() } = {}) {
    if (rootCreator) return { allowed: true, bypassed: true };
    const jid = normalizeJid(senderJid);
    if (!jid) return { allowed: false, message: 'Your WhatsApp identity could not be verified. Please retry from your personal account.' };

    try {
        const Model = await getQuotaModel();
        const windows = getMediaQuotaWindows(now);
        try {
            await Model.updateOne(
                { _id: jid },
                { $setOnInsert: { dailyWindow: windows.dailyWindow, dailyCount: 0, weeklyWindow: windows.weeklyWindow, weeklyCount: 0, lastRequestAt: null, updatedAt: now } },
                { upsert: true }
            );
        } catch (error) {
            // A concurrent first request may win the upsert; duplicate _id is expected.
            if (error?.code !== 11000) throw error;
        }

        const document = await Model.findOneAndUpdate(
            {
                _id: jid,
                $expr: {
                    $and: [
                        { $or: [
                            { $ne: [{ $ifNull: ['$dailyWindow', ''] }, windows.dailyWindow] },
                            { $lt: [{ $ifNull: ['$dailyCount', 0] }, { $ifNull: ['$dailyLimit', DAILY_LIMIT] }] },
                        ] },
                        { $or: [
                            { $ne: [{ $ifNull: ['$weeklyWindow', ''] }, windows.weeklyWindow] },
                            { $lt: [{ $ifNull: ['$weeklyCount', 0] }, { $ifNull: ['$weeklyLimit', WEEKLY_LIMIT] }] },
                        ] },
                        { $or: [
                            { $eq: [{ $ifNull: ['$lastRequestAt', null] }, null] },
                            { $lte: ['$lastRequestAt', new Date(now.getTime() - COOLDOWN_MS)] },
                        ] },
                    ],
                },
            },
            [{
                $set: {
                    dailyWindow: windows.dailyWindow,
                    dailyCount: {
                        $cond: [
                            { $eq: [{ $ifNull: ['$dailyWindow', ''] }, windows.dailyWindow] },
                            { $add: [{ $ifNull: ['$dailyCount', 0] }, 1] },
                            1,
                        ],
                    },
                    weeklyWindow: windows.weeklyWindow,
                    weeklyCount: {
                        $cond: [
                            { $eq: [{ $ifNull: ['$weeklyWindow', ''] }, windows.weeklyWindow] },
                            { $add: [{ $ifNull: ['$weeklyCount', 0] }, 1] },
                            1,
                        ],
                    },
                    lastRequestAt: now,
                    updatedAt: now,
                },
            }],
            { returnDocument: 'after' }
        ).lean();

        if (!document) {
            const current = await Model.findById(jid).lean();
            return { allowed: false, message: quotaMessage(current, windows, now) };
        }
        return {
            allowed: true,
            dailyRemaining: Math.max(0, (Number.isInteger(document.dailyLimit) ? document.dailyLimit : DAILY_LIMIT) - document.dailyCount),
            weeklyRemaining: Math.max(0, (Number.isInteger(document.weeklyLimit) ? document.weeklyLimit : WEEKLY_LIMIT) - document.weeklyCount),
            dailyLimit: Number.isInteger(document.dailyLimit) ? document.dailyLimit : DAILY_LIMIT,
            weeklyLimit: Number.isInteger(document.weeklyLimit) ? document.weeklyLimit : WEEKLY_LIMIT,
            dailyWindow: windows.dailyWindow,
            weeklyWindow: windows.weeklyWindow,
        };
    } catch (error) {
        console.error('[media-quota] Could not reserve a download:', error.message);
        return { allowed: false, message: 'Download limits could not be verified because the quota database is unavailable. Please try again later.' };
    }
}


function normalizeAdminPeriod(period) {
    const value = String(period || '').toLowerCase();
    return ['daily', 'weekly', 'all'].includes(value) ? value : '';
}

export function validateMediaQuotaLimit(value) {
    const raw = String(value ?? '').trim();
    if (!/^(0|[1-9][0-9]*)$/.test(raw)) {
        throw new Error('Quota limits must be whole numbers from 0 to ' + MAX_CONFIGURED_LIMIT + '.');
    }
    const limit = Number(raw);
    if (!Number.isSafeInteger(limit) || limit > MAX_CONFIGURED_LIMIT) {
        throw new Error('Quota limits must be whole numbers from 0 to ' + MAX_CONFIGURED_LIMIT + '.');
    }
    return limit;
}

async function writeQuotaAudit({ actorJid, targetJid, action, period, value = null }) {
    const Model = await getQuotaModel();
    const Audit = Model.db.models.ForgeMediaQuotaAudit || Model.db.model('ForgeMediaQuotaAudit', new mongoose.Schema({
        actorJid: { type: String, required: true },
        targetJid: { type: String, required: true },
        action: { type: String, required: true },
        period: { type: String, required: true },
        value: { type: Number, default: null },
        createdAt: { type: Date, default: Date.now },
    }, { versionKey: false, strict: true }), AUDIT_COLLECTION);
    await Audit.create({ actorJid: normalizeJid(actorJid), targetJid: normalizeJid(targetJid), action, period, value, createdAt: new Date() });
}

export async function getMediaQuotaUsage(senderJid, { now = new Date() } = {}) {
    const jid = normalizeJid(senderJid);
    if (!jid) throw new Error('A valid WhatsApp user ID is required.');
    const Model = await getQuotaModel();
    const windows = getMediaQuotaWindows(now);
    const document = await Model.findById(jid).lean();
    const dailyCount = document?.dailyWindow === windows.dailyWindow ? Number(document.dailyCount || 0) : 0;
    const weeklyCount = document?.weeklyWindow === windows.weeklyWindow ? Number(document.weeklyCount || 0) : 0;
    const lastRequestAt = document?.lastRequestAt ? new Date(document.lastRequestAt).getTime() : 0;
    const cooldownRemainingMs = lastRequestAt ? Math.max(0, COOLDOWN_MS - (now.getTime() - lastRequestAt)) : 0;
    return {
        jid,
        dailyCount,
        weeklyCount,
        dailyLimit: Number.isInteger(document?.dailyLimit) ? document.dailyLimit : DAILY_LIMIT,
        weeklyLimit: Number.isInteger(document?.weeklyLimit) ? document.weeklyLimit : WEEKLY_LIMIT,
        dailyWindow: windows.dailyWindow,
        weeklyWindow: windows.weeklyWindow,
        cooldownRemainingSeconds: Math.ceil(cooldownRemainingMs / 1000),
        hasCustomDailyLimit: Number.isInteger(document?.dailyLimit),
        hasCustomWeeklyLimit: Number.isInteger(document?.weeklyLimit),
    };
}

export async function setMediaQuotaLimit(senderJid, period, value, actorJid) {
    const jid = normalizeJid(senderJid);
    const actor = normalizeJid(actorJid);
    const normalizedPeriod = normalizeAdminPeriod(period);
    if (!jid || !actor) throw new Error('Valid actor and target WhatsApp IDs are required.');
    if (!['daily', 'weekly'].includes(normalizedPeriod)) throw new Error('Choose daily or weekly.');
    const limit = validateMediaQuotaLimit(value);
    const Model = await getQuotaModel();
    const field = normalizedPeriod + 'Limit';
    await Model.updateOne({ _id: jid }, { $set: { [field]: limit, updatedAt: new Date() }, $setOnInsert: { dailyCount: 0, weeklyCount: 0 } }, { upsert: true });
    await writeQuotaAudit({ actorJid: actor, targetJid: jid, action: 'set-limit', period: normalizedPeriod, value: limit });
    return getMediaQuotaUsage(jid);
}

export async function resetMediaQuota(senderJid, period, actorJid) {
    const jid = normalizeJid(senderJid);
    const actor = normalizeJid(actorJid);
    const normalizedPeriod = normalizeAdminPeriod(period);
    if (!jid || !actor) throw new Error('Valid actor and target WhatsApp IDs are required.');
    if (!normalizedPeriod) throw new Error('Choose daily, weekly or all.');
    const now = new Date();
    const windows = getMediaQuotaWindows(now);
    const set = { updatedAt: now };
    if (normalizedPeriod === 'daily' || normalizedPeriod === 'all') {
        set.dailyWindow = windows.dailyWindow;
        set.dailyCount = 0;
    }
    if (normalizedPeriod === 'weekly' || normalizedPeriod === 'all') {
        set.weeklyWindow = windows.weeklyWindow;
        set.weeklyCount = 0;
    }
    if (normalizedPeriod === 'all') set.lastRequestAt = null;
    const Model = await getQuotaModel();
    await Model.updateOne({ _id: jid }, { $set: set }, { upsert: true });
    await writeQuotaAudit({ actorJid: actor, targetJid: jid, action: 'reset-usage', period: normalizedPeriod });
    return getMediaQuotaUsage(jid);
}

export async function clearMediaQuotaOverrides(senderJid, actorJid) {
    const jid = normalizeJid(senderJid);
    const actor = normalizeJid(actorJid);
    if (!jid || !actor) throw new Error('Valid actor and target WhatsApp IDs are required.');
    const Model = await getQuotaModel();
    await Model.updateOne({ _id: jid }, { $unset: { dailyLimit: '', weeklyLimit: '' }, $set: { updatedAt: new Date() } }, { upsert: true });
    await writeQuotaAudit({ actorJid: actor, targetJid: jid, action: 'restore-default-limits', period: 'all' });
    return getMediaQuotaUsage(jid);
}

/**
 * Roll back a reserved slot when the provider or WhatsApp delivery fails.
 * The cooldown timestamp is intentionally retained: failed attempts still
 * observe the two-minute request cooldown, but do not consume a download.
 */
export async function releaseMediaDownloadQuota(senderJid, reservation) {
    if (!reservation?.allowed || reservation.bypassed) return true;
    const jid = normalizeJid(senderJid);
    if (!jid) return false;
    try {
        const Model = await getQuotaModel();
        const now = new Date();
        await Model.updateOne(
            { _id: jid },
            [{
                $set: {
                    dailyCount: {
                        $cond: [
                            { $and: [
                                { $eq: ['$dailyWindow', reservation.dailyWindow] },
                                { $gt: [{ $ifNull: ['$dailyCount', 0] }, 0] },
                            ] },
                            { $subtract: ['$dailyCount', 1] },
                            { $ifNull: ['$dailyCount', 0] },
                        ],
                    },
                    weeklyCount: {
                        $cond: [
                            { $and: [
                                { $eq: ['$weeklyWindow', reservation.weeklyWindow] },
                                { $gt: [{ $ifNull: ['$weeklyCount', 0] }, 0] },
                            ] },
                            { $subtract: ['$weeklyCount', 1] },
                            { $ifNull: ['$weeklyCount', 0] },
                        ],
                    },
                    updatedAt: now,
                },
            }]
        );
        return true;
    } catch (error) {
        console.error('[media-quota] Could not release failed download reservation:', error.message);
        return false;
    }
}
