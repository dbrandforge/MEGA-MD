import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ sessions: {} }));
vi.mock('../../lib/lightweight_store.js', () => ({
  default: {
    getSettingOrThrow: vi.fn(async () => state.sessions),
    saveSettingVerified: vi.fn(async (_chatId, _key, value) => { state.sessions = value; return true; })
  }
}));
vi.mock('../../lib/whatsappIdentity.js', () => ({
  canonicalWhatsAppUserId: vi.fn(async (_sock, id) => id),
  sameWhatsAppUser: vi.fn(async (_sock, a, b) => a === b)
}));
vi.mock('../../plugins/gender.js', () => ({ getUserGender: vi.fn() }));
vi.mock('../../data/todLists.js', () => ({ getTruths: vi.fn(() => ['A truth']), getDares: vi.fn(() => ['A dare']), randomFrom: vi.fn(items => items[0]) }));
vi.mock('../../lib/isAdmin.js', () => ({ default: vi.fn(async () => ({ isSenderAdmin: false })) }));
vi.mock('../../plugins/tod.js', () => ({ hasActiveTodSession: vi.fn(async () => false) }));
vi.mock('../../plugins/daylock.js', () => ({ isGameAllowed: vi.fn(async () => ({ ok: true })) }));

import {
  hasActiveSoloTruthDareSession,
  startSoloSession
} from '../../plugins/truth-continue.js';

const chatId = '120363000000000000@g.us';
const player = '234800000000@s.whatsapp.net';
const sock = { user: { id: '234899999999:1@s.whatsapp.net' } };

describe('solo Truth/Dare inactivity expiry', () => {
  beforeEach(() => { state.sessions = {}; });

  it('does not treat a stale solo session as active', async () => {
    state.sessions[player] = {
      type: 'truth', gender: 'guy', startedAt: Date.now() - 60 * 60 * 1000,
      lastActivity: Date.now() - 16 * 60 * 1000, questionMessageId: 'old-prompt'
    };

    await expect(hasActiveSoloTruthDareSession(chatId, player, sock)).resolves.toBe(false);
    expect(state.sessions).toEqual({});
  });

  it('replaces an abandoned legacy session when the player starts again', async () => {
    state.sessions[player] = {
      type: 'dare', gender: 'lady', startedAt: Date.now() - 24 * 60 * 60 * 1000,
      questionMessageId: 'old-prompt'
    };

    await expect(startSoloSession(chatId, player, 'truth', 'guy', sock)).resolves.toBeUndefined();
    expect(state.sessions[player]).toMatchObject({ type: 'truth', gender: 'guy', questionsAnswered: 0 });
    expect(state.sessions[player].lastActivity).toBeGreaterThan(Date.now() - 1000);
  });

  it('keeps a recently active solo session live inside the inactivity window', async () => {
    state.sessions[player] = {
      type: 'truth', gender: 'guy', startedAt: Date.now() - 30 * 60 * 1000,
      lastActivity: Date.now() - 60 * 1000, questionMessageId: 'current-prompt'
    };

    await expect(hasActiveSoloTruthDareSession(chatId, player, sock)).resolves.toBe(true);
    expect(state.sessions[player].questionMessageId).toBe('current-prompt');
  });
});
