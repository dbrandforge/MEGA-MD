import { describe, expect, it, vi } from 'vitest';
import leaveCommand from '../../plugins/gcleave.js';

describe('root-only two-step group departure', () => {
    it('refuses non-root requests without calling groupLeave', async () => {
        const sock = { sendMessage: vi.fn(async () => ({})), groupLeave: vi.fn() };
        const message = { key: { remoteJid: '120363000000000010@g.us' } };
        await leaveCommand.handler(sock, message, [], {
            chatId: message.key.remoteJid,
            senderIsRootCreator: false,
            channelInfo: {}
        });
        expect(sock.groupLeave).not.toHaveBeenCalled();
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('root-creator privilege');
    });

    it('requires a second root-creator confirmation before leaving', async () => {
        vi.useFakeTimers();
        try {
            const group = '120363000000000011@g.us';
            const sock = { sendMessage: vi.fn(async () => ({})), groupLeave: vi.fn(async () => ({})) };
            const firstMessage = { key: { remoteJid: group, participant: 'root-one@s.whatsapp.net' } };
            await leaveCommand.handler(sock, firstMessage, [], {
                chatId: group, senderId: 'root-one@s.whatsapp.net', senderIsRootCreator: true, channelInfo: {}
            });
            expect(sock.groupLeave).not.toHaveBeenCalled();
            expect(sock.sendMessage.mock.calls[0][1].text).toContain('Confirmation required');

            const confirmMessage = { key: { remoteJid: group, participant: 'root-two@s.whatsapp.net' } };
            const confirmation = leaveCommand.handler(sock, confirmMessage, ['confirm'], {
                chatId: group, senderId: 'root-two@s.whatsapp.net', senderIsRootCreator: true, channelInfo: {}
            });
            await vi.advanceTimersByTimeAsync(500);
            await confirmation;
            expect(sock.groupLeave).toHaveBeenCalledWith(group);
        } finally {
            vi.useRealTimers();
        }
    });
});
