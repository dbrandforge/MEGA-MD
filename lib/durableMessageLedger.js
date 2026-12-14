import { createHash } from 'node:crypto';
import { getInboundMessageLedgerCollection } from './sessionBackup.js';

/**
 * Durable, at-most-once inbound identity claim.
 *
 * The collection's built-in unique _id index makes this atomic across
 * concurrent workers and process restarts. Claims are intentionally retained
 * permanently so old reconnect/history deliveries cannot become eligible again.
 */
function identityKey(chatId, messageId) {
    return createHash('sha256')
        .update(String(chatId))
        .update('\0')
        .update(String(messageId))
        .digest('hex');
}

export async function claimInboundMessage(message, {
    getCollection = getInboundMessageLedgerCollection,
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

    const document = {
        _id: identityKey(chatId, messageId),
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
            { _id: document._id },
            { $setOnInsert: document },
            { upsert: true }
        );
        return result?.upsertedCount === 1;
    } catch (error) {
        // Concurrent duplicate upserts can race on the unique _id index.
        if (error?.code === 11000 || error?.code === 11001) return false;
        throw error;
    }
}
