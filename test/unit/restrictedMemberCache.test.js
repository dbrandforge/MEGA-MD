import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { settings, reads } = vi.hoisted(() => ({ settings: new Map(), reads: new Map() }));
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
        }
    }
}));
vi.mock('../../lib/isOwner.js', () => ({ getCachedGroupMetadata: vi.fn() }));

import { isRestrictedMember, addRestrictedMember, removeRestrictedMember } from '../../lib/restrictedMembers.js';

describe('restricted-member role cache', () => {
    beforeEach(() => { settings.clear(); reads.clear(); vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });

    it('loads the group list once and keeps it in memory until role mutation', async () => {
        const group = '120363000000000001@g.us';
        settings.set(group + ':forgeRestrictedMembers', ['2348000000001']);
        await expect(isRestrictedMember(group, '2348000000001@s.whatsapp.net')).resolves.toBe(true);
        vi.advanceTimersByTime(60 * 60 * 1000);
        await expect(isRestrictedMember(group, '2348000000002@s.whatsapp.net', {
            groupMetadata: vi.fn(async () => ({ participants: [] }))
        })).resolves.toBe(false);
        expect(reads.get(group + ':forgeRestrictedMembers')).toBe(1);
        await removeRestrictedMember(group, ['2348000000001@s.whatsapp.net']);
        await expect(isRestrictedMember(group, '2348000000001@s.whatsapp.net')).resolves.toBe(false);
        expect(reads.get(group + ':forgeRestrictedMembers')).toBe(1);
    });

    it('refuses to restrict a protected root creator', async () => {
        const group = '120363000000000003@g.us';
        await expect(addRestrictedMember(group, ['2349034451454@s.whatsapp.net']))
            .rejects.toThrow(/Protected root creators/);
        expect(settings.has(group + ':forgeRestrictedMembers')).toBe(false);
    });

    it('persists a new restriction and can remove it again', async () => {
        const group = '120363000000000002@g.us';
        await expect(addRestrictedMember(group, ['2348000000002@s.whatsapp.net'])).resolves.toMatchObject({ added: true });
        await expect(isRestrictedMember(group, '2348000000002@s.whatsapp.net')).resolves.toBe(true);
        await expect(removeRestrictedMember(group, ['2348000000002@s.whatsapp.net'])).resolves.toBe(true);
        await expect(isRestrictedMember(group, '2348000000002@s.whatsapp.net')).resolves.toBe(false);
    });
});
