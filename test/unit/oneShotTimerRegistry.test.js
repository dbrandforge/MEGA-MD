import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOneShotTimerRegistry } from '../../lib/oneShotTimerRegistry.js';

describe('one-shot timer registry', () => {
    let registry;

    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-03T12:00:00.000Z'));
        registry = createOneShotTimerRegistry();
    });

    afterEach(() => {
        registry.clearAll();
        vi.useRealTimers();
    });

    it('fires once at the persisted deadline', async () => {
        const callback = vi.fn();
        registry.schedule('group:user', Date.now() + 5000, callback);
        await vi.advanceTimersByTimeAsync(4999);
        expect(callback).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(callback).toHaveBeenCalledTimes(1);
        expect(registry.has('group:user')).toBe(false);
    });

    it('replaces an existing timer for the same key', async () => {
        const oldCallback = vi.fn();
        const newCallback = vi.fn();
        registry.schedule('group:user', Date.now() + 1000, oldCallback);
        registry.schedule('group:user', Date.now() + 2000, newCallback);
        await vi.advanceTimersByTimeAsync(1000);
        expect(oldCallback).not.toHaveBeenCalled();
        expect(newCallback).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1000);
        expect(newCallback).toHaveBeenCalledTimes(1);
        expect(registry.size()).toBe(0);
    });

    it('supports cancellation and isolates callback errors', async () => {
        const onError = vi.fn();
        registry = createOneShotTimerRegistry({ onError });
        registry.schedule('bad', Date.now() + 100, () => { throw new Error('expected'); });
        registry.schedule('cancelled', Date.now() + 100, vi.fn());
        expect(registry.cancel('cancelled')).toBe(true);
        expect(registry.cancel('missing')).toBe(false);
        await vi.advanceTimersByTimeAsync(100);
        expect(onError).toHaveBeenCalledWith(expect.any(Error), 'bad');
        expect(registry.size()).toBe(0);
    });

    it('re-arms deadlines beyond the maximum native timeout', async () => {
        const callback = vi.fn();
        registry = createOneShotTimerRegistry({ maxDelayMs: 1000 });
        registry.schedule('long', Date.now() + 2500, callback);
        await vi.advanceTimersByTimeAsync(2000);
        expect(callback).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(500);
        expect(callback).toHaveBeenCalledTimes(1);
    });
});
