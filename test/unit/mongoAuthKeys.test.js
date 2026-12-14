import { describe, it, expect, vi } from 'vitest';
import { createMongoKeyStore, authKeyFilename } from '../../lib/mongoAuthKeys.js';

const BufferJSON = {
    replacer: (_k, v) => (Buffer.isBuffer(v) || v?.type === 'Buffer') ? { type: 'Buffer', data: Buffer.from(v.data ?? v).toString('base64') } : v,
    reviver: (_k, v) => v?.type === 'Buffer' ? Buffer.from(v.data, 'base64') : v,
};
function fakeModel() {
    const db = new Map();
    const stats = { bulk: 0, finds: 0 };
    return {
        db, stats,
        find: q => ({ select: () => ({ lean: async () => { stats.finds++; return q.filename.$in.filter(f => db.has(f)).map(f => ({ filename: f, content: db.get(f) })); } }) }),
        bulkWrite: async ops => {
            stats.bulk++;
            for (const op of ops) {
                if (op.deleteOne) db.delete(op.deleteOne.filter.filename);
                else db.set(op.updateOne.filter.filename, op.updateOne.update.$set.content);
            }
        },
    };
}

describe('mongo auth key store', () => {
    it('backs up changed Signal sessions separately and restores a missing primary key from backup', async () => {
        const primary = fakeModel();
        const backup = fakeModel();
        const store = createMongoKeyStore({
            getModel: async () => primary,
            getBackupModel: async () => backup,
            BufferJSON, proto: null, flushMs: 10000, batchCooldownMs: 0,
        });
        await store.set({ session: { recipient: { ratchet: 7 } }, 'pre-key': { 1: { key: true } } });
        await store.flush();
        expect(primary.db.has('session-recipient.json')).toBe(true);
        expect(backup.db.has('session-recipient.json')).toBe(true);
        expect(backup.db.has('pre-key-1.json')).toBe(false);

        primary.db.delete('session-recipient.json');
        const recovered = createMongoKeyStore({
            getModel: async () => primary,
            getBackupModel: async () => backup,
            BufferJSON, proto: null, flushMs: 10000, batchCooldownMs: 0,
        });
        const values = await recovered.get('session', ['recipient']);
        expect(values.recipient.ratchet).toBe(7);
        expect(recovered.pendingCount()).toBe(1);
        await recovered.flush();
        expect(primary.db.has('session-recipient.json')).toBe(true);
        expect(backup.db.has('session-recipient.json')).toBe(true);
        store.close(); recovered.close();
    });

    it('does not report a session flush as durable when its secondary backup fails', async () => {
        const primary = fakeModel();
        const store = createMongoKeyStore({
            getModel: async () => primary,
            getBackupModel: async () => ({ bulkWrite: async () => { throw new Error('backup unavailable'); } }),
            BufferJSON, proto: null, flushMs: 10000, batchCooldownMs: 0,
        });
        await store.set({ session: { recipient: { ratchet: 9 } } });
        await store.flush();
        expect(primary.db.has('session-recipient.json')).toBe(true);
        expect(store.pendingCount()).toBe(1);
        store.close();
    });

    it('keeps both primary and recovery session writes within the global 50-key batch ceiling', async () => {
        const primarySizes = [];
        const backupSizes = [];
        const primary = { bulkWrite: async operations => { primarySizes.push(operations.length); } };
        const backup = { bulkWrite: async operations => { backupSizes.push(operations.length); } };
        const store = createMongoKeyStore({
            getModel: async () => primary,
            getBackupModel: async () => backup,
            BufferJSON, proto: null, flushMs: 10000, batchCooldownMs: 0,
        });
        const sessions = Object.fromEntries(Array.from({ length: 460 }, (_, index) => [String(index), { ratchet: index }]));
        await store.set({ session: sessions });
        await store.flush();
        store.close();
        expect(primarySizes).toEqual([50, 50, 50, 50, 50, 50, 50, 50, 50, 10]);
        expect(backupSizes).toEqual([50, 50, 50, 50, 50, 50, 50, 50, 50, 10]);
    }, 15000);

    it('reads Mongo auth keys in sequential batches of at most 50', async () => {
        const db = new Map(Array.from({ length: 120 }, (_, index) => [
            `session-${index}.json`,
            JSON.stringify({ ratchet: index }),
        ]));
        const readSizes = [];
        const model = {
            find: query => ({
                select: () => ({
                    lean: async () => {
                        readSizes.push(query.filename.$in.length);
                        return query.filename.$in.filter(filename => db.has(filename))
                            .map(filename => ({ filename, content: db.get(filename) }));
                    },
                }),
            }),
        };
        const store = createMongoKeyStore({ getModel: async () => model, BufferJSON, proto: null, flushMs: 10000 });
        const ids = Array.from({ length: 120 }, (_, index) => String(index));
        const result = await store.get('session', ids);
        expect(Object.keys(result)).toHaveLength(120);
        expect(readSizes).toEqual([50, 50, 20]);
        store.close();
    });

    it('uses the same filenames as the multi-file auth state', () => {
        expect(authKeyFilename('session', '123:4/5')).toBe('session-123-4__5.json');
    });

    it('serves writes from memory, flushes only changes, and round-trips buffers', async () => {
        const model = fakeModel();
        const store = createMongoKeyStore({ getModel: async () => model, BufferJSON, proto: null, flushMs: 10 });
        await store.set({ session: { a: Buffer.from('hi') }, 'pre-key': { 1: { x: 1 } } });
        expect((await store.get('pre-key', ['1']))['1'].x).toBe(1);
        expect(model.stats.finds).toBe(0);
        await store.flush();
        await store.flush();
        expect(model.stats.bulk).toBe(1);
        const fresh = createMongoKeyStore({ getModel: async () => model, BufferJSON, proto: null, flushMs: 10 });
        const got = await fresh.get('session', ['a', 'missing']);
        expect(Buffer.from(got.a).toString()).toBe('hi');
        expect(got.missing).toBeUndefined();
        store.close(); fresh.close();
    });

    it('deletes keys and holds writes while not the active writer', async () => {
        const model = fakeModel();
        const store = createMongoKeyStore({ getModel: async () => model, BufferJSON, proto: null, flushMs: 10 });
        await store.set({ 'pre-key': { 1: { x: 1 } } });
        await store.flush();
        await store.set({ 'pre-key': { 1: null } });
        await store.flush();
        expect(model.db.has('pre-key-1.json')).toBe(false);
        const held = createMongoKeyStore({ getModel: async () => model, canWrite: async () => false, BufferJSON, proto: null, flushMs: 10 });
        await held.set({ 'pre-key': { 9: { z: 9 } } });
        await held.flush();
        expect(model.db.has('pre-key-9.json')).toBe(false);
        expect(held.pendingCount()).toBe(1);
        store.close(); held.close();
    });

    it('splits a 460-recipient session update into paced batches of at most 50', async () => {
        const batchSizes = [];
        const model = { bulkWrite: async operations => { batchSizes.push(operations.length); } };
        const store = createMongoKeyStore({ getModel: async () => model, BufferJSON, proto: null, flushMs: 10000, batchCooldownMs: 75 });
        const keys = Object.fromEntries(Array.from({ length: 460 }, (_, i) => [String(i), { value: i }]));
        await store.set({ session: keys });
        await store.flush();
        store.close();
        expect(batchSizes).toEqual([50, 50, 50, 50, 50, 50, 50, 50, 50, 10]);
        expect(store.pendingCount()).toBe(0);
    });

    it('coalesces repeated updates to the same key before a flush', async () => {
        const model = fakeModel();
        const store = createMongoKeyStore({ getModel: async () => model, BufferJSON, proto: null, flushMs: 10000 });
        for (let value = 0; value < 100; value++) {
            await store.set({ session: { shared: { value } } });
        }
        expect(store.pendingCount()).toBe(1);
        await store.flush();
        store.close();
        expect(model.stats.bulk).toBe(1);
        expect(JSON.parse(model.db.get('session-shared.json')).value).toBe(99);
    });

    it('requeues a failed batch without losing pending keys', async () => {
        let attempts = 0;
        const persisted = [];
        const model = {
            bulkWrite: async operations => {
                attempts++;
                if (attempts === 1) throw new Error('temporary MongoDB failure');
                persisted.push(...operations);
            },
        };
        const store = createMongoKeyStore({ getModel: async () => model, BufferJSON, proto: null, flushMs: 10000, batchCooldownMs: 0 });
        await store.set({ session: { a: { value: 1 }, b: { value: 2 }, c: { value: 3 } } });
        await store.flush();
        expect(store.pendingCount()).toBe(3);
        await store.flush();
        store.close();
        expect(persisted).toHaveLength(3);
        expect(store.pendingCount()).toBe(0);
    });

    it('preserves newer writes that arrive while a batch is in flight', async () => {
        let releaseWrite;
        let markStarted;
        const blocked = new Promise(resolve => { releaseWrite = resolve; });
        const started = new Promise(resolve => { markStarted = resolve; });
        let calls = 0;
        const persisted = [];
        const model = {
            bulkWrite: async operations => {
                calls++;
                if (calls === 1) { markStarted(); await blocked; }
                persisted.push(...operations);
            },
        };
        const store = createMongoKeyStore({ getModel: async () => model, BufferJSON, proto: null, flushMs: 10000, batchCooldownMs: 0 });
        await store.set({ session: { first: { value: 1 } } });
        const firstFlush = store.flush();
        await started;
        await store.set({ session: { second: { value: 2 } } });
        releaseWrite();
        await firstFlush;
        await store.flush();
        store.close();
        expect(persisted).toHaveLength(2);
        expect(store.pendingCount()).toBe(0);
    });

    it('runs only one database pass at a time even when flush is called concurrently', async () => {
        let inFlight = 0;
        let maxInFlight = 0;
        const model = {
            bulkWrite: async () => {
                inFlight++;
                maxInFlight = Math.max(maxInFlight, inFlight);
                await new Promise(resolve => setTimeout(resolve, 15));
                inFlight--;
            },
        };
        const store = createMongoKeyStore({ getModel: async () => model, BufferJSON, proto: null, flushMs: 10000, batchCooldownMs: 0 });
        await store.set({ session: Object.fromEntries(Array.from({ length: 250 }, (_, i) => [String(i), { value: i }])) });
        const first = [store.flush(), store.flush(), store.flush()];
        await store.set({ 'sender-key-memory': { group: { a: 1 } } });
        await Promise.all([...first, store.flush(), store.flush()]);
        store.close();
        expect(maxInFlight).toBe(1);
        expect(store.pendingCount()).toBe(0);
    });

    it('does not queue a duplicate batch when Baileys repeats identical keys during an in-flight Mongo write', async () => {
        let releaseWrite;
        let markStarted;
        const blocked = new Promise(resolve => { releaseWrite = resolve; });
        const started = new Promise(resolve => { markStarted = resolve; });
        const batchSizes = [];
        const logs = [];
        const model = {
            bulkWrite: async operations => {
                batchSizes.push(operations.length);
                if (batchSizes.length === 1) { markStarted(); await blocked; }
            },
        };
        const keys = Object.fromEntries(Array.from({ length: 250 }, (_, i) => [String(i), { ratchet: i }]));
        const store = createMongoKeyStore({
            getModel: async () => model, BufferJSON, proto: null,
            flushMs: 10000, batchCooldownMs: 0,
            log: (_level, message) => logs.push(message),
        });
        await store.set({ session: keys });
        const firstFlush = store.flush();
        await started;
        await store.set({ session: keys });
        expect(store.pendingCount()).toBe(0);
        releaseWrite();
        await firstFlush;
        await store.flush();
        store.close();
        expect(batchSizes).toEqual([50, 50, 50, 50, 50]);
        expect(store.pendingCount()).toBe(0);
        expect(logs.filter(line => line.includes('Persisted 250 changed key(s) in 5 batch(es)'))).toHaveLength(1);
        expect(logs.some(line => line.includes('kinds=session=250'))).toBe(true);
    });

    it('preserves a genuine newer update to a key while its previous value is in flight', async () => {
        let releaseWrite;
        let markStarted;
        const blocked = new Promise(resolve => { releaseWrite = resolve; });
        const started = new Promise(resolve => { markStarted = resolve; });
        const persisted = [];
        const model = {
            bulkWrite: async operations => {
                if (persisted.length === 0) { markStarted(); await blocked; }
                persisted.push(...operations);
            },
        };
        const store = createMongoKeyStore({ getModel: async () => model, BufferJSON, proto: null, flushMs: 10000, batchCooldownMs: 0 });
        await store.set({ 'pre-key': { same: { value: 1 } } });
        const firstFlush = store.flush();
        await started;
        await store.set({ 'pre-key': { same: { value: 2 } } });
        releaseWrite();
        await firstFlush;
        await store.flush();
        store.close();
        expect(persisted).toHaveLength(2);
        expect(JSON.parse(persisted[1].updateOne.update.$set.content).value).toBe(2);
        expect(store.pendingCount()).toBe(0);
    });

    it('retries the newest deferred session value when an in-flight Mongo batch fails', async () => {
        let releaseWrite;
        let markStarted;
        const blocked = new Promise(resolve => { releaseWrite = resolve; });
        const started = new Promise(resolve => { markStarted = resolve; });
        let calls = 0;
        const persisted = [];
        const model = {
            bulkWrite: async operations => {
                calls++;
                if (calls === 2) {
                    markStarted();
                    await blocked;
                    throw new Error('temporary MongoDB failure');
                }
                persisted.push(...operations);
            },
        };
        const store = createMongoKeyStore({
            getModel: async () => model, BufferJSON, proto: null,
            flushMs: 10000, batchCooldownMs: 0, sessionFlushMs: 60_000,
        });
        await store.set({ session: { same: { value: 1 } } });
        await store.flush();
        await store.set({ session: { same: { value: 2 } } });
        const failedFlush = store.flush();
        await started;
        await store.set({ session: { same: { value: 3 } } });
        releaseWrite();
        await failedFlush;
        await store.flush();
        store.close();
        expect(calls).toBe(3);
        expect(persisted).toHaveLength(2);
        expect(JSON.parse(persisted[0].updateOne.update.$set.content).value).toBe(1);
        expect(JSON.parse(persisted[1].updateOne.update.$set.content).value).toBe(3);
        expect(store.pendingCount()).toBe(0);
    });

    it('keeps the MongoDB comparison baseline for keys beyond the parsed-cache limit', async () => {
        const model = fakeModel();
        const keys = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [String(i), { ratchet: i }]));
        const store = createMongoKeyStore({ getModel: async () => model, BufferJSON, proto: null, cacheMax: 25, flushMs: 10000, batchCooldownMs: 0 });
        await store.set({ session: keys });
        await store.flush();
        expect(model.stats.bulk).toBe(6);
        await store.set({ session: keys });
        expect(store.pendingCount()).toBe(0);
        await store.flush();
        store.close();
        expect(model.stats.bulk).toBe(6);
        // A genuine ratchet change must still be persisted after cache eviction.
        await store.set({ session: { '299': { ratchet: 'advanced' } } });
        expect(store.pendingCount()).toBe(1);
        await store.flush();
        expect(model.stats.bulk).toBe(7);
        expect(JSON.parse(model.db.get('session-299.json')).ratchet).toBe('advanced');
    });

    it('does not rewrite auth keys when only object property insertion order changes', async () => {
        const model = fakeModel();
        const store = createMongoKeyStore({
            getModel: async () => model, BufferJSON, proto: null,
            flushMs: 10000, batchCooldownMs: 0,
        });
        await store.set({ session: { recipient: { ratchet: { counter: 4, key: 'same' }, indexInfo: { first: 1, second: 2 } } } });
        await store.flush();
        expect(model.stats.bulk).toBe(1);

        await store.set({ session: { recipient: { indexInfo: { second: 2, first: 1 }, ratchet: { key: 'same', counter: 4 } } } });
        expect(store.pendingCount()).toBe(0);
        await store.flush();
        expect(model.stats.bulk).toBe(1);
        store.close();
    });

    it('does not rewrite keys whose content is unchanged and reports key types in the log', async () => {
        const logs = [];
        const model = fakeModel();
        const store = createMongoKeyStore({ getModel: async () => model, BufferJSON, proto: null, flushMs: 10000, batchCooldownMs: 0, log: (_level, message) => logs.push(message) });
        await store.set({ session: { a: { value: 1 }, b: { value: 2 } } });
        await store.flush();
        await store.set({ session: { a: { value: 1 }, b: { value: 2 } } });
        expect(store.pendingCount()).toBe(0);
        await store.set({ session: { a: { value: 9 } } });
        expect(store.pendingCount()).toBe(1);
        await store.flush();
        store.close();
        expect(model.stats.bulk).toBe(2);
        expect(logs.some(line => line.includes('kinds=session=2'))).toBe(true);
    });

    it('drops a deferred session update when the newest value matches the persisted primary and backup', async () => {
        const primary = fakeModel();
        const backup = fakeModel();
        const store = createMongoKeyStore({
            getModel: async () => primary,
            getBackupModel: async () => backup,
            BufferJSON, proto: null, flushMs: 10000, sessionFlushMs: 60000,
        });
        await store.set({ session: { recipient: { ratchet: 1 } } });
        await store.flush();
        expect(primary.stats.bulk).toBe(1);
        expect(backup.stats.bulk).toBe(1);

        await store.set({ session: { recipient: { ratchet: 2 } } });
        expect(store.pendingCount()).toBe(1);
        await store.set({ session: { recipient: { ratchet: 1 } } });
        expect(store.pendingCount()).toBe(0);
        await store.flush();

        expect(primary.stats.bulk).toBe(1);
        expect(backup.stats.bulk).toBe(1);
        expect(JSON.parse(primary.db.get('session-recipient.json')).ratchet).toBe(1);
        expect(JSON.parse(backup.db.get('session-recipient.json')).ratchet).toBe(1);
        store.close();
    });

    it('persists only the newest deferred session value to both stores', async () => {
        const primary = fakeModel();
        const backup = fakeModel();
        const store = createMongoKeyStore({
            getModel: async () => primary,
            getBackupModel: async () => backup,
            BufferJSON, proto: null, flushMs: 10000, sessionFlushMs: 60000,
        });
        await store.set({ session: { recipient: { ratchet: 1 } } });
        await store.flush();
        await store.set({ session: { recipient: { ratchet: 2 } } });
        await store.set({ session: { recipient: { ratchet: 3 } } });
        expect(store.pendingCount()).toBe(1);
        await store.flush();
        expect(JSON.parse(primary.db.get('session-recipient.json')).ratchet).toBe(3);
        expect(JSON.parse(backup.db.get('session-recipient.json')).ratchet).toBe(3);
        store.close();
    });

    it('batches rewrites of already-stored sessions and flushes them on demand', async () => {
        const model = fakeModel();
        const store = createMongoKeyStore({ getModel: async () => model, BufferJSON, proto: null, flushMs: 10, sessionFlushMs: 60_000 });
        await store.set({ session: { a: { v: 1 }, b: { v: 1 } } });
        await store.flush();
        expect(model.stats.bulk).toBe(1);
        // Baileys rewrites existing sessions with changed content: deferred, not written.
        await store.set({ session: { a: { v: 2 }, b: { v: 2 } } });
        await new Promise(r => setTimeout(r, 40));
        expect(model.stats.bulk).toBe(1);
        expect(JSON.parse(model.db.get('session-a.json')).v).toBe(1);
        // Memory stays authoritative.
        expect((await store.get('session', ['a']))['a'].v).toBe(2);
        expect(model.stats.finds).toBe(0);
        // New sessions are still written promptly.
        await store.set({ session: { c: { v: 1 } } });
        await new Promise(r => setTimeout(r, 400));
        expect(model.db.has('session-c.json')).toBe(true);
        // Shutdown flush writes everything that was deferred.
        await store.flush();
        expect(JSON.parse(model.db.get('session-a.json')).v).toBe(2);
        expect(JSON.parse(model.db.get('session-b.json')).v).toBe(2);
        store.close();
    });

    it('writes deferred sessions when the batch interval elapses', async () => {
        const model = fakeModel();
        const store = createMongoKeyStore({ getModel: async () => model, BufferJSON, proto: null, flushMs: 5, sessionFlushMs: 30 });
        await store.set({ session: { a: { v: 1 } } });
        await store.flush();
        await store.set({ session: { a: { v: 3 } } });
        await new Promise(r => setTimeout(r, 400));
        expect(JSON.parse(model.db.get('session-a.json')).v).toBe(3);
        store.close();
    });
    it('reports aggregate unchanged versus genuinely changed session submissions without exposing key identifiers', async () => {
        const baseTime = Date.now();
        const dateNow = vi.spyOn(Date, 'now').mockReturnValue(baseTime);
        const logs = [];
        const model = fakeModel();
        const keys = Object.fromEntries(Array.from({ length: 120 }, (_, index) => [String(index), { ratchet: index }]));
        const store = createMongoKeyStore({
            getModel: async () => model, BufferJSON, proto: null,
            flushMs: 10000, batchCooldownMs: 0,
            log: (_level, message) => logs.push(message),
        });
        try {
            await store.set({ session: keys });
            await store.flush();
            dateNow.mockReturnValue(baseTime + 5 * 60 * 1000);
            await store.set({ session: keys });
            expect(store.pendingCount()).toBe(0);
            expect(logs.some(line => line.includes('unchanged_persisted=120'))).toBe(true);
            expect(logs.some(line => line.includes('session-0'))).toBe(false);
        } finally {
            store.close();
            dateNow.mockRestore();
        }
    });

});
