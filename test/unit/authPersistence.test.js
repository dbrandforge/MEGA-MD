import { describe, expect, it, vi } from 'vitest';
import {
    AUTH_WRITE_BATCH_SIZE,
    AUTH_WRITE_BATCH_COOLDOWN_MS,
    chunkAuthOperations,
    runPacedAuthBulkWrites,
    runPacedAuthOperation,
} from '../../lib/authPersistence.js';

describe('shared auth persistence pacing', () => {
    it('uses the global 50-key batches and 250ms minimum cooldown', () => {
        expect(AUTH_WRITE_BATCH_SIZE).toBe(50);
        expect(AUTH_WRITE_BATCH_COOLDOWN_MS).toBe(250);
    });

    it('never allows a requested batch to exceed the shared maximum', () => {
        const operations = Array.from({ length: 123 }, (_, index) => index);
        expect(chunkAuthOperations(operations, 500).map(batch => batch.length)).toEqual([50, 50, 23]);
    });

    it('writes every operation in bounded sequential batches', async () => {
        const bulkWrite = vi.fn().mockResolvedValue({});
        const result = await runPacedAuthBulkWrites({ bulkWrite }, Array.from({ length: 111 }, (_, index) => index), {
            batchSize: 40,
            cooldownMs: 0,
        });
        expect(bulkWrite).toHaveBeenCalledTimes(3);
        expect(bulkWrite.mock.calls.map(([batch]) => batch.length)).toEqual([40, 40, 31]);
        expect(result).toEqual({ batchCount: 3, operationCount: 111 });
    });
});


describe('global auth pacing floor', () => {
    it('does not allow callers to disable the inter-batch cooldown', async () => {
        const callTimes = [];
        const bulkWrite = vi.fn().mockImplementation(async () => { callTimes.push(Date.now()); });
        await runPacedAuthBulkWrites({ bulkWrite }, [1, 2], { batchSize: 1, cooldownMs: 0 });
        expect(bulkWrite).toHaveBeenCalledTimes(2);
        expect(callTimes[1] - callTimes[0]).toBeGreaterThanOrEqual(AUTH_WRITE_BATCH_COOLDOWN_MS - 10);
    });

    it('serializes overlapping auth reads and writes through one shared IO lane', async () => {
        let active = 0;
        let maximumActive = 0;
        const run = label => runPacedAuthOperation(async () => {
            active++;
            maximumActive = Math.max(maximumActive, active);
            await new Promise(resolve => setTimeout(resolve, 10));
            active--;
            return label;
        });
        const results = await Promise.all([run('read'), run('write'), run('backup')]);
        expect(results).toEqual(['read', 'write', 'backup']);
        expect(maximumActive).toBe(1);
    });
});
