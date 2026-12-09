import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    canonicalWhatsAppUserId: vi.fn(async (_sock, jid) => jid),
    extractPhoneNumbers: vi.fn(args => args.map(value => String(value).replace(/\D/g, '')).filter(value => value.length >= 8 && value.length <= 15)),
    getPickYourSinMessageContext: vi.fn(() => ({ mentionedJid: [] })),
    isRootCreator: vi.fn(() => true),
    addCreatorAccount: vi.fn(async (_actor, target) => ({ added: true, number: String(target).split('@')[0] })),
    removeCreatorAccount: vi.fn(async (_actor, target) => ({ removed: true, number: String(target).split('@')[0] })),
    listCreatorAccounts: vi.fn(async () => ({ roots: ['2349034451454', '2348124542393'], added: [] }))
}));

vi.mock('../../lib/whatsappIdentity.js', () => ({ canonicalWhatsAppUserId: mocks.canonicalWhatsAppUserId }));
vi.mock('../../lib/groupTarget.js', () => ({ extractPhoneNumbers: mocks.extractPhoneNumbers }));
vi.mock('../../lib/pickYourSinResponse.js', () => ({ getPickYourSinMessageContext: mocks.getPickYourSinMessageContext }));
vi.mock('../../lib/creatorRegistry.js', () => ({
    isRootCreator: mocks.isRootCreator,
    addCreatorAccount: mocks.addCreatorAccount,
    removeCreatorAccount: mocks.removeCreatorAccount,
    listCreatorAccounts: mocks.listCreatorAccounts
}));

import creator from '../../plugins/creator.js';

describe('creator registry command target parsing', () => {
    beforeEach(() => vi.clearAllMocks());

    it('accepts a WhatsApp @mention without counting its @number text as a second target', async () => {
        const mentionedJid = '23343919054896@s.whatsapp.net';
        mocks.getPickYourSinMessageContext.mockReturnValue({ mentionedJid: [mentionedJid] });
        const sock = { sendMessage: vi.fn(async () => ({})) };
        const message = {
            key: { remoteJid: '120363000000000001@g.us' },
            message: { extendedTextMessage: { text: '.creator add @23343919054896', contextInfo: { mentionedJid: [mentionedJid] } } }
        };

        await creator.handler(sock, message, ['add', '@23343919054896'], {
            chatId: message.key.remoteJid,
            senderId: '2349034451454@s.whatsapp.net'
        });

        expect(mocks.extractPhoneNumbers).toHaveBeenCalledWith([]);
        expect(mocks.addCreatorAccount).toHaveBeenCalledTimes(1);
        expect(mocks.addCreatorAccount).toHaveBeenCalledWith('2349034451454@s.whatsapp.net', mentionedJid);
        expect(sock.sendMessage).toHaveBeenCalledWith(
            message.key.remoteJid,
            expect.objectContaining({ text: expect.stringContaining('has been added as a creator') }),
            { quoted: message }
        );
    });

    it('accepts one explicit phone number from a root creator DM', async () => {
        mocks.getPickYourSinMessageContext.mockReturnValue({ mentionedJid: [] });
        const sock = { sendMessage: vi.fn(async () => ({})) };
        const message = {
            key: { remoteJid: '2349034451454@lid' },
            message: { conversation: '.creator add 2348012345678' }
        };

        await creator.handler(sock, message, ['add', '2348012345678'], {
            chatId: message.key.remoteJid,
            senderId: '2349034451454@s.whatsapp.net'
        });

        expect(mocks.extractPhoneNumbers).toHaveBeenCalledWith(['2348012345678']);
        expect(mocks.addCreatorAccount).toHaveBeenCalledTimes(1);
        expect(mocks.addCreatorAccount).toHaveBeenCalledWith('2349034451454@s.whatsapp.net', '2348012345678@s.whatsapp.net');
    });

    it('still rejects two distinct targets', async () => {
        mocks.getPickYourSinMessageContext.mockReturnValue({ mentionedJid: ['2348111111111@s.whatsapp.net'] });
        const sock = { sendMessage: vi.fn(async () => ({})) };
        const message = {
            key: { remoteJid: '120363000000000001@g.us' },
            message: { extendedTextMessage: { text: '.creator add @2348111111111 2348222222222', contextInfo: { mentionedJid: ['2348111111111@s.whatsapp.net'] } } }
        };

        await creator.handler(sock, message, ['add', '@2348111111111', '2348222222222'], {
            chatId: message.key.remoteJid,
            senderId: '2349034451454@s.whatsapp.net'
        });

        expect(mocks.addCreatorAccount).not.toHaveBeenCalled();
        expect(sock.sendMessage).toHaveBeenCalledWith(
            message.key.remoteJid,
            expect.objectContaining({ text: expect.stringContaining('Provide exactly one target') }),
            { quoted: message }
        );
    });
});
