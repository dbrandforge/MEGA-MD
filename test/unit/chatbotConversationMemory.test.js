import { describe, expect, it } from 'vitest';
import {
    createKeyedSerialExecutor,
    getCachedConversationHistory,
    getConversationMemoryKey,
    setCachedConversationHistory,
    normalizeConversationParticipant,
    selectConversationContext
} from '../../lib/chatbotConversationMemory.js';

describe('Forge Guard individual conversation memory scopes', () => {
    it('isolates different participants inside the same group', () => {
        const forge = getConversationMemoryKey({
            chatId: '120363000000000000@g.us',
            senderId: '2348011111111@s.whatsapp.net',
            isGroup: true
        });
        const member = getConversationMemoryKey({
            chatId: '120363000000000000@g.us',
            senderId: '2348022222222@s.whatsapp.net',
            isGroup: true
        });
        expect(forge).not.toBe(member);
        expect(forge).toContain('group:120363000000000000@g.us:user:2348011111111@s.whatsapp.net');
    });

    it('keeps one participant separate across different groups', () => {
        const senderId = '2348011111111@s.whatsapp.net';
        const first = getConversationMemoryKey({ chatId: 'group-a@g.us', senderId, isGroup: true });
        const second = getConversationMemoryKey({ chatId: 'group-b@g.us', senderId, isGroup: true });
        expect(first).not.toBe(second);
    });

    it('uses an individual DM scope rather than a shared group scope', () => {
        const first = getConversationMemoryKey({
            chatId: '2348011111111@s.whatsapp.net',
            senderId: '2348011111111@s.whatsapp.net',
            isGroup: false
        });
        const second = getConversationMemoryKey({
            chatId: '2348022222222@s.whatsapp.net',
            senderId: '2348022222222@s.whatsapp.net',
            isGroup: false
        });
        expect(first).not.toBe(second);
        expect(first).toBe('dm:2348011111111@s.whatsapp.net');
    });

    it('normalizes Baileys device-qualified JIDs to the same participant identity', () => {
        expect(normalizeConversationParticipant('2348011111111:7@s.whatsapp.net'))
            .toBe('2348011111111@s.whatsapp.net');
    });

    it('refuses to create a shared group-memory key without a participant identity', () => {
        expect(getConversationMemoryKey({
            chatId: '120363000000000000@g.us',
            senderId: '',
            isGroup: true
        })).toBeNull();
    });

    it('preserves every inbound turn in FIFO order while allowing other people to proceed independently', async () => {
        const run = createKeyedSerialExecutor();
        const order = [];
        let releaseFirst;
        const firstGate = new Promise(resolve => { releaseFirst = resolve; });
        const first = run('group:user-a', async () => {
            order.push('a-start');
            await firstGate;
            order.push('a-end');
        });
        const second = run('group:user-a', async () => { order.push('a-next'); });
        const other = run('group:user-b', async () => { order.push('b-start'); });
        await other;
        expect(order).toContain('b-start');
        expect(order).not.toContain('a-next');
        releaseFirst();
        await Promise.all([first, second]);
        expect(order).toEqual(['a-start', 'b-start', 'a-end', 'a-next']);
    });
});


describe('bounded chatbot conversation history cache', () => {
    it('evicts the least-recently-used transcript while preserving recent histories', () => {
        const messages = new Map();
        const loaded = new Set();
        setCachedConversationHistory(messages, loaded, 'a', [{ text: 'A' }], 2);
        setCachedConversationHistory(messages, loaded, 'b', [{ text: 'B' }], 2);
        expect(getCachedConversationHistory(messages, loaded, 'a')).toEqual([{ text: 'A' }]);
        setCachedConversationHistory(messages, loaded, 'c', [{ text: 'C' }], 2);

        expect(getCachedConversationHistory(messages, loaded, 'a')).toEqual([{ text: 'A' }]);
        expect(getCachedConversationHistory(messages, loaded, 'b')).toBeUndefined();
        expect(getCachedConversationHistory(messages, loaded, 'c')).toEqual([{ text: 'C' }]);
        expect(messages.size).toBe(2);
        expect(loaded.size).toBe(2);
    });

    it('returns an empty transcript as a cached value rather than treating it as a miss', () => {
        const messages = new Map();
        const loaded = new Set();
        setCachedConversationHistory(messages, loaded, 'empty', [], 5);
        expect(getCachedConversationHistory(messages, loaded, 'empty')).toEqual([]);
    });
});


describe('active conversation context selection', () => {
    const now = 1_800_000_000_000;
    const history = [
        { name: 'Forge Bot', text: 'That smile clearly got your attention.', at: now - 4 * 60_000 },
        { name: 'Casey', text: 'Should I describe him?', at: now - 3 * 60_000 },
        { name: 'Forge Bot', text: 'Of course. Tell me what he looks like.', at: now - 2 * 60_000 }
    ];

    it('carries natural follow-ups in an active group thread even when they do not match a phrase list', () => {
        expect(selectConversationContext('He is tall and brown-skinned.', history, {
            isGroup: true, explicitlyAddressed: true, now
        })).toEqual(history);
    });

    it('carries natural DM statements without requiring an explicit follow-up phrase', () => {
        expect(selectConversationContext('I finally saw him again.', history, {
            isGroup: false, now
        })).toEqual(history);
    });

    it('starts a clean context for a standalone factual DM question', () => {
        expect(selectConversationContext('What is artificial intelligence?', history, {
            isGroup: false, now
        })).toEqual([]);
    });

    it('carries a short answer to the bot’s immediately preceding question', () => {
        const awaitingAnswer = [
            { name: 'Forge Bot', text: 'What kind of business are you starting?', at: now - 1000 }
        ];
        expect(selectConversationContext('Streetwear', awaitingAnswer, {
            isGroup: false, now
        })).toEqual(awaitingAnswer);
    });

    it('keeps only the latest eight recent turns', () => {
        const many = Array.from({ length: 12 }, (_, index) => ({
            name: index % 2 ? 'Casey' : 'Forge Bot',
            text: 'turn ' + index,
            at: now - (12 - index) * 1000
        }));
        const selected = selectConversationContext('And then?', many, {
            isGroup: true, activeFollowup: true, now
        });
        expect(selected).toHaveLength(8);
        expect(selected[0].text).toBe('turn 4');
        expect(selected[7].text).toBe('turn 11');
    });

    it('does not carry stale history into a new conversation', () => {
        const stale = history.map(item => ({ ...item, at: now - 3 * 60 * 60 * 1000 }));
        expect(selectConversationContext('What is artificial intelligence?', stale, {
            isGroup: false, now
        })).toEqual([]);
    });
});
