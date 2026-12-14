import { describe, expect, it } from 'vitest';
import { partitionScheduledMessages } from '../../lib/scheduledMessagePolicy.js';

describe('partitionScheduledMessages', () => {
    const now = 1_800_000_000_000;

    it('expires overdue messages instead of replaying them', () => {
        const stale = { id: 'stale', sendAt: now - 10 * 60 * 1000 };
        const result = partitionScheduledMessages([stale], now);
        expect(result.due).toEqual([]);
        expect(result.expired).toEqual([stale]);
        expect(result.remaining).toEqual([]);
    });

    it('sends at most one recently due message per scheduler tick', () => {
        const first = { id: 'first', sendAt: now - 30_000 };
        const second = { id: 'second', sendAt: now - 30_000 };
        const future = { id: 'future', sendAt: now + 60_000 };
        const result = partitionScheduledMessages([first, second, future], now);
        expect(result.due).toEqual([first]);
        expect(result.expired).toEqual([]);
        expect(result.remaining).toEqual([second, future]);
    });

    it('keeps malformed schedule records without sending them', () => {
        const invalid = { id: 'invalid', sendAt: 'not-a-time' };
        const result = partitionScheduledMessages([invalid], now);
        expect(result.due).toEqual([]);
        expect(result.expired).toEqual([]);
        expect(result.remaining).toEqual([invalid]);
    });

    it('allows a message that is exactly at the lateness boundary', () => {
        const boundary = { id: 'boundary', sendAt: now - 3 * 60 * 1000 };
        const result = partitionScheduledMessages([boundary], now);
        expect(result.due).toEqual([boundary]);
        expect(result.expired).toEqual([]);
    });
});
