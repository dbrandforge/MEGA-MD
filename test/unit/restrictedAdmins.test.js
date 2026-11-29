import { beforeEach, describe, expect, it, vi } from 'vitest';

const { state, storeMock, metadataMock } = vi.hoisted(() => {
    const state = { ids: [] };
    return {
        state,
        storeMock: {
            getSetting: vi.fn(async () => [...state.ids]),
            saveSettingVerified: vi.fn(async (_groupId, _key, value) => {
                state.ids = [...value];
                return true;
            }),
        },
        metadataMock: vi.fn(),
    };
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
        state.ids = [];
        storeMock.getSetting.mockClear();
        storeMock.saveSettingVerified.mockClear();
        metadataMock.mockReset();
    });

    it('persists group-scoped identifiers before granting the role', async () => {
        const result = await addRestrictedAdmin('group-a@g.us', ['2348000000001@s.whatsapp.net']);
        expect(result.added).toBe(true);
        expect(storeMock.saveSettingVerified).toHaveBeenCalledWith(
            'group-a@g.us',
            'forgeRestrictedAdmins',
            ['2348000000001'],
        );
        expect(await isRestrictedAdmin('group-a@g.us', '2348000000001@s.whatsapp.net')).toBe(true);
        expect(await isRestrictedAdmin('other@g.us', '2348000000001@s.whatsapp.net')).toBe(false);
    });

    it('resolves LID and phone aliases from group metadata', async () => {
        state.ids = ['2348000000002'];
        metadataMock.mockResolvedValue({
            participants: [{ id: '2348000000002@s.whatsapp.net', lid: '99887766554433@lid' }],
        });
        expect(await isRestrictedAdmin('group-b@g.us', '99887766554433@lid', { groupMetadata: vi.fn() })).toBe(true);
    });

    it('fails closed when identity metadata cannot be resolved for a known restricted role', async () => {
        state.ids = ['2348000000003'];
        metadataMock.mockRejectedValue(new Error('metadata unavailable'));
        expect(await isRestrictedAdmin('group-c@g.us', '99887766554433@lid', { groupMetadata: vi.fn() })).toBe(true);
    });

    it('removes the role only after a verified persistent update', async () => {
        state.ids = ['2348000000004', '2348000000005'];
        expect(await removeRestrictedAdmin('group-d@g.us', ['2348000000004@s.whatsapp.net'])).toBe(true);
        expect(state.ids).toEqual(['2348000000005']);
    });

    it('refuses promotion role assignment when persistence verification fails', async () => {
        storeMock.saveSettingVerified.mockResolvedValueOnce(false);
        await expect(addRestrictedAdmin('group-e@g.us', ['2348000000006@s.whatsapp.net']))
            .rejects.toThrow(/promotion cancelled/);
    });
});
