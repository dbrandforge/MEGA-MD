import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { settings } = vi.hoisted(() => ({ settings: new Map() }));
vi.mock('../../lib/lightweight_store.js', () => ({
    default: {
        async getSetting(chatId, key) { return settings.get(chatId + ':' + key) ?? null; },
        async getSettingResult(chatId, key) {
            const id = chatId + ':' + key;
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

import { addCreatorAccount, initializeCreatorRegistry } from '../../lib/creatorRegistry.js';

import {
    addRestrictedCreator,
    initializeRestrictedCreatorRegistry,
    isRestrictedCreator,
    removeRestrictedCreator
} from '../../lib/restrictedCreators.js';

describe('restricted creator registry', () => {
    beforeEach(() => settings.clear());
    afterEach(() => vi.resetModules());

    it('allows root creators to assign and remove restricted creator access, but rejects non-creators', async () => {
        await initializeRestrictedCreatorRegistry();
        await expect(addRestrictedCreator('2349034451454@s.whatsapp.net', '2348000000001@s.whatsapp.net'))
            .resolves.toMatchObject({ added: true });
        expect(isRestrictedCreator('2348000000001@s.whatsapp.net')).toBe(true);
        await expect(removeRestrictedCreator('2349034451454@s.whatsapp.net', '2348000000001@s.whatsapp.net'))
            .resolves.toMatchObject({ removed: true });
        expect(isRestrictedCreator('2348000000001@s.whatsapp.net')).toBe(false);
        await expect(addRestrictedCreator('2348000000001@s.whatsapp.net', '2348000000002@s.whatsapp.net'))
            .rejects.toThrow(/Only a creator/);
    });

    it('allows an added creator to manage restricted creator roles', async () => {
        await initializeCreatorRegistry({ refresh: true });
        await addCreatorAccount('2349034451454@s.whatsapp.net', '2348000000003@s.whatsapp.net');
        await initializeRestrictedCreatorRegistry();
        await expect(addRestrictedCreator('2348000000003@s.whatsapp.net', '2348000000004@s.whatsapp.net'))
            .resolves.toMatchObject({ added: true });
        await expect(removeRestrictedCreator('2348000000003@s.whatsapp.net', '2348000000004@s.whatsapp.net'))
            .resolves.toMatchObject({ removed: true });
    });

    it('never assigns restricted status to a protected root creator', async () => {
        await initializeRestrictedCreatorRegistry();
        await expect(addRestrictedCreator('2349034451454@s.whatsapp.net', ['2349034451454@s.whatsapp.net', '99887766554433@lid']))
            .resolves.toMatchObject({ added: false, reason: 'protected-root' });
        expect(settings.has('global:forgeRestrictedCreators')).toBe(false);
        expect(isRestrictedCreator('2349034451454@s.whatsapp.net')).toBe(false);
    });
});
