import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
    const state = { sessions: {} };
    return {
        state,
        getSettingForGameResume: vi.fn(async () => state.sessions),
        getSettingOrThrow: vi.fn(async () => state.sessions),
        saveSettingVerified: vi.fn(async (_chatId, _key, value) => { state.sessions = value; return true; }),
        getUserGender: vi.fn(async () => 'guy'),
        isGameAllowed: vi.fn(async () => ({ ok: true })),
        isAdmin: vi.fn(async () => ({ isSenderAdmin: false })),
        savePendingGenderGame: vi.fn(async () => true)
    };
});

vi.mock('../../lib/lightweight_store.js', () => ({
    default: {
        getSettingForGameResume: mocks.getSettingForGameResume,
        getSettingOrThrow: mocks.getSettingOrThrow,
        saveSettingVerified: mocks.saveSettingVerified
    }
}));
vi.mock('../../plugins/gender.js', () => ({ getUserGender: mocks.getUserGender }));
vi.mock('../../plugins/daylock.js', () => ({ isGameAllowed: mocks.isGameAllowed }));
vi.mock('../../lib/isAdmin.js', () => ({ default: mocks.isAdmin }));
vi.mock('../../lib/creatorRegistry.js', () => ({}));
vi.mock('../../lib/genderGameContinuation.js', () => ({ savePendingGenderGame: mocks.savePendingGenderGame }));
vi.mock('../../config.js', () => ({ default: { ownerNumber: '' } }));

import {
    hasActiveBasketSession,
    resumeBasketSession,
    resumeBasketSessions
} from '../../plugins/basket.js';

const GROUP = '120363000000000001@g.us';
const PLAYER = '2348012345678@s.whatsapp.net';

describe("Devil's Basket session expiry", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.state.sessions = {};
    });

    it('does not resume a saved dare after the 15-minute inactivity window', async () => {
        mocks.state.sessions = {
            [PLAYER]: {
                currentDare: 'old dare',
                questionMessageId: 'old-question',
                updatedAt: Date.now() - 16 * 60 * 1000
            }
        };
        const sock = { sendMessage: vi.fn(async () => ({ key: { id: 'new-question' } })) };

        await expect(resumeBasketSession(sock, GROUP, PLAYER)).resolves.toBe(false);

        expect(sock.sendMessage).not.toHaveBeenCalled();
        expect(mocks.saveSettingVerified).toHaveBeenCalledWith(GROUP, 'devilsBasketSessions', {});
    });

    it('does not consider an expired dare an active Basket session', async () => {
        mocks.state.sessions = {
            [PLAYER]: {
                currentDare: 'old dare',
                questionMessageId: 'old-question',
                updatedAt: Date.now() - 16 * 60 * 1000
            }
        };

        await expect(hasActiveBasketSession(GROUP, PLAYER)).resolves.toBe(false);
    });

    it('does not auto-resume old participants and removes their stale entries', async () => {
        mocks.state.sessions = {
            [PLAYER]: {
                currentDare: 'old dare',
                questionMessageId: 'old-question',
                updatedAt: Date.now() - 24 * 60 * 60 * 1000
            }
        };
        const sock = { sendMessage: vi.fn(async () => ({ key: { id: 'new-question' } })) };

        await expect(resumeBasketSessions(sock, GROUP)).resolves.toBe(0);

        expect(sock.sendMessage).not.toHaveBeenCalled();
        expect(mocks.saveSettingVerified).toHaveBeenCalledWith(GROUP, 'devilsBasketSessions', {});
    });

    it('allows a recently active saved dare to be resumed', async () => {
        mocks.state.sessions = {
            [PLAYER]: {
                currentDare: 'fresh dare',
                questionMessageId: 'old-question',
                updatedAt: Date.now() - 60 * 1000
            }
        };
        const sock = { sendMessage: vi.fn(async () => ({ key: { id: 'new-question' } })) };

        await expect(resumeBasketSession(sock, GROUP, PLAYER)).resolves.toBe(true);

        expect(sock.sendMessage).toHaveBeenCalledTimes(1);
        expect(mocks.state.sessions[PLAYER].expiresAt).toBeGreaterThan(Date.now());
    });
});
