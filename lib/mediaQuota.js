import mongoose from 'mongoose';

const MONGO_URL = process.env.MONGO_URL || '';
const DAILY_LIMIT = 2;
const WEEKLY_LIMIT = 5;
const COOLDOWN_MS = 2 * 60 * 1000;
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
    const dailyCount = document?.dailyWindow === windows.dailyWindow ? Number(document.dailyCount || 0) : 0;
    const weeklyCount = document?.weeklyWindow === windows.weeklyWindow ? Number(document.weeklyCount || 0) : 0;
    const lastRequestAt = document?.lastRequestAt ? new Date(document.lastRequestAt).getTime() : 0;
    if (dailyCount >= DAILY_LIMIT) {
        return 'Daily download limit reached (2/2). Your allowance resets at midnight West Africa Time.';
    }
    if (weeklyCount >= WEEKLY_LIMIT) {
        return 'Weekly download limit reached (5/5). Your allowance resets Monday at midnight West Africa Time.';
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
                            { $lt: [{ $ifNull: ['$dailyCount', 0] }, DAILY_LIMIT] },
                        ] },
                        { $or: [
                            { $ne: [{ $ifNull: ['$weeklyWindow', ''] }, windows.weeklyWindow] },
                            { $lt: [{ $ifNull: ['$weeklyCount', 0] }, WEEKLY_LIMIT] },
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
            dailyRemaining: Math.max(0, DAILY_LIMIT - document.dailyCount),
            weeklyRemaining: Math.max(0, WEEKLY_LIMIT - document.weeklyCount),
            dailyLimit: DAILY_LIMIT,
            weeklyLimit: WEEKLY_LIMIT,
            dailyWindow: windows.dailyWindow,
            weeklyWindow: windows.weeklyWindow,
        };
    } catch (error) {
        console.error('[media-quota] Could not reserve a download:', error.message);
        return { allowed: false, message: 'Download limits could not be verified because the quota database is unavailable. Please try again later.' };
    }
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
