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

// Regression tests for the bounded MongoDB auth/session persistence policy.
describe('shared auth persistence pacing', () => {
    it('uses larger batches and a short default cooldown', () => {
        expect(AUTH_WRITE_BATCH_SIZE).toBe(200);
        expect(AUTH_WRITE_BATCH_COOLDOWN_MS).toBe(75);
    });

    it('never allows a requested batch to exceed the shared maximum', () => {
        const operations = Array.from({ length: 123 }, (_, index) => index);
        expect(chunkAuthOperations(operations, 500).map(batch => batch.length)).toEqual([123]);
    });

    it('applies the same 200-item and 75ms minimum policy to reads', async () => {
        expect(AUTH_READ_BATCH_SIZE).toBe(200);
        expect(AUTH_READ_BATCH_COOLDOWN_MS).toBe(75);
        const seen = [];
        const values = await runPacedAuthReads(Array.from({ length: 123 }, (_, index) => index), async batch => {
            seen.push(batch.length);
            return batch;
        }, { batchSize: 500, cooldownMs: 0 });
        expect(seen).toEqual([123]);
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
