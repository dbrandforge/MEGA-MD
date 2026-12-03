// Shared write policy for every durable authentication/session persistence path.
// Keep auth writes deliberately small on Render's 0.15-core / 512 MiB instance.
export const AUTH_WRITE_BATCH_SIZE = 50;
export const AUTH_WRITE_BATCH_COOLDOWN_MS = 250; // Global minimum pause between Mongo auth read/write batches.

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
let authIoQueue = Promise.resolve();
let lastAuthIoAt = 0;

// One process-wide lane for all MongoDB authentication reads and writes.
// This prevents concurrent callers from defeating the per-batch breathing room.
export function runPacedAuthOperation(operation, { cooldownMs = AUTH_WRITE_BATCH_COOLDOWN_MS } = {}) {
    const enforcedCooldownMs = Math.max(AUTH_WRITE_BATCH_COOLDOWN_MS, Number(cooldownMs) || 0);
    const result = authIoQueue.then(async () => {
        const elapsed = Date.now() - lastAuthIoAt;
        if (lastAuthIoAt && elapsed < enforcedCooldownMs) {
            await wait(enforcedCooldownMs - elapsed);
        }
        try {
            return await operation();
        } finally {
            lastAuthIoAt = Date.now();
        }
    });
    authIoQueue = result.then(() => undefined, () => undefined);
    return result;
}

const yieldToEventLoop = () => new Promise(resolve => setImmediate(resolve));

export function chunkAuthOperations(operations, size = AUTH_WRITE_BATCH_SIZE) {
    if (!Array.isArray(operations) || !Number.isInteger(size) || size < 1) return [];
    const boundedSize = Math.min(size, AUTH_WRITE_BATCH_SIZE);
    const chunks = [];
    for (let index = 0; index < operations.length; index += boundedSize) {
        chunks.push(operations.slice(index, index + boundedSize));
    }
    return chunks;
}

// Every call is strictly bounded; yield after each write and cool down between
// batches so auth persistence cannot monopolize a small Node.js instance.
export async function runPacedAuthBulkWrites(Model, operations, {
    batchSize = AUTH_WRITE_BATCH_SIZE,
    cooldownMs = AUTH_WRITE_BATCH_COOLDOWN_MS,
    ordered = false,
} = {}) {
    const batches = chunkAuthOperations(operations, batchSize);
    for (let index = 0; index < batches.length; index++) {
        await runPacedAuthOperation(() => Model.bulkWrite(batches[index], { ordered }), { cooldownMs });
        await yieldToEventLoop();
    }
    return { batchCount: batches.length, operationCount: operations.length };
}

export async function runPacedAuthReads(items, reader, {
    batchSize = AUTH_WRITE_BATCH_SIZE,
    cooldownMs = AUTH_WRITE_BATCH_COOLDOWN_MS,
} = {}) {
    const batches = chunkAuthOperations(items, batchSize);
    const results = [];
    for (let index = 0; index < batches.length; index++) {
        const values = await runPacedAuthOperation(() => reader(batches[index]), { cooldownMs });
        if (Array.isArray(values)) results.push(...values);
        await yieldToEventLoop();
    }
    return results;
}
