import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

import { isRestrictedMember, addRestrictedMember, removeRestrictedMember } from '../../lib/restrictedMembers.js';

describe('restricted-member role cache', () => {
    beforeEach(() => { settings.clear(); reads.clear(); metadataMock.mockReset(); vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });

    it('loads the group list once and keeps it in memory until role mutation', async () => {
        const group = '120363000000000001@g.us';
        settings.set(group + ':forgeRestrictedMembers', ['2348000000001']);
        await expect(isRestrictedMember(group, '2348000000001@s.whatsapp.net')).resolves.toBe(true);
        vi.advanceTimersByTime(60 * 60 * 1000);
        metadataMock.mockResolvedValue({ participants: [{ id: '2348000000002@s.whatsapp.net' }] });
        await expect(isRestrictedMember(group, '2348000000002@s.whatsapp.net', { groupMetadata: vi.fn() })).resolves.toBe(false);
        expect(reads.get(group + ':forgeRestrictedMembers')).toBe(1);
        await removeRestrictedMember(group, ['2348000000001@s.whatsapp.net']);
        await expect(isRestrictedMember(group, '2348000000001@s.whatsapp.net')).resolves.toBe(false);
        expect(reads.get(group + ':forgeRestrictedMembers')).toBe(2);
    });

    it('fails closed when group metadata is incomplete or omits the sender identity', async () => {
        const group = '120363000000000004@g.us';
        settings.set(group + ':forgeRestrictedMembers', ['99887766554433']);
        metadataMock.mockResolvedValueOnce({ participants: [] });
        await expect(isRestrictedMember(group, '2348000000003@s.whatsapp.net', { groupMetadata: vi.fn() }))
            .rejects.toThrow(/participant metadata is incomplete/);
        metadataMock.mockResolvedValueOnce({ participants: [{ id: '2348000000004@s.whatsapp.net' }] });
        await expect(isRestrictedMember(group, '2348000000003@s.whatsapp.net', { groupMetadata: vi.fn() }))
            .rejects.toThrow(/Sender identity is missing/);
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
