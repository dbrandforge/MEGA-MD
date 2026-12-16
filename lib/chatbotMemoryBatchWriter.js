function lagosHour(now) {
    return Number(new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Lagos',
        hour: '2-digit',
        hourCycle: 'h23'
    }).format(now));
}

export function createConversationMemoryBatchWriter({
    flushRecord,
    intervalMs = 5 * 60 * 1000,
    safetyFlushMs = 15 * 60 * 1000,
    quietStartHour = 1,
    quietEndHour = 5,
    maxPending = 1000,
    concurrency = 2,
    now = () => Date.now(),
    autoStart = true,
    onError = () => {}
} = {}) {
    if (typeof flushRecord !== 'function') throw new TypeError('flushRecord must be a function.');
    const pending = new Map();
    let lastFlushAt = now();
    let inFlight = null;
    let timer = null;
    const isQuietHours = () => {
        const hour = lagosHour(new Date(now()));
        return quietStartHour <= quietEndHour
            ? hour >= quietStartHour && hour < quietEndHour
            : hour >= quietStartHour || hour < quietEndHour;
    };

    async function flush({ force = false } = {}) {
        if (inFlight) return inFlight;
        if (!pending.size) return { written: 0, remaining: 0 };
        if (!force && !isQuietHours() && now() - lastFlushAt < safetyFlushMs) {
            return { written: 0, remaining: pending.size, deferred: true };
        }
        const snapshot = [...pending.entries()];
        inFlight = (async () => {
            let cursor = 0;
            let written = 0;
            const workers = Array.from({ length: Math.max(1, Math.min(concurrency, snapshot.length)) }, async () => {
                while (cursor < snapshot.length) {
                    const [key, record] = snapshot[cursor++];
                    try {
                        await flushRecord(key, record.value);
                        if (pending.get(key) === record) pending.delete(key);
                        written++;
                    } catch (error) {
                        try { onError(error, key); } catch {}
                    }
                }
            });
            await Promise.all(workers);
            lastFlushAt = now();
            return { written, remaining: pending.size };
        })();
        try { return await inFlight; }
        finally { inFlight = null; }
    }

    function enqueue(key, value) {
        const normalizedKey = String(key || '').trim();
        if (!normalizedKey) throw new TypeError('A conversation memory key is required.');
        const snapshot = Array.isArray(value) ? value.map(item => ({ ...item })) : value;
        pending.set(normalizedKey, { value: snapshot });
        if (pending.size >= maxPending) void flush({ force: true });
        return pending.size;
    }

    if (autoStart && Number.isFinite(intervalMs) && intervalMs > 0) {
        timer = setInterval(() => {
            void flush({ force: isQuietHours() }).catch(error => {
                try { onError(error); } catch {}
            });
        }, intervalMs);
        timer.unref?.();
    }
    function stop() {
        if (timer) clearInterval(timer);
        timer = null;
    }
    return { enqueue, flush, stop, getPendingCount: () => pending.size, isQuietHours };
}
