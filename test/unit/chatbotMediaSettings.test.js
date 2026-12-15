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

    it('defaults to off and persists an independent per-chat switch', async () => {
        expect(await getChatbotMediaModes('chat-a')).toMatchObject({ aiVoiceReplies: false });
        expect(await setChatbotMediaMode('chat-a', 'aiVoiceReplies', true)).toBe(true);
        expect(await getChatbotMediaModes('chat-a')).toMatchObject({ aiVoiceReplies: true });
        expect(await getChatbotMediaModes('chat-b')).toMatchObject({ aiVoiceReplies: false });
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
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('Status: 🔴 OFF');
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('20 per person');
    });
});

describe('full-song quota is separate from voice-note quota', () => {
    beforeEach(() => {
        for (const key of Object.keys(settings)) delete settings[key];
    });

    it('enforces a sender-wide daily music allowance across chats and supports release', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-13T12:00:00.000Z'));
        expect(await reserveMediaSlot('music-chat-a', 'music-sender-a', 'music', { senderLimit: 1 })).toBe(true);
        vi.advanceTimersByTime(13_000);
        expect(await reserveMediaSlot('music-chat-b', 'music-sender-a', 'music', { senderLimit: 1 })).toBe(false);
        expect(settings.chatbotMediaUsage.senders['music-sender-a'].music).toBe(1);
        expect(await releaseMediaSlot('music-chat-a', 'music-sender-a', 'music')).toBe(true);
        expect(await reserveMediaSlot('music-chat-b', 'music-sender-a', 'music', { senderLimit: 1 })).toBe(true);
    });

    it('allows unlimited root-creator reservations without imposing chat or global caps', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-13T12:00:00.000Z'));
        expect(await reserveMediaSlot('music-chat-root', 'music-root', 'music', { senderLimit: null })).toBe(true);
        vi.advanceTimersByTime(13_000);
        expect(await reserveMediaSlot('music-chat-root', 'music-root', 'music', { senderLimit: null })).toBe(true);
        expect(settings.chatbotMediaUsage.senders['music-root'].music).toBe(2);
    });
});

describe('music singing fallback has an independent allowance', () => {
    it('remains available after the normal voice-note allowance is exhausted', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-13T12:00:00.000Z'));
        const chat = 'quota-test-chat-independent-singing';
        const sender = 'quota-test-sender-independent-singing';
        for (let i = 0; i < 20; i++) {
            expect(await reserveMediaSlot(chat, sender, 'voice')).toBe(true);
            vi.advanceTimersByTime(13_000);
        }
        expect(settings.chatbotMediaUsage.senders[sender].voice).toBe(20);
        expect(await reserveMediaSlot(chat, sender, 'singingFallback')).toBe(true);
        expect(settings.chatbotMediaUsage.senders[sender].singingFallback).toBe(1);
        expect(settings.chatbotMediaUsage.global.singingFallback).toBe(1);
        expect(await releaseMediaSlot(chat, sender, 'singingFallback')).toBe(true);
        expect(settings.chatbotMediaUsage.senders[sender].singingFallback).toBe(0);
        expect(settings.chatbotMediaUsage.senders[sender].voice).toBe(20);
    });

    it('applies a separate five-per-sender daily cap to singing fallback', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-13T12:00:00.000Z'));
        const chat = 'quota-test-chat-singing-cap';
        const sender = 'quota-test-sender-singing-cap';
        for (let i = 0; i < 20; i++) {
            expect(await reserveMediaSlot(chat, sender, 'singingFallback')).toBe(true);
            vi.advanceTimersByTime(13_000);
        }
        expect(await reserveMediaSlot(chat, sender, 'singingFallback')).toBe(false);
        expect(settings.chatbotMediaUsage.senders[sender].singingFallback).toBe(20);
    });
});

describe('AI voice replies share incoming voice-note daily quota', () => {
    beforeEach(() => {
        for (const key of Object.keys(settings)) delete settings[key];
    });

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


describe('protected root creator voice quota bypass', () => {
    beforeEach(() => {
        for (const key of Object.keys(settings)) delete settings[key];
    });

    it('allows root creator voice replies even after member caps are full without changing shared counts', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-13T12:00:00.000Z'));
        settings.chatbotMediaUsage = {
            day: '2026-12-13',
            global: { voice: 45 },
            chats: { 'root-chat': { voice: 30 } },
            senders: { 'root-sender': { voice: 20 } }
        };

        expect(await reserveMediaSlot('root-chat', 'root-sender', 'voiceReply', { rootCreator: true })).toBe(true);
        expect(settings.chatbotMediaUsage.global.voice).toBe(45);
        expect(settings.chatbotMediaUsage.chats['root-chat'].voice).toBe(30);
        expect(settings.chatbotMediaUsage.senders['root-sender'].voice).toBe(20);
    });
});


describe('root creator sing-song fallback quota bypass', () => {
    beforeEach(() => {
        for (const key of Object.keys(settings)) delete settings[key];
    });

    it('allows root creator sing-song fallback without consuming member counters', async () => {
        settings.chatbotMediaUsage = {
            day: '2026-12-13',
            global: { singingFallback: 45 },
            chats: { 'root-chat': { singingFallback: 30 } },
            senders: { 'root-sender': { singingFallback: 20 } }
        };

        expect(await reserveMediaSlot('root-chat', 'root-sender', 'singingFallback', { rootCreator: true })).toBe(true);
        expect(settings.chatbotMediaUsage.global.singingFallback).toBe(45);
        expect(settings.chatbotMediaUsage.chats['root-chat'].singingFallback).toBe(30);
        expect(settings.chatbotMediaUsage.senders['root-sender'].singingFallback).toBe(20);
    });
});
