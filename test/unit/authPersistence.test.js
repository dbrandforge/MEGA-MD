import { describe, expect, it, vi } from 'vitest';
import {
    AUTH_WRITE_BATCH_SIZE,
    AUTH_WRITE_BATCH_COOLDOWN_MS,
    AUTH_READ_BATCH_SIZE,
    AUTH_READ_BATCH_COOLDOWN_MS,
    chunkAuthOperations,
    runPacedAuthBulkWrites,
    runPacedAuthReads,
} from '../../lib/authPersistence.js';

describe('shared auth persistence pacing', () => {
    it('uses smaller batches and a longer default cooldown', () => {
        expect(AUTH_WRITE_BATCH_SIZE).toBe(50);
        expect(AUTH_WRITE_BATCH_COOLDOWN_MS).toBe(350);
    });

    it('never allows a requested batch to exceed the shared maximum', () => {
        const operations = Array.from({ length: 123 }, (_, index) => index);
        expect(chunkAuthOperations(operations, 500).map(batch => batch.length)).toEqual([50, 50, 23]);
    });

    it('applies the same hard 50-item and 350ms minimum policy to reads', async () => {
        expect(AUTH_READ_BATCH_SIZE).toBe(50);
        expect(AUTH_READ_BATCH_COOLDOWN_MS).toBe(350);
        const seen = [];
        const values = await runPacedAuthReads(Array.from({ length: 123 }, (_, index) => index), async batch => {
            seen.push(batch.length);
            return batch;
        }, { batchSize: 500, cooldownMs: 0 });
        expect(seen).toEqual([50, 50, 23]);
        expect(values).toHaveLength(123);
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
