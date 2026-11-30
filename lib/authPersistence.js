// Shared write policy for every durable authentication/session persistence path.
// Keep auth writes bounded and yield between batches on Render's 0.15-core / 512 MiB instance.
export const AUTH_WRITE_BATCH_SIZE = 200;
export const AUTH_WRITE_BATCH_COOLDOWN_MS = 75; // Yield briefly between bounded auth/session batches.
export const AUTH_READ_BATCH_SIZE = AUTH_WRITE_BATCH_SIZE;
export const AUTH_READ_BATCH_COOLDOWN_MS = AUTH_WRITE_BATCH_COOLDOWN_MS;

function getEnforcedCooldown(value) {
    const requested = Number(value);
    return Number.isFinite(requested)
        ? Math.max(AUTH_WRITE_BATCH_COOLDOWN_MS, Math.min(1000, requested))
        : AUTH_WRITE_BATCH_COOLDOWN_MS;
}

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
    const pacedCooldownMs = getEnforcedCooldown(cooldownMs);
    for (let index = 0; index < batches.length; index++) {
        await Model.bulkWrite(batches[index], { ordered });
        await yieldToEventLoop();
        if (index < batches.length - 1) await wait(pacedCooldownMs);
    }
    return { batchCount: batches.length, operationCount: operations.length };
}

export async function runPacedAuthReads(items, reader, {
    batchSize = AUTH_WRITE_BATCH_SIZE,
    cooldownMs = AUTH_WRITE_BATCH_COOLDOWN_MS,
} = {}) {
    const batches = chunkAuthOperations(items, batchSize);
    const pacedCooldownMs = getEnforcedCooldown(cooldownMs);
    const results = [];
    for (let index = 0; index < batches.length; index++) {
        const values = await reader(batches[index]);
        if (Array.isArray(values)) results.push(...values);
        await yieldToEventLoop();
        if (index < batches.length - 1) await wait(pacedCooldownMs);
    }
    return results;
}
