/**
 * Progress-aware watchdog for Baileys receivedPendingNotifications.
 *
 * Socket "open" does not mean inbound traffic is flowing. WhatsApp may still
 * be draining a large offline queue. A fixed timer that always expires after
 * N minutes forces reconnects while recovery is still making progress and
 * compounds the backlog (OOM / CPU storms on small Render instances).
 *
 * Policy:
 * - Inactivity timeout: fire only if no recovery progress for inactivityMs.
 * - Absolute safety limit: fire after absoluteMaxMs from arm(), even with progress.
 * - Progress events (offline frames, messages.upsert, etc.) reset the inactivity timer.
 * - markDelivered() clears everything when Baileys reports the handshake complete.
 */

export const DEFAULT_INACTIVITY_MS = 4 * 60 * 1000;
export const DEFAULT_ABSOLUTE_MAX_MS = 20 * 60 * 1000;

/**
 * @param {object} options
 * @param {number} [options.inactivityMs]
 * @param {number} [options.absoluteMaxMs]
 * @param {(detail: { reason: string, inactivityMs: number, absoluteMaxMs: number, progressCount: number, elapsedMs: number }) => void} options.onStall
 * @param {(level: string, message: string) => void} [options.log]
 * @param {() => number} [options.now]
 * @param {typeof setTimeout} [options.setTimeoutFn]
 * @param {typeof clearTimeout} [options.clearTimeoutFn]
 */
export function createReceivePendingNotificationsWatchdog({
    inactivityMs = DEFAULT_INACTIVITY_MS,
    absoluteMaxMs = DEFAULT_ABSOLUTE_MAX_MS,
    onStall,
    log = () => {},
    now = () => Date.now(),
    setTimeoutFn = setTimeout,
    clearTimeoutFn = clearTimeout,
} = {}) {
    if (typeof onStall !== 'function') {
        throw new TypeError('createReceivePendingNotificationsWatchdog requires onStall');
    }

    const boundedInactivity = Math.max(30_000, Number(inactivityMs) || DEFAULT_INACTIVITY_MS);
    const boundedAbsolute = Math.max(boundedInactivity, Number(absoluteMaxMs) || DEFAULT_ABSOLUTE_MAX_MS);

    let armed = false;
    let delivered = false;
    let openedAt = 0;
    let lastProgressAt = 0;
    let progressCount = 0;
    let lastProgressReason = '';
    let inactivityTimer = null;
    let absoluteTimer = null;

    const clearTimers = () => {
        if (inactivityTimer) {
            clearTimeoutFn(inactivityTimer);
            inactivityTimer = null;
        }
        if (absoluteTimer) {
            clearTimeoutFn(absoluteTimer);
            absoluteTimer = null;
        }
    };

    const fireStall = (reason) => {
        if (delivered || !armed) return;
        armed = false;
        clearTimers();
        const elapsedMs = Math.max(0, now() - openedAt);
        log('error', `[WhatsApp Receive Health] stall reason=${reason} progress_count=${progressCount} last_progress=${lastProgressReason || 'none'} elapsed_ms=${elapsedMs}`);
        try {
            onStall({
                reason,
                inactivityMs: boundedInactivity,
                absoluteMaxMs: boundedAbsolute,
                progressCount,
                elapsedMs,
            });
        } catch (error) {
            log('warning', `[WhatsApp Receive Health] onStall failed: ${error?.message || 'unknown error'}`);
        }
    };

    const scheduleInactivity = () => {
        if (inactivityTimer) {
            clearTimeoutFn(inactivityTimer);
            inactivityTimer = null;
        }
        if (!armed || delivered) return;
        inactivityTimer = setTimeoutFn(() => {
            inactivityTimer = null;
            fireStall('inactivity');
        }, boundedInactivity);
        inactivityTimer?.unref?.();
    };

    return {
        /** Start waiting for receivedPendingNotifications after connection open. */
        arm() {
            if (delivered) return;
            clearTimers();
            armed = true;
            openedAt = now();
            lastProgressAt = openedAt;
            progressCount = 0;
            lastProgressReason = '';
            log('warning', `[WhatsApp Receive Health] socket opened; waiting for pending-notification delivery (inactivity=${boundedInactivity}ms absolute=${boundedAbsolute}ms).`);
            scheduleInactivity();
            absoluteTimer = setTimeoutFn(() => {
                absoluteTimer = null;
                fireStall('absolute_max');
            }, boundedAbsolute);
            absoluteTimer?.unref?.();
        },

        /**
         * Recovery traffic is still flowing — do not treat the socket as deaf.
         * @param {string} [reason]
         */
        markProgress(reason = 'progress') {
            if (delivered || !armed) return;
            progressCount += 1;
            lastProgressAt = now();
            lastProgressReason = String(reason || 'progress').slice(0, 80);
            if (progressCount === 1 || progressCount % 25 === 0) {
                log('info', `[WhatsApp Receive Health] recovery progress count=${progressCount} reason=${lastProgressReason}`);
            }
            scheduleInactivity();
        },

        /** Baileys reported receivedPendingNotifications=true. */
        markDelivered() {
            if (delivered) return;
            delivered = true;
            armed = false;
            clearTimers();
            log('success', '[WhatsApp Receive Health] pending notification queue delivered; inbound stream is ready.');
        },

        dispose() {
            armed = false;
            clearTimers();
        },

        isDelivered() {
            return delivered;
        },

        isArmed() {
            return armed && !delivered;
        },

        getState() {
            return {
                armed,
                delivered,
                openedAt,
                lastProgressAt,
                progressCount,
                lastProgressReason,
                inactivityMs: boundedInactivity,
                absoluteMaxMs: boundedAbsolute,
            };
        },
    };
}
