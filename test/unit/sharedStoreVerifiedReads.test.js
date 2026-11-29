import { afterEach, describe, expect, it, vi } from 'vitest';
import store from '../../lib/lightweight_store.js';

describe('shared store verified setting reads', () => {
    afterEach(() => vi.restoreAllMocks());

    it('exposes getSettingOrThrow on the shared store object', () => {
        expect(typeof store.getSettingOrThrow).toBe('function');
    });

    it('returns null for an absent setting and the value for a present setting', async () => {
        const read = vi.spyOn(store, 'getSettingResult')
            .mockResolvedValueOnce({ ok: true, found: false, value: null })
            .mockResolvedValueOnce({ ok: true, found: true, value: { enabled: true } });

        await expect(store.getSettingOrThrow('group@g.us', 'antidelete')).resolves.toBeNull();
        await expect(store.getSettingOrThrow('group@g.us', 'antidelete')).resolves.toEqual({ enabled: true });
        expect(read).toHaveBeenCalledTimes(2);
    });


    it('exposes the game-resume read method and rejects unreadable game state', async () => {
        expect(typeof store.getSettingForGameResume).toBe('function');
        vi.spyOn(store, 'getSettingResult').mockResolvedValue({
            ok: false,
            found: false,
            value: null,
            error: new Error('temporary database failure')
        });
        await expect(store.getSettingForGameResume('group@g.us', 'triviaArenaV2'))
            .rejects.toThrow('Game session state could not be read for resume: triviaArenaV2');
    });

    it('throws instead of treating a failed storage read as an absent setting', async () => {
        vi.spyOn(store, 'getSettingResult').mockResolvedValue({
            ok: false,
            found: false,
            value: null,
            error: new Error('temporary database failure')
        });

        await expect(store.getSettingOrThrow('group@g.us', 'groupLockSchedule'))
            .rejects.toThrow('Setting could not be read: groupLockSchedule');
    });
});
