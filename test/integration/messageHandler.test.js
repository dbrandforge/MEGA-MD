import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { createMockSock, createMockMessage } from '../mocks/baileys.js';

process.env.CHATBOT_ENABLED = 'true';

vi.mock('../../lib/print.js', () => ({ printMessage: vi.fn(async () => {}), printLog: vi.fn(() => {}) }));
vi.mock('../../lib/lightweight_store.js', () => ({ default: { getSetting: vi.fn(async () => null), getSettingResult: vi.fn(async () => ({ ok: true, found: false, value: null })), saveSetting: vi.fn(async () => {}), saveSettingVerified: vi.fn(async () => true), getBotMode: vi.fn(async () => 'public'), incrementMessageCount: vi.fn(async () => {}), incrementWeeklyMessageCount: vi.fn(async () => {}), messages: {} } }));
vi.mock('../../lib/logger.js', () => ({ writeErrorLog: vi.fn(() => {}) }));
vi.mock('../../lib/reactions.js', () => ({ addCommandReaction: vi.fn(async () => {}) }));
vi.mock('../../plugins/autoread.js', () => ({ handleAutoread: vi.fn(async () => {}) }));
vi.mock('../../plugins/autotyping.js', () => ({ handleAutotypingForMessage: vi.fn(async () => {}), showTypingAfterCommand: vi.fn(async () => {}) }));
vi.mock('../../plugins/antidelete.js', () => ({ storeMessage: vi.fn(async () => {}), handleMessageRevocation: vi.fn(async () => {}) }));
vi.mock('../../lib/antibadword.js', () => ({ handleBadwordDetection: vi.fn(async () => {}) }));
vi.mock('../../plugins/antilink.js', () => ({ handleLinkDetection: vi.fn(async () => {}) }));
vi.mock('../../plugins/antitag.js', () => ({ handleTagDetection: vi.fn(async () => {}) }));
vi.mock('../../plugins/mention.js', () => ({ handleMentionDetection: vi.fn(async () => {}) }));
vi.mock('../../plugins/chatbot.js', () => ({ handleChatbotResponse: vi.fn(async () => {}) }));
vi.mock('../../plugins/tictactoe.js', () => ({ handleTicTacToeMove: vi.fn(async () => {}), default: { command: 'tictactoe', handler: vi.fn(), aliases: ['ttt'], category: 'games', description: 'test' } }));
vi.mock('../../plugins/pick-your-sin.js', () => ({ handlePickYourSinMessage: vi.fn(async () => false) }));
vi.mock('../../plugins/autoreply.js', () => ({ handleAutoReply: vi.fn(async () => false) }));
vi.mock('../../plugins/antispam.js', () => ({ handleAntiSpam: vi.fn(async () => false), invalidateGroupCache: vi.fn(() => {}) }));
vi.mock('../../plugins/softmute.js', () => ({ handleSoftMuteMessage: vi.fn(async () => false) }));
vi.mock('../../plugins/hotseat.js', () => ({
    handleHotSeatAnswer: vi.fn(async () => false),
    trackHotSeatReader: vi.fn(async () => false)
}));
vi.mock('../../plugins/alive.js', () => ({
    sendGenderAwareBotResponse: vi.fn(async () => {})
}));
vi.mock('../../plugins/schedule.js', () => ({ startSchedulerEngine: vi.fn(() => {}) }));
vi.mock('../../lib/isBanned.js', () => ({ isBanned: vi.fn(async () => false) }));
vi.mock('../../lib/index.js', () => ({ isSudo: vi.fn(async () => false) }));
vi.mock('../../config.js', () => ({ default: { ownerNumber: '2349034451454@s.whatsapp.net', prefixes: ['.'], botName: 'MEGA Bot', botMode: 'public' } }));
vi.mock('../../plugins/welcome.js', () => ({ handleJoinEvent: vi.fn(async () => {}), handleWelcome: vi.fn(async () => {}) }));
vi.mock('../../plugins/goodbye.js', () => ({ default: { handleLeaveEvent: vi.fn(async () => {}) } }));
vi.mock('../../plugins/promote.js', () => ({ default: { handlePromotionEvent: vi.fn(async () => {}) } }));
vi.mock('../../plugins/demote.js', () => ({ default: { handleDemotionEvent: vi.fn(async () => {}) } }));
vi.mock('../../plugins/autostatus.js', () => ({ default: { handleStatusUpdate: vi.fn(async () => {}) } }));
vi.mock('../../plugins/anticall.js', () => ({ default: { readState: vi.fn(async () => ({ enabled: true })) } }));

import { setMessageProcessingCutoff } from '../../lib/messageEventPolicy.js';
import { invalidateRestrictedAdminCache } from '../../lib/restrictedAdmins.js';

describe('handleMessages', () => {
    let handleMessages;
    let sock;

    beforeAll(async () => {
        const mod = await import('../../lib/messageHandler.js');
        handleMessages = mod.handleMessages;
    });

    beforeEach(() => { sock = createMockSock(); vi.clearAllMocks(); vi.stubEnv('CHATBOT_ENABLED', 'true'); setMessageProcessingCutoff(Date.now() - 30_000); });

    it('ignores non-notify events', async () => {
        await handleMessages(sock, { messages: [], type: 'append' });
        expect(sock.sendMessage).not.toHaveBeenCalled();
    });

    it('ignores null messages', async () => {
        await handleMessages(sock, { messages: [null], type: 'notify' });
        expect(sock.sendMessage).not.toHaveBeenCalled();
    });

    it('ignores messages without message field', async () => {
        const msg = createMockMessage({ text: 'hello' });
        delete (msg).message;
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        expect(sock.sendMessage).not.toHaveBeenCalled();
    });

    it('rejects delayed messages older than the live processing window', async () => {
        const msg = createMockMessage({ text: '.ping', isGroup: false });
        msg.messageTimestamp = Math.floor((Date.now() - 31_000) / 1000);
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        expect(sock.sendMessage).not.toHaveBeenCalled();
    });

    it('processes a valid message without crashing', async () => {
        const msg = createMockMessage({ text: 'hello', isGroup: false });
        await expect(handleMessages(sock, { messages: [msg], type: 'notify' })).resolves.not.toThrow();
    });

    it('routes personal DM messages to Forge Bot when inbox mode is allowed', async () => {
        const { handleChatbotResponse } = await import('../../plugins/chatbot.js');
        const msg = createMockMessage({ text: 'Hello Forge Bot', isGroup: false });
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        expect(handleChatbotResponse).toHaveBeenCalledWith(
            sock, msg.key.remoteJid, msg, 'hello forge bot', msg.key.remoteJid
        );
    });

    it('processes a repeated WhatsApp notify event only once', async () => {
        const { handleChatbotResponse } = await import('../../plugins/chatbot.js');
        const msg = createMockMessage({ text: 'Hello Forge Bot', isGroup: false });
        const update = { messages: [msg], type: 'notify' };
        await handleMessages(sock, update);
        await handleMessages(sock, update);
        expect(handleChatbotResponse).toHaveBeenCalledTimes(1);
    });

    it('keeps the original LID as the DM reply destination while resolving PN identity', async () => {
        const { handleChatbotResponse } = await import('../../plugins/chatbot.js');
        const msg = createMockMessage({
            text: 'Hello Forge Bot',
            isGroup: false,
            chatId: '4845360701466@lid'
        });
        msg.key.remoteJidAlt = '2349034451454@s.whatsapp.net';

        await handleMessages(sock, { messages: [msg], type: 'notify' });

        expect(handleChatbotResponse).toHaveBeenCalledWith(
            sock,
            '4845360701466@lid',
            msg,
            'hello forge bot',
            '2349034451454@s.whatsapp.net'
        );
        expect(msg.key.remoteJid).toBe('4845360701466@lid');
    });

    it('calls storeMessage for every valid message', async () => {
        const { storeMessage } = await import('../../plugins/antidelete.js');
        const msg = createMockMessage({ text: 'hello' });
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        expect(storeMessage).toHaveBeenCalled();
    });

    it('calls handleAutoread for every valid message', async () => {
        const { handleAutoread } = await import('../../plugins/autoread.js');
        const msg = createMockMessage({ text: 'hello' });
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        expect(handleAutoread).toHaveBeenCalled();
    });

    it('does not perform group-wide Hot Seat reader tracking for ordinary messages', async () => {
        const { trackHotSeatReader } = await import('../../plugins/hotseat.js');
        const msg = createMockMessage({ text: 'hello', isGroup: true });
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        expect(trackHotSeatReader).not.toHaveBeenCalled();
    });

    it('does not run game continuations for ordinary unaddressed group messages', async () => {
        const { handlePickYourSinMessage } = await import('../../plugins/pick-your-sin.js');
        const { handleHotSeatAnswer } = await import('../../plugins/hotseat.js');
        const { handleTicTacToeMove } = await import('../../plugins/tictactoe.js');
        const msg = createMockMessage({ text: 'red', isGroup: true });
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        const number = createMockMessage({ text: '1', isGroup: true });
        await handleMessages(sock, { messages: [number], type: 'notify' });
        expect(handlePickYourSinMessage).not.toHaveBeenCalled();
        expect(handleHotSeatAnswer).not.toHaveBeenCalled();
        expect(handleTicTacToeMove).not.toHaveBeenCalled();
    });

    it('does not apply the game voice-note rejection to an unaddressed group voice note', async () => {
        const msg = createMockMessage({ text: '', isGroup: true });
        msg.message = { audioMessage: { ptt: true, contextInfo: {} } };
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        const gameVoiceReplies = sock._sent.filter(item =>
            item.content?.text?.includes('Voice notes are not accepted for this active game')
        );
        expect(gameVoiceReplies).toHaveLength(0);
    });

    it('prioritizes an active Hot Seat answer over the generic bot keyword trigger', async () => {
        const { handleHotSeatAnswer } = await import('../../plugins/hotseat.js');
        const { sendGenderAwareBotResponse } = await import('../../plugins/alive.js');
        vi.mocked(handleHotSeatAnswer).mockResolvedValueOnce(true);
        const msg = createMockMessage({ text: 'bot', isGroup: true });
        msg.message = {
            extendedTextMessage: {
                text: 'bot',
                contextInfo: { participant: sock.user.id }
            }
        };
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        expect(handleHotSeatAnswer).toHaveBeenCalled();
        expect(sendGenderAwareBotResponse).not.toHaveBeenCalled();
    });

    it('stops processing a soft-muted group member before message counters and command triggers', async () => {
        const store = (await import('../../lib/lightweight_store.js')).default;
        const { handleSoftMuteMessage } = await import('../../plugins/softmute.js');
        vi.mocked(handleSoftMuteMessage).mockResolvedValueOnce(true);
        const msg = createMockMessage({
            text: '.ping',
            isGroup: true,
            senderId: '923001111111@s.whatsapp.net'
        });
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        expect(handleSoftMuteMessage).toHaveBeenCalled();
        expect(store.incrementWeeklyMessageCount).not.toHaveBeenCalled();
        expect(store.incrementMessageCount).not.toHaveBeenCalled();
        const { storeMessage } = await import('../../plugins/antidelete.js');
        expect(storeMessage).not.toHaveBeenCalled();
        const { trackHotSeatReader } = await import('../../plugins/hotseat.js');
        expect(trackHotSeatReader).not.toHaveBeenCalled();
        expect(sock.sendMessage).not.toHaveBeenCalled();
    });

    it('denies message processing when soft-mute state cannot be verified', async () => {
        const store = (await import('../../lib/lightweight_store.js')).default;
        const { handleSoftMuteMessage } = await import('../../plugins/softmute.js');
        vi.mocked(handleSoftMuteMessage).mockRejectedValueOnce(new Error('temporary storage failure'));
        const msg = createMockMessage({
            text: '.ping',
            isGroup: true,
            senderId: '923001111112@s.whatsapp.net'
        });
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        expect(handleSoftMuteMessage).toHaveBeenCalled();
        expect(store.incrementMessageCount).not.toHaveBeenCalled();
        expect(store.incrementWeeklyMessageCount).not.toHaveBeenCalled();
        const { storeMessage } = await import('../../plugins/antidelete.js');
        expect(storeMessage).not.toHaveBeenCalled();
    });

    it('sends error response when command handler throws', async () => {
        const commandHandler = await import('../../lib/commandHandler.js');
        commandHandler.default.registerCommand({
            command: 'crashtest',
            aliases: [],
            category: 'test',
            description: 'test',
            async handler() { throw new Error('Intentional crash'); }
        });
        const msg = createMockMessage({ text: '.crashtest', isGroup: true, senderId: '2349034451454@s.whatsapp.net' });
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        const last = sock._lastMessage();
        expect(last?.content?.text).toBeTruthy();
    });

    it('does not respond to banned users with commands', async () => {
        const { isBanned } = await import('../../lib/isBanned.js');
        vi.mocked(isBanned).mockResolvedValueOnce(true);
        const msg = createMockMessage({ text: '.ping', isGroup: false });
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        const cmdReplies = sock._sent.filter((s) => s.content?.text?.toLowerCase().includes('pong'));
        expect(cmdReplies).toHaveLength(0);
    });

    it('blocks non-owner users from strictOwnerOnly commands', async () => {
        const commandHandler = (await import('../../lib/commandHandler.js')).default;
        const handler = vi.fn(async () => {});
        commandHandler.registerCommand({
            command: 'strictprobe', aliases: [], category: 'owner',
            strictOwnerOnly: true, handler
        });
        const msg = createMockMessage({
            text: '.strictprobe', isGroup: false,
            senderId: '923009999999@s.whatsapp.net'
        });
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        expect(handler).not.toHaveBeenCalled();
        expect(sock._lastMessage()?.content?.text).toContain('restricted to the bot owner');
    });

    it('blocks adminOnly commands in private chats for ordinary users', async () => {
        const commandHandler = (await import('../../lib/commandHandler.js')).default;
        const handler = vi.fn(async () => {});
        commandHandler.registerCommand({
            command: 'admindmprobe', aliases: [], category: 'admin',
            adminOnly: true, handler
        });
        const msg = createMockMessage({
            text: '.admindmprobe', isGroup: false,
            senderId: '923009999999@s.whatsapp.net'
        });
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        expect(handler).not.toHaveBeenCalled();
        expect(sock._lastMessage()?.content?.text).toContain('requires an authorized group admin');
    });

    it('allows the configured owner to use adminOnly commands in private chats', async () => {
        const commandHandler = (await import('../../lib/commandHandler.js')).default;
        const handler = vi.fn(async () => {});
        commandHandler.registerCommand({
            command: 'admindmownerprobe', aliases: [], category: 'admin',
            adminOnly: true, handler
        });
        const msg = createMockMessage({
            text: '.admindmownerprobe', isGroup: false,
            chatId: '2349034451454@s.whatsapp.net',
            senderId: '2349034451454@s.whatsapp.net'
        });
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        expect(handler).toHaveBeenCalledTimes(1);
    });

    it('blocks non-owner users from ownerOnly commands', async () => {
        const commandHandler = (await import('../../lib/commandHandler.js')).default;
        const handler = vi.fn(async () => {});
        commandHandler.registerCommand({
            command: 'ownerprobe', aliases: [], category: 'owner',
            ownerOnly: true, handler
        });
        const msg = createMockMessage({
            text: '.ownerprobe', isGroup: false,
            senderId: '923009999999@s.whatsapp.net'
        });
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        expect(handler).not.toHaveBeenCalled();
        expect(sock._lastMessage()?.content?.text).toContain('restricted to the bot owner');
    });

    it('allows the configured owner to use strictOwnerOnly commands', async () => {
        const commandHandler = (await import('../../lib/commandHandler.js')).default;
        const handler = vi.fn(async () => {});
        commandHandler.registerCommand({
            command: 'ownerprobeok', aliases: [], category: 'owner',
            strictOwnerOnly: true, handler
        });
        const msg = createMockMessage({
            text: '.ownerprobeok', isGroup: false,
            chatId: '2349034451454@s.whatsapp.net',
            senderId: '2349034451454@s.whatsapp.net'
        });
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        expect(handler).toHaveBeenCalledTimes(1);
    });

    it('does not crash on malformed message structure', async () => {
        await expect(handleMessages(sock, { messages: [{ key: {} }], type: 'notify' })).resolves.not.toThrow();
    });

    it('routes restricted WhatsApp admins to chatbot responses before normal creator/admin routing', async () => {
        const store = (await import('../../lib/lightweight_store.js')).default;
        const { handleChatbotResponse } = await import('../../plugins/chatbot.js');
        const chatId = '120363000000000001@g.us';
        vi.mocked(store.getSettingResult).mockImplementation(async (_id, key) =>
            key === 'forgeRestrictedAdmins'
                ? { ok: true, found: true, value: ['923001111111'] }
                : { ok: true, found: false, value: null }
        );
        invalidateRestrictedAdminCache(chatId);
        const msg = createMockMessage({ text: 'Hello bot', isGroup: true, chatId, senderId: '923001111111@s.whatsapp.net' });
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        expect(handleChatbotResponse).toHaveBeenCalled();
    });

    it('blocks echo and mute handlers for restricted WhatsApp admins', async () => {
        const store = (await import('../../lib/lightweight_store.js')).default;
        const commandHandler = await import('../../lib/commandHandler.js');
        const echoHandler = vi.fn(async () => {});
        const muteHandler = vi.fn(async () => {});
        commandHandler.default.registerCommand({
            command: 'echo', aliases: [], category: 'general', description: 'test echo',
            async handler(...args) { return echoHandler(...args); }
        });
        commandHandler.default.registerCommand({
            command: 'mute', aliases: [], category: 'admin', description: 'test mute',
            async handler(...args) { return muteHandler(...args); }
        });
        const chatId = '120363000000000001@g.us';
        vi.mocked(store.getSettingResult).mockImplementation(async (_id, key) =>
            key === 'forgeRestrictedAdmins'
                ? { ok: true, found: true, value: ['923001111111'] }
                : { ok: true, found: false, value: null }
        );
        invalidateRestrictedAdminCache(chatId);

        const echo = createMockMessage({ text: '.echo hello 2', isGroup: true, chatId, senderId: '923001111111@s.whatsapp.net' });
        await handleMessages(sock, { messages: [echo], type: 'notify' });
        const mute = createMockMessage({ text: '.mute @923009999999', isGroup: true, chatId, senderId: '923001111111@s.whatsapp.net' });
        await handleMessages(sock, { messages: [mute], type: 'notify' });

        expect(echoHandler).not.toHaveBeenCalled();
        expect(muteHandler).not.toHaveBeenCalled();
    });

    it('blocks non-game commands for restricted WhatsApp admins before plugin execution', async () => {
        const store = (await import('../../lib/lightweight_store.js')).default;
        const handler = vi.fn(async () => {});
        const commandHandler = await import('../../lib/commandHandler.js');
        commandHandler.default.registerCommand({
            command: 'restrictedadminprobe',
            aliases: [],
            category: 'general',
            description: 'test',
            async handler(...args) { return handler(...args); }
        });
        const chatId = '120363000000000001@g.us';
        vi.mocked(store.getSettingResult).mockImplementation(async (_id, key) =>
            key === 'forgeRestrictedAdmins'
                ? { ok: true, found: true, value: ['923001111111'] }
                : { ok: true, found: false, value: null }
        );
        invalidateRestrictedAdminCache(chatId);
        const msg = createMockMessage({ text: '.restrictedadminprobe', isGroup: true, chatId, senderId: '923001111111@s.whatsapp.net' });
        await handleMessages(sock, { messages: [msg], type: 'notify' });
        expect(handler).not.toHaveBeenCalled();
        expect(sock._lastMessage()?.content?.text).toContain('restricted');
    });

});

describe('handleGroupParticipantUpdate', () => {
    let handleGroupParticipantUpdate;
    let sock;

    beforeAll(async () => {
        const mod = await import('../../lib/messageHandler.js');
        handleGroupParticipantUpdate = mod.handleGroupParticipantUpdate;
    });

    beforeEach(() => { sock = createMockSock(); vi.clearAllMocks(); });

    it('handles add without crashing', async () => {
        await expect(handleGroupParticipantUpdate(sock, {
            id: '120363000000000001@g.us', participants: ['923001111111@s.whatsapp.net'],
            action: 'add', author: '923009999999@s.whatsapp.net',
        })).resolves.not.toThrow();
    });

    it('handles remove without crashing', async () => {
        await expect(handleGroupParticipantUpdate(sock, {
            id: '120363000000000001@g.us', participants: ['923001111111@s.whatsapp.net'],
            action: 'remove', author: '923009999999@s.whatsapp.net',
        })).resolves.not.toThrow();
    });

    it('handles promote without crashing', async () => {
        await expect(handleGroupParticipantUpdate(sock, {
            id: '120363000000000001@g.us', participants: ['923001111111@s.whatsapp.net'],
            action: 'promote', author: '923009999999@s.whatsapp.net',
        })).resolves.not.toThrow();
    });

    it('handles demote without crashing', async () => {
        await expect(handleGroupParticipantUpdate(sock, {
            id: '120363000000000001@g.us', participants: ['923001111111@s.whatsapp.net'],
            action: 'demote', author: '923009999999@s.whatsapp.net',
        })).resolves.not.toThrow();
    });

    it('invalidates group cache on any update', async () => {
        const { invalidateGroupCache } = await import('../../plugins/antispam.js');
        await handleGroupParticipantUpdate(sock, {
            id: '120363000000000001@g.us', participants: [], action: 'add', author: '',
        });
        expect(invalidateGroupCache).toHaveBeenCalledWith('120363000000000001@g.us');
    });
});

describe('handleCall', () => {
    let handleCall;
    let sock;

    beforeAll(async () => {
        const mod = await import('../../lib/messageHandler.js');
        handleCall = mod.handleCall;
    });

    beforeEach(() => { sock = createMockSock(); vi.clearAllMocks(); });

    it('warns caller when anticall enabled', async () => {
        await handleCall(sock, [{ id: 'call-1', from: '923001111111@s.whatsapp.net' }]);
        expect(sock.sendMessage).toHaveBeenCalledWith(
            '923001111111@s.whatsapp.net',
            expect.objectContaining({ text: expect.stringContaining('Anticall') })
        );
    });

    it('rejects call via rejectCall', async () => {
        await handleCall(sock, [{ id: 'call-1', from: '923001111111@s.whatsapp.net' }]);
        expect(sock.rejectCall).toHaveBeenCalledWith('call-1', '923001111111@s.whatsapp.net');
    });

    it('does not crash on empty calls array', async () => {
        await expect(handleCall(sock, [])).resolves.not.toThrow();
    });

    it('handles call without id gracefully', async () => {
        await expect(handleCall(sock, [{ from: '923001111111@s.whatsapp.net' }])).resolves.not.toThrow();
    });


});

describe('handleGroupParticipantUpdate', () => {
    let handleGroupParticipantUpdate;
    let sock;

    beforeAll(async () => {
        const mod = await import('../../lib/messageHandler.js');
        handleGroupParticipantUpdate = mod.handleGroupParticipantUpdate;
    });

    beforeEach(() => { sock = createMockSock(); vi.clearAllMocks(); });

    it('handles add without crashing', async () => {
        await expect(handleGroupParticipantUpdate(sock, {
            id: '120363000000000001@g.us', participants: ['923001111111@s.whatsapp.net'],
            action: 'add', author: '923009999999@s.whatsapp.net',
        })).resolves.not.toThrow();
    });

    it('handles remove without crashing', async () => {
        await expect(handleGroupParticipantUpdate(sock, {
            id: '120363000000000001@g.us', participants: ['923001111111@s.whatsapp.net'],
            action: 'remove', author: '923009999999@s.whatsapp.net',
        })).resolves.not.toThrow();
    });

    it('handles promote without crashing', async () => {
        await expect(handleGroupParticipantUpdate(sock, {
            id: '120363000000000001@g.us', participants: ['923001111111@s.whatsapp.net'],
            action: 'promote', author: '923009999999@s.whatsapp.net',
        })).resolves.not.toThrow();
    });

    it('handles demote without crashing', async () => {
        await expect(handleGroupParticipantUpdate(sock, {
            id: '120363000000000001@g.us', participants: ['923001111111@s.whatsapp.net'],
            action: 'demote', author: '923009999999@s.whatsapp.net',
        })).resolves.not.toThrow();
    });

    it('invalidates group cache on any update', async () => {
        const { invalidateGroupCache } = await import('../../plugins/antispam.js');
        await handleGroupParticipantUpdate(sock, {
            id: '120363000000000001@g.us', participants: [], action: 'add', author: '',
        });
        expect(invalidateGroupCache).toHaveBeenCalledWith('120363000000000001@g.us');
    });
});

describe('handleCall', () => {
    let handleCall;
    let sock;

    beforeAll(async () => {
        const mod = await import('../../lib/messageHandler.js');
        handleCall = mod.handleCall;
    });

    beforeEach(() => { sock = createMockSock(); vi.clearAllMocks(); });

    it('warns caller when anticall enabled', async () => {
        await handleCall(sock, [{ id: 'call-1', from: '923001111111@s.whatsapp.net' }]);
        expect(sock.sendMessage).toHaveBeenCalledWith(
            '923001111111@s.whatsapp.net',
            expect.objectContaining({ text: expect.stringContaining('Anticall') })
        );
    });

    it('rejects call via rejectCall', async () => {
        await handleCall(sock, [{ id: 'call-1', from: '923001111111@s.whatsapp.net' }]);
        expect(sock.rejectCall).toHaveBeenCalledWith('call-1', '923001111111@s.whatsapp.net');
    });

    it('does not crash on empty calls array', async () => {
        await expect(handleCall(sock, [])).resolves.not.toThrow();
    });

    it('handles call without id gracefully', async () => {
        await expect(handleCall(sock, [{ from: '923001111111@s.whatsapp.net' }])).resolves.not.toThrow();
    });


});
