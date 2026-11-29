import { afterEach, describe, expect, it, vi } from 'vitest';

import { parseTime } from '../../plugins/schedule.js';

describe('scheduler clock interpretation', () => {
    afterEach(() => vi.useRealTimers());

    it('interprets clock-form schedules in Africa/Lagos, not the Render host timezone', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-11-29T12:00:00.000Z'));
        expect(parseTime('14:30').toISOString()).toBe('2026-11-29T13:30:00.000Z');
        expect(parseTime('2:30pm').toISOString()).toBe('2026-11-29T13:30:00.000Z');
    });

    it('moves a past Lagos clock time to the next Lagos calendar day', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-11-29T12:00:00.000Z'));
        expect(parseTime('11:00am').toISOString()).toBe('2026-11-30T10:00:00.000Z');
    });

    it('rejects invalid 24-hour and meridiem clock values', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-11-29T12:00:00.000Z'));
        expect(parseTime('25:90')).toBeNull();
        expect(parseTime('13:30pm')).toBeNull();
        expect(parseTime('0:30am')).toBeNull();
        expect(parseTime('11:75am')).toBeNull();
    });

    it('keeps relative schedules relative to the current instant', () => {
        vi.useFakeTimers();
        const now = new Date('2026-11-29T12:00:00.000Z');
        vi.setSystemTime(now);
        expect(parseTime('2h').toISOString()).toBe('2026-11-29T14:00:00.000Z');
    });
});
