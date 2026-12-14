import { describe, expect, it } from 'vitest';
import { claimInboundMessage } from '../../lib/durableMessageLedger.js';

const makeMessage = (chatId = '120363000000000000@g.us', messageId = 'MSG-1') => ({
    key: { remoteJid: chatId, id: messageId, fromMe: false },
    messageTimestamp: 1800000000,
    message: { conversation: 'hello' },
});

function makeCollection() {
    const documents = new Map();
    return {
        documents,
        async updateOne(filter, update, options) {
            expect(options).toEqual({ upsert: true });
            if (documents.has(filter._id)) {
                return { matchedCount: 1, upsertedCount: 0 };
            }
            documents.set(filter._id, update.$setOnInsert);
            return { matchedCount: 0, upsertedCount: 1 };
        },
    };
}

describe('durable inbound WhatsApp message claims', () => {
    it('claims a new chat/message identity exactly once', async () => {
        const collection = makeCollection();
        const getCollection = async () => collection;
        expect(await claimInboundMessage(makeMessage(), { getCollection })).toBe(true);
        expect(await claimInboundMessage(makeMessage(), { getCollection })).toBe(false);
        expect(collection.documents.size).toBe(1);
    });

    it('scopes identical message IDs to their chat IDs', async () => {
        const collection = makeCollection();
        const getCollection = async () => collection;
        expect(await claimInboundMessage(makeMessage('chat-a', 'same-id'), { getCollection })).toBe(true);
        expect(await claimInboundMessage(makeMessage('chat-b', 'same-id'), { getCollection })).toBe(true);
        expect(collection.documents.size).toBe(2);
    });

    it('rejects incomplete message identities', async () => {
        await expect(claimInboundMessage({ key: { remoteJid: 'chat-a' } }, {
            getCollection: async () => makeCollection(),
        })).rejects.toThrow(/identity is incomplete/i);
    });

    it('fails closed when MongoDB is unavailable', async () => {
        await expect(claimInboundMessage(makeMessage(), {
            getCollection: async () => { throw new Error('database unavailable'); },
        })).rejects.toThrow('database unavailable');
    });

    it('treats a concurrent duplicate-key upsert as already claimed', async () => {
        const collection = {
            updateOne: async () => { throw Object.assign(new Error('duplicate key'), { code: 11000 }); },
        };
        expect(await claimInboundMessage(makeMessage(), {
            getCollection: async () => collection,
        })).toBe(false);
    });
});
