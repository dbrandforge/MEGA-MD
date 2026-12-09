import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/lightweight_store.js', () => ({
    default: { getSetting: vi.fn(async () => null), getSettingResult: vi.fn(async () => ({ ok: true, found: false, value: null })), getSettingOrThrow: vi.fn(async () => null) }
}));

import store from '../../lib/lightweight_store.js';
import {
    hasActiveGameplayState,
    isGroupGameplayActive,
    isExplicitAIRequest
} from '../../lib/gameplayGuard.js';

describe('gameplay-aware AI protection', () => {
    beforeEach(() => vi.clearAllMocks());

    it('recognizes active Math, Trivia and Hangman matches', () => {
        const now = Date.now();
        expect(hasActiveGameplayState({
            math: { active: true, matchExpiresAt: now + 60_000 }
        }, now)).toBe(true);
        expect(hasActiveGameplayState({
            trivia: { active: true, matchExpiresAt: now + 60_000 }
        }, now)).toBe(true);
        expect(hasActiveGameplayState({
            hangman: { status: 'active', expiresAt: now + 60_000 }
        }, now)).toBe(true);
    });

    it('ignores expired or completed game states', () => {
        const now = Date.now();
        expect(hasActiveGameplayState({
            math: { active: true, matchExpiresAt: now - 1 },
            trivia: { active: false },
            hangman: { status: 'ended', expiresAt: now + 60_000 }
        }, now)).toBe(false);
        expect(hasActiveGameplayState({ identify: { status: 'active', updatedAt: now - 13 * 60 * 60 * 1000 } }, now)).toBe(false);
    });

    it('does not treat legacy active flags without fresh timestamps or expiry as live games', () => {
        const now = Date.now();
        expect(hasActiveGameplayState({
            math: { active: true },
            trivia: { active: true },
            hangman: { status: 'active' },
            hotseat: { status: 'active' },
            basket: { player: { questionMessageId: 'old', currentDare: 'old dare' } },
            sudoku: { player: { status: 'active' } },
            identify: { status: 'active' },
            scrabble: { player: { status: 'active' } }
        }, now)).toBe(false);
    });

    it('recognizes active social-game sessions and active TicTacToe', () => {
        const now = Date.now();
        expect(hasActiveGameplayState({
            hotseat: { status: 'active', startedAt: now - 1000 },
            wyr: { player: { expiresAt: now + 60_000, updatedAt: now - 1000 } }
        }, now)).toBe(true);
        expect(hasActiveGameplayState({
            tod: { player: { status: 'active', lastActivity: now - 1000 } }
        }, now)).toBe(true);
        expect(hasActiveGameplayState({
            basket: { player: { questionMessageId: 'q1', currentDare: 'fresh dare', updatedAt: now - 1000 } }
        }, now)).toBe(true);
        expect(hasActiveGameplayState({}, now)).toBe(false);
    });

    it('recognizes the legacy solo Truth/Dare session store', () => {
        const now = Date.now();
        expect(hasActiveGameplayState({
            soloTod: { '2348000000000@s.whatsapp.net': { type: 'truth', startedAt: now - 1000, lastActivity: now } }
        }, now)).toBe(true);
        expect(hasActiveGameplayState({
            soloTod: { '2348000000000@s.whatsapp.net': { type: 'truth', startedAt: now - 3 * 60 * 60 * 1000 } }
        }, now)).toBe(false);
    });

    it('checks persisted group game state only for group chats', async () => {
        vi.mocked(store.getSettingOrThrow).mockImplementation(async (_chatId, key) =>
            key === 'mathGame' ? { active: true, matchExpiresAt: Date.now() + 60_000 } : null
        );
        expect(await isGroupGameplayActive('120363000000000001@g.us')).toBe(true);
        expect(store.getSettingOrThrow).toHaveBeenCalled();
        vi.mocked(store.getSettingOrThrow).mockClear();
        expect(await isGroupGameplayActive('2348000000000@s.whatsapp.net')).toBe(false);
        expect(store.getSettingOrThrow).not.toHaveBeenCalled();
    });

    it('reads game-session settings in paced batches of at most three', async () => {
        let inFlight = 0;
        let maximumInFlight = 0;
        vi.mocked(store.getSettingOrThrow).mockImplementation(async () => {
            inFlight += 1;
            maximumInFlight = Math.max(maximumInFlight, inFlight);
            await Promise.resolve();
            inFlight -= 1;
            return null;
        });
        vi.useFakeTimers();
        try {
            const pending = isGroupGameplayActive('120363000000000001@g.us');
            await vi.runAllTimersAsync();
            await expect(pending).resolves.toBe(false);
            expect(store.getSettingOrThrow).toHaveBeenCalledTimes(15);
            expect(maximumInFlight).toBeLessThanOrEqual(3);
        } finally {
            vi.useRealTimers();
        }
    });

    it('fails closed when any game session cannot be read', async () => {
        vi.mocked(store.getSettingOrThrow).mockRejectedValue(new Error('Mongo read failed'));
        await expect(isGroupGameplayActive('120363000000000001@g.us')).resolves.toBe(true);
    });

    it('fails open for optional media validation when game state cannot be read', async () => {
        vi.mocked(store.getSettingOrThrow).mockRejectedValue(new Error('temporary Mongo read failure'));
        await expect(isGroupGameplayActive(
            '120363000000000001@g.us',
            false,
            { failClosed: false }
        )).resolves.toBe(false);
    });

    it('still recognizes an active in-memory Tic Tac Toe match without database reads', async () => {
        expect(await isGroupGameplayActive('120363000000000001@g.us', true)).toBe(true);
        expect(store.getSettingOrThrow).not.toHaveBeenCalled();
    });

    it('recognizes an active GUESS session only while it has recent activity', () => {
        const now = Date.now();
        expect(hasActiveGameplayState({ identify: { status: 'active', updatedAt: now } }, now)).toBe(true);
        expect(hasActiveGameplayState({ identify: { status: 'active' } }, now)).toBe(false);
    });

    it('recognizes active PICK YOUR SIN and Scrabble sessions only with recent activity', () => {
        const now = Date.now();
        expect(hasActiveGameplayState({ pickYourSin: { one: { status: 'active', updatedAt: now } } }, now)).toBe(true);
        expect(hasActiveGameplayState({ scrabble: { one: { status: 'active', updatedAt: now } } }, now)).toBe(true);
        expect(hasActiveGameplayState({ pickYourSin: { one: { status: 'active' } } }, now)).toBe(false);
        expect(hasActiveGameplayState({ scrabble: { one: { status: 'active' } } }, now)).toBe(false);
    });

    it('recognizes explicit AI commands, direct bot questions and quoted answer requests', () => {
        const sock = { user: { id: '2348000000000:4@s.whatsapp.net' } };
        expect(isExplicitAIRequest({ text: '.gpt who is Wizkid?', isAICommand: true })).toBe(true);
        expect(isExplicitAIRequest({
            text: 'Who is Wizkid?',
            message: { message: { extendedTextMessage: { contextInfo: { mentionedJid: ['2348000000000@s.whatsapp.net'] } } } },
            sock
        })).toBe(true);
        expect(isExplicitAIRequest({
            text: 'Answer this 👇',
            message: { message: { extendedTextMessage: { contextInfo: { participant: '2348000000000@s.whatsapp.net' } } } },
            sock
        })).toBe(true);
    });

    it('does not mistake ordinary short game answers for AI requests', () => {
        const sock = { user: { id: '2348000000000:4@s.whatsapp.net' } };
        const message = {
            message: { extendedTextMessage: { contextInfo: { participant: '2348000000000@s.whatsapp.net' } } }
        };
        expect(isExplicitAIRequest({ text: 'A', message, sock })).toBe(false);
        expect(isExplicitAIRequest({ text: '42', message, sock })).toBe(false);
    });
});
