import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { settings } = vi.hoisted(() => ({ settings: {} }));
vi.mock('../../lib/lightweight_store.js', () => ({
    default: {
        getSetting: vi.fn(async (_chatId, key) => settings[key] ?? null),
        saveSettingVerified: vi.fn(async (_chatId, key, value) => {
            settings[key] = structuredClone(value);
            return true;
        })
    }
}));

import { getChatbotMediaModes, reserveMediaSlot, releaseMediaSlot, setChatbotMediaMode } from '../../lib/chatbotMediaSettings.js';
import voiceModeCommand from '../../plugins/aivoicemode.js';

describe('per-chat AI voice reply mode', () => {
    beforeEach(() => {
        for (const key of Object.keys(settings)) delete settings[key];
    });

    afterEach(() => vi.useRealTimers());

    it('defaults on for explicit voice requests and persists an independent per-chat opt-out', async () => {
        expect(await getChatbotMediaModes('chat-a')).toMatchObject({ aiVoiceReplies: true });
        expect(await setChatbotMediaMode('chat-a', 'aiVoiceReplies', true)).toBe(true);
        expect(await getChatbotMediaModes('chat-a')).toMatchObject({ aiVoiceReplies: true });
        expect(await getChatbotMediaModes('chat-b')).toMatchObject({ aiVoiceReplies: true });
        expect(await setChatbotMediaMode('chat-a', 'aiVoiceReplies', false)).toBe(true);
        expect(await getChatbotMediaModes('chat-a')).toMatchObject({ aiVoiceReplies: false });
    });

    it('exposes an admin-only on/off/status command', () => {
        expect(voiceModeCommand).toMatchObject({
            command: 'aivoicemode',
            aliases: ['aivoice', 'voiceoutmode'],
            adminOnly: true,
            usage: '.aivoicemode on|off|status'
        });
    });

    it('shows status without changing the setting', async () => {
        const sock = { sendMessage: vi.fn(async () => ({})) };
        await voiceModeCommand.handler(sock, { key: { remoteJid: 'chat-a' } }, ['status'], { chatId: 'chat-a' });
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('Status: 🟢 ON');
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('20 per person');
    });
});

describe('AI voice replies share incoming voice-note daily quota', () => {
    it('counts outbound voice replies against the same sender/chat/global voice counters and cooldown', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-13T12:00:00.000Z'));
        const chat = 'quota-test-chat-shared-voice';
        const sender = 'quota-test-sender-shared-voice';
        expect(await reserveMediaSlot(chat, sender, 'voiceReply')).toBe(true);
        expect(await reserveMediaSlot(chat, sender, 'voice')).toBe(false);
        expect(settings.chatbotMediaUsage.senders[sender].voice).toBe(1);
        expect(settings.chatbotMediaUsage.chats[chat].voice).toBe(1);
        expect(settings.chatbotMediaUsage.global.voice).toBe(1);
        vi.advanceTimersByTime(13_000);
        expect(await reserveMediaSlot(chat, sender, 'voice')).toBe(true);
        expect(settings.chatbotMediaUsage.senders[sender].voice).toBe(2);
        expect(await releaseMediaSlot(chat, sender, 'voiceReply')).toBe(true);
        expect(settings.chatbotMediaUsage.senders[sender].voice).toBe(1);
    });
});


describe('music generation daily quota reservations', () => {
    beforeEach(() => {
        for (const key of Object.keys(settings)) delete settings[key];
    });

    afterEach(() => vi.useRealTimers());

    it('counts provider-submitted attempts against the sender allowance across different chats', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-13T12:00:00.000Z'));
        const sender = 'music-quota-member';
        expect(await reserveMediaSlot('music-chat-a', sender, 'music', { senderLimit: 1 })).toBe(true);
        expect(await reserveMediaSlot('music-chat-b', sender, 'music', { senderLimit: 1 })).toBe(false);
        // A provider-submitted failure still consumes the allowance because Free.ai may debit it.
        expect(await reserveMediaSlot('music-chat-b', sender, 'music', { senderLimit: 1 })).toBe(false);
    });

    it('allows two admin and three creator generations, while unlimited root reservations remain uncapped', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-13T12:00:00.000Z'));
        const admin = 'music-quota-admin';
        expect(await reserveMediaSlot('music-chat', admin, 'music', { senderLimit: 2 })).toBe(true);
        vi.advanceTimersByTime(13_000);
        expect(await reserveMediaSlot('music-chat', admin, 'music', { senderLimit: 2 })).toBe(true);
        vi.advanceTimersByTime(13_000);
        expect(await reserveMediaSlot('music-chat', admin, 'music', { senderLimit: 2 })).toBe(false);

        const creator = 'music-quota-creator';
        for (let i = 0; i < 3; i++) {
            vi.advanceTimersByTime(13_000);
            expect(await reserveMediaSlot('music-chat', creator, 'music', { senderLimit: 3 })).toBe(true);
        }
        vi.advanceTimersByTime(13_000);
        expect(await reserveMediaSlot('music-chat', creator, 'music', { senderLimit: 3 })).toBe(false);

        const root = 'music-quota-root';
        for (let i = 0; i < 4; i++) {
            vi.advanceTimersByTime(13_000);
            expect(await reserveMediaSlot('music-chat', root, 'music', { senderLimit: null })).toBe(true);
        }
    });
});
