import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/isOwner.js', () => ({
    isConfiguredOwner: vi.fn(() => false)
}));
vi.mock('../../lib/creatorRegistry.js', () => ({
    isRootCreator: vi.fn(() => false)
}));

import kick from '../../plugins/kick.js';

const GROUP = '120363000000000001@g.us';
const TARGET = '2348012345678@s.whatsapp.net';

describe('.kick phone-number targets', () => {
    beforeEach(() => vi.clearAllMocks());

    it('resolves a typed phone number to the verified participant JID before kicking', async () => {
        const sock = {
            user: { id: '2349034451454:1@s.whatsapp.net' },
            groupMetadata: vi.fn(async () => ({
                participants: [{ id: TARGET, phoneNumber: TARGET, admin: null }]
            })),
            groupParticipantsUpdate: vi.fn(async () => []),
            sendMessage: vi.fn(async () => {})
        };
        const message = {
            key: { remoteJid: GROUP, participant: '2349034451454@s.whatsapp.net' },
            message: { conversation: '.kick 08012345678' }
        };

        await kick.handler(sock, message, ['08012345678'], {
            chatId: GROUP,
            senderId: '2349034451454@s.whatsapp.net',
            isBotAdmin: true
        });

        expect(sock.groupParticipantsUpdate).toHaveBeenCalledWith(GROUP, [TARGET], 'remove');
        expect(sock.sendMessage).toHaveBeenCalledWith(GROUP, expect.objectContaining({
            mentions: [TARGET]
        }), { quoted: message });
    });

    it('includes a supplied reason in the kick confirmation', async () => {
        const sock = {
            user: { id: '2349034451454:1@s.whatsapp.net' },
            groupMetadata: vi.fn(async () => ({
                participants: [{ id: TARGET, phoneNumber: TARGET, admin: null }]
            })),
            groupParticipantsUpdate: vi.fn(async () => []),
            sendMessage: vi.fn(async () => {})
        };
        const message = { key: { remoteJid: GROUP }, message: { conversation: '.kick 08012345678 spamming links' } };
        await kick.handler(sock, message, ['08012345678', 'spamming', 'links'], {
            chatId: GROUP, senderId: '2349034451454@s.whatsapp.net', isBotAdmin: true
        });
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('Reason: spamming links');
    });

    it('does not remove anyone when the typed number is not a current group participant', async () => {
        const sock = {
            user: { id: '2349034451454:1@s.whatsapp.net' },
            groupMetadata: vi.fn(async () => ({ participants: [] })),
            groupParticipantsUpdate: vi.fn(async () => []),
            sendMessage: vi.fn(async () => {})
        };
        const message = { key: { remoteJid: GROUP }, message: {} };

        await kick.handler(sock, message, ['08012345678'], {
            chatId: GROUP,
            senderId: '2349034451454@s.whatsapp.net',
            isBotAdmin: true
        });

        expect(sock.groupParticipantsUpdate).not.toHaveBeenCalled();
        expect(sock.sendMessage).toHaveBeenCalledWith(GROUP, expect.objectContaining({
            text: expect.stringContaining('could not be confirmed')
        }), { quoted: message });
    });
});
