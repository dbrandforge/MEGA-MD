/**
 * Partition scheduled messages without replaying an outage backlog.
 * Invalid/missing sendAt values are retained for inspection, never sent.
 */
export function partitionScheduledMessages(
    schedules,
    now = Date.now(),
    { maxLatenessMs = 3 * 60 * 1000, maxPerTick = 1 } = {}
) {
    const due = [];
    const expired = [];
    const remaining = [];

    for (const item of Array.isArray(schedules) ? schedules : []) {
        const sendAt = Number(item?.sendAt);
        if (!Number.isFinite(sendAt) || sendAt <= 0 || now < sendAt) {
            remaining.push(item);
            continue;
        }

        if (now - sendAt > maxLatenessMs) {
            expired.push(item);
            continue;
        }

        if (due.length < maxPerTick) due.push(item);
        else remaining.push(item);
    }

    return { due, expired, remaining };
}
