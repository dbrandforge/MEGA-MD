import { describe, expect, it, vi } from 'vitest';
import { createConversationMemoryBatchWriter } from '../../lib/chatbotMemoryBatchWriter.js';

describe('conversation memory batch writer', () => {
    it('coalesces updates for one person into the latest transcript', async () => {
        const writes = [];
        const writer = createConversationMemoryBatchWriter({
            autoStart: false,
            flushRecord: async (key, value) => writes.push([key, value])
        });
        writer.enqueue('dm:person-a', [{ text: 'first' }]);
        writer.enqueue('dm:person-a', [{ text: 'latest' }]);
        expect(writer.getPendingCount()).toBe(1);
        expect(await writer.flush({ force: true })).toEqual({ written: 1, remaining: 0 });
        expect(writes).toEqual([['dm:person-a', [{ text: 'latest' }]]]);
        writer.stop();
    });

    it('retains failed records for a later retry', async () => {
        const flushRecord = vi.fn().mockRejectedValueOnce(new Error('temporary failure')).mockResolvedValueOnce();
        const writer = createConversationMemoryBatchWriter({ autoStart: false, flushRecord });
        writer.enqueue('dm:person-b', [{ text: 'hello' }]);
        expect((await writer.flush({ force: true })).remaining).toBe(1);
        expect((await writer.flush({ force: true })).written).toBe(1);
        expect(flushRecord).toHaveBeenCalledTimes(2);
        writer.stop();
    });

    it('copies queued history so later caller mutations cannot change it', async () => {
        let saved;
        const writer = createConversationMemoryBatchWriter({
            autoStart: false,
            flushRecord: async (_key, value) => { saved = value; }
        });
        const history = [{ text: 'hello', at: 1 }];
        writer.enqueue('dm:person-c', history);
        history[0].text = 'changed';
        await writer.flush({ force: true });
        expect(saved[0].text).toBe('hello');
        writer.stop();
    });
});
