import { afterEach, describe, expect, it, vi } from 'vitest';

const { settings, reads, metadataMock } = vi.hoisted(() => ({ settings: new Map(), reads: new Map(), metadataMock: vi.fn() }));
vi.mock('../../lib/lightweight_store.js', () => ({
    default: {
        async getSetting(chatId, key) {
            const id = chatId + ':' + key;
            reads.set(id, (reads.get(id) || 0) + 1);
            return settings.get(id) ?? null;
        },
        async getSettingResult(chatId, key) {
            const id = chatId + ':' + key;
            reads.set(id, (reads.get(id) || 0) + 1);
            return { ok: true, found: settings.has(id), value: settings.has(id) ? structuredClone(settings.get(id)) : null };
        },
        async saveSettingVerified(chatId, key, value) {
            settings.set(chatId + ':' + key, structuredClone(value));
            return true;
        },
        async updateSettingArrayMembersVerified(chatId, key, items, operation) {
            const id = chatId + ':' + key;
            const current = [...(settings.get(id) || [])];
            const next = operation === 'add'
                ? [...new Set([...current, ...items])]
                : current.filter(value => !items.includes(value));
            settings.set(id, next);
            return true;
        }
    }
}));
vi.mock('../../lib/isOwner.js', () => ({ getCachedGroupMetadata: metadataMock }));

import { isRestrictedAdmin, invalidateRestrictedAdminCache } from '../../lib/restrictedAdmins.js';

describe('restricted-admin role cache', () => {
    afterEach(() => { settings.clear(); reads.clear(); metadataMock.mockReset(); vi.useRealTimers(); });

    it('loads a group restriction list once and keeps it cached until invalidated', async () => {
        const group = '120363000000000001@g.us';
        settings.set(group + ':forgeRestrictedAdmins', ['2348000000001']);
        vi.useFakeTimers();
        await expect(isRestrictedAdmin(group, '2348000000001@s.whatsapp.net', {})).resolves.toBe(true);
        vi.advanceTimersByTime(60 * 60 * 1000);
        metadataMock.mockResolvedValue({ participants: [{ id: '2348000000002@s.whatsapp.net' }] });
        await expect(isRestrictedAdmin(group, '2348000000002@s.whatsapp.net', {})).resolves.toBe(false);
        expect(reads.get(group + ':forgeRestrictedAdmins')).toBe(1);
        invalidateRestrictedAdminCache(group);
        await expect(isRestrictedAdmin(group, '2348000000001@s.whatsapp.net')).resolves.toBe(true);
        expect(reads.get(group + ':forgeRestrictedAdmins')).toBe(2);
    });
});
