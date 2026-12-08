import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ global: false, manual: {} }));
vi.mock('../../lib/lightweight_store.js', () => ({
  default: {
    getSetting: vi.fn(async (_chatId, key) => {
      if (key === 'allGamesLocked') return { locked: state.global };
      if (key === 'manualGameLocks') return state.manual;
      if (key === 'gameBypass') return {};
      return null;
    }),
    getSettingOrThrow: vi.fn(async (_chatId, key) => {
      if (key === 'allGamesLocked') return { locked: state.global };
      if (key === 'manualGameLocks') return state.manual;
      if (key === 'gameBypass') return {};
      return null;
    }),
    saveSettingVerified: vi.fn(async (_chatId, key, value) => {
      if (key === 'allGamesLocked') state.global = value.locked;
      if (key === 'manualGameLocks') state.manual = value;
      return true;
    })
  }
}));

import { getGlobalGameLock, isGameAllowed, setGlobalGameLock, setManualGameLock, invalidateGameAccessCache } from '../../plugins/daylock.js';

describe('group-wide game lock', () => {
  beforeEach(() => {
    invalidateGameAccessCache();
    state.global = false;
    state.manual = {};
  });

  it('locks every game through the shared access gate', async () => {
    await setGlobalGameLock('120363000000000000@g.us', true);
    for (const game of [
      'hangman', 'math', 'trivia', 'wyr', 'tictactoe', 'basket', 'wcw',
      'hotseat', 'anonymous', 'tod', 'pickyoursin', 'sudoku', 'chess',
      'checkers', 'scrabble', 'identify'
    ]) {
      const result = await isGameAllowed('120363000000000000@g.us', game);
      expect(result.ok).toBe(false);
      expect(result.globalLock).toBe(true);
    }
  });

  it('allows admins to lock GUESS independently', async () => {
    const chatId = '120363000000000000@g.us';
    await setManualGameLock(chatId, 'identify', true);
    const result = await isGameAllowed(chatId, 'identify');
    expect(result.ok).toBe(false);
    expect(result.locked).toBe(true);
  });

  it('fails closed when the global game-lock record cannot be read', async () => {
    const store = (await import('../../lib/lightweight_store.js')).default;
    store.getSettingOrThrow.mockRejectedValueOnce(new Error('Mongo read failed'));
    await expect(isGameAllowed('120363000000000000@g.us', 'math')).rejects.toThrow(/Mongo read failed/);
  });

  it('preserves individual game locks while the global lock is switched off', async () => {
    const chatId = '120363000000000000@g.us';
    await setManualGameLock(chatId, 'hangman', true);
    await setGlobalGameLock(chatId, true);
    await setGlobalGameLock(chatId, false);
    expect(await getGlobalGameLock(chatId)).toBe(false);
    expect((await isGameAllowed(chatId, 'hangman')).locked).toBe(true);
    expect((await isGameAllowed(chatId, 'math')).ok).toBe(true);
  });
});
