import { describe, expect, it, vi } from 'vitest';
vi.mock('../../plugins/gender.js', () => ({
    getUserGender: vi.fn(async jid => jid.includes('lady') ? 'lady' : jid.includes('guy') ? 'guy' : null)
}));
import tagCommand from '../../plugins/tag.js';

const GROUP = '120363000000000001@g.us';

describe('native @all tagging through the general tag command', () => {
    it('uses WhatsApp native @all for .tag with no gender filter without loading the member roster', async () => {
        const sock = {
            groupMetadata: vi.fn(async () => ({ participants: [{ id: 'member@s.whatsapp.net' }] })),
            sendMessage: vi.fn(async () => ({ key: { id: 'native-all' } }))
        };
        const message = { key: { remoteJid: GROUP }, message: { conversation: '.tag' } };

        await tagCommand.handler(sock, message, [], { chatId: GROUP, channelInfo: {} });

        expect(sock.groupMetadata).not.toHaveBeenCalled();
        expect(sock.sendMessage).toHaveBeenCalledTimes(1);
        expect(sock.sendMessage.mock.calls[0][1]).toMatchObject({
            text: '@all 🔊 *Hello Everyone!*',
            mentionAll: true
        });
        expect(sock.sendMessage.mock.calls[0][1]).not.toHaveProperty('mentions');
    });

    it('routes explicit @all to the native mention mechanism while preserving the announcement text', async () => {
        const sock = {
            groupMetadata: vi.fn(),
            sendMessage: vi.fn(async () => ({ key: { id: 'native-all' } }))
        };
        const message = { key: { remoteJid: GROUP }, message: { conversation: '.tag @all' } };

        await tagCommand.handler(sock, message, ['@all', 'Meeting starts now'], { chatId: GROUP, channelInfo: {} });

        expect(sock.groupMetadata).not.toHaveBeenCalled();
        expect(sock.sendMessage.mock.calls[0][1]).toMatchObject({
            text: '@all Meeting starts now',
            mentionAll: true
        });
        expect(sock.sendMessage.mock.calls[0][1]).not.toHaveProperty('mentions');
    });
    it('preserves custom text before the command when tagging ladies', async () => {
        const sock = {
            groupMetadata: vi.fn(async () => ({ participants: [{ id: 'lady-1@s.whatsapp.net' }] })),
            sendMessage: vi.fn(async () => ({ key: { id: 'gender-tag' } }))
        };
        const message = { key: { remoteJid: GROUP }, message: { conversation: 'Meeting starts now .tag ladies' } };
        await tagCommand.handler(sock, message, ['ladies'], { chatId: GROUP, channelInfo: {} });
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('Meeting starts now');
        expect(sock.sendMessage.mock.calls[0][1].mentions).toEqual(['lady-1@s.whatsapp.net']);
    });

    it('prints and mentions every saved-gender match when tagging ladies', async () => {
        const sock = {
            groupMetadata: vi.fn(async () => ({ participants: [
                { id: 'lady-1@s.whatsapp.net' },
                { id: 'guy-1@s.whatsapp.net' },
                { id: 'lady-2@s.whatsapp.net' }
            ] })),
            sendMessage: vi.fn(async () => ({ key: { id: 'gender-tag' } }))
        };
        const message = { key: { remoteJid: GROUP }, message: { conversation: '.tag ladies' } };

        await tagCommand.handler(sock, message, ['ladies'], { chatId: GROUP, channelInfo: {} });

        const payload = sock.sendMessage.mock.calls[0][1];
        expect(payload.mentions).toEqual(['lady-1@s.whatsapp.net', 'lady-2@s.whatsapp.net']);
        expect(payload.text).toContain('@lady-1');
        expect(payload.text).toContain('@lady-2');
        expect(payload.text).not.toContain('@guy-1');
    });
});
