import { beforeEach, describe, expect, it, vi } from 'vitest';

const { storeMock } = vi.hoisted(() => ({
    storeMock: {
        getSettingResult: vi.fn(async () => ({ ok: true, found: false, value: null })),
        saveSettingVerified: vi.fn(async () => true)
    }
}));
vi.mock('../../lib/lightweight_store.js', () => ({ default: storeMock }));
vi.mock('../../lib/featureGroups.js', () => ({
    FEATURE_GROUPS: [],
    loadFeatureGroups: vi.fn(async () => {})
}));
vi.mock('../../lib/groupFeatureAccess.js', () => ({
    hasMaturedMindedFeatures: vi.fn(async () => false)
}));
vi.mock('../../lib/birthdayService.js', () => ({
    checkBirthdayGreetings: vi.fn(async () => ({}))
}));

describe('persistent scheduled-message queue', () => {
    let scheduler;

    beforeEach(async () => {
        vi.stubEnv('MONGO_URL', 'mongodb://test.invalid/forge');
        storeMock.getSettingResult.mockReset().mockResolvedValue({ ok: true, found: false, value: null });
        storeMock.saveSettingVerified.mockReset().mockResolvedValue(true);
        vi.resetModules();
        scheduler = await import('../../plugins/schedule.js');
    });

    it('treats a genuinely absent schedule record as an empty queue', async () => {
        await expect(scheduler.loadSchedules()).resolves.toEqual([]);
    });

    it('does not convert a failed queue read into an empty queue', async () => {
        storeMock.getSettingResult.mockResolvedValueOnce({ ok: false, found: false, value: null });
        await expect(scheduler.loadSchedules()).rejects.toThrow(/refusing to replace it with an empty queue/);
        expect(storeMock.saveSettingVerified).not.toHaveBeenCalled();
    });

    it('verifies queue persistence before reporting success', async () => {
        const items = [{ id: 'A1', chatId: 'group@g.us', message: 'hello', sendAt: 123 }];
        storeMock.saveSettingVerified.mockResolvedValueOnce(false);
        await expect(scheduler.saveSchedules(items)).rejects.toThrow(/could not be persisted/);
        expect(storeMock.saveSettingVerified).toHaveBeenCalledWith('global', 'schedules', items);
    });
});
