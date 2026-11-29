import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    addSudo: vi.fn(async () => true),
    removeSudo: vi.fn(async () => true),
    getSudoList: vi.fn(async () => [])
}));
vi.mock('../../lib/index.js', () => ({
    addSudo: mocks.addSudo,
    removeSudo: mocks.removeSudo,
    getSudoList: mocks.getSudoList
}));
vi.mock('../../lib/isOwner.js', () => ({
    cleanJid: value => String(value || '').split('@')[0].replace(/\D/g, '')
}));

import sudo from '../../plugins/sudo.js';

describe('.sudo direct handler authority', () => {
    beforeEach(() => vi.clearAllMocks());

    it('denies list access to a non-owner before reading the sudo registry', async () => {
        const sock = { sendMessage: vi.fn(async () => ({})) };
        await sudo.handler(sock, { key: { remoteJid: 'chat@s.whatsapp.net' } }, ['list'], {
            chatId: 'chat@s.whatsapp.net', senderIsOwnerOrSudo: false
        });
        expect(mocks.getSudoList).not.toHaveBeenCalled();
        expect(sock.sendMessage).toHaveBeenCalledWith('chat@s.whatsapp.net',
            expect.objectContaining({ text: expect.stringContaining('Access Denied') }),
            { quoted: expect.anything() }
        );
    });

    it('denies direct sudo grants to a non-owner', async () => {
        const sock = { sendMessage: vi.fn(async () => ({})) };
        const message = {
            key: { remoteJid: 'chat@s.whatsapp.net' },
            message: { conversation: '.sudo add 2348000000000' }
        };
        await sudo.handler(sock, message, ['add', '2348000000000'], {
            chatId: 'chat@s.whatsapp.net', senderIsOwnerOrSudo: false
        });
        expect(mocks.addSudo).not.toHaveBeenCalled();
    });

    it('allows the verified owner/sudo context to manage the registry', async () => {
        const sock = { sendMessage: vi.fn(async () => ({})) };
        const message = {
            key: { remoteJid: 'chat@s.whatsapp.net' },
            message: { conversation: '.sudo add 2348000000000' }
        };
        await sudo.handler(sock, message, ['add', '2348000000000'], {
            chatId: 'chat@s.whatsapp.net', senderIsOwnerOrSudo: true
        });
        expect(mocks.addSudo).toHaveBeenCalledWith('2348000000000@s.whatsapp.net');
    });
});
