import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ sessions: {} }));
vi.mock('../../lib/lightweight_store.js', () => ({
  default: {
    getSettingOrThrow: vi.fn(async () => state.sessions),
    getSettingForGameResume: vi.fn(async () => state.sessions),
    saveSettingVerified: vi.fn(async (_chatId, _key, value) => { state.sessions = value; return true; })
  }
}));
vi.mock('../../plugins/daylock.js', () => ({ isGameAllowed: vi.fn(async () => ({ ok: true })) }));

import sudoku from '../../plugins/sudoku.js';

const chatId = '120363000000000000@g.us';
const player = '234800000000@s.whatsapp.net';

describe('Sudoku persisted-session expiry', () => {
  beforeEach(() => { state.sessions = {}; });

  it('clears a legacy active board with no expiry or move timestamp instead of reviving it', async () => {
    state.sessions[player] = { status: 'active', playerId: player, difficulty: 'easy' };
    const sock = { sendMessage: vi.fn(async () => ({})) };
    const message = { key: { remoteJid: chatId, participant: player } };

    await sudoku.handler(sock, message, ['resume'], { chatId, senderId: player, channelInfo: {} });

    expect(state.sessions[player]).toBeUndefined();
    expect(sock.sendMessage.mock.calls[0][1].text).toContain('No saved Sudoku board');
  });

  it('keeps a board with a valid future expiry resumable', async () => {
    state.sessions[player] = {
      status: 'active', playerId: player, difficulty: 'easy',
      ...((await import('../../lib/miniSudoku.js')).createMiniSudoku('easy')),
      lastMoveAt: Date.now(), expiresAt: Date.now() + 60 * 60 * 1000
    };
    const sock = { sendMessage: vi.fn(async () => ({})) };
    const message = { key: { remoteJid: chatId, participant: player } };

    await sudoku.handler(sock, message, ['resume'], { chatId, senderId: player, channelInfo: {} });

    expect(state.sessions[player].expiresAt).toBeGreaterThan(Date.now());
    expect(sock.sendMessage.mock.calls[0][1].text).toContain('SUDOKU RESUMED');
  });
});
