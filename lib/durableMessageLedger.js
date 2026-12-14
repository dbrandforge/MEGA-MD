import mongoose from 'mongoose';
import { createHash } from 'node:crypto';
import { printLog } from './print.js';

const COLLECTION_NAME = 'processed_whatsapp_messages';
const CONNECT_TIMEOUT_MS = 8000;

let connection = null;
let collectionPromise = null;

function identityKey(chatId, messageId) {
    return createHash('sha256')
        .update(String(chatId))
        .update('\0')
        .update(String(messageId))
        .digest('hex');
}

async function getLedgerCollection() {
    const mongoUrl = String(process.env.MONGO_URL || '').trim();
    if (!mongoUrl) throw new Error('MONGO_URL is unavailable; inbound message claims cannot be verified.');

    if (!collectionPromise) {
        connection = mongoose.createConnection(mongoUrl, {
            serverSelectionTimeoutMS: CONNECT_TIMEOUT_MS,
            maxPoolSize: 2,
            minPoolSize: 0,
        });
        connection.on('error', () => {
            printLog('error', '[message-ledger] MongoDB connection error; inbound processing will fail closed.');
        });
        collectionPromise = connection.asPromise()
            .then(() => connection.collection(COLLECTION_NAME))
            .catch(error => {
                collectionPromise = null;
                try { connection?.close().catch(() => {}); } catch {}
                connection = null;
                throw error;
            });
    }
    return collectionPromise;
}

/**
 * Atomically claim a WhatsApp message identity before any reply-producing
 * handler can see it. The _id index is MongoDB's built-in unique constraint.
 *
 * Claims are intentionally permanent: expiring them would re-open the replay
 * window after a sufficiently old reconnect or history delivery. A successful
 * claim is at-most-once; a crash after claiming may drop that message, but can
 * never cause the bot to answer it twice.
 */
export async function claimInboundMessage(message, {
    getCollection = getLedgerCollection,
    now = () => new Date(),
} = {}) {
    const chatId = String(message?.key?.remoteJid || '').trim();
    const messageId = String(message?.key?.id || '').trim();
    if (!chatId || !messageId) {
        throw new Error('Inbound message identity is incomplete; refusing processing.');
    }

    const collection = await getCollection();
    if (!collection || typeof collection.updateOne !== 'function') {
        throw new Error('Durable inbound message ledger is unavailable.');
    }

    const _id = identityKey(chatId, messageId);
    const document = {
        _id,
        chatId,
        messageId,
        claimedAt: now(),
    };
    const timestamp = message?.messageTimestamp;
    if (timestamp !== undefined && timestamp !== null) {
        document.messageTimestamp = String(
            typeof timestamp?.toNumber === 'function' ? timestamp.toNumber() : timestamp
        );
    }

    try {
        const result = await collection.updateOne(
            { _id },
            { $setOnInsert: document },
            { upsert: true }
        );
        return result?.upsertedCount === 1;
    } catch (error) {
        // Two concurrent upserts can race on the same unique _id. The loser is
        // a duplicate delivery, not a reason to process the message.
        if (error?.code === 11000 || error?.code === 11001) return false;
        throw error;
    }
}

export function closeInboundMessageLedger() {
    const current = connection;
    connection = null;
    collectionPromise = null;
    if (current) return current.close();
    return Promise.resolve();
}
