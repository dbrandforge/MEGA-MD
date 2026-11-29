import { beforeEach, describe, expect, it, vi } from 'vitest';

const { state, storeMock, metadataMock } = vi.hoisted(() => {
    const state = { groups: {} };
    return {
        state,
        storeMock: {
            getSetting: vi.fn(async (groupId) => [...(state.groups[groupId] || [])]),
            getSettingResult: vi.fn(async (groupId) => ({
                ok: true,
                found: Object.prototype.hasOwnProperty.call(state.groups, groupId),
                value: [...(state.groups[groupId] || [])]
            })),
            saveSettingVerified: vi.fn(async (_groupId, _key, value) => {
                state.groups[_groupId] = [...value];
                return true;
            }),
            updateSettingArrayMembersVerified: vi.fn(async (_groupId, _key, items, operation) => {
                const current = [...(state.groups[_groupId] || [])];
                state.groups[_groupId] = operation === 'add'
                    ? [...new Set([...current, ...items])]
                    : current.filter(value => !items.includes(value));
                return true;
            }),
        },
        metadataMock: vi.fn(),
    };
    it('refreshes persisted state for management commands and skips writes when unchanged', async () => {
        state.groups['group-noop@g.us'] = ['2348000000099'];
        await expect(addRestrictedAdmin('group-noop@g.us', ['2348000000099@s.whatsapp.net']))
            .resolves.toMatchObject({ added: false });
        await expect(removeRestrictedAdmin('group-noop@g.us', ['2348000000098@s.whatsapp.net']))
            .resolves.toBe(false);
        expect(storeMock.getSettingResult).toHaveBeenCalledTimes(2);
        expect(storeMock.updateSettingArrayMembersVerified).not.toHaveBeenCalled();
    });

});

vi.mock('../../lib/lightweight_store.js', () => ({ default: storeMock }));
vi.mock('../../lib/isOwner.js', () => ({ getCachedGroupMetadata: metadataMock }));

import {
    addRestrictedAdmin,
    removeRestrictedAdmin,
    isRestrictedAdmin,
} from '../../lib/restrictedAdmins.js';

describe('restricted WhatsApp admin role', () => {
    beforeEach(() => {
        state.groups = {};
        storeMock.getSetting.mockClear();
        storeMock.getSettingResult.mockReset().mockImplementation(async (groupId) => ({
            ok: true,
            found: Object.prototype.hasOwnProperty.call(state.groups, groupId),
            value: [...(state.groups[groupId] || [])]
        }));
        storeMock.saveSettingVerified.mockClear();
        storeMock.updateSettingArrayMembersVerified.mockClear();
        metadataMock.mockReset();
    });

    it('persists group-scoped identifiers before granting the role', async () => {
        const result = await addRestrictedAdmin('group-a@g.us', ['2348000000001@s.whatsapp.net']);
        expect(result.added).toBe(true);
        expect(storeMock.updateSettingArrayMembersVerified).toHaveBeenCalledWith(
            'group-a@g.us',
            'forgeRestrictedAdmins',
            ['2348000000001'],
            'add'
        );
        expect(await isRestrictedAdmin('group-a@g.us', '2348000000001@s.whatsapp.net')).toBe(true);
        expect(await isRestrictedAdmin('other@g.us', '2348000000001@s.whatsapp.net')).toBe(false);
    });

    it('resolves LID and phone aliases from group metadata', async () => {
        state.groups['group-b@g.us'] = ['2348000000002'];
        metadataMock.mockResolvedValue({
            participants: [{ id: '2348000000002@s.whatsapp.net', lid: '99887766554433@lid' }],
        });
        expect(await isRestrictedAdmin('group-b@g.us', '99887766554433@lid', { groupMetadata: vi.fn() })).toBe(true);
    });

    it('resolves legacy LID-only records when the sender arrives as a phone JID', async () => {
        state.groups['group-g@g.us'] = ['99887766554433'];
        metadataMock.mockResolvedValue({
            participants: [{ id: '2348000000008@s.whatsapp.net', lid: '99887766554433@lid', phoneNumber: '2348000000008@s.whatsapp.net' }]
        });
        await expect(isRestrictedAdmin('group-g@g.us', '2348000000008@s.whatsapp.net', { groupMetadata: vi.fn() }))
            .resolves.toBe(true);
    });

    it('fails closed when a LID cannot be resolved from group metadata', async () => {
        state.groups['group-c@g.us'] = ['2348000000003'];
        metadataMock.mockRejectedValue(new Error('metadata unavailable'));
        await expect(isRestrictedAdmin('group-c@g.us', '99887766554433@lid', { groupMetadata: vi.fn() }))
            .rejects.toThrow(/Restricted-admin identity could not be verified/);
    });

    it('fails closed when group metadata is incomplete or omits the sender identity', async () => {
        state.groups['group-h@g.us'] = ['99887766554433'];
        metadataMock.mockResolvedValueOnce({ participants: [] });
        await expect(isRestrictedAdmin('group-h@g.us', '2348000000009@s.whatsapp.net', { groupMetadata: vi.fn() }))
            .rejects.toThrow(/participant metadata is incomplete/);
        metadataMock.mockResolvedValueOnce({ participants: [{ id: '2348000000010@s.whatsapp.net' }] });
        await expect(isRestrictedAdmin('group-h@g.us', '2348000000009@s.whatsapp.net', { groupMetadata: vi.fn() }))
            .rejects.toThrow(/Sender identity is missing/);
    });

    it('removes the role only after a verified persistent update', async () => {
        state.groups['group-d@g.us'] = ['2348000000004', '2348000000005'];
        expect(await removeRestrictedAdmin('group-d@g.us', ['2348000000004@s.whatsapp.net'])).toBe(true);
        expect(state.groups['group-d@g.us']).toEqual(['2348000000005']);
    });

    it('fails closed when the permission record cannot be read', async () => {
        storeMock.getSettingResult.mockResolvedValueOnce({ ok: false, found: false, value: null });
        await expect(isRestrictedAdmin('group-f@g.us', '2348000000007@s.whatsapp.net'))
            .rejects.toThrow(/could not be read/);
    });

    it('refuses to assign restricted status to a protected root creator', async () => {
        await expect(addRestrictedAdmin('group-f@g.us', ['2349034451454@s.whatsapp.net']))
            .rejects.toThrow(/Protected root creators/);
        expect(storeMock.updateSettingArrayMembersVerified).not.toHaveBeenCalled();
    });

    it('refuses promotion role assignment when persistence verification fails', async () => {
        storeMock.updateSettingArrayMembersVerified.mockResolvedValueOnce(false);
        await expect(addRestrictedAdmin('group-e@g.us', ['2348000000006@s.whatsapp.net']))
            .rejects.toThrow(/promotion cancelled/);
    });
});
