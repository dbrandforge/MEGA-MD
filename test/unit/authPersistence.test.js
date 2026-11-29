import { describe, expect, it, vi } from 'vitest';
import {
    AUTH_WRITE_BATCH_SIZE,
    AUTH_WRITE_BATCH_COOLDOWN_MS,
    chunkAuthOperations,
    runPacedAuthBulkWrites,
} from '../../lib/authPersistence.js';

describe('shared auth persistence pacing', () => {
    it('uses smaller batches and a longer default cooldown', () => {
        expect(AUTH_WRITE_BATCH_SIZE).toBe(50);
        expect(AUTH_WRITE_BATCH_COOLDOWN_MS).toBe(300);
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
