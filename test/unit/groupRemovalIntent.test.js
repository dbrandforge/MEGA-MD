import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    clearBotKickRemoval,
    consumeBotKickRemoval,
    markBotKickRemoval
} from '../../lib/groupRemovalIntent.js';

describe('short-lived bot kick correlation', () => {
    afterEach(() => vi.useRealTimers());

    it('matches device-qualified identities and carries the supplied reason', () => {
        const group = '120363000000000001@g.us';
        markBotKickRemoval(group, ['2348012345678:12@s.whatsapp.net'], 'Repeated spam');
        expect(consumeBotKickRemoval(group, ['2348012345678@s.whatsapp.net'])).toMatchObject({
            reason: 'Repeated spam'
        });
        expect(consumeBotKickRemoval(group, ['2348012345678@s.whatsapp.net'])).toBeNull();
    });

    it('expires unconsumed markers without a timer or database write', () => {
        vi.useFakeTimers();
        const group = '120363000000000002@g.us';
        markBotKickRemoval(group, ['2348012345678@s.whatsapp.net'], 'Spam');
        vi.advanceTimersByTime(91_000);
        expect(consumeBotKickRemoval(group, ['2348012345678@s.whatsapp.net'])).toBeNull();
    });

    it('clears markers when the participant removal request fails', () => {
        const group = '120363000000000003@g.us';
        const identities = ['2348012345678@s.whatsapp.net'];
        markBotKickRemoval(group, identities, 'Spam');
        clearBotKickRemoval(group, identities);
        expect(consumeBotKickRemoval(group, identities)).toBeNull();
    });
});
