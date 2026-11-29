// Shared write policy for every durable authentication/session persistence path.
// Keep auth writes deliberately small on Render's 0.15-core / 512 MiB instance.
export const AUTH_WRITE_BATCH_SIZE = 50;
export const AUTH_WRITE_BATCH_COOLDOWN_MS = (() => {
    const configured = Number.parseInt(process.env.AUTH_KEY_BATCH_COOLDOWN_MS ?? '300', 10);
    return Number.isFinite(configured) ? Math.max(0, Math.min(1000, configured)) : 300;
})();

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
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
        await Model.bulkWrite(batches[index], { ordered });
        await yieldToEventLoop();
        if (index < batches.length - 1 && cooldownMs > 0) await wait(cooldownMs);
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
        const values = await reader(batches[index]);
        if (Array.isArray(values)) results.push(...values);
        await yieldToEventLoop();
        if (index < batches.length - 1 && cooldownMs > 0) await wait(cooldownMs);
    }
    return results;
}
