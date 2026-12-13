/**
 * Tracks WhatsApp server acknowledgements for a specific outbound media send.
 * A resolved sendMessage call alone only proves local acceptance, not delivery.
 */
export function createOutboundAckTracker(eventEmitter) {
    const statuses = new Map();
    const waiters = new Map();
    const removeListener = eventEmitter?.off?.bind(eventEmitter)
        || eventEmitter?.removeListener?.bind(eventEmitter);
    const canListen = typeof eventEmitter?.on === 'function' && typeof removeListener === 'function';

    const onUpdate = updates => {
        for (const item of Array.isArray(updates) ? updates : []) {
            if (!item?.key?.fromMe) continue;
            const id = String(item.key.id || '');
            const status = Number(item?.update?.status);
            if (!id || !Number.isFinite(status)) continue;
            statuses.set(id, status);
            if (statuses.size > 100) statuses.delete(statuses.keys().next().value);
            const waiter = waiters.get(id);
            if (waiter && status >= 3) {
                clearTimeout(waiter.timer);
                waiters.delete(id);
                waiter.resolve(status);
            }
        }
    };

    if (canListen) eventEmitter.on('messages.update', onUpdate);

    return {
        waitFor(messageId, timeoutMs = 15000) {
            const id = String(messageId || '');
            if (!canListen || !id) return Promise.resolve(null);
            const existing = statuses.get(id);
            if (Number.isFinite(existing) && existing >= 3) return Promise.resolve(existing);
            return new Promise(resolve => {
                const timer = setTimeout(() => {
                    waiters.delete(id);
                    resolve(null);
                }, Math.max(1000, Number(timeoutMs) || 15000));
                timer.unref?.();
                waiters.set(id, { resolve, timer });
            });
        },
        close() {
            if (canListen) removeListener('messages.update', onUpdate);
            for (const waiter of waiters.values()) {
                clearTimeout(waiter.timer);
                waiter.resolve(null);
            }
            waiters.clear();
            statuses.clear();
        }
    };
}
