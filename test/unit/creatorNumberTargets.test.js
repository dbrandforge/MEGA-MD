import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    isRootCreator: vi.fn(() => true),
    addCreatorAccount: vi.fn(async (_actor, target) => ({ added: true, number: target.split('@')[0] })),
    removeCreatorAccount: vi.fn(async (_actor, target) => ({ removed: true, number: target.split('@')[0] })),
    listCreatorAccounts: vi.fn(async () => ({ roots: [], added: [] })),
    canonicalWhatsAppUserId: vi.fn(async (_sock, value) => value)
}));

vi.mock('../../lib/creatorRegistry.js', () => ({
    isRootCreator: mocks.isRootCreator,
    addCreatorAccount: mocks.addCreatorAccount,
    removeCreatorAccount: mocks.removeCreatorAccount,
    listCreatorAccounts: mocks.listCreatorAccounts
}));
vi.mock('../../lib/whatsappIdentity.js', () => ({
    canonicalWhatsAppUserId: mocks.canonicalWhatsAppUserId
}));

import creator from '../../plugins/creator.js';

const DM = '2349034451454@s.whatsapp.net';
const context = { chatId: DM, senderId: DM };
const message = { key: { remoteJid: DM }, message: { conversation: '.creator remove 08012345678' } };

describe('.creator phone-number targets', () => {
    beforeEach(() => vi.clearAllMocks());

    it('removes an additional creator by Nigerian phone number from the root creator DM', async () => {
        const sock = { sendMessage: vi.fn(async () => {}) };

        await creator.handler(sock, message, ['remove', '08012345678'], context);

        expect(mocks.removeCreatorAccount).toHaveBeenCalledWith(DM, '2348012345678@s.whatsapp.net');
        expect(sock.sendMessage).toHaveBeenCalledWith(DM, expect.objectContaining({
            text: expect.stringContaining('+2348012345678 has been removed')
        }), { quoted: message });
    });

    it('does not modify the registry when a target is missing or ambiguous', async () => {
        const sock = { sendMessage: vi.fn(async () => {}) };

        await creator.handler(sock, message, ['remove'], context);

        expect(mocks.removeCreatorAccount).not.toHaveBeenCalled();
        expect(sock.sendMessage).toHaveBeenCalledWith(DM, expect.objectContaining({
            text: expect.stringContaining('Provide exactly one target')
        }), { quoted: message });
    });
});
