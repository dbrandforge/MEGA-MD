import { describe, expect, it } from 'vitest';
import { chunkOperations, DEFAULT_LEADERSHIP_WAIT_MS, summarizeAuthStateInventory } from '../../lib/sessionBackup.js';
import { AUTH_WRITE_BATCH_SIZE, AUTH_WRITE_BATCH_COOLDOWN_MS, runPacedAuthBulkWrites, runPacedAuthReads } from '../../lib/authPersistence.js';

describe('session-backup leadership takeover', () => {
    it('waits longer than the full five-minute snapshot lease before aborting startup', () => {
        expect(DEFAULT_LEADERSHIP_WAIT_MS).toBe(6 * 60 * 1000);
        expect(DEFAULT_LEADERSHIP_WAIT_MS).toBeGreaterThan(5 * 60 * 1000);
    });
});

describe('auth-state inventory diagnostics', () => {
    it('reports aggregate key-file counts without exposing filenames', () => {
        expect(summarizeAuthStateInventory([
            'creds.json',
            'session-device-a.json',
            'session-device-b.json',
            'sender-key-group-a.json',
            'pre-key-1.json',
            'app-state-sync-key-1.json',
            '__snapshot_manifest__.json',
            'not-a-json.txt',
        ])).toEqual({
            total: 6,
            credentials: 1,
            sessions: 2,
            senderKeys: 1,
            preKeys: 1,
            appStateKeys: 1,
            other: 0,
        });
    });
});


describe('incremental session backup batching', () => {
    it('splits large recipient-session updates into bounded bulk-write batches', () => {
        const operations = Array.from({ length: 981 }, (_, index) => ({ updateOne: { filter: { filename: `session-${index}.json` } } }));
        const batches = chunkOperations(operations);
        expect(batches.map(batch => batch.length)).toEqual([50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 31]);
        expect(batches.flat()).toEqual(operations);
        expect(chunkOperations(operations, 250).map(batch => batch.length)).toEqual([50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 31]);
    });

    it('returns no batches for invalid input and handles an empty change set', () => {
        expect(chunkOperations([])).toEqual([]);
        expect(chunkOperations(null)).toEqual([]);
        expect(chunkOperations([{ updateOne: {} }], 0)).toEqual([]);
    });
});

describe('global auth persistence policy', () => {
    it('uses the shared 50-operation and 300ms defaults', () => {
        expect(AUTH_WRITE_BATCH_SIZE).toBe(50);
        expect(AUTH_WRITE_BATCH_COOLDOWN_MS).toBe(300);
    });

    it('never sends more than 50 operations in a bulk write', async () => {
        const sizes = [];
        const model = { bulkWrite: async operations => { sizes.push(operations.length); } };
        const operations = Array.from({ length: 460 }, (_, index) => ({ updateOne: { filter: { filename: String(index) } } }));
        const result = await runPacedAuthBulkWrites(model, operations, { cooldownMs: 0 });
        expect(sizes).toEqual([50, 50, 50, 50, 50, 50, 50, 50, 50, 10]);
        expect(result).toEqual({ batchCount: 10, operationCount: 460 });
    });

    it('bounds primary and recovery read queries to the same 50-key ceiling', async () => {
        const sizes = [];
        const items = Array.from({ length: 460 }, (_, index) => index);
        const result = await runPacedAuthReads(items, async batch => {
            sizes.push(batch.length);
            return batch;
        }, { cooldownMs: 0 });
        expect(sizes).toEqual([50, 50, 50, 50, 50, 50, 50, 50, 50, 10]);
        expect(result).toEqual(items);
    });
});
