import { describe, expect, it, vi } from 'vitest';

const roleState = vi.hoisted(() => ({ roots: new Set(), creators: new Set(), initialized: 0 }));
vi.mock('../../lib/creatorRegistry.js', () => ({
    initializeCreatorRegistry: vi.fn(async () => { roleState.initialized += 1; }),
    isRootCreator: vi.fn(senderId => roleState.roots.has(String(senderId))),
    isCreatorAccount: vi.fn(senderId => roleState.roots.has(String(senderId)) || roleState.creators.has(String(senderId)))
}));

import { getMusicDailyLimit, isGroupAdminParticipant, resolveMusicQuotaIdentity } from '../../lib/musicQuota.js';

describe('music quota role resolution', () => {
    it('applies root, creator, group admin and member precedence', async () => {
        roleState.roots.add('root');
        roleState.creators.add('creator');
        expect(await getMusicDailyLimit('root', { isGroupAdmin: true })).toBeNull();
        expect(await getMusicDailyLimit('creator', { isGroupAdmin: true })).toBe(3);
        expect(await getMusicDailyLimit('admin', { isGroupAdmin: true })).toBe(2);
        expect(await getMusicDailyLimit('member')).toBe(1);
    });

    it('recognizes group admins using JID or phone identity fields', () => {
        const metadata = { participants: [
            { id: '111:4@s.whatsapp.net', admin: 'admin' },
            { id: '222@lid', phoneNumber: '2348000000000@s.whatsapp.net', admin: 'superadmin' },
            { id: '333@s.whatsapp.net', admin: null }
        ] };
        expect(isGroupAdminParticipant(metadata, '111@s.whatsapp.net')).toBe(true);
        expect(isGroupAdminParticipant(metadata, '2348000000000@s.whatsapp.net')).toBe(true);
        expect(isGroupAdminParticipant(metadata, '333@s.whatsapp.net')).toBe(false);
        expect(isGroupAdminParticipant(metadata, '444@s.whatsapp.net')).toBe(false);
        expect(resolveMusicQuotaIdentity(metadata, '222@lid')).toBe('2348000000000@s.whatsapp.net');
        expect(resolveMusicQuotaIdentity(metadata, '111@s.whatsapp.net')).toBe('111:4@s.whatsapp.net');
    });
});
