import { beforeEach, describe, expect, it, vi } from 'vitest';

const { addRestrictedAdmin, removeRestrictedAdmin, expandRestrictedAdminIdentifiers, isRestrictedAdmin, getCachedGroupMetadata, isConfiguredOwner, isRootCreator, isCreatorAccount } = vi.hoisted(() => ({
    addRestrictedAdmin: vi.fn(async () => ({ added: true })),
    removeRestrictedAdmin: vi.fn(async () => true),
    expandRestrictedAdminIdentifiers: vi.fn(async (_sock, _chatId, ids) => ids),
    isRestrictedAdmin: vi.fn(async () => true),
    getCachedGroupMetadata: vi.fn(async () => ({ participants: [] })),
    isConfiguredOwner: vi.fn(() => false),
    isRootCreator: vi.fn(() => false),
    isCreatorAccount: vi.fn(() => false)
}));

vi.mock('../../lib/restrictedAdmins.js', () => ({
    addRestrictedAdmin,
    removeRestrictedAdmin,
    expandRestrictedAdminIdentifiers,
    isRestrictedAdmin
}));
vi.mock('../../lib/isOwner.js', () => ({
    getCachedGroupMetadata,
    isConfiguredOwner
}));
vi.mock('../../lib/creatorRegistry.js', () => ({
    isRootCreator,
    isCreatorAccount,
    isRootCreatorIdentity: vi.fn(async () => false)
}));

import promote from '../../plugins/promote.js';
import demote from '../../plugins/demote.js';
import kick from '../../plugins/kick.js';

const GROUP = '120363000000000001@g.us';
const TARGET = '2348000000001@s.whatsapp.net';

function makeMessage(text = '.promote restricted') {
    return {
        key: { remoteJid: GROUP, participant: '2348000000002@s.whatsapp.net', fromMe: false },
        message: { extendedTextMessage: { contextInfo: { mentionedJid: [TARGET] } } }
    };
}

describe('root-creator authority for group role changes', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getCachedGroupMetadata.mockResolvedValue({ participants: [] });
        isConfiguredOwner.mockReturnValue(false);
        isRootCreator.mockReturnValue(false);
        isCreatorAccount.mockReturnValue(false);
        isRestrictedAdmin.mockResolvedValue(true);
    });

    it('rejects restricted-admin promotion by a non-root WhatsApp admin', async () => {
        const sock = {
            user: { id: '234899999999:1@s.whatsapp.net' },
            groupParticipantsUpdate: vi.fn(),
            sendMessage: vi.fn(async () => ({}))
        };
        await promote.handler(sock, makeMessage(), ['restricted'], {
            chatId: GROUP, senderIsRootCreator: false, channelInfo: {}
        });
        expect(addRestrictedAdmin).not.toHaveBeenCalled();
        expect(sock.groupParticipantsUpdate).not.toHaveBeenCalled();
        expect(sock.sendMessage).toHaveBeenCalledWith(GROUP,
            expect.objectContaining({ text: expect.stringContaining('Only a protected root creator') }),
            { quoted: expect.anything() }
        );
    });

    it('allows an added creator to assign restricted-admin access', async () => {
        const sock = {
            user: { id: '234899999999:1@s.whatsapp.net' },
            groupParticipantsUpdate: vi.fn(async () => ({})),
            sendMessage: vi.fn(async () => ({}))
        };
        isCreatorAccount.mockReturnValue(true);
        await promote.handler(sock, makeMessage('.promote restricted'), ['restricted'], {
            chatId: GROUP, senderId: '2348000000003@s.whatsapp.net',
            senderIsCreatorAccount: true, channelInfo: {}
        });
        expect(addRestrictedAdmin).toHaveBeenCalled();
        expect(sock.groupParticipantsUpdate).toHaveBeenCalledWith(GROUP, [TARGET], 'promote');
    });

    it('keeps an existing restricted role if full WhatsApp promotion fails', async () => {
        const sock = {
            user: { id: '234899999999:1@s.whatsapp.net' },
            groupParticipantsUpdate: vi.fn(async () => { throw new Error('WhatsApp promotion failed'); }),
            sendMessage: vi.fn(async () => ({}))
        };
        removeRestrictedAdmin.mockClear();
        await promote.handler(sock, makeMessage('.promote'), [], {
            chatId: GROUP, senderId: '2349034451454@s.whatsapp.net',
            senderIsRootCreator: true, channelInfo: {}
        });
        expect(sock.groupParticipantsUpdate).toHaveBeenCalledWith(GROUP, [TARGET], 'promote');
        expect(removeRestrictedAdmin).not.toHaveBeenCalled();
    });

    it('rolls back a newly assigned restricted role if WhatsApp promotion fails', async () => {
        const sock = {
            user: { id: '234899999999:1@s.whatsapp.net' },
            groupParticipantsUpdate: vi.fn(async () => { throw new Error('WhatsApp promotion failed'); }),
            sendMessage: vi.fn(async () => ({}))
        };
        addRestrictedAdmin.mockResolvedValueOnce({ added: true });
        removeRestrictedAdmin.mockClear();
        await promote.handler(sock, makeMessage('.promote restricted'), ['restricted'], {
            chatId: GROUP, senderId: '2349034451454@s.whatsapp.net',
            senderIsRootCreator: true, channelInfo: {}
        });
        expect(addRestrictedAdmin).toHaveBeenCalled();
        expect(removeRestrictedAdmin).toHaveBeenCalled();
    });

    it('allows creator-tier demotion through command registration', () => {
        expect(demote.rootOnly).toBe(false);
    });

    it('rejects direct demote-handler calls from non-root admins', async () => {
        const sock = {
            groupParticipantsUpdate: vi.fn(),
            sendMessage: vi.fn(async () => ({}))
        };
        await demote.handler(sock, makeMessage('.demote'), [], {
            chatId: GROUP, isBotAdmin: true, senderIsRootCreator: false
        });
        expect(sock.groupParticipantsUpdate).not.toHaveBeenCalled();
        expect(sock.sendMessage).toHaveBeenCalledWith(GROUP,
            expect.objectContaining({ text: expect.stringContaining('Only one of the two protected root creators') }),
            { quoted: expect.anything() }
        );
    });

    it('allows a restricted creator to demote a Restricted Admin but not an unrestricted Admin', async () => {
        const sock = {
            groupParticipantsUpdate: vi.fn(async () => ({})),
            groupMetadata: vi.fn(async () => ({ participants: [{ id: TARGET, admin: 'admin' }] })),
            sendMessage: vi.fn(async () => ({}))
        };
        await demote.handler(sock, makeMessage('.demote'), [], {
            chatId: GROUP, isBotAdmin: true, senderId: '2348000000003@s.whatsapp.net',
            isRestrictedCreator: true, senderIsRootCreator: false
        });
        expect(sock.groupParticipantsUpdate).toHaveBeenCalledWith(GROUP, [TARGET], 'demote');

        isRestrictedAdmin.mockResolvedValueOnce(false);
        sock.groupParticipantsUpdate.mockClear();
        await demote.handler(sock, makeMessage('.demote'), [], {
            chatId: GROUP, isBotAdmin: true, senderId: '2348000000003@s.whatsapp.net',
            isRestrictedCreator: true, senderIsRootCreator: false
        });
        expect(sock.groupParticipantsUpdate).not.toHaveBeenCalled();
    });

    it('allows an added creator to demote a non-root WhatsApp admin', async () => {
        const sock = {
            groupParticipantsUpdate: vi.fn(async () => ({})),
            groupMetadata: vi.fn(async () => ({ participants: [{ id: TARGET, admin: 'admin' }] })),
            sendMessage: vi.fn(async () => ({}))
        };
        isCreatorAccount.mockReturnValue(true);
        await demote.handler(sock, makeMessage('.demote'), [], {
            chatId: GROUP, isBotAdmin: true, senderId: '2348000000003@s.whatsapp.net',
            senderIsCreatorAccount: true, senderIsRootCreator: false
        });
        expect(sock.groupParticipantsUpdate).toHaveBeenCalledWith(GROUP, [TARGET], 'demote');
    });

    it('does not allow an ordinary admin to kick another WhatsApp admin', async () => {
        const sock = {
            user: { id: '234899999999:1@s.whatsapp.net' },
            groupMetadata: vi.fn(async () => ({ participants: [{ id: TARGET, admin: 'admin' }] })),
            groupParticipantsUpdate: vi.fn(),
            sendMessage: vi.fn(async () => ({}))
        };
        const message = makeMessage('.kick');
        await kick.handler(sock, message, [], {
            chatId: GROUP, senderId: '2348000000002@s.whatsapp.net',
            isBotAdmin: true, senderIsRootCreator: false, isCreatorOrBot: true
        });
        expect(sock.groupParticipantsUpdate).not.toHaveBeenCalled();
        expect(sock.sendMessage).toHaveBeenCalledWith(GROUP,
            expect.objectContaining({ text: expect.stringContaining('Admins cannot remove fellow admins') }),
            { quoted: message }
        );
    });

    it('allows a protected root creator to kick another WhatsApp admin', async () => {
        isRootCreator.mockReturnValue(false);
        isConfiguredOwner.mockReturnValue(false);
        const sock = {
            user: { id: '234899999999:1@s.whatsapp.net' },
            groupMetadata: vi.fn(async () => ({ participants: [{ id: TARGET, admin: 'admin' }] })),
            groupParticipantsUpdate: vi.fn(async () => ({})),
            sendMessage: vi.fn(async () => ({}))
        };
        const message = makeMessage('.kick');
        message.key.fromMe = true;
        await kick.handler(sock, message, [], {
            chatId: GROUP, senderId: '2349034451454@s.whatsapp.net',
            isBotAdmin: true, senderIsRootCreator: true
        });
        expect(sock.groupParticipantsUpdate).toHaveBeenCalledWith(GROUP, [TARGET], 'remove');
    });
});
