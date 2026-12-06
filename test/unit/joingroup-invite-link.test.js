import { describe, expect, it, vi } from 'vitest';
import joinCommand from '../../plugins/joingroup.js';

describe('WhatsApp group invite parsing', () => {
    it('accepts a full invite URL including query parameters', async () => {
        const sock = {
            groupAcceptInvite: vi.fn(async code => '120363000000000099@g.us'),
            sendMessage: vi.fn(async () => ({}))
        };
        const invite = 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv?mode=gi_t';
        await joinCommand.handler(sock, { key: { remoteJid: 'creator@s.whatsapp.net' } }, [invite], {
            chatId: 'creator@s.whatsapp.net', rawText: `.join ${invite}`, channelInfo: {}
        });
        expect(sock.groupAcceptInvite).toHaveBeenCalledWith('AbCdEfGhIjKlMnOpQrStUv');
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('Joined group successfully');
    });
});
