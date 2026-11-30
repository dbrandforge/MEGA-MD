import { describe, it, expect, vi } from 'vitest';
import {
    createReceivePendingNotificationsWatchdog,
    DEFAULT_INACTIVITY_MS,
    DEFAULT_ABSOLUTE_MAX_MS,
} from '../../lib/receivePendingNotificationsWatchdog.js';

describe('createReceivePendingNotificationsWatchdog', () => {
    it('requires onStall', () => {
        expect(() => createReceivePendingNotificationsWatchdog({})).toThrow(/onStall/);
    });

    it('does not stall while progress keeps resetting the inactivity timer', () => {
        vi.useFakeTimers();
        const onStall = vi.fn();
        const log = vi.fn();
        const watchdog = createReceivePendingNotificationsWatchdog({
            inactivityMs: 60_000,
            absoluteMaxMs: 600_000,
            onStall,
            log,
        });

        watchdog.arm();
        expect(watchdog.isArmed()).toBe(true);

        // Progress every 30s for 5 minutes — fixed 8-minute timer would still be waiting,
        // but inactivity never reaches 60s.
        for (let i = 0; i < 10; i++) {
            vi.advanceTimersByTime(30_000);
            watchdog.markProgress(`batch-${i}`);
        }
        expect(onStall).not.toHaveBeenCalled();
        expect(watchdog.isArmed()).toBe(true);

        watchdog.markDelivered();
        expect(watchdog.isDelivered()).toBe(true);
        expect(watchdog.isArmed()).toBe(false);
        expect(log.mock.calls.some(([, msg]) => String(msg).includes('inbound stream is ready'))).toBe(true);

        vi.useRealTimers();
    });

    it('stalls on inactivity when recovery traffic stops', () => {
        vi.useFakeTimers();
        const onStall = vi.fn();
        const watchdog = createReceivePendingNotificationsWatchdog({
            inactivityMs: 60_000,
            absoluteMaxMs: 600_000,
            onStall,
        });

        watchdog.arm();
        watchdog.markProgress('offline_preview');
        vi.advanceTimersByTime(59_000);
        expect(onStall).not.toHaveBeenCalled();

        vi.advanceTimersByTime(2_000);
        expect(onStall).toHaveBeenCalledTimes(1);
        expect(onStall.mock.calls[0][0].reason).toBe('inactivity');
        expect(onStall.mock.calls[0][0].progressCount).toBe(1);
        expect(watchdog.isArmed()).toBe(false);

        vi.useRealTimers();
    });

    it('stalls on absolute max even if progress continues', () => {
        vi.useFakeTimers();
        const onStall = vi.fn();
        const watchdog = createReceivePendingNotificationsWatchdog({
            inactivityMs: 60_000,
            absoluteMaxMs: 180_000,
            onStall,
        });

        watchdog.arm();
        for (let i = 0; i < 5; i++) {
            vi.advanceTimersByTime(30_000);
            watchdog.markProgress(`still-going-${i}`);
        }
        // 150s elapsed with progress; absolute is 180s
        expect(onStall).not.toHaveBeenCalled();

        vi.advanceTimersByTime(40_000);
        expect(onStall).toHaveBeenCalledTimes(1);
        expect(onStall.mock.calls[0][0].reason).toBe('absolute_max');

        vi.useRealTimers();
    });

    it('markDelivered clears timers so a late stall cannot fire', () => {
        vi.useFakeTimers();
        const onStall = vi.fn();
        const watchdog = createReceivePendingNotificationsWatchdog({
            inactivityMs: 30_000,
            absoluteMaxMs: 60_000,
            onStall,
        });

        watchdog.arm();
        watchdog.markDelivered();
        vi.advanceTimersByTime(120_000);
        expect(onStall).not.toHaveBeenCalled();

        vi.useRealTimers();
    });

    it('dispose prevents further stalls', () => {
        vi.useFakeTimers();
        const onStall = vi.fn();
        const watchdog = createReceivePendingNotificationsWatchdog({
            inactivityMs: 10_000,
            absoluteMaxMs: 30_000,
            onStall,
        });

        watchdog.arm();
        watchdog.dispose();
        vi.advanceTimersByTime(60_000);
        expect(onStall).not.toHaveBeenCalled();

        vi.useRealTimers();
    });

    it('exports sensible defaults (absolute max greater than old fixed 8-minute grace)', () => {
        expect(DEFAULT_INACTIVITY_MS).toBe(4 * 60 * 1000);
        expect(DEFAULT_ABSOLUTE_MAX_MS).toBe(20 * 60 * 1000);
        expect(DEFAULT_ABSOLUTE_MAX_MS).toBeGreaterThan(480_000);
    });
});
