/**
 * Process-local one-shot timer registry.
 *
 * Durable state remains owned by the caller. This module only manages the
 * in-process wake-up for a persisted expiry/deadline, replacing interval
 * polling for timed group controls and participant mutes.
 */
const MAX_NODE_TIMEOUT_MS = 2_147_000_000;

export function createOneShotTimerRegistry({
    maxDelayMs = MAX_NODE_TIMEOUT_MS,
    onError = (error, key) => console.error(`[TIMERS] Callback failed for ${key}:`, error)
} = {}) {
    const timers = new Map();

    function cancel(key) {
        const current = timers.get(key);
        if (!current) return false;
        clearTimeout(current.handle);
        timers.delete(key);
        return true;
    }

    function schedule(key, dueAt, callback) {
        if (!key || typeof callback !== 'function') throw new TypeError('A timer key and callback are required.');
        const timestamp = Number(dueAt);
        if (!Number.isFinite(timestamp)) throw new TypeError('Timer deadline must be a finite timestamp.');

        cancel(key);
        const token = Symbol(String(key));
        const entry = { token, dueAt: timestamp, handle: null };

        const arm = () => {
            if (timers.get(key)?.token !== token) return;
            const remaining = Math.max(0, timestamp - Date.now());
            entry.handle = setTimeout(async () => {
                if (timers.get(key)?.token !== token) return;
                if (Date.now() < timestamp) {
                    arm();
                    return;
                }
                timers.delete(key);
                try {
                    await callback();
                } catch (error) {
                    try { onError(error, key); } catch { /* logging must not crash timer lifecycle */ }
                }
            }, Math.min(remaining, maxDelayMs));
            entry.handle?.unref?.();
        };

        timers.set(key, entry);
        arm();
        return { key, dueAt: timestamp, cancel: () => cancel(key) };
    }

    function clearAll() {
        for (const entry of timers.values()) clearTimeout(entry.handle);
        timers.clear();
    }

    return Object.freeze({
        schedule,
        cancel,
        has: key => timers.has(key),
        size: () => timers.size,
        clearAll
    });
}

export default createOneShotTimerRegistry;
