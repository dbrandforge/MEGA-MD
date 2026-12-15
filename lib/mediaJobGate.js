const activeUsers = new Set();
let activeJob = false;

/**
 * One shared in-process gate for downloads, full-song generation and voice-note synthesis/delivery.
 * Forge Guard runs a single production bot instance; this prevents concurrent
 * jobs across both providers and duplicate requests from the same WhatsApp JID.
 */
export async function withMediaJobLock(senderJid, task) {
    const user = String(senderJid || '').trim().replace(/:\d+(?=@)/, '');
    if (!user.includes('@')) throw new Error('Your WhatsApp identity could not be verified.');
    if (activeUsers.has(user)) throw new Error('You already have a download processing. Wait for it to finish.');
    if (activeJob) throw new Error('Another media job is already processing. Try again shortly.');

    activeUsers.add(user);
    activeJob = true;
    try {
        return await task();
    } finally {
        activeUsers.delete(user);
        activeJob = false;
    }
}

export function getMediaJobState() {
    return { active: activeJob, activeUsers: activeUsers.size };
}
