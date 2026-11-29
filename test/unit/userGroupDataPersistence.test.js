import { beforeEach, describe, expect, it, vi } from 'vitest';

const storeMock = vi.hoisted(() => ({
    getSettingResult: vi.fn(),
    saveSettingVerified: vi.fn()
}));
vi.mock('../../lib/lightweight_store.js', () => ({ default: storeMock }));

describe('shared user/group registry persistence', () => {
    let registry;

    beforeEach(async () => {
        vi.stubEnv('MONGO_URL', 'mongodb://test.invalid/forge');
        storeMock.getSettingResult.mockReset().mockResolvedValue({
            ok: true, found: true, value: { sudo: [] }
        });
        storeMock.saveSettingVerified.mockReset().mockResolvedValue(true);
        vi.resetModules();
        registry = await import('../../lib/index.js');
    });

    it('does not replace existing user/group data with defaults after a failed read', async () => {
        storeMock.getSettingResult.mockResolvedValueOnce({
            ok: false, found: false, value: null, error: new Error('temporary Mongo read failure')
        });
        await expect(registry.addSudo('2348000000000@s.whatsapp.net')).resolves.toBe(false);
        expect(storeMock.saveSettingVerified).not.toHaveBeenCalled();
    });

    it('does not report a sudo grant when the registry write cannot be verified', async () => {
        storeMock.saveSettingVerified.mockResolvedValueOnce(false);
        await expect(registry.addSudo('2348000000000@s.whatsapp.net')).resolves.toBe(false);
        expect(storeMock.saveSettingVerified).toHaveBeenCalledWith('global', 'userGroupData',
            expect.objectContaining({ sudo: expect.arrayContaining(['2348000000000@s.whatsapp.net']) })
        );
    });
});
