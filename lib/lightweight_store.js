// @ts-nocheck
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
/*****************************************************************************
 *                                                                           *
 *                     Developed By Qasim Ali                                *
 *                                                                           *
 *  🌐  GitHub   : https://github.com/GlobalTechInfo                         *
 *  ▶️  YouTube  : https://youtube.com/@GlobalTechInfo                       *
 *  💬  WhatsApp : https://whatsapp.com/channel/0029VagJIAr3bbVBCpEkAM07     *
 *                                                                           *
 *    © 2026 GlobalTechInfo. All rights reserved.                            *
 *                                                                           *
 *    Description: This file is part of the MEGA-MD Project.                 *
 *                 Unauthorized copying or distribution is prohibited.       *
 *                                                                           *
 *****************************************************************************/
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { isGameSessionSetting, stampGameSessionValue, restoreGameSessionValue, claimGameSessionValue, isCurrentGameSessionValue, serializeGameSessionValue } from './gameSessionRuntime.js';
import { backupSessionToMongo, isMongoBackupEnabled } from './sessionBackup.js';
import { isOutboundScopeCurrent } from './messageScopedSocket.js';
let printLog = null;
try {
    const print = require('./print');
    printLog = print.printLog;
}
catch (e) {
    printLog = (type, msg) => console.log(`[${type.toUpperCase()}] ${msg}`);
}
const STORE_FILE = './data/baileys_store.json';
const MESSAGE_COUNT_FILE = './data/messageCount.json';
const MONGO_URL = process.env.MONGO_URL;
const POSTGRES_URL = process.env.POSTGRES_URL;
const MYSQL_URL = process.env.MYSQL_URL;
const SQLITE_URL = process.env.DB_URL;
const MESSAGE_LIMITS = {
    memory: 20,
    sqlite: 70,
    mongo: Infinity,
    postgres: Infinity,
    mysql: Infinity
};
let MAX_MESSAGES = 20;
try {
    const config = require('../config.js');
    if (config.maxStoreMessages && typeof config.maxStoreMessages === 'number') {
        MAX_MESSAGES = config.maxStoreMessages;
    }
}
catch (e) {
    // Use default if config not available
}
const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const CLEANUP_INTERVAL = 60 * 60 * 1000;
const compress = (obj) => {
    try {
        return zlib.deflateSync(JSON.stringify(obj));
    }
    catch (e) {
        console.error('[STORE] Compression error:', e.message);
        return Buffer.from(JSON.stringify(obj));
    }
};
const decompress = (buf) => {
    try {
        return JSON.parse(zlib.inflateSync(buf));
    }
    catch (e) {
        console.error('[STORE] Decompression error:', e.message);
        try {
            return JSON.parse(buf.toString());
        }
        catch (e2) {
            return null;
        }
    }
};
function slimMessage(msg) {
    return {
        key: msg.key,
        message: msg.message,
        messageTimestamp: msg.messageTimestamp,
        participant: msg.participant,
        pushName: msg.pushName,
        broadcast: msg.broadcast
    };
}
let backend = 'memory';
const adapters = {};
let cleanupTimer = null;
let messageLimit = MESSAGE_LIMITS.memory;
const COUNTER_FLUSH_INTERVAL_MS = 2000;
const pendingMessageCountIncrements = new Map();
const pendingWeeklyCountIncrements = new Map();
const inFlightMessageCountIncrements = new Map();
const inFlightWeeklyCountIncrements = new Map();
let counterFlushTimer = null;
let counterFlushPromise = null;

// Weekly activity counts are hot-path data. Keep them in memory and persist
// coalesced snapshots asynchronously; never read/rewrite the whole JSON file
// synchronously for every incoming WhatsApp message.
const WEEKLY_MESSAGE_COUNT_FILE = path.join('./data', 'weeklyMessageCounts.json');
const WEEKLY_COUNT_FLUSH_INTERVAL_MS = 2000;
let weeklyMessageCountsCache = null;
let weeklyMessageCountsLoadPromise = null;
let weeklyMessageCountsFlushTimer = null;
let weeklyMessageCountsFlushPromise = null;
let weeklyMessageCountsVersion = 0;
let weeklyMessageCountsPersistedVersion = 0;
let atomicWriteSequence = 0;

async function writeJsonAtomically(filePath, value, space = 0) {
    const directory = path.dirname(filePath);
    await fs.promises.mkdir(directory, { recursive: true });
    const temporaryPath = `${filePath}.${process.pid}.${++atomicWriteSequence}.tmp`;
    try {
        const serialized = JSON.stringify(value, null, space);
        await fs.promises.writeFile(temporaryPath, serialized, 'utf8');
        await fs.promises.rename(temporaryPath, filePath);
    } catch (error) {
        await fs.promises.rm(temporaryPath, { force: true }).catch(() => {});
        throw error;
    }
}

async function loadWeeklyMessageCounts() {
    if (weeklyMessageCountsCache) return weeklyMessageCountsCache;
    if (weeklyMessageCountsLoadPromise) return weeklyMessageCountsLoadPromise;
    weeklyMessageCountsLoadPromise = (async () => {
        try {
            const raw = await fs.promises.readFile(WEEKLY_MESSAGE_COUNT_FILE, 'utf8');
            const parsed = JSON.parse(raw);
            weeklyMessageCountsCache = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
        } catch (error) {
            if (error?.code !== 'ENOENT') {
                printLog('warning', `[STORE] Weekly message counts could not be loaded: ${error.message}`);
            }
            weeklyMessageCountsCache = {};
        }
        return weeklyMessageCountsCache;
    })();
    try {
        return await weeklyMessageCountsLoadPromise;
    } finally {
        weeklyMessageCountsLoadPromise = null;
    }
}

function scheduleWeeklyMessageCountsFlush(delay = WEEKLY_COUNT_FLUSH_INTERVAL_MS) {
    if (weeklyMessageCountsFlushTimer) return;
    weeklyMessageCountsFlushTimer = setTimeout(() => {
        weeklyMessageCountsFlushTimer = null;
        flushWeeklyMessageCounts().catch(error =>
            printLog('warning', `[STORE] Weekly message-count flush failed: ${error.message}`)
        );
    }, delay);
    weeklyMessageCountsFlushTimer.unref?.();
}

async function flushWeeklyMessageCounts() {
    if (weeklyMessageCountsFlushPromise) return weeklyMessageCountsFlushPromise;
    if (weeklyMessageCountsVersion <= weeklyMessageCountsPersistedVersion) return;
    weeklyMessageCountsFlushPromise = (async () => {
        const data = await loadWeeklyMessageCounts();
        const version = weeklyMessageCountsVersion;
        await writeJsonAtomically(WEEKLY_MESSAGE_COUNT_FILE, data);
        weeklyMessageCountsPersistedVersion = version;
        return version;
    })();
    let writtenVersion = -1;
    let succeeded = false;
    try {
        writtenVersion = await weeklyMessageCountsFlushPromise;
        succeeded = true;
    } finally {
        weeklyMessageCountsFlushPromise = null;
        if (!succeeded || writtenVersion !== weeklyMessageCountsVersion) {
            scheduleWeeklyMessageCountsFlush(succeeded ? WEEKLY_COUNT_FLUSH_INTERVAL_MS : 5000);
        }
    }
}
/**
* ----------------- MongoDB -----------------
*/
if (MONGO_URL) {
    try {
        const mongoose = require('mongoose');
        const msgSchema = new mongoose.Schema({
            jid: { type: String, index: true },
            id: { type: String, required: true },
            data: Buffer,
            ts: { type: Number, index: true }
        });
        msgSchema.index({ jid: 1, id: 1 }, { unique: true, name: 'jid_1_id_1' });
        const countSchema = new mongoose.Schema({
            chatId: { type: String, required: true },
            userId: { type: String, required: true },
            count: { type: Number, default: 0 }
        });
        countSchema.index({ chatId: 1, userId: 1 }, { unique: true });
        const metaSchema = new mongoose.Schema({
            key: { type: String, unique: true, required: true },
            value: { type: String, required: true }
        });
        const contactSchema = new mongoose.Schema({
            jid: { type: String, unique: true, required: true },
            name: { type: String, default: '' },
            notify: String,
            verifiedName: String,
            ts: { type: Number, default: Date.now }
        });
        const chatSchema = new mongoose.Schema({
            jid: { type: String, unique: true, required: true },
            name: String,
            conversationTimestamp: Number,
            unreadCount: { type: Number, default: 0 },
            ts: { type: Number, default: Date.now }
        });
        const settingSchema = new mongoose.Schema({
            chatId: { type: String, required: true },
            key: { type: String, required: true },
            value: mongoose.Schema.Types.Mixed,
            ts: { type: Number, default: Date.now }
        });
        settingSchema.index({ chatId: 1, key: 1 }, { unique: true });
        mongoose.connect(MONGO_URL).catch(err => console.error('[MONGO] Connection error:', err));
        const Msg = mongoose.model('Message', msgSchema);
        const MsgCount = mongoose.model('MessageCount', countSchema);
        const Meta = mongoose.model('Metadata', metaSchema);
        const Contact = mongoose.model('Contact', contactSchema);
        const Chat = mongoose.model('Chat', chatSchema);
        const Setting = mongoose.model('Setting', settingSchema);
        adapters.mongo = {
            async save(jid, id, msg) {
                try {
                    await Msg.updateOne({ jid, id }, { data: compress(msg), ts: Date.now() }, { upsert: true });
                }
                catch (e) {
                    console.error(`[MONGO] Save error:`, e.message);
                }
            },
            async load(jid, id) {
                try {
                    const row = await Msg.findOne({ jid, id });
                    return row ? decompress(row.data) : null;
                }
                catch (e) {
                    console.error(`[MONGO] Load error:`, e.message);
                    return null;
                }
            },
            async incrementCount(chatId, userId) {
                try {
                    await MsgCount.updateOne({ chatId, userId }, { $inc: { count: 1 } }, { upsert: true });
                }
                catch (e) {
                    console.error('[MONGO] Increment count error:', e.message);
                }
            },
            async incrementCounts(increments) {
                if (!increments.length) return;
                const operations = increments.map(({ chatId, userId, count }) => ({
                    updateOne: {
                        filter: { chatId, userId },
                        update: { $inc: { count } },
                        upsert: true,
                    },
                }));
                await MsgCount.bulkWrite(operations, { ordered: false });
            },
            async incrementWeeklyCounts(increments) {
                if (!increments.length) return;
                const byChat = new Map();
                for (const { chatId, weekKey, userId, count } of increments) {
                    if (!byChat.has(chatId)) byChat.set(chatId, { increments: {}, weeks: new Set() });
                    const group = byChat.get(chatId);
                    const path = `value.${weekKey}.${userId}`;
                    group.increments[path] = (group.increments[path] || 0) + count;
                    group.weeks.add(weekKey);
                }
                const operations = [];
                for (const [chatId, batch] of byChat) {
                    // Preserve the existing four-week retention policy while
                    // reducing the per-message read/modify/write to one read
                    // and one bulk update per active group per flush.
                    const existing = await Setting.findOne({ chatId, key: 'weeklyMessageCounts' });
                    const existingValue = existing?.value && typeof existing.value === 'object' ? existing.value : {};
                    const recentWeeks = [...new Set([...Object.keys(existingValue), ...batch.weeks])].sort().slice(-4);
                    const unset = {};
                    for (const week of Object.keys(existingValue)) {
                        if (!recentWeeks.includes(week)) unset[`value.${week}`] = '';
                    }
                    const update = {
                        $inc: batch.increments,
                        $set: { ts: Date.now() },
                        $setOnInsert: { chatId, key: 'weeklyMessageCounts' },
                    };
                    if (Object.keys(unset).length) update.$unset = unset;
                    operations.push({
                        updateOne: {
                            filter: { chatId, key: 'weeklyMessageCounts' },
                            update,
                            upsert: true,
                        },
                    });
                }
                await Setting.bulkWrite(operations, { ordered: false });
            },
            async getCount(chatId, userId) {
                try {
                    const doc = await MsgCount.findOne({ chatId, userId });
                    return doc ? doc.count : 0;
                }
                catch (e) {
                    console.error('[MONGO] Get count error:', e.message);
                    return 0;
                }
            },
            async deleteCounts(chatId) {
                try {
                    const result = await MsgCount.deleteMany({ chatId });
                    return result.deletedCount || 0;
                } catch (e) {
                    console.error('[MONGO] Clear message counts error:', e.message);
                    throw e;
                }
            },
            async getAllCounts() {
                try {
                    const docs = await MsgCount.find({});
                    const result = { isPublic: true, messageCount: {} };
                    docs.forEach(doc => {
                        if (!result.messageCount[doc.chatId]) {
                            result.messageCount[doc.chatId] = {};
                        }
                        result.messageCount[doc.chatId][doc.userId] = doc.count;
                    });
                    const meta = await Meta.findOne({ key: 'isPublic' });
                    if (meta)
                        result.isPublic = meta.value === 'true';
                    return result;
                }
                catch (e) {
                    console.error('[MONGO] Get all counts error:', e.message);
                    return { isPublic: true, messageCount: {} };
                }
            },
            async flushPendingCounters() {
        return flushPendingCounterWrites();
    },
    async setPublicMode(isPublic) {
                try {
                    await Meta.updateOne({ key: 'isPublic' }, { key: 'isPublic', value: isPublic.toString() }, { upsert: true });
                }
                catch (e) {
                    console.error('[MONGO] Set public mode error:', e.message);
                }
            },
            async setMetadataVerified(key, value) {
                const expected = String(value);
                await Meta.updateOne({ key }, { key, value: expected }, { upsert: true });
                const saved = await Meta.findOne({ key }).lean();
                return saved?.value === expected;
            },
            async setMetadata(key, value) {
                try {
                    await Meta.updateOne({ key }, { key, value: value.toString() }, { upsert: true });
                }
                catch (e) {
                    console.error(`[MONGO] Set metadata error:`, e.message);
                }
            },
            async getMetadataResult(key) {
                const doc = await Meta.findOne({ key }).lean();
                return doc
                    ? { ok: true, found: true, value: doc.value }
                    : { ok: true, found: false, value: null };
            },
            async getMetadata(key) {
                try {
                    const doc = await Meta.findOne({ key });
                    return doc ? doc.value : null;
                }
                catch (e) {
                    console.error(`[MONGO] Get metadata error:`, e.message);
                    return null;
                }
            },
            async saveContact(jid, contact) {
                try {
                    await Contact.updateOne({ jid }, { ...contact, jid, ts: Date.now() }, { upsert: true });
                }
                catch (e) {
                    console.error('[MONGO] Save contact error:', e.message);
                }
            },
            async getContact(jid) {
                try {
                    return await Contact.findOne({ jid });
                }
                catch (e) {
                    console.error('[MONGO] Get contact error:', e.message);
                    return null;
                }
            },
            async getAllContacts() {
                try {
                    const docs = await Contact.find({});
                    const result = {};
                    docs.forEach(doc => {
                        result[doc.jid] = { id: doc.jid, name: doc.name, notify: doc.notify };
                    });
                    return result;
                }
                catch (e) {
                    console.error('[MONGO] Get all contacts error:', e.message);
                    return {};
                }
            },
            async saveChat(jid, chat) {
                try {
                    await Chat.updateOne({ jid }, { ...chat, jid, ts: Date.now() }, { upsert: true });
                }
                catch (e) {
                    console.error('[MONGO] Save chat error:', e.message);
                }
            },
            async getChat(jid) {
                try {
                    return await Chat.findOne({ jid });
                }
                catch (e) {
                    console.error('[MONGO] Get chat error:', e.message);
                    return null;
                }
            },
            async getAllChats() {
                try {
                    const docs = await Chat.find({});
                    const result = {};
                    docs.forEach(doc => {
                        result[doc.jid] = {
                            id: doc.jid,
                            name: doc.name,
                            conversationTimestamp: doc.conversationTimestamp,
                            unreadCount: doc.unreadCount
                        };
                    });
                    return result;
                }
                catch (e) {
                    console.error('[MONGO] Get all chats error:', e.message);
                    return {};
                }
            },
            async deleteChat(jid) {
                try {
                    await Chat.deleteOne({ jid });
                }
                catch (e) {
                    console.error('[MONGO] Delete chat error:', e.message);
                }
            },
            async saveSetting(chatId, key, value) {
                try {
                    await Setting.updateOne({ chatId, key }, { chatId, key, value, ts: Date.now() }, { upsert: true });
                    return true;
                }
                catch (e) {
                    console.error('[MONGO] Save setting error:', e.message);
                    return false;
                }
            },
            async updateSettingArrayMembers(chatId, key, items, operation) {
                try {
                    const values = [...new Set((Array.isArray(items) ? items : [items]).filter(value => value !== undefined && value !== null))];
                    if (!values.length || !['add', 'remove'].includes(operation)) return false;
                    const update = operation === 'add'
                        ? { $addToSet: { value: { $each: values } }, $set: { ts: Date.now() } }
                        : { $pull: { value: { $in: values } }, $set: { ts: Date.now() } };
                    const result = await Setting.updateOne({ chatId, key }, update, { upsert: operation === 'add' });
                    return result?.acknowledged !== false;
                }
                catch (e) {
                    console.error('[MONGO] Update setting array members error:', e.message);
                    return false;
                }
            },
    async getSettingForGameResume(chatId, key) {
        if (!isGameSessionSetting(key)) return this.getSettingOrThrow(chatId, key);
        const result = await this.getSettingResult(chatId, key);
        if (!result?.ok) {
            printLog('error', `[STORE] Could not load game session for resume (${chatId}/${key}): ${result?.error?.message || 'storage read failed'}`);
            throw new Error(`Game session state could not be read for resume: ${key}`);
        }
        const value = result.found ? result.value : null;
        if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
        invalidateSettingReadCache(backend === 'memory' ? null : chatId, key);
        return claimGameSessionValue(key, cloneSettingValue(value));
    },
    async getSettingOrThrow(chatId, key) {
        const cacheable = !NON_CACHEABLE_SETTING_KEYS.has(String(key));
        const cacheKey = settingCacheKey(chatId, key);
        const cached = cacheable ? settingReadCache.get(cacheKey) : null;
        if (cached && Date.now() - cached.cachedAt < SETTING_READ_CACHE_TTL_MS) {
            if (isGameSessionSetting(key) && !isCurrentGameSessionValue(key, cached.value)) {
                settingReadCache.delete(cacheKey);
                return null;
            }
            settingReadCache.delete(cacheKey);
            settingReadCache.set(cacheKey, cached);
            return restoreGameSessionValue(key, cloneSettingValue(cached.value));
        }
        if (cached) settingReadCache.delete(cacheKey);

        const result = await this.getSettingResult(chatId, key);
        if (!result?.ok) {
            printLog('error', `[STORE] Could not read setting (${chatId}/${key}): ${result?.error?.message || 'storage read failed'}`);
            throw new Error(`Setting could not be read: ${key}`);
        }
        let value = result.found ? result.value : null;
        if (isGameSessionSetting(key) && !isCurrentGameSessionValue(key, value)) value = null;
        if (cacheable) {
            settingReadCache.set(cacheKey, {
                chatId,
                key,
                value: cloneSettingValue(value),
                cachedAt: Date.now(),
            });
            while (settingReadCache.size > SETTING_READ_CACHE_MAX_ENTRIES) {
                settingReadCache.delete(settingReadCache.keys().next().value);
            }
        }
        return restoreGameSessionValue(key, cloneSettingValue(value));
    },
    async getSettingResult(chatId, key) {
                const doc = await Setting.findOne({ chatId, key }).lean();
                return doc
                    ? { ok: true, found: true, value: doc.value }
                    : { ok: true, found: false, value: null };
            },
            async getSettingOrThrow(chatId, key) {
        const result = await this.getSettingResult(chatId, key);
        if (!result?.ok) {
            printLog('error', `[STORE] Could not read setting (${chatId}/${key}): ${result?.error?.message || 'storage read failed'}`);
            throw new Error(`Setting could not be read: ${key}`);
        }
        let value = result.found ? result.value : null;
        if (isGameSessionSetting(key) && !isCurrentGameSessionValue(key, value)) value = null;
        return restoreGameSessionValue(key, cloneSettingValue(value));
    },
    async getSetting(chatId, key) {
                try {
                    const doc = await Setting.findOne({ chatId, key });
                    return doc ? doc.value : null;
                }
                catch (e) {
                    console.error('[MONGO] Get setting error:', e.message);
                    return null;
                }
            },
            async getAllSettingsResult(chatId) {
                const docs = await Setting.find({ chatId }).lean();
                const result = {};
                for (const doc of docs) result[doc.key] = doc.value;
                return { ok: true, found: docs.length > 0, value: result };
            },
            async getAllSettings(chatId) {
                try {
                    const docs = await Setting.find({ chatId });
                    const result = {};
                    docs.forEach(doc => {
                        result[doc.key] = doc.value;
                    });
                    return result;
                }
                catch (e) {
                    console.error('[MONGO] Get all settings error:', e.message);
                    return {};
                }
            },
            async cleanup() {
                try {
                    const result = await Msg.deleteMany({ ts: { $lt: Date.now() - TTL_MS } });
                    if (result.deletedCount > 0) {
                        console.log(`[MONGO] Cleaned up ${result.deletedCount} old messages`);
                    }
                }
                catch (e) {
                    console.error('[MONGO] Cleanup error:', e.message);
                }
            },
            async close() {
                try {
                    await mongoose.connection.close();
                    console.log('[MONGO] Connection closed');
                }
                catch (e) {
                    console.error('[MONGO] Close error:', e.message);
                }
            }
        };
        backend = 'mongo';
        messageLimit = MESSAGE_LIMITS.mongo;
        printLog('store', 'MongoDB enabled - Unlimited storage with persistence');
    }
    catch (e) {
        printLog('warning', `MongoDB initialization failed: ${e.message}`);
    }
}
/**
* ----------------- PostgreSQL -----------------
*/
if (backend === 'memory' && POSTGRES_URL) {
    try {
        const { Pool } = require('pg');
        const pool = new Pool({
            connectionString: POSTGRES_URL,
            ssl: { rejectUnauthorized: false },
            max: 20,
            min: 2,
            idleTimeoutMillis: 60000,
            connectionTimeoutMillis: 10000,
            keepAlive: true,
            keepAliveInitialDelayMillis: 10000
        });
        pool.on('error', (err) => {
            printLog('error', `PostgreSQL pool error: ${err.message}`);
        });
        adapters.postgres = {
            initialized: false,
            initPromise: null,
            async init() {
                if (this.initialized)
                    return;
                if (this.initPromise)
                    return this.initPromise;
                this.initPromise = (async () => {
                    try {
                        const client = await pool.connect();
                        try {
                            await client.query(`
                CREATE TABLE IF NOT EXISTS messages (
                  jid TEXT NOT NULL,
                  id TEXT PRIMARY KEY,
                  ts BIGINT NOT NULL,
                  data BYTEA NOT NULL
                )
              `);
                            await client.query(`CREATE INDEX IF NOT EXISTS idx_messages_jid ON messages(jid)`);
                            await client.query(`CREATE INDEX IF NOT EXISTS idx_messages_ts ON messages(ts)`);
                            await client.query(`
                CREATE TABLE IF NOT EXISTS message_counts (
                  chat_id TEXT NOT NULL,
                  user_id TEXT NOT NULL,
                  count INTEGER DEFAULT 0,
                  PRIMARY KEY (chat_id, user_id)
                )
              `);
                            await client.query(`
                CREATE TABLE IF NOT EXISTS metadata (
                  key TEXT PRIMARY KEY,
                  value TEXT
                )
              `);
                            await client.query(`
                CREATE TABLE IF NOT EXISTS contacts (
                  jid TEXT PRIMARY KEY,
                  name TEXT,
                  notify TEXT,
                  verified_name TEXT,
                  ts BIGINT NOT NULL
                )
              `);
                            await client.query(`
                CREATE TABLE IF NOT EXISTS chats (
                  jid TEXT PRIMARY KEY,
                  name TEXT,
                  conversation_timestamp BIGINT,
                  unread_count INTEGER DEFAULT 0,
                  ts BIGINT NOT NULL
                )
              `);
                            await client.query(`
                CREATE TABLE IF NOT EXISTS settings (
                  chat_id TEXT NOT NULL,
                  key TEXT NOT NULL,
                  value TEXT,
                  ts BIGINT NOT NULL,
                  PRIMARY KEY (chat_id, key)
                )
              `);
                            this.initialized = true;
                            printLog('store', 'PostgreSQL connected and tables ready');
                        }
                        finally {
                            client.release();
                        }
                    }
                    catch (e) {
                        printLog('error', `PostgreSQL init error: ${e.message}`);
                        this.initPromise = null;
                        throw e;
                    }
                })();
                return this.initPromise;
            },
            async save(jid, id, msg) {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        await client.query(`INSERT INTO messages(jid,id,ts,data) VALUES($1,$2,$3,$4)
               ON CONFLICT (id) DO UPDATE SET data=$4, ts=$3`, [jid, id, Date.now(), compress(msg)]);
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error(`[POSTGRES] Save error:`, e.message);
                }
            },
            async load(jid, id) {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        const res = await client.query(`SELECT data FROM messages WHERE jid=$1 AND id=$2`, [jid, id]);
                        return res.rows[0] ? decompress(res.rows[0].data) : null;
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error(`[POSTGRES] Load error:`, e.message);
                    return null;
                }
            },
            async incrementCount(chatId, userId) {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        await client.query(`INSERT INTO message_counts(chat_id, user_id, count) VALUES($1,$2,1)
               ON CONFLICT (chat_id, user_id) DO UPDATE SET count = message_counts.count + 1`, [chatId, userId]);
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error('[POSTGRES] Increment count error:', e.message);
                }
            },
            async getCount(chatId, userId) {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        const res = await client.query(`SELECT count FROM message_counts WHERE chat_id=$1 AND user_id=$2`, [chatId, userId]);
                        return res.rows[0] ? res.rows[0].count : 0;
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error('[POSTGRES] Get count error:', e.message);
                    return 0;
                }
            },
            async getAllCounts() {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        const res = await client.query(`SELECT chat_id, user_id, count FROM message_counts`);
                        const result = { isPublic: true, messageCount: {} };
                        res.rows.forEach(row => {
                            if (!result.messageCount[row.chat_id]) {
                                result.messageCount[row.chat_id] = {};
                            }
                            result.messageCount[row.chat_id][row.user_id] = row.count;
                        });
                        const metaRes = await client.query(`SELECT value FROM metadata WHERE key='isPublic'`);
                        if (metaRes.rows[0])
                            result.isPublic = metaRes.rows[0].value === 'true';
                        return result;
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error('[POSTGRES] Get all counts error:', e.message);
                    return { isPublic: true, messageCount: {} };
                }
            },
            async setPublicMode(isPublic) {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        await client.query(`INSERT INTO metadata(key, value) VALUES('isPublic', $1)
               ON CONFLICT (key) DO UPDATE SET value=$1`, [isPublic.toString()]);
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error('[POSTGRES] Set public mode error:', e.message);
                }
            },
            async setMetadataVerified(key, value) {
                await this.init();
                const client = await pool.connect();
                try {
                    const expected = String(value);
                    await client.query('INSERT INTO metadata(key, value) VALUES($1, $2) ON CONFLICT (key) DO UPDATE SET value=$2', [key, expected]);
                    const result = await client.query('SELECT value FROM metadata WHERE key=$1', [key]);
                    return result.rows[0]?.value === expected;
                } finally { client.release(); }
            },
            async setMetadata(key, value) {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        await client.query(`INSERT INTO metadata(key, value) VALUES($1, $2)
               ON CONFLICT (key) DO UPDATE SET value=$2`, [key, value.toString()]);
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error(`[POSTGRES] Set metadata error:`, e.message);
                }
            },
            async getMetadataResult(key) {
                await this.init();
                const client = await pool.connect();
                try {
                    const res = await client.query('SELECT value FROM metadata WHERE key=$1', [key]);
                    return res.rows[0] ? { ok: true, found: true, value: res.rows[0].value } : { ok: true, found: false, value: null };
                } finally { client.release(); }
            },
            async getMetadata(key) {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        const res = await client.query(`SELECT value FROM metadata WHERE key=$1`, [key]);
                        return res.rows[0] ? res.rows[0].value : null;
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error(`[POSTGRES] Get metadata error:`, e.message);
                    return null;
                }
            },
            async saveContact(jid, contact) {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        await client.query(`INSERT INTO contacts(jid, name, notify, verified_name, ts) VALUES($1, $2, $3, $4, $5)
               ON CONFLICT (jid) DO UPDATE SET name=$2, notify=$3, verified_name=$4, ts=$5`, [jid, contact.name || '', contact.notify || '', contact.verifiedName || '', Date.now()]);
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error('[POSTGRES] Save contact error:', e.message);
                }
            },
            async getContact(jid) {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        const res = await client.query(`SELECT * FROM contacts WHERE jid=$1`, [jid]);
                        return res.rows[0] || null;
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error('[POSTGRES] Get contact error:', e.message);
                    return null;
                }
            },
            async getAllContacts() {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        const res = await client.query(`SELECT jid, name, notify FROM contacts`);
                        const result = {};
                        res.rows.forEach(row => {
                            result[row.jid] = { id: row.jid, name: row.name, notify: row.notify };
                        });
                        return result;
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error('[POSTGRES] Get all contacts error:', e.message);
                    return {};
                }
            },
            async saveChat(jid, chat) {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        await client.query(`INSERT INTO chats(jid, name, conversation_timestamp, unread_count, ts) VALUES($1, $2, $3, $4, $5)
               ON CONFLICT (jid) DO UPDATE SET name=$2, conversation_timestamp=$3, unread_count=$4, ts=$5`, [jid, chat.name || '', chat.conversationTimestamp || 0, chat.unreadCount || 0, Date.now()]);
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error('[POSTGRES] Save chat error:', e.message);
                }
            },
            async getChat(jid) {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        const res = await client.query(`SELECT * FROM chats WHERE jid=$1`, [jid]);
                        return res.rows[0] || null;
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error('[POSTGRES] Get chat error:', e.message);
                    return null;
                }
            },
            async getAllChats() {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        const res = await client.query(`SELECT * FROM chats`);
                        const result = {};
                        res.rows.forEach(row => {
                            result[row.jid] = {
                                id: row.jid,
                                name: row.name,
                                conversationTimestamp: row.conversation_timestamp,
                                unreadCount: row.unread_count
                            };
                        });
                        return result;
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error('[POSTGRES] Get all chats error:', e.message);
                    return {};
                }
            },
            async deleteChat(jid) {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        await client.query(`DELETE FROM chats WHERE jid=$1`, [jid]);
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error('[POSTGRES] Delete chat error:', e.message);
                }
            },
            async saveSetting(chatId, key, value) {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        await client.query(`INSERT INTO settings(chat_id, key, value, ts) VALUES($1, $2, $3, $4)
               ON CONFLICT (chat_id, key) DO UPDATE SET value=$3, ts=$4`, [chatId, key, JSON.stringify(value), Date.now()]);
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error('[POSTGRES] Save setting error:', e.message);
                }
            },
            async getSettingResult(chatId, key) {
                await this.init();
                const client = await pool.connect();
                try {
                    const res = await client.query('SELECT value FROM settings WHERE chat_id=$1 AND key=$2', [chatId, key]);
                    return res.rows[0] ? { ok: true, found: true, value: JSON.parse(res.rows[0].value) } : { ok: true, found: false, value: null };
                } finally { client.release(); }
            },
            async getSetting(chatId, key) {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        const res = await client.query(`SELECT value FROM settings WHERE chat_id=$1 AND key=$2`, [chatId, key]);
                        return res.rows[0] ? JSON.parse(res.rows[0].value) : null;
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error('[POSTGRES] Get setting error:', e.message);
                    return null;
                }
            },
            async getAllSettingsResult(chatId) {
                await this.init();
                const client = await pool.connect();
                try {
                    const res = await client.query('SELECT key, value FROM settings WHERE chat_id=$1', [chatId]);
                    const result = {};
                    for (const row of res.rows) result[row.key] = JSON.parse(row.value);
                    return { ok: true, found: res.rows.length > 0, value: result };
                } finally { client.release(); }
            },
            async getAllSettings(chatId) {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        const res = await client.query(`SELECT key, value FROM settings WHERE chat_id=$1`, [chatId]);
                        const result = {};
                        res.rows.forEach(row => {
                            result[row.key] = JSON.parse(row.value);
                        });
                        return result;
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error('[POSTGRES] Get all settings error:', e.message);
                    return {};
                }
            },
            async cleanup() {
                try {
                    await this.init();
                    const client = await pool.connect();
                    try {
                        const res = await client.query(`DELETE FROM messages WHERE ts < $1`, [Date.now() - TTL_MS]);
                        if (res.rowCount > 0) {
                            console.log(`[POSTGRES] Cleaned up ${res.rowCount} old messages`);
                        }
                    }
                    finally {
                        client.release();
                    }
                }
                catch (e) {
                    console.error('[POSTGRES] Cleanup error:', e.message);
                }
            },
            async close() {
                try {
                    await pool.end();
                    console.log('[POSTGRES] Pool closed');
                }
                catch (e) {
                    console.error('[POSTGRES] Close error:', e.message);
                }
            }
        };
        backend = 'postgres';
        messageLimit = MESSAGE_LIMITS.postgres;
        printLog('store', 'PostgreSQL enabled - Unlimited storage with persistence');
    }
    catch (e) {
        printLog('warning', `PostgreSQL initialization failed: ${e.message}`);
    }
}
/**
 * ----------------- MySQL -----------------
*/
if (backend === 'memory' && MYSQL_URL) {
    try {
        const mysql = require('mysql2/promise');
        let mysqlConn = null;
        let connectPromise = null;
        let connectionAttempts = 0;
        let connectionFailed = false;
        const MAX_RETRIES = 3;
        adapters.mysql = {
            async getConn() {
                if (connectionFailed) {
                    throw new Error('MySQL connection permanently failed after multiple attempts');
                }
                if (mysqlConn)
                    return mysqlConn;
                if (connectPromise)
                    return connectPromise;
                if (connectionAttempts >= MAX_RETRIES) {
                    connectionFailed = true;
                    printLog('error', 'MySQL: Max connection attempts reached, disabling MySQL adapter');
                    throw new Error('Max MySQL connection attempts reached');
                }
                connectPromise = (async () => {
                    try {
                        connectionAttempts++;
                        mysqlConn = await mysql.createConnection(MYSQL_URL);
                        // Create all tables
                        await mysqlConn.execute(`
              CREATE TABLE IF NOT EXISTS messages (
                jid VARCHAR(255) NOT NULL,
                id VARCHAR(255) PRIMARY KEY,
                ts BIGINT NOT NULL,
                data LONGBLOB NOT NULL,
                INDEX idx_jid (jid),
                INDEX idx_ts (ts)
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);
                        await mysqlConn.execute(`
              CREATE TABLE IF NOT EXISTS message_counts (
                chat_id VARCHAR(255) NOT NULL,
                user_id VARCHAR(255) NOT NULL,
                count INT DEFAULT 0,
                PRIMARY KEY (chat_id, user_id)
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);
                        await mysqlConn.execute(`
              CREATE TABLE IF NOT EXISTS metadata (
                \`key\` VARCHAR(255) PRIMARY KEY,
                value TEXT
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);
                        await mysqlConn.execute(`
              CREATE TABLE IF NOT EXISTS contacts (
                jid VARCHAR(255) PRIMARY KEY,
                name TEXT,
                notify TEXT,
                verified_name TEXT,
                ts BIGINT NOT NULL
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);
                        await mysqlConn.execute(`
              CREATE TABLE IF NOT EXISTS chats (
                jid VARCHAR(255) PRIMARY KEY,
                name TEXT,
                conversation_timestamp BIGINT,
                unread_count INT DEFAULT 0,
                ts BIGINT NOT NULL
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);
                        await mysqlConn.execute(`
              CREATE TABLE IF NOT EXISTS settings (
                chat_id VARCHAR(255) NOT NULL,
                \`key\` VARCHAR(255) NOT NULL,
                value TEXT,
                ts BIGINT NOT NULL,
                PRIMARY KEY (chat_id, \`key\`)
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);
                        printLog('store', 'MySQL connection established and tables ready');
                        return mysqlConn;
                    }
                    catch (e) {
                        printLog('error', `MySQL connection error: ${e.message}`);
                        connectPromise = null;
                        mysqlConn = null;
                        throw e;
                    }
                })();
                return connectPromise;
            },
            async save(jid, id, msg) {
                try {
                    const conn = await this.getConn();
                    await conn.execute(`INSERT INTO messages(jid,id,ts,data) VALUES(?,?,?,?)
             ON DUPLICATE KEY UPDATE data=VALUES(data), ts=VALUES(ts)`, [jid, id, Date.now(), compress(msg)]);
                }
                catch (e) {
                    console.error(`[MYSQL] Save error:`, e.message);
                }
            },
            async load(jid, id) {
                try {
                    const conn = await this.getConn();
                    const [rows] = await conn.execute(`SELECT data FROM messages WHERE jid=? AND id=?`, [jid, id]);
                    return rows[0] ? decompress(rows[0].data) : null;
                }
                catch (e) {
                    console.error(`[MYSQL] Load error:`, e.message);
                    return null;
                }
            },
            async incrementCount(chatId, userId) {
                try {
                    const conn = await this.getConn();
                    await conn.execute(`INSERT INTO message_counts(chat_id, user_id, count) VALUES(?,?,1)
             ON DUPLICATE KEY UPDATE count = count + 1`, [chatId, userId]);
                }
                catch (e) {
                    console.error('[MYSQL] Increment count error:', e.message);
                }
            },
            async getCount(chatId, userId) {
                try {
                    const conn = await this.getConn();
                    const [rows] = await conn.execute(`SELECT count FROM message_counts WHERE chat_id=? AND user_id=?`, [chatId, userId]);
                    return rows[0] ? rows[0].count : 0;
                }
                catch (e) {
                    console.error('[MYSQL] Get count error:', e.message);
                    return 0;
                }
            },
            async getAllCounts() {
                try {
                    const conn = await this.getConn();
                    const [rows] = await conn.execute(`SELECT chat_id, user_id, count FROM message_counts`);
                    const result = { isPublic: true, messageCount: {} };
                    rows.forEach(row => {
                        if (!result.messageCount[row.chat_id]) {
                            result.messageCount[row.chat_id] = {};
                        }
                        result.messageCount[row.chat_id][row.user_id] = row.count;
                    });
                    const [metaRows] = await conn.execute(`SELECT value FROM metadata WHERE \`key\`='isPublic'`);
                    if (metaRows[0])
                        result.isPublic = metaRows[0].value === 'true';
                    return result;
                }
                catch (e) {
                    console.error('[MYSQL] Get all counts error:', e.message);
                    return { isPublic: true, messageCount: {} };
                }
            },
            async setPublicMode(isPublic) {
                try {
                    const conn = await this.getConn();
                    await conn.execute(`INSERT INTO metadata(\`key\`, value) VALUES('isPublic', ?)
             ON DUPLICATE KEY UPDATE value=VALUES(value)`, [isPublic.toString()]);
                }
                catch (e) {
                    console.error('[MYSQL] Set public mode error:', e.message);
                }
            },
            async setMetadataVerified(key, value) {
                const conn = await this.getConn();
                const expected = String(value);
                await conn.execute('INSERT INTO metadata(`key`, value) VALUES(?, ?) ON DUPLICATE KEY UPDATE value=VALUES(value)', [key, expected]);
                const [rows] = await conn.execute('SELECT value FROM metadata WHERE `key`=?', [key]);
                return rows[0]?.value === expected;
            },
            async setMetadata(key, value) {
                try {
                    const conn = await this.getConn();
                    await conn.execute(`INSERT INTO metadata(\`key\`, value) VALUES(?, ?)
             ON DUPLICATE KEY UPDATE value=VALUES(value)`, [key, value.toString()]);
                }
                catch (e) {
                    console.error(`[MYSQL] Set metadata error:`, e.message);
                }
            },
            async getMetadataResult(key) {
                const conn = await this.getConn();
                const [rows] = await conn.execute('SELECT value FROM metadata WHERE `key`=?', [key]);
                return rows[0] ? { ok: true, found: true, value: rows[0].value } : { ok: true, found: false, value: null };
            },
            async getMetadata(key) {
                try {
                    const conn = await this.getConn();
                    const [rows] = await conn.execute(`SELECT value FROM metadata WHERE \`key\`=?`, [key]);
                    return rows[0] ? rows[0].value : null;
                }
                catch (e) {
                    console.error(`[MYSQL] Get metadata error:`, e.message);
                    return null;
                }
            },
            async saveContact(jid, contact) {
                try {
                    const conn = await this.getConn();
                    await conn.execute(`INSERT INTO contacts(jid, name, notify, verified_name, ts) VALUES(?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE name=VALUES(name), notify=VALUES(notify), verified_name=VALUES(verified_name), ts=VALUES(ts)`, [jid, contact.name || '', contact.notify || '', contact.verifiedName || '', Date.now()]);
                }
                catch (e) {
                    console.error('[MYSQL] Save contact error:', e.message);
                }
            },
            async getContact(jid) {
                try {
                    const conn = await this.getConn();
                    const [rows] = await conn.execute(`SELECT * FROM contacts WHERE jid=?`, [jid]);
                    return rows[0] || null;
                }
                catch (e) {
                    console.error('[MYSQL] Get contact error:', e.message);
                    return null;
                }
            },
            async getAllContacts() {
                try {
                    const conn = await this.getConn();
                    const [rows] = await conn.execute(`SELECT jid, name, notify FROM contacts`);
                    const result = {};
                    rows.forEach(row => {
                        result[row.jid] = { id: row.jid, name: row.name, notify: row.notify };
                    });
                    return result;
                }
                catch (e) {
                    console.error('[MYSQL] Get all contacts error:', e.message);
                    return {};
                }
            },
            async saveChat(jid, chat) {
                try {
                    const conn = await this.getConn();
                    await conn.execute(`INSERT INTO chats(jid, name, conversation_timestamp, unread_count, ts) VALUES(?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE name=VALUES(name), conversation_timestamp=VALUES(conversation_timestamp), unread_count=VALUES(unread_count), ts=VALUES(ts)`, [jid, chat.name || '', chat.conversationTimestamp || 0, chat.unreadCount || 0, Date.now()]);
                }
                catch (e) {
                    console.error('[MYSQL] Save chat error:', e.message);
                }
            },
            async getChat(jid) {
                try {
                    const conn = await this.getConn();
                    const [rows] = await conn.execute(`SELECT * FROM chats WHERE jid=?`, [jid]);
                    return rows[0] || null;
                }
                catch (e) {
                    console.error('[MYSQL] Get chat error:', e.message);
                    return null;
                }
            },
            async getAllChats() {
                try {
                    const conn = await this.getConn();
                    const [rows] = await conn.execute(`SELECT * FROM chats`);
                    const result = {};
                    rows.forEach(row => {
                        result[row.jid] = {
                            id: row.jid,
                            name: row.name,
                            conversationTimestamp: row.conversation_timestamp,
                            unreadCount: row.unread_count
                        };
                    });
                    return result;
                }
                catch (e) {
                    console.error('[MYSQL] Get all chats error:', e.message);
                    return {};
                }
            },
            async deleteChat(jid) {
                try {
                    const conn = await this.getConn();
                    await conn.execute(`DELETE FROM chats WHERE jid=?`, [jid]);
                }
                catch (e) {
                    console.error('[MYSQL] Delete chat error:', e.message);
                }
            },
            async saveSetting(chatId, key, value) {
                try {
                    const conn = await this.getConn();
                    await conn.execute(`INSERT INTO settings(chat_id, \`key\`, value, ts) VALUES(?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE value=VALUES(value), ts=VALUES(ts)`, [chatId, key, JSON.stringify(value), Date.now()]);
                }
                catch (e) {
                    console.error('[MYSQL] Save setting error:', e.message);
                }
            },
            async getSettingResult(chatId, key) {
                const conn = await this.getConn();
                const [rows] = await conn.execute('SELECT value FROM settings WHERE chat_id=? AND `key`=?', [chatId, key]);
                return rows[0] ? { ok: true, found: true, value: JSON.parse(rows[0].value) } : { ok: true, found: false, value: null };
            },
            async getSetting(chatId, key) {
                try {
                    const conn = await this.getConn();
                    const [rows] = await conn.execute(`SELECT value FROM settings WHERE chat_id=? AND \`key\`=?`, [chatId, key]);
                    return rows[0] ? JSON.parse(rows[0].value) : null;
                }
                catch (e) {
                    console.error('[MYSQL] Get setting error:', e.message);
                    return null;
                }
            },
            async getAllSettingsResult(chatId) {
                const conn = await this.getConn();
                const [rows] = await conn.execute('SELECT `key`, value FROM settings WHERE chat_id=?', [chatId]);
                const result = {};
                for (const row of rows) result[row.key] = JSON.parse(row.value);
                return { ok: true, found: rows.length > 0, value: result };
            },
            async getAllSettings(chatId) {
                try {
                    const conn = await this.getConn();
                    const [rows] = await conn.execute(`SELECT \`key\`, value FROM settings WHERE chat_id=?`, [chatId]);
                    const result = {};
                    rows.forEach(row => {
                        result[row.key] = JSON.parse(row.value);
                    });
                    return result;
                }
                catch (e) {
                    console.error('[MYSQL] Get all settings error:', e.message);
                    return {};
                }
            },
            async cleanup() {
                try {
                    const conn = await this.getConn();
                    const [result] = await conn.execute(`DELETE FROM messages WHERE ts < ?`, [Date.now() - TTL_MS]);
                    if (result.affectedRows > 0) {
                        console.log(`[MYSQL] Cleaned up ${result.affectedRows} old messages`);
                    }
                }
                catch (e) {
                    console.error('[MYSQL] Cleanup error:', e.message);
                }
            },
            async close() {
                try {
                    if (mysqlConn) {
                        await mysqlConn.end();
                        mysqlConn = null;
                        console.log('[MYSQL] Connection closed');
                    }
                }
                catch (e) {
                    console.error('[MYSQL] Close error:', e.message);
                }
            }
        };
        backend = 'mysql';
        messageLimit = MESSAGE_LIMITS.mysql;
        printLog('store', 'MySQL enabled - Unlimited storage with persistence');
    }
    catch (e) {
        printLog('warning', `MySQL initialization failed: ${e.message}`);
    }
}
/**
* ----------------- SQLite -----------------
* Only used if DB_URL is explicitly set in .env
*/
if (backend === 'memory' && SQLITE_URL) {
    try {
        const Database = require('better-sqlite3');
        const dir = path.dirname(SQLITE_URL);
        if (!fs.existsSync(dir))
            fs.mkdirSync(dir, { recursive: true });
        const sqlite = new Database(SQLITE_URL);
        sqlite.pragma('journal_mode = WAL');
        sqlite.pragma('synchronous = NORMAL');
        sqlite.pragma('cache_size = -64000');
        sqlite.pragma('temp_store = MEMORY');
        // Create all tables
        sqlite.prepare(`
      CREATE TABLE IF NOT EXISTS messages (
        jid TEXT NOT NULL,
        id TEXT PRIMARY KEY,
        ts INTEGER NOT NULL,
        data BLOB NOT NULL
      )
    `).run();
        sqlite.prepare(`CREATE INDEX IF NOT EXISTS idx_messages_jid ON messages(jid)`).run();
        sqlite.prepare(`CREATE INDEX IF NOT EXISTS idx_messages_ts ON messages(ts)`).run();
        sqlite.prepare(`
      CREATE TABLE IF NOT EXISTS message_counts (
        chat_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        count INTEGER DEFAULT 0,
        PRIMARY KEY (chat_id, user_id)
      )
    `).run();
        sqlite.prepare(`
      CREATE TABLE IF NOT EXISTS metadata (
        key TEXT PRIMARY KEY,
        value TEXT
      )
    `).run();
        sqlite.prepare(`
      CREATE TABLE IF NOT EXISTS contacts (
        jid TEXT PRIMARY KEY,
        name TEXT,
        notify TEXT,
        verified_name TEXT,
        ts INTEGER NOT NULL
      )
    `).run();
        sqlite.prepare(`
      CREATE TABLE IF NOT EXISTS chats (
        jid TEXT PRIMARY KEY,
        name TEXT,
        conversation_timestamp INTEGER,
        unread_count INTEGER DEFAULT 0,
        ts INTEGER NOT NULL
      )
    `).run();
        sqlite.prepare(`
      CREATE TABLE IF NOT EXISTS settings (
        chat_id TEXT NOT NULL,
        key TEXT NOT NULL,
        value TEXT,
        ts INTEGER NOT NULL,
        PRIMARY KEY (chat_id, key)
      )
    `).run();
        const saveStmt = sqlite.prepare(`INSERT OR REPLACE INTO messages VALUES (?,?,?,?)`);
        const loadStmt = sqlite.prepare(`SELECT data FROM messages WHERE jid=? AND id=?`);
        const cleanupStmt = sqlite.prepare(`DELETE FROM messages WHERE ts < ?`);
        const countStmt = sqlite.prepare(`SELECT COUNT(*) as count FROM messages WHERE jid=?`);
        const deleteOldestStmt = sqlite.prepare(`
      DELETE FROM messages WHERE jid=? AND id IN (
        SELECT id FROM messages WHERE jid=? ORDER BY ts ASC LIMIT ?
      )
    `);
        const incrementCountStmt = sqlite.prepare(`
      INSERT INTO message_counts(chat_id, user_id, count) VALUES(?,?,1)
      ON CONFLICT(chat_id, user_id) DO UPDATE SET count = count + 1
    `);
        const getCountStmt = sqlite.prepare(`SELECT count FROM message_counts WHERE chat_id=? AND user_id=?`);
        const getAllCountsStmt = sqlite.prepare(`SELECT chat_id, user_id, count FROM message_counts`);
        const getMetaStmt = sqlite.prepare(`SELECT value FROM metadata WHERE key='isPublic'`);
        const setMetaStmt = sqlite.prepare(`INSERT OR REPLACE INTO metadata(key, value) VALUES('isPublic', ?)`);
        const getMetadataStmt = sqlite.prepare(`SELECT value FROM metadata WHERE key=?`);
        const setMetadataStmt = sqlite.prepare(`INSERT OR REPLACE INTO metadata(key, value) VALUES(?, ?)`);
        const saveContactStmt = sqlite.prepare(`INSERT OR REPLACE INTO contacts(jid, name, notify, verified_name, ts) VALUES(?, ?, ?, ?, ?)`);
        const getContactStmt = sqlite.prepare(`SELECT * FROM contacts WHERE jid=?`);
        const getAllContactsStmt = sqlite.prepare(`SELECT jid, name, notify FROM contacts`);
        const saveChatStmt = sqlite.prepare(`INSERT OR REPLACE INTO chats(jid, name, conversation_timestamp, unread_count, ts) VALUES(?, ?, ?, ?, ?)`);
        const getChatStmt = sqlite.prepare(`SELECT * FROM chats WHERE jid=?`);
        const getAllChatsStmt = sqlite.prepare(`SELECT * FROM chats`);
        const deleteChatStmt = sqlite.prepare(`DELETE FROM chats WHERE jid=?`);
        const saveSettingStmt = sqlite.prepare(`INSERT OR REPLACE INTO settings(chat_id, key, value, ts) VALUES(?, ?, ?, ?)`);
        const getSettingStmt = sqlite.prepare(`SELECT value FROM settings WHERE chat_id=? AND key=?`);
        const getAllSettingsStmt = sqlite.prepare(`SELECT key, value FROM settings WHERE chat_id=?`);
        adapters.sqlite = {
            save(jid, id, msg) {
                try {
                    saveStmt.run(jid, id, Date.now(), compress(msg));
                    const { count } = countStmt.get(jid);
                    if (count > MESSAGE_LIMITS.sqlite) {
                        const toDelete = count - MESSAGE_LIMITS.sqlite;
                        deleteOldestStmt.run(jid, jid, toDelete);
                    }
                }
                catch (e) {
                    console.error(`[SQLITE] Save error:`, e.message);
                }
            },
            load(jid, id) {
                try {
                    const row = loadStmt.get(jid, id);
                    return row ? decompress(row.data) : null;
                }
                catch (e) {
                    console.error(`[SQLITE] Load error:`, e.message);
                    return null;
                }
            },
            incrementCount(chatId, userId) {
                try {
                    incrementCountStmt.run(chatId, userId);
                }
                catch (e) {
                    console.error('[SQLITE] Increment count error:', e.message);
                }
            },
            getCount(chatId, userId) {
                try {
                    const row = getCountStmt.get(chatId, userId);
                    return row ? row.count : 0;
                }
                catch (e) {
                    console.error('[SQLITE] Get count error:', e.message);
                    return 0;
                }
            },
            getAllCounts() {
                try {
                    const rows = getAllCountsStmt.all();
                    const result = { isPublic: true, messageCount: {} };
                    rows.forEach(row => {
                        if (!result.messageCount[row.chat_id]) {
                            result.messageCount[row.chat_id] = {};
                        }
                        result.messageCount[row.chat_id][row.user_id] = row.count;
                    });
                    const metaRow = getMetaStmt.get();
                    if (metaRow)
                        result.isPublic = metaRow.value === 'true';
                    return result;
                }
                catch (e) {
                    console.error('[SQLITE] Get all counts error:', e.message);
                    return { isPublic: true, messageCount: {} };
                }
            },
            setPublicMode(isPublic) {
                try {
                    setMetaStmt.run(isPublic.toString());
                }
                catch (e) {
                    console.error('[SQLITE] Set public mode error:', e.message);
                }
            },
            setMetadataVerified(key, value) {
                const expected = String(value);
                setMetadataStmt.run(key, expected);
                return getMetadataStmt.get(key)?.value === expected;
            },
            setMetadata(key, value) {
                try {
                    setMetadataStmt.run(key, value.toString());
                }
                catch (e) {
                    console.error(`[SQLITE] Set metadata error:`, e.message);
                }
            },
            getMetadataResult(key) {
                const row = getMetadataStmt.get(key);
                return row ? { ok: true, found: true, value: row.value } : { ok: true, found: false, value: null };
            },
            getMetadata(key) {
                try {
                    const row = getMetadataStmt.get(key);
                    return row ? row.value : null;
                }
                catch (e) {
                    console.error(`[SQLITE] Get metadata error:`, e.message);
                    return null;
                }
            },
            saveContact(jid, contact) {
                try {
                    saveContactStmt.run(jid, contact.name || '', contact.notify || '', contact.verifiedName || '', Date.now());
                }
                catch (e) {
                    console.error('[SQLITE] Save contact error:', e.message);
                }
            },
            getContact(jid) {
                try {
                    return getContactStmt.get(jid) || null;
                }
                catch (e) {
                    console.error('[SQLITE] Get contact error:', e.message);
                    return null;
                }
            },
            getAllContacts() {
                try {
                    const rows = getAllContactsStmt.all();
                    const result = {};
                    rows.forEach(row => {
                        result[row.jid] = { id: row.jid, name: row.name, notify: row.notify };
                    });
                    return result;
                }
                catch (e) {
                    console.error('[SQLITE] Get all contacts error:', e.message);
                    return {};
                }
            },
            saveChat(jid, chat) {
                try {
                    saveChatStmt.run(jid, chat.name || '', chat.conversationTimestamp || 0, chat.unreadCount || 0, Date.now());
                }
                catch (e) {
                    console.error('[SQLITE] Save chat error:', e.message);
                }
            },
            getChat(jid) {
                try {
                    return getChatStmt.get(jid) || null;
                }
                catch (e) {
                    console.error('[SQLITE] Get chat error:', e.message);
                    return null;
                }
            },
            getAllChats() {
                try {
                    const rows = getAllChatsStmt.all();
                    const result = {};
                    rows.forEach(row => {
                        result[row.jid] = {
                            id: row.jid,
                            name: row.name,
                            conversationTimestamp: row.conversation_timestamp,
                            unreadCount: row.unread_count
                        };
                    });
                    return result;
                }
                catch (e) {
                    console.error('[SQLITE] Get all chats error:', e.message);
                    return {};
                }
            },
            deleteChat(jid) {
                try {
                    deleteChatStmt.run(jid);
                }
                catch (e) {
                    console.error('[SQLITE] Delete chat error:', e.message);
                }
            },
            saveSetting(chatId, key, value) {
                try {
                    saveSettingStmt.run(chatId, key, JSON.stringify(value), Date.now());
                }
                catch (e) {
                    console.error('[SQLITE] Save setting error:', e.message);
                }
            },
            getSettingResult(chatId, key) {
                const row = getSettingStmt.get(chatId, key);
                return row ? { ok: true, found: true, value: JSON.parse(row.value) } : { ok: true, found: false, value: null };
            },
            getSetting(chatId, key) {
                try {
                    const row = getSettingStmt.get(chatId, key);
                    return row ? JSON.parse(row.value) : null;
                }
                catch (e) {
                    console.error('[SQLITE] Get setting error:', e.message);
                    return null;
                }
            },
            getAllSettingsResult(chatId) {
                const rows = getAllSettingsStmt.all(chatId);
                const result = {};
                for (const row of rows) result[row.key] = JSON.parse(row.value);
                return { ok: true, found: rows.length > 0, value: result };
            },
            getAllSettings(chatId) {
                try {
                    const rows = getAllSettingsStmt.all(chatId);
                    const result = {};
                    rows.forEach(row => {
                        result[row.key] = JSON.parse(row.value);
                    });
                    return result;
                }
                catch (e) {
                    console.error('[SQLITE] Get all settings error:', e.message);
                    return {};
                }
            },
            cleanup() {
                try {
                    const result = cleanupStmt.run(Date.now() - TTL_MS);
                    if (result.changes > 0) {
                        console.log(`[SQLITE] Cleaned up ${result.changes} old messages`);
                    }
                }
                catch (e) {
                    console.error('[SQLITE] Cleanup error:', e.message);
                }
            },
            close() {
                try {
                    sqlite.close();
                    console.log('[SQLITE] Database closed');
                }
                catch (e) {
                    console.error('[SQLITE] Close error:', e.message);
                }
            }
        };
        backend = 'sqlite';
        messageLimit = MESSAGE_LIMITS.sqlite;
        printLog('store', `SQLite enabled - Max ${MESSAGE_LIMITS.sqlite} messages per chat with persistence`);
    }
    catch (e) {
        printLog('warning', `SQLite initialization failed: ${e.message}`);
        printLog('info', 'Falling back to memory + JSON file storage');
    }
}
// Log if still using memory mode
if (backend === 'memory') {
    printLog('store', `Using JSON - Max ${MESSAGE_LIMITS.memory} messages per chat`);
}
/**
* STORE OBJECT (MAIN)
*/
function stableSettingValue(value) {
    if (Array.isArray(value)) return value.map(stableSettingValue);
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.keys(value).filter(key => key !== '__forgeGameRuntimeId').sort().map(key => [key, stableSettingValue(value[key])]));
    }
    return value;
}

function stableSettingString(value) {
    return JSON.stringify(stableSettingValue(value));
}

const SETTING_READ_CACHE_TTL_MS = 30000;
const SETTING_READ_CACHE_MAX_ENTRIES = 5000;
// Large, cumulative leaderboard maps are read on demand and rewritten only when a game records a result.
// Keeping duplicate copies in the general settings LRU retains every participant record in RAM for 30s.
// Read these directly from the backing store instead; score history remains fully persistent.
const NON_CACHEABLE_SETTING_KEYS = new Set(['triviaRecords', 'mathRecords', 'hangmanHighScores']);
const settingReadCache = new Map();

function cloneSettingValue(value) {
    if (value == null || typeof value !== 'object') return value;
    const legacySymbol = Symbol.for('forge.gameSessionRuntimeId');
    const runtimeId = value.__forgeGameRuntimeId || value[legacySymbol] || null;
    let cloned;
    try { cloned = structuredClone(value); }
    catch { cloned = JSON.parse(JSON.stringify(value)); }
    // structuredClone intentionally omits non-enumerable properties. Preserve
    // the runtime fence when a session enters the read cache, otherwise the
    // next cache hit would incorrectly treat the same-process session as stale.
    if (runtimeId && cloned && typeof cloned === 'object' && !Array.isArray(cloned)) {
        Object.defineProperty(cloned, '__forgeGameRuntimeId', {
            value: runtimeId, enumerable: false, configurable: true, writable: false
        });
    }
    return cloned;
}

function settingCacheKey(chatId, key) {
    return JSON.stringify([String(chatId || ''), String(key || '')]);
}

function invalidateSettingReadCache(chatId, key) {
    if (chatId != null) {
        settingReadCache.delete(settingCacheKey(chatId, key));
        return;
    }
    // The JSON-file backend stores the whole key in one file, so all cached
    // chat scopes for that setting must be invalidated together.
    for (const [cacheKey, entry] of settingReadCache) {
        if (entry.key === key) settingReadCache.delete(cacheKey);
    }
}

function mergePendingIncrement(target, key, entry) {
    const existing = target.get(key);
    target.set(key, { ...entry, count: (existing?.count || 0) + entry.count });
}

function scheduleCounterFlush(delay = COUNTER_FLUSH_INTERVAL_MS) {
    if (counterFlushTimer) return;
    counterFlushTimer = setTimeout(() => {
        counterFlushTimer = null;
        flushPendingCounterWrites().catch(error =>
            printLog('warning', `[STORE] Counter batch flush failed: ${error.message}`)
        );
    }, delay);
    counterFlushTimer.unref?.();
}

async function flushPendingCounterWrites() {
    if (counterFlushPromise) return counterFlushPromise;
    if (!pendingMessageCountIncrements.size && !pendingWeeklyCountIncrements.size) return 0;

    const messageBatch = [...pendingMessageCountIncrements.values()];
    const weeklyBatch = [...pendingWeeklyCountIncrements.values()];
    pendingMessageCountIncrements.clear();
    pendingWeeklyCountIncrements.clear();
    for (const entry of messageBatch) inFlightMessageCountIncrements.set(JSON.stringify([entry.chatId, entry.userId]), entry);
    for (const entry of weeklyBatch) inFlightWeeklyCountIncrements.set(JSON.stringify([entry.chatId, entry.weekKey, entry.userId]), entry);

    counterFlushPromise = (async () => {
        let flushed = 0;
        if (messageBatch.length) {
            try {
                if (backend === 'mongo' && adapters.mongo?.incrementCounts) {
                    await adapters.mongo.incrementCounts(messageBatch);
                } else {
                    await Promise.all(messageBatch.map(({ chatId, userId, count }) =>
                        Promise.all(Array.from({ length: count }, () => adapters[backend].incrementCount(chatId, userId)))
                    ));
                }
                flushed += messageBatch.length;
            } catch (error) {
                // Mongo bulk writes may partially succeed. Do not replay an
                // uncertain $inc batch, which could double-count successful rows.
                printLog('warning', `[STORE] Message-count batch failed; avoiding a potentially duplicating retry (${messageBatch.length} entries): ${error.message}`);
            } finally {
                for (const entry of messageBatch) inFlightMessageCountIncrements.delete(JSON.stringify([entry.chatId, entry.userId]));
            }
        }

        if (weeklyBatch.length) {
            try {
                if (backend === 'mongo' && adapters.mongo?.incrementWeeklyCounts) {
                    await adapters.mongo.incrementWeeklyCounts(weeklyBatch);
                } else {
                    const byChat = new Map();
                    for (const entry of weeklyBatch) {
                        if (!byChat.has(entry.chatId)) byChat.set(entry.chatId, new Map());
                        const byWeek = byChat.get(entry.chatId);
                        if (!byWeek.has(entry.weekKey)) byWeek.set(entry.weekKey, {});
                        byWeek.get(entry.weekKey)[entry.userId] = (byWeek.get(entry.weekKey)[entry.userId] || 0) + entry.count;
                    }
                    for (const [chatId, byWeek] of byChat) {
                        const data = await adapters[backend].getSetting(chatId, 'weeklyMessageCounts') || {};
                        for (const [weekKey, counts] of byWeek) {
                            if (!data[weekKey]) data[weekKey] = {};
                            for (const [userId, count] of Object.entries(counts)) {
                                data[weekKey][userId] = (data[weekKey][userId] || 0) + count;
                            }
                        }
                        const recentWeeks = Object.keys(data).sort().slice(-4);
                        for (const key of Object.keys(data)) if (!recentWeeks.includes(key)) delete data[key];
                        await adapters[backend].saveSetting(chatId, 'weeklyMessageCounts', data);
                    }
                }
                for (const chatId of new Set(weeklyBatch.map(entry => entry.chatId))) {
                    invalidateSettingReadCache(chatId, 'weeklyMessageCounts');
                }
                flushed += weeklyBatch.length;
            } catch (error) {
                // A bulk update may have committed some groups before failing;
                // dropping the uncertain batch is safer than double-incrementing.
                printLog('warning', `[STORE] Weekly-count batch failed; avoiding a potentially duplicating retry (${weeklyBatch.length} entries): ${error.message}`);
            } finally {
                for (const entry of weeklyBatch) inFlightWeeklyCountIncrements.delete(JSON.stringify([entry.chatId, entry.weekKey, entry.userId]));
            }
        }
        return flushed;
    })();

    try {
        return await counterFlushPromise;
    } finally {
        counterFlushPromise = null;
        if (pendingMessageCountIncrements.size || pendingWeeklyCountIncrements.size) {
            scheduleCounterFlush(5000);
        }
    }
}

const store = {
    messages: {},
    contacts: {},
    chats: {},
    messageCount: {},
    isPublic: true,
    botMode: 'public',
    botModeLoaded: backend === 'memory',
    async readFromFile(filePath = STORE_FILE) {
        try {
            if (backend !== 'memory') {
                const contacts = await adapters[backend].getAllContacts();
                const chats = await adapters[backend].getAllChats();
                const mode = await this.getBotMode();
                this.contacts = contacts;
                this.chats = chats;
                this.botMode = mode;
                // console.log('[STORE] Loaded data from database')
            }
            else {
                if (fs.existsSync(filePath)) {
                    const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
                    this.contacts = data.contacts || {};
                    this.chats = data.chats || {};
                    this.botMode = data.botMode || 'public';
                    this.messages = data.messages || {};
                    this.cleanupData();
                    // console.log('[STORE] Loaded from file (memory mode)')
                }
            }
        }
        catch (e) {
            console.warn('[STORE] Failed to read store file:', e.message);
        }
        await this.loadMessageCounts();
    },
    async writeToFile(filePath = STORE_FILE) {
        try {
            if (backend !== 'memory') {
                return;
            }
            const data = {
                contacts: this.contacts,
                chats: this.chats,
                botMode: this.botMode || 'public',
                messages: this.messages
            };
            await writeJsonAtomically(filePath, data, 2);
        }
        catch (e) {
            console.warn('[STORE] Failed to write store file:', e.message);
        }
        await this.saveMessageCounts();
        if (backend === 'memory') await flushWeeklyMessageCounts();
    },
    async loadMessageCounts() {
        if (backend === 'memory') {
            try {
                if (fs.existsSync(MESSAGE_COUNT_FILE)) {
                    const data = JSON.parse(fs.readFileSync(MESSAGE_COUNT_FILE, 'utf-8'));
                    this.messageCount = data.messageCount || data;
                    this.isPublic = typeof data.isPublic === 'boolean' ? data.isPublic : true;
                    // console.log('[STORE] Loaded message counts from file')
                }
            }
            catch (e) {
                console.warn('[STORE] Failed to read message count file:', e.message);
            }
        }
    },
    async saveMessageCounts() {
        if (backend === 'memory') {
            try {
                const dir = path.dirname(MESSAGE_COUNT_FILE);
                if (!fs.existsSync(dir))
                    fs.mkdirSync(dir, { recursive: true });
                const data = {
                    isPublic: this.isPublic,
                    messageCount: this.messageCount
                };
                await writeJsonAtomically(MESSAGE_COUNT_FILE, data, 2);
            }
            catch (e) {
                console.warn('[STORE] Failed to write message count file:', e.message);
            }
        }
    },
    cleanupData() {
        if (this.messages && backend === 'memory') {
            Object.keys(this.messages).forEach(jid => {
                if (typeof this.messages[jid] === 'object' && !Array.isArray(this.messages[jid])) {
                    const messages = Object.values(this.messages[jid]);
                    this.messages[jid] = messages.slice(-MAX_MESSAGES);
                }
                else if (Array.isArray(this.messages[jid])) {
                    if (this.messages[jid].length > MAX_MESSAGES) {
                        this.messages[jid] = this.messages[jid].slice(-MAX_MESSAGES);
                    }
                }
            });
        }
        if (this.chats) {
            Object.keys(this.chats).forEach(chatId => {
                if (this.chats[chatId].messages) {
                    delete this.chats[chatId].messages;
                }
            });
        }
    },
    bind(ev) {
        ev.on('messages.upsert', async ({ messages }) => {
            for (const msg of messages) {
                if (!msg.key?.remoteJid)
                    continue;
                const jid = msg.key.remoteJid;
                const slim = slimMessage(msg);
                if (backend === 'memory') {
                    this.messages[jid] = this.messages[jid] || [];
                    this.messages[jid].push(slim);
                    if (this.messages[jid].length > MAX_MESSAGES) {
                        this.messages[jid] = this.messages[jid].slice(-MAX_MESSAGES);
                    }
                }
                else {
                    try {
                        await adapters[backend].save(jid, msg.key.id, slim);
                    }
                    catch (e) {
                        console.error(`[STORE] Failed to save message ${msg.key.id}:`, e.message);
                    }
                }
            }
        });
        ev.on('contacts.update', async (contacts) => {
            for (const contact of contacts) {
                if (contact.id) {
                    const contactData = {
                        id: contact.id,
                        name: contact.notify || contact.name || contact.verifiedName || '',
                        notify: contact.notify,
                        verifiedName: contact.verifiedName
                    };
                    if (backend === 'memory') {
                        this.contacts[contact.id] = contactData;
                    }
                    else {
                        try {
                            await adapters[backend].saveContact(contact.id, contactData);
                        }
                        catch (e) {
                            console.error(`[STORE] Failed to save contact:`, e.message);
                        }
                    }
                }
            }
        });
        ev.on('contacts.set', async (contacts) => {
            for (const contact of contacts) {
                if (contact.id) {
                    const contactData = {
                        id: contact.id,
                        name: contact.notify || contact.name || contact.verifiedName || '',
                        notify: contact.notify,
                        verifiedName: contact.verifiedName
                    };
                    if (backend === 'memory') {
                        this.contacts[contact.id] = contactData;
                    }
                    else {
                        try {
                            await adapters[backend].saveContact(contact.id, contactData);
                        }
                        catch (e) {
                            console.error(`[STORE] Failed to save contact:`, e.message);
                        }
                    }
                }
            }
        });
        ev.on('chats.set', async (chats) => {
            for (const chat of chats) {
                if (chat.id) {
                    const chatData = {
                        id: chat.id,
                        name: chat.name || chat.subject || '',
                        conversationTimestamp: chat.conversationTimestamp,
                        unreadCount: chat.unreadCount || 0
                    };
                    if (backend === 'memory') {
                        this.chats[chat.id] = chatData;
                    }
                    else {
                        try {
                            await adapters[backend].saveChat(chat.id, chatData);
                        }
                        catch (e) {
                            console.error(`[STORE] Failed to save chat:`, e.message);
                        }
                    }
                }
            }
        });
        ev.on('chats.update', async (chats) => {
            for (const chat of chats) {
                if (chat.id) {
                    if (backend === 'memory') {
                        const existing = this.chats[chat.id] || {};
                        this.chats[chat.id] = {
                            id: chat.id,
                            name: chat.name || chat.subject || existing.name || '',
                            conversationTimestamp: chat.conversationTimestamp || existing.conversationTimestamp,
                            unreadCount: chat.unreadCount !== undefined ? chat.unreadCount : existing.unreadCount
                        };
                    }
                    else {
                        try {
                            const existing = await adapters[backend].getChat(chat.id) || {};
                            const chatData = {
                                id: chat.id,
                                name: chat.name || chat.subject || existing.name || '',
                                conversationTimestamp: chat.conversationTimestamp || existing.conversation_timestamp,
                                unreadCount: chat.unreadCount !== undefined ? chat.unreadCount : existing.unread_count
                            };
                            await adapters[backend].saveChat(chat.id, chatData);
                        }
                        catch (e) {
                            console.error(`[STORE] Failed to update chat:`, e.message);
                        }
                    }
                }
            }
        });
        ev.on('chats.delete', async (chats) => {
            for (const chatId of chats) {
                if (backend === 'memory') {
                    delete this.chats[chatId];
                    delete this.messages[chatId];
                }
                else {
                    try {
                        await adapters[backend].deleteChat(chatId);
                    }
                    catch (e) {
                        console.error(`[STORE] Failed to delete chat:`, e.message);
                    }
                }
            }
        });
    },
    async loadMessage(jid, id) {
        if (backend === 'memory') {
            const msg = this.messages[jid]?.find(m => m.key.id === id) || null;
            return msg;
        }
        else {
            try {
                return await adapters[backend].load(jid, id);
            }
            catch (e) {
                console.error(`[STORE] Failed to load message ${id}:`, e.message);
                return null;
            }
        }
    },
    async saveSetting(chatId, key, value) {
        if (!await isOutboundScopeCurrent()) {
            printLog('warning', `[STORE] Rejected setting write from an obsolete async scope: key=${key}`);
            return false;
        }
        value = stampGameSessionValue(key, value);
        if (isGameSessionSetting(key) && value != null && !isCurrentGameSessionValue(key, value)) {
            printLog('warning', `[STORE] Rejected stale game-session write: key=${key}`);
            return false;
        }
        const persistedValue = serializeGameSessionValue(key, value);
        invalidateSettingReadCache(backend === 'memory' ? null : chatId, key);
        if (backend === 'memory') {
            const dataDir = './data';
            if (!fs.existsSync(dataDir))
                fs.mkdirSync(dataDir, { recursive: true });
            const filePath = path.join(dataDir, `${key}.json`);
            try {
                // Always save as flat format
                fs.writeFileSync(filePath, JSON.stringify(persistedValue, null, 2));
                return true;
            }
            catch (e) {
                console.error(`[STORE] Failed to save setting ${key}:`, e.message);
                return false;
            }
        }
        else {
            try {
                const saved = await adapters[backend].saveSetting(chatId, key, persistedValue);
                return saved !== false;
            }
            catch (e) {
                console.error(`[STORE] Failed to save setting ${key}:`, e.message);
                return false;
            }
        }
    },
    async updateSettingArrayMembersVerified(chatId, key, items, operation) {
        const values = [...new Set((Array.isArray(items) ? items : [items]).filter(value => value !== undefined && value !== null))];
        if (!values.length || !['add', 'remove'].includes(operation)) return false;
        if (backend === 'mongo') {
            try {
                invalidateSettingReadCache(chatId, key);
                const updated = await adapters.mongo.updateSettingArrayMembers(chatId, key, values, operation);
                if (!updated) return false;
                const persisted = await adapters.mongo.getSettingResult(chatId, key);
                if (!persisted?.ok) return false;
                const current = Array.isArray(persisted.value) ? persisted.value : [];
                return operation === 'add'
                    ? values.every(value => current.includes(value))
                    : values.every(value => !current.includes(value));
            } catch (error) {
                printLog('error', `[STORE] Setting array member update failed: ${key}: ${error.message}`);
                return false;
            }
        }
        const read = await this.getSettingResult(chatId, key);
        if (!read?.ok) return false;
        const current = Array.isArray(read.value) ? [...read.value] : [];
        const next = operation === 'add'
            ? [...new Set([...current, ...values])]
            : current.filter(value => !values.includes(value));
        if (next.length === current.length && next.every((value, index) => value === current[index])) return true;
        return this.saveSettingVerified(chatId, key, next);
    },
    async saveSettingVerified(chatId, key, value) {
        value = stampGameSessionValue(key, value);
        const expected = stableSettingString(value);
        const saved = await this.saveSetting(chatId, key, value);
        if (saved === false) return false;
        if (backend === 'memory') {
            try {
                const filePath = path.join('./data', `${key}.json`);
                const persisted = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
                return stableSettingString(persisted) === expected;
            } catch {
                return false;
            }
        }
        const persisted = await this.getSettingResult(chatId, key);
        if (!persisted?.ok) return false;
        if (!persisted.found) return value === null || value === undefined;
        return stableSettingString(persisted.value) === expected;
    },
    async getSettingResult(chatId, key) {
        // Security-sensitive callers must distinguish an absent record from a
        // failed read. Never cache a read failure as an empty permission list.
        if (backend === 'mongo') {
            try {
                return await adapters.mongo.getSettingResult(chatId, key);
            } catch (error) {
                printLog('error', `[STORE] Setting read failed: ${key}: ${error.message}`);
                return { ok: false, found: false, value: null, error };
            }
        }
        if (backend === 'memory') {
            const filePath = path.join('./data', `${key}.json`);
            try {
                const raw = await fs.promises.readFile(filePath, 'utf8');
                const data = JSON.parse(raw);
                let value = null;
                if (Array.isArray(data)) value = data;
                else if (data && typeof data === 'object') {
                    if (Object.prototype.hasOwnProperty.call(data, chatId)) value = data[chatId];
                    else {
                        const keys = Object.keys(data);
                        const legacyGroupMap = keys.length > 0 && keys.every(groupId => groupId.endsWith('@g.us'));
                        value = legacyGroupMap && chatId !== 'global' ? null : data;
                    }
                } else value = data;
                if (isGameSessionSetting(key) && !isCurrentGameSessionValue(key, value)) value = null;
                return { ok: true, found: value !== null && value !== undefined, value: cloneSettingValue(value) };
            } catch (error) {
                if (error?.code === 'ENOENT') return { ok: true, found: false, value: null };
                printLog('error', `[STORE] Setting read failed: ${key}: ${error.message}`);
                return { ok: false, found: false, value: null, error };
            }
        }
        if (typeof adapters[backend]?.getSettingResult === 'function') {
            try { return await adapters[backend].getSettingResult(chatId, key); }
            catch (error) {
                printLog('error', `[STORE] Setting read failed: ${key}: ${error.message}`);
                return { ok: false, found: false, value: null, error };
            }
        }
        return { ok: false, found: false, value: null, error: new Error(`Reliable setting reads are not implemented for backend ${backend}`) };
    },
    async getSettingOrThrow(chatId, key) {
        const result = await this.getSettingResult(chatId, key);
        if (!result?.ok) {
            printLog('error', `[STORE] Could not read setting (${chatId}/${key}): ${result?.error?.message || 'storage read failed'}`);
            throw new Error(`Setting could not be read: ${key}`);
        }
        let value = result.found ? result.value : null;
        if (isGameSessionSetting(key) && !isCurrentGameSessionValue(key, value)) value = null;
        return restoreGameSessionValue(key, cloneSettingValue(value));
    },
    async getSettingForGameResume(chatId, key) {
        if (!isGameSessionSetting(key)) return this.getSettingOrThrow(chatId, key);
        const result = await this.getSettingResult(chatId, key);
        if (!result?.ok) {
            printLog('error', `[STORE] Could not load game session for resume (${chatId}/${key}): ${result?.error?.message || 'storage read failed'}`);
            throw new Error(`Game session state could not be read for resume: ${key}`);
        }
        const value = result.found ? result.value : null;
        if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
        invalidateSettingReadCache(backend === 'memory' ? null : chatId, key);
        return claimGameSessionValue(key, cloneSettingValue(value));
    },
    async getSetting(chatId, key) {
        const cacheable = !NON_CACHEABLE_SETTING_KEYS.has(String(key));
        const cacheKey = settingCacheKey(chatId, key);
        const now = Date.now();
        const cached = cacheable ? settingReadCache.get(cacheKey) : null;
        if (cached && now - cached.cachedAt < SETTING_READ_CACHE_TTL_MS) {
            if (isGameSessionSetting(key) && !isCurrentGameSessionValue(key, cached.value)) {
                settingReadCache.delete(cacheKey);
                return null;
            }
            settingReadCache.delete(cacheKey);
            settingReadCache.set(cacheKey, cached);
            return restoreGameSessionValue(key, cloneSettingValue(cached.value));
        }
        if (cached) settingReadCache.delete(cacheKey);

        const result = await this.getSettingResult(chatId, key);
        // Preserve the legacy nullable API for callers that do not yet use
        // getSettingResult, but never cache an infrastructure failure as an
        // empty/missing setting.
        if (!result?.ok) return null;
        let value = result.found ? result.value : null;
        if (isGameSessionSetting(key) && !isCurrentGameSessionValue(key, value)) value = null;

        if (cacheable) {
            settingReadCache.set(cacheKey, {
                chatId,
                key,
                value: cloneSettingValue(value),
                cachedAt: Date.now(),
            });
            while (settingReadCache.size > SETTING_READ_CACHE_MAX_ENTRIES) {
                settingReadCache.delete(settingReadCache.keys().next().value);
            }
        }
        return restoreGameSessionValue(key, cloneSettingValue(value));
    },
    async getAllSettingsResult(chatId) {
        if (backend === 'memory') {
            const dataDir = './data';
            const result = {};
            try {
                if (!fs.existsSync(dataDir)) return { ok: true, found: false, value: result };
                const files = await fs.promises.readdir(dataDir);
                for (const file of files.filter(name => name.endsWith('.json'))) {
                    const key = path.basename(file, '.json');
                    if (key === 'messageCount' || key === 'owner') continue;
                    const raw = await fs.promises.readFile(path.join(dataDir, file), 'utf8');
                    const data = JSON.parse(raw);
                    if (data && typeof data === 'object' && !Array.isArray(data)) {
                        if (Object.prototype.hasOwnProperty.call(data, chatId)) result[key] = data[chatId];
                        else {
                            const keys = Object.keys(data);
                            const legacyGroupMap = keys.length > 0 && keys.every(groupId => groupId.endsWith('@g.us'));
                            if (!legacyGroupMap || chatId === 'global') result[key] = data;
                        }
                    } else result[key] = data;
                }
                return { ok: true, found: Object.keys(result).length > 0, value: result };
            } catch (error) {
                printLog('error', `[STORE] Could not read all settings for ${chatId}: ${error.message}`);
                return { ok: false, found: false, value: null, error };
            }
        }
        if (typeof adapters[backend]?.getAllSettingsResult === 'function') {
            try { return await adapters[backend].getAllSettingsResult(chatId); }
            catch (error) {
                printLog('error', `[STORE] Could not read all settings for ${chatId}: ${error.message}`);
                return { ok: false, found: false, value: null, error };
            }
        }
        return { ok: false, found: false, value: null, error: new Error(`Reliable settings reads are not implemented for backend ${backend}`) };
    },
    async getAllSettings(chatId) {
        if (backend === 'memory') {
            const dataDir = './data';
            const result = {};
            try {
                if (fs.existsSync(dataDir)) {
                    const files = fs.readdirSync(dataDir).filter(f => f.endsWith('.json'));
                    for (const file of files) {
                        const key = path.basename(file, '.json');
                        if (key === 'messageCount' || key === 'owner')
                            continue;
                        const filePath = path.join(dataDir, file);
                        const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
                        if (data[chatId]) {
                            result[key] = data[chatId];
                        }
                    }
                }
                return result;
            }
            catch (e) {
                console.error(`[STORE] Failed to get all settings:`, e.message);
                return {};
            }
        }
        else {
            try {
                return await adapters[backend].getAllSettings(chatId);
            }
            catch (e) {
                console.error(`[STORE] Failed to get all settings:`, e.message);
                return {};
            }
        }
    },
    /**
    * BOT MODE METHODS (Advanced)
    */
    async setBotMode(mode) {
        const validModes = ['public', 'private', 'groups', 'inbox', 'self'];
        if (!validModes.includes(mode)) {
            console.warn(`[STORE] Invalid mode: ${mode}, defaulting to public`);
            mode = 'public';
        }
        if (backend === 'memory') {
            this.botMode = mode;
        }
        else {
            try {
                if (typeof adapters[backend]?.setMetadataVerified !== 'function') {
                    throw new Error(`Verified metadata writes are not implemented for backend ${backend}`);
                }
                const persisted = await adapters[backend].setMetadataVerified('botMode', mode);
                if (!persisted) throw new Error('Bot mode could not be verified in persistent storage.');
                this.botMode = mode;
                this.botModeLoaded = true;
            }
            catch (e) {
                console.error(`[STORE] Failed to set bot mode:`, e.message);
                throw e;
            }
        }
    },
    async getBotMode() {
        if (backend === 'memory') {
            return this.botMode || 'public';
        }
        else {
            if (this.botModeLoaded) return this.botMode || 'public';
            try {
                if (typeof adapters[backend]?.getMetadataResult !== 'function') {
                    throw new Error(`Reliable metadata reads are not implemented for backend ${backend}`);
                }
                const result = await adapters[backend].getMetadataResult('botMode');
                if (!result?.ok) throw new Error('Bot mode metadata read failed.');
                this.botMode = (result.found ? result.value : null) || 'public';
                this.botModeLoaded = true;
                return this.botMode;
            }
            catch (e) {
                console.error(`[STORE] Failed to get bot mode:`, e.message);
                throw e;
            }
        }
    },
    async incrementWeeklyMessageCount(chatId, userId, weekKey) {
        if (!chatId || !userId || !weekKey) return;
        if (backend === 'memory') {
            const data = await loadWeeklyMessageCounts();
            if (!data[chatId]) data[chatId] = {};
            if (!data[chatId][weekKey]) data[chatId][weekKey] = {};
            data[chatId][weekKey][userId] = (data[chatId][weekKey][userId] || 0) + 1;
            const recentWeeks = Object.keys(data[chatId]).sort().slice(-4);
            for (const key of Object.keys(data[chatId])) {
                if (!recentWeeks.includes(key)) delete data[chatId][key];
            }
            weeklyMessageCountsVersion++;
            scheduleWeeklyMessageCountsFlush();
            return;
        }
        const key = JSON.stringify([chatId, weekKey, userId]);
        mergePendingIncrement(pendingWeeklyCountIncrements, key, { chatId, weekKey, userId, count: 1 });
        scheduleCounterFlush();
    },
    async getWeeklyMessageCounts(chatId, weekKey) {
        if (backend === 'memory') {
            try {
                const data = await loadWeeklyMessageCounts();
                return { ...(data[chatId]?.[weekKey] || {}) };
            } catch (error) {
                printLog('warning', `[STORE] Weekly message counts read failed: ${error.message}`);
                return {};
            }
        }
        try {
            const data = await adapters[backend].getSetting(chatId, 'weeklyMessageCounts') || {};
            const counts = { ...(data[weekKey] || {}) };
            for (const entry of [...inFlightWeeklyCountIncrements.values(), ...pendingWeeklyCountIncrements.values()]) {
                if (entry.chatId === chatId && entry.weekKey === weekKey) {
                    counts[entry.userId] = (counts[entry.userId] || 0) + entry.count;
                }
            }
            return counts;
        } catch (e) {
            console.error('[STORE] Weekly message count read failed:', e.message);
            return {};
        }
    },
    async incrementMessageCount(chatId, userId, _pushName) {
        if (backend === 'memory') {
            if (!this.messageCount[chatId]) {
                this.messageCount[chatId] = {};
            }
            if (!this.messageCount[chatId][userId]) {
                this.messageCount[chatId][userId] = 0;
            }
            this.messageCount[chatId][userId]++;
        }
        else {
            const key = JSON.stringify([chatId, userId]);
            mergePendingIncrement(pendingMessageCountIncrements, key, { chatId, userId, count: 1 });
            scheduleCounterFlush();
        }
    },
    async getMessageCount(chatId, userId) {
        if (backend === 'memory') {
            return this.messageCount[chatId]?.[userId] || 0;
        }
        else {
            try {
                const persisted = await adapters[backend].getCount(chatId, userId);
                const key = JSON.stringify([chatId, userId]);
                return persisted + (pendingMessageCountIncrements.get(key)?.count || 0) + (inFlightMessageCountIncrements.get(key)?.count || 0);
            }
            catch (e) {
                console.error(`[STORE] Failed to get count for ${userId}:`, e.message);
                const key = JSON.stringify([chatId, userId]);
                return (pendingMessageCountIncrements.get(key)?.count || 0) + (inFlightMessageCountIncrements.get(key)?.count || 0);
            }
        }
    },
    async clearMessageCounts(chatId) {
        if (!chatId) return 0;
        // Drain writes already queued before deleting, so an in-flight batch
        // cannot recreate records immediately after the reset.
        await flushPendingCounterWrites();
        if (backend === 'memory') {
            const previous = Object.keys(this.messageCount?.[chatId] || {}).length;
            delete this.messageCount[chatId];
            return previous;
        }
        if (backend === 'mongo' && adapters.mongo?.deleteCounts) {
            return adapters.mongo.deleteCounts(chatId);
        }
        throw new Error('Ranking reset is currently supported only by the active MongoDB or memory store.');
    },
    async getAllMessageCounts() {
        if (backend === 'memory') {
            return {
                isPublic: this.isPublic,
                messageCount: this.messageCount
            };
        }
        else {
            try {
                const result = await adapters[backend].getAllCounts();
                if (!result.messageCount) result.messageCount = {};
                for (const entry of [...inFlightMessageCountIncrements.values(), ...pendingMessageCountIncrements.values()]) {
                    if (!result.messageCount[entry.chatId]) result.messageCount[entry.chatId] = {};
                    result.messageCount[entry.chatId][entry.userId] =
                        (result.messageCount[entry.chatId][entry.userId] || 0) + entry.count;
                }
                return result;
            }
            catch (e) {
                console.error(`[STORE] Failed to get all counts:`, e.message);
                return { isPublic: true, messageCount: {} };
            }
        }
    },
    async setPublicMode(isPublic) {
        if (backend === 'memory') {
            this.isPublic = isPublic;
        }
        else {
            try {
                await adapters[backend].setPublicMode(isPublic);
            }
            catch (e) {
                console.error(`[STORE] Failed to set public mode:`, e.message);
            }
        }
    },
    async getPublicMode() {
        if (backend === 'memory') {
            return this.isPublic;
        }
        else {
            try {
                const data = await adapters[backend].getAllCounts();
                return data.isPublic;
            }
            catch (e) {
                console.error(`[STORE] Failed to get public mode:`, e.message);
                return true;
            }
        }
    },
    /**
    * Get store statistics
    */
    getStats() {
        let totalMessages = 0;
        const totalContacts = Object.keys(this.contacts).length;
        const totalChats = Object.keys(this.chats).length;
        let totalMessageCounts = 0;
        if (backend === 'memory') {
            Object.values(this.messages).forEach(chatMessages => {
                if (Array.isArray(chatMessages)) {
                    totalMessages += chatMessages.length;
                }
            });
            Object.values(this.messageCount).forEach(chatCounts => {
                if (typeof chatCounts === 'object') {
                    totalMessageCounts += Object.keys(chatCounts).length;
                }
            });
        }
        return {
            backend,
            messages: backend === 'memory' ? totalMessages : 'stored in database',
            contacts: totalContacts,
            chats: totalChats,
            messageCounts: backend === 'memory' ? totalMessageCounts : 'stored in database',
            maxMessagesPerChat: messageLimit === Infinity ? 'unlimited' : messageLimit,
            isPublic: this.isPublic,
            botMode: this.botMode
        };
    }
};
/**
* LIFECYCLE MANAGEMENT
*/
if (backend !== 'memory') {
    setTimeout(() => {
        if (adapters[backend].cleanup) {
            Promise.resolve(adapters[backend].cleanup()).catch(err => console.error('[STORE] Initial cleanup error:', err));
        }
    }, 5 * 60 * 1000);
    cleanupTimer = setInterval(() => {
        if (adapters[backend].cleanup) {
            Promise.resolve(adapters[backend].cleanup()).catch(err => console.error('[STORE] Periodic cleanup error:', err));
        }
    }, CLEANUP_INTERVAL);
}
if (backend === 'memory') {
    setInterval(() => {
        store.writeToFile();
    }, 5 * 60 * 1000);
}
setInterval(() => {
    if (store.chats) {
        let cleaned = 0;
        Object.keys(store.chats).forEach(chatId => {
            if (store.chats[chatId].messages) {
                delete store.chats[chatId].messages;
                cleaned++;
            }
        });
        if (cleaned > 0) {
            console.log(`[STORE] Cleaned messages from ${cleaned} chats`);
        }
    }
}, 60 * 1000);
const gracefulShutdown = async (signal) => {
    console.log(`[STORE] Received ${signal}, shutting down gracefully...`);
    if (cleanupTimer) {
        clearInterval(cleanupTimer);
        cleanupTimer = null;
    }
    // Flush the WhatsApp/Baileys session (pre-keys, per-contact Signal
    // ratchets) to MongoDB BEFORE exiting. Without this, a normal Render
    // redeploy/restart (which sends SIGTERM) could lose up to the last 20
    // seconds of session state - the gap between periodic backups - and
    // every contact whose session advanced in that gap starts failing to
    // decrypt ("Bad MAC") once the old, stale state is restored on the
    // next boot. This was happening in production (2026-10-29).
    if (isMongoBackupEnabled()) {
        try {
            await backupSessionToMongo();
            console.log('[STORE] Final WhatsApp session backup complete');
        }
        catch (e) {
            console.error('[STORE] Final session backup failed:', e.message);
        }
    }
    if (backend === 'memory') {
        store.writeToFile();
    }
    if (backend !== 'memory' && adapters[backend].close) {
        try {
            await adapters[backend].close();
        }
        catch (e) {
            console.error('[STORE] Error during shutdown:', e.message);
        }
    }
    console.log('[STORE] Shutdown complete');
};
process.on('SIGINT', async () => {
    await gracefulShutdown('SIGINT');
    process.exit(0);
});
process.on('SIGTERM', async () => {
    await gracefulShutdown('SIGTERM');
    process.exit(0);
});
process.on('beforeExit', async () => {
    if (backend === 'memory') {
        store.writeToFile();
    }
});
process.on('uncaughtException', (err) => {
    // Never serialize exception objects: stacks and nested causes may expose protocol/session internals.
    console.error('[STORE] Uncaught exception:', err?.name || 'Error');
    if (backend === 'memory') {
        store.writeToFile();
    }
});
process.on('unhandledRejection', (reason) => {
    // Do not log the promise or rejection object; either may retain sensitive payloads.
    const reasonType = reason && typeof reason === 'object' ? (reason.name || reason.constructor?.name || 'Error') : typeof reason;
    console.error('[STORE] Unhandled rejection:', reasonType);
});
// console.log(`[STORE] Initialized with backend: ${backend}`)
// console.log(`[STORE] Message limit per chat: ${messageLimit === Infinity ? 'unlimited' : messageLimit}`)
export default store;
/*****************************************************************************
 *                                                                           *
 *                     Developed By Qasim Ali                                *
 *                                                                           *
 *  🌐  GitHub   : https://github.com/GlobalTechInfo                         *
 *  ▶️  YouTube  : https://youtube.com/@GlobalTechInfo                       *
 *  💬  WhatsApp : https://whatsapp.com/channel/0029VagJIAr3bbVBCpEkAM07     *
 *                                                                           *
 *    © 2026 GlobalTechInfo. All rights reserved.                            *
 *                                                                           *
 *    Description: This file is part of the MEGA-MD Project.                 *
 *                 Unauthorized copying or distribution is prohibited.       *
 *                                                                           *
 *****************************************************************************/
