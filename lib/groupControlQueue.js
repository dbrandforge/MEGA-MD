const queues = new Map();

/**
 * Serialize state transitions that change a group's WhatsApp announcement
 * setting. Different groups remain independent; completed queue tails are
 * removed so long-lived processes do not accumulate group IDs.
 */
export function withGroupControlLock(chatId, operation) {
    if (!chatId || typeof operation !== 'function') throw new TypeError('A group ID and operation are required.');
    const previous = queues.get(chatId) || Promise.resolve();
    const current = previous.then(operation, operation);
    const tail = current.then(() => undefined, () => undefined);
    queues.set(chatId, tail);
    return current.finally(() => {
        if (queues.get(chatId) === tail) queues.delete(chatId);
    });
}

export function getGroupControlQueueSize() {
    return queues.size;
}
