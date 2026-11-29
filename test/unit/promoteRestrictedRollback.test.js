import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    addRestrictedAdmin: vi.fn(),
    removeRestrictedAdmin: vi.fn(),
    expandRestrictedAdminIdentifiers: vi.fn(),
    isRootCreator: vi.fn()
}));

vi.mock('../../lib/restrictedAdmins.js', () => ({
    addRestrictedAdmin: mocks.addRestrictedAdmin,
    removeRestrictedAdmin: mocks.removeRestrictedAdmin,
    expandRestrictedAdminIdentifiers: mocks.expandRestrictedAdminIdentifiers
}));
vi.mock('../../lib/isOwner.js', () => ({ getCachedGroupMetadata: vi.fn() }));
vi.mock('../../lib/creatorRegistry.js', () => ({ isRootCreator: mocks.isRootCreator }));

import promote from '../../plugins/promote.js';

function makeInput(sockOverrides = {}) {
    const target = '2348000000009@s.whatsapp.net';
    const sock = {
        user: { id: '2347000000001@s.whatsapp.net' },
        groupParticipantsUpdate: vi.fn().mockResolvedValue([{ status: 200 }]),
        sendMessage: vi.fn().mockResolvedValue({ key: { id: 'sent' } }),
        ...sockOverrides
    };
    const message = {
        key: { remoteJid: '120363000000000001@g.us', participant: '2347000000001@s.whatsapp.net' },
        message: { extendedTextMessage: { contextInfo: { mentionedJid: [target] } } }
    };
    const context = {
        chatId: '120363000000000001@g.us',
        senderId: '2347000000001@s.whatsapp.net',
        senderIsRootCreator: true,
        channelInfo: {}
    };
    return { sock, message, context, target };
}

describe('restricted promotion rollback boundary', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.expandRestrictedAdminIdentifiers.mockImplementation(async (_sock, _chatId, ids) => ids);
        mocks.addRestrictedAdmin.mockResolvedValue({ added: true });
        mocks.removeRestrictedAdmin.mockResolvedValue(true);
        mocks.isRootCreator.mockReturnValue(false);
    });

    it('keeps the restricted role when WhatsApp promotion succeeds but the confirmation message fails', async () => {
        const { sock, message, context, target } = makeInput({
            sendMessage: vi.fn()
                .mockRejectedValueOnce(new Error('WhatsApp message send failed'))
                .mockResolvedValueOnce({ key: { id: 'failure-notice' } })
        });

        await promote.handler(sock, message, ['restricted'], context);

        expect(mocks.addRestrictedAdmin).toHaveBeenCalledWith(context.chatId, [target]);
        expect(sock.groupParticipantsUpdate).toHaveBeenCalledWith(context.chatId, [target], 'promote');
        expect(mocks.removeRestrictedAdmin).not.toHaveBeenCalled();
    });

    it('rolls back a newly-added restricted role when WhatsApp promotion itself fails', async () => {
        const { sock, message, context, target } = makeInput({
            groupParticipantsUpdate: vi.fn().mockRejectedValue(new Error('WhatsApp promotion failed'))
        });

        await promote.handler(sock, message, ['restricted'], context);

        expect(mocks.addRestrictedAdmin).toHaveBeenCalledWith(context.chatId, [target]);
        expect(mocks.removeRestrictedAdmin).toHaveBeenCalledWith(context.chatId, [target]);
    });
});
