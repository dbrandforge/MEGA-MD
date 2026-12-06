import { describe, expect, it, vi } from 'vitest';

vi.mock('@whiskeysockets/baileys', () => ({
    downloadContentFromMessage: vi.fn(async () => ({
        async *[Symbol.asyncIterator]() { yield Buffer.from('view-once-media'); }
    }))
}));
import viewOnceCommand from '../../plugins/viewonce.js';

describe('view-once media wrapper compatibility', () => {
    it('extracts a V2 wrapped image and resends it', async () => {
        const sock = { sendMessage: vi.fn(async () => ({})) };
        const message = {
            key: { remoteJid: '120363000000000001@g.us' },
            message: { extendedTextMessage: { contextInfo: {
                quotedMessage: { viewOnceMessageV2: { message: { imageMessage: { viewOnce: true, caption: 'photo' } } } }
            } } }
        };
        await viewOnceCommand.handler(sock, message, [], { chatId: message.key.remoteJid });
        expect(sock.sendMessage.mock.calls[0][1].image).toBeInstanceOf(Buffer);
        expect(sock.sendMessage.mock.calls[0][1].caption).toBe('photo');
    });

    it('extracts a view-once video nested inside an ephemeral wrapper', async () => {
        const sock = { sendMessage: vi.fn(async () => ({})) };
        const message = {
            key: { remoteJid: '120363000000000002@g.us' },
            message: { extendedTextMessage: { contextInfo: {
                quotedMessage: { ephemeralMessage: { message: {
                    viewOnceMessage: { message: { videoMessage: { viewOnce: true, caption: 'clip' } } }
                } } }
            } } }
        };
        await viewOnceCommand.handler(sock, message, [], { chatId: message.key.remoteJid });
        expect(sock.sendMessage.mock.calls[0][1].video).toBeInstanceOf(Buffer);
        expect(sock.sendMessage.mock.calls[0][1].caption).toBe('clip');
    });
});
