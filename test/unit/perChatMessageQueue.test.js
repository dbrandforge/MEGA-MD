import { describe, expect, it, vi } from 'vitest';
import { createPerChatMessageQueue } from '../../lib/perChatMessageQueue.js';

function deferred() {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    return { promise, resolve };
}

describe('per-chat message queue', () => {
    it('preserves FIFO order within a chat while allowing different chats to run concurrently', async () => {
        const firstGate = deferred();
        const started = [];
        const completed = [];
        const queue = createPerChatMessageQueue({
            maxConcurrentChats: 2,
            processMessage: async item => {
                started.push(item.id);
                if (item.id === 'a1') await firstGate.promise;
                completed.push(item.id);
            }
        });

        queue.enqueue('group-a', { id: 'a1' });
        queue.enqueue('group-a', { id: 'a2' });
        queue.enqueue('group-b', { id: 'b1' });

        await Promise.resolve();
        await Promise.resolve();
        expect(started).toEqual(['a1', 'b1']);
        expect(queue.getStats().active).toBe(2);
        expect(queue.getStats().pending).toBe(1);

        firstGate.resolve();
        await vi.waitFor(() => expect(completed).toEqual(['b1', 'a1', 'a2']));
        expect(started).toEqual(['a1', 'b1', 'a2']);
        expect(queue.getStats()).toMatchObject({ active: 0, pending: 0, chats: 0 });
    });

    it('rejects excess per-chat backlog while preserving FIFO for accepted messages', async () => {
        const gate = deferred();
        const processed = [];
        const queue = createPerChatMessageQueue({
            maxConcurrentChats: 1,
            maxPendingPerChat: 150,
            maxPendingTotal: 600,
            processMessage: async item => {
                if (item.id === 0) await gate.promise;
                processed.push(item.id);
            }
        });

        expect(queue.enqueue('large-group', { id: 0 })).toBe(true);
        await Promise.resolve();
        await Promise.resolve();
        for (let id = 1; id <= 1200; id++) {
            expect(queue.enqueue('large-group', { id })).toBe(id <= 150);
        }
        expect(queue.getStats()).toMatchObject({ pending: 150, rejected: 1050 });

        gate.resolve();
        await vi.waitFor(() => expect(processed).toHaveLength(151));
        expect(processed).toEqual(Array.from({ length: 151 }, (_, id) => id));
        expect(queue.getStats()).toMatchObject({ active: 0, pending: 0, rejected: 1050 });
    });

    it('continues draining after a message processor throws', async () => {
        const onError = vi.fn();
        const processed = [];
        const queue = createPerChatMessageQueue({
            processMessage: async item => {
                if (item.id === 'bad') throw new Error('expected failure');
                processed.push(item.id);
            },
            onError
        });

        queue.enqueue('group-a', { id: 'bad' });
        queue.enqueue('group-a', { id: 'good' });
        await vi.waitFor(() => expect(processed).toEqual(['good']));
        expect(onError).toHaveBeenCalledTimes(1);
        expect(queue.getStats()).toMatchObject({ active: 0, pending: 0 });
    });
});


describe('per-chat message queue restart boundary', () => {
    it('discards queued work from an invalidated socket generation', async () => {
        const gate = deferred();
        const processed = [];
        const queue = createPerChatMessageQueue({
            maxConcurrentChats: 1,
            processMessage: async item => {
                if (item.id === 'in-flight') await gate.promise;
                processed.push(item.id);
            }
        });

        queue.enqueue('group-a', { id: 'in-flight' });
        queue.enqueue('group-a', { id: 'stale-queued' });
        await Promise.resolve();
        await Promise.resolve();

        const invalidation = queue.invalidateAll();
        expect(invalidation.discarded).toBe(1);
        expect(queue.getStats().pending).toBe(0);

        gate.resolve();
        await vi.waitFor(() => expect(queue.getStats().active).toBe(0));
        expect(processed).toEqual(['in-flight']);
        expect(queue.getStats().pending).toBe(0);
    });

    it('marks an in-flight worker as obsolete after generation invalidation', async () => {
        const gate = deferred();
        let workerContext;
        const queue = createPerChatMessageQueue({
            processMessage: async (_item, _chatId, context) => {
                workerContext = context;
                await gate.promise;
            }
        });

        queue.enqueue('group-a', { id: 'running' });
        await vi.waitFor(() => expect(workerContext).toBeDefined());
        expect(workerContext.isCurrent()).toBe(true);
        queue.invalidateAll();
        expect(workerContext.isCurrent()).toBe(false);
        gate.resolve();
        await vi.waitFor(() => expect(queue.getStats().active).toBe(0));
    });
});
