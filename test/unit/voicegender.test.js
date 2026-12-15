import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getSetting, setVoiceGender, getGeminiVoiceName, setGeminiVoiceName, isRootCreator } = vi.hoisted(() => ({
    getSetting: vi.fn(async () => 'female'),
    setVoiceGender: vi.fn(async () => true),
    getGeminiVoiceName: vi.fn(async () => 'Kore'),
    setGeminiVoiceName: vi.fn(async () => true),
    isRootCreator: vi.fn(senderId => senderId === '2349034451454@s.whatsapp.net')
}));

vi.mock('../../lib/lightweight_store.js', () => ({
    default: { getSetting }
}));
vi.mock('../../lib/creatorRegistry.js', () => ({ isRootCreator }));
vi.mock('../../lib/voiceReplies.js', () => ({ setVoiceGender, getGeminiVoiceName, setGeminiVoiceName, GEMINI_VOICES: { female: ['Kore'], male: ['Puck'] } }));

import voiceGenderCommand from '../../plugins/voicegender.js';

const GROUP = '120363000000000001@g.us';

describe('.voicegender root-only control', () => {
    beforeEach(() => vi.clearAllMocks());

    it('allows anyone to view the current voice setting', async () => {
        const sock = { sendMessage: vi.fn(async () => ({})) };
        await voiceGenderCommand.handler(sock, { key: { remoteJid: GROUP } }, ['status'], {
            chatId: GROUP, senderId: '2348000000000@s.whatsapp.net'
        });
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('female');
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('Groq Orpheus backup is disabled');
        expect(setVoiceGender).not.toHaveBeenCalled();
    });

    it('rejects non-root creators attempting to change the voice', async () => {
        const sock = { sendMessage: vi.fn(async () => ({})) };
        await voiceGenderCommand.handler(sock, { key: { remoteJid: GROUP } }, ['male'], {
            chatId: GROUP, senderId: '2348000000000@s.whatsapp.net'
        });
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('Only a protected root creator');
        expect(setVoiceGender).not.toHaveBeenCalled();
    });

    it('allows a root creator to change the global voice gender', async () => {
        const sock = { sendMessage: vi.fn(async () => ({})) };
        await voiceGenderCommand.handler(sock, { key: { remoteJid: GROUP } }, ['male'], {
            chatId: GROUP, senderId: '2349034451454@s.whatsapp.net'
        });
        expect(setVoiceGender).toHaveBeenCalledWith('male');
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('changed to *male*');
    });
});
