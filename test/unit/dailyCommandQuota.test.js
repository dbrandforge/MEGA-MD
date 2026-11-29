import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { settings, saveFails } = vi.hoisted(() => ({ settings: new Map(), saveFails: { value: false } }));
vi.mock('../../lib/lightweight_store.js', () => ({
    default: {
        async getSetting(chatId, key) { return settings.get(chatId + ':' + key) ?? null; },
        async saveSetting(chatId, key, value) {
            if (saveFails.value) return false;
            settings.set(chatId + ':' + key, structuredClone(value));
            return true;
        }
    }
}));

async function loadQuotaModule() {
    vi.resetModules();
    return import('../../lib/dailyCommandQuota.js');
}

describe('daily command quotas', () => {
    beforeEach(() => {
        settings.clear();
        saveFails.value = false;
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-11-29T12:00:00.000Z'));
    });
    afterEach(() => {
        vi.clearAllTimers();
        vi.useRealTimers();
    });

    it('applies the default daily echo and image allowances by role', async () => {
        const { getDailyQuotaLimit } = await loadQuotaModule();
        expect(getDailyQuotaLimit('echo', 'member')).toBe(3);
        expect(getDailyQuotaLimit('image', 'member')).toBe(2);
        expect(getDailyQuotaLimit('echo', 'restrictedAdmin')).toBe(3);
        expect(getDailyQuotaLimit('image', 'restrictedAdmin')).toBe(1);
        expect(getDailyQuotaLimit('echo', 'restrictedCreator')).toBe(5);
        expect(getDailyQuotaLimit('image', 'restrictedCreator')).toBe(2);
        expect(getDailyQuotaLimit('echo', 'creator')).toBe(Infinity);
        expect(getDailyQuotaLimit('image', 'admin')).toBe(Infinity);
        expect(getDailyQuotaLimit('echo', 'rootCreator')).toBe(Infinity);
    });

    it('enforces a sender-wide daily allowance across chats and command aliases', async () => {
        const { consumeDailyCommandQuota } = await loadQuotaModule();
        await expect(consumeDailyCommandQuota({ command: 'echo', senderId: '2348000000001@s.whatsapp.net' })).resolves.toMatchObject({ allowed: true, remaining: 2 });
        await expect(consumeDailyCommandQuota({ command: 'echo', senderId: '2348000000001@s.whatsapp.net' })).resolves.toMatchObject({ allowed: true, remaining: 1 });
        await expect(consumeDailyCommandQuota({ command: 'echo', senderId: '2348000000001@s.whatsapp.net' })).resolves.toMatchObject({ allowed: true, remaining: 0 });
        await expect(consumeDailyCommandQuota({ command: 'echo', senderId: '2348000000001@s.whatsapp.net' })).resolves.toMatchObject({ allowed: false, limit: 3 });
        await expect(consumeDailyCommandQuota({ command: 'dalle', aliases: ['d'], senderId: 'user-2' })).resolves.toMatchObject({ allowed: true, limit: 2 });
    });

    it('applies global overrides to members and restricted roles but preserves independent admin/creator access', async () => {
        const { getDailyQuotaLimit, getDailyQuotaConfiguration, setGlobalDailyQuotaLimit } = await loadQuotaModule();
        await setGlobalDailyQuotaLimit('echo', 12);
        await setGlobalDailyQuotaLimit('image', 7);
        await expect(getDailyQuotaConfiguration()).resolves.toMatchObject({ globalLimits: { echo: 12, image: 7 } });
        expect(getDailyQuotaLimit('echo', 'member', { echo: 12 })).toBe(12);
        expect(getDailyQuotaLimit('echo', 'restrictedAdmin', { echo: 12 })).toBe(12);
        expect(getDailyQuotaLimit('echo', 'restrictedCreator', { echo: 12 })).toBe(12);
        expect(getDailyQuotaLimit('image', 'restrictedCreator', { image: 7 })).toBe(7);
        expect(getDailyQuotaLimit('echo', 'admin', { echo: 12 })).toBe(Infinity);
        expect(getDailyQuotaLimit('echo', 'creator', { echo: 12 })).toBe(Infinity);
    });

    it('rejects a global override that would reduce a role default', async () => {
        const { setGlobalDailyQuotaLimit } = await loadQuotaModule();
        await expect(setGlobalDailyQuotaLimit('echo', 4)).rejects.toThrow(/at least 5 per day/);
        await expect(setGlobalDailyQuotaLimit('image', 1)).rejects.toThrow(/at least 2 per day/);
    });

    it('rolls back a global override when persistence fails', async () => {
        const { getDailyQuotaConfiguration, setGlobalDailyQuotaLimit } = await loadQuotaModule();
        await setGlobalDailyQuotaLimit('echo', 8);
        saveFails.value = true;
        await expect(setGlobalDailyQuotaLimit('echo', 12)).rejects.toThrow(/previous setting remains active/);
        await expect(getDailyQuotaConfiguration()).resolves.toMatchObject({ globalLimits: { echo: 8 } });
    });

    it('resets usage on the Africa/Lagos calendar day boundary', async () => {
        const { consumeDailyCommandQuota } = await loadQuotaModule();
        await consumeDailyCommandQuota({ command: 'echo', senderId: 'user-1' });
        vi.setSystemTime(new Date('2026-11-29T23:01:00.000Z'));
        await expect(consumeDailyCommandQuota({ command: 'echo', senderId: 'user-1' })).resolves.toMatchObject({ allowed: true, remaining: 2 });
    });
});
