import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/groupMentions.js', () => ({ sendGroupAll: vi.fn() }));
vi.mock('../../lib/lightweight_store.js', () => ({
  default: {
    getSettingOrThrow: vi.fn(),
    saveSettingVerified: vi.fn(),
    getSettingForGameResume: vi.fn()
  }
}));
vi.mock('../../lib/featureGroups.js', () => ({ isFeatureGroup: vi.fn(() => true) }));
vi.mock('../../plugins/daylock.js', () => ({ isGameAllowed: vi.fn() }));
vi.mock('../../lib/isAdmin.js', () => ({ default: vi.fn() }));

import store from '../../lib/lightweight_store.js';
import { isGameAllowed } from '../../plugins/daylock.js';
import {
  default as hangman,
  WORDS,
  WORDS_BY_DIFFICULTY,
  HANGMAN_DIFFICULTIES,
  QUESTIONS_PER_ROUND,
  getHangmanPool,
  clearHangmanGameCache
} from '../../plugins/hangman.js';
import { isNaijaHead, STREET_HEADS, STREET_ADD } from '../../data/hangmanWords.js';
import { normalizeHangmanDifficulty } from '../../lib/hangmanDifficulty.js';

describe('Hangman difficulty bank — release gate', () => {
  it('provides the verified 961-word bank with complete clues', () => {
    expect(WORDS.length).toBe(961);
    expect(new Set(WORDS.map(entry => entry.word)).size).toBe(WORDS.length);
    for (const entry of WORDS) {
      expect(entry.word).toMatch(/^[a-z]+$/);
      expect(entry.hint).toEqual(expect.any(String));
      expect(entry.hint.trim().length).toBeGreaterThan(5);
      expect(entry.hint.toLowerCase().replace(/[^a-z]/g, '')).not.toContain(entry.word);
      expect(entry.synonymHint).toEqual(expect.any(String));
      expect(entry.synonymHint.trim().length).toBeGreaterThan(0);
      expect(entry.synonymHint.toLowerCase().replace(/[^a-z]/g, '')).not.toContain(entry.word);
      expect(entry.extraHints).toEqual(expect.any(Array));
      expect(entry.extraHints.length).toBeGreaterThanOrEqual(1);
      for (const clue of entry.extraHints) expect(clue.toLowerCase().replace(/[^a-z]/g, '')).not.toContain(entry.word);
      expect(['easy', 'normal', 'hard', 'extreme']).toContain(entry.difficulty);
    }
  });

  it('loads the complete Naija street-head and street-add expansions', () => {
    expect(STREET_HEADS).toHaveLength(240);
    expect(STREET_ADD).toHaveLength(362);
    expect(new Set(STREET_HEADS.map(row => String(row[0]).toLowerCase())).size).toBe(240);
    expect(WORDS.filter(entry => isNaijaHead(entry.word)).length / WORDS.length).toBeGreaterThanOrEqual(0.78);
    for (const grade of ['easy', 'normal', 'hard', 'extreme']) {
      const pool = WORDS_BY_DIFFICULTY[grade];
      expect(pool.filter(entry => isNaijaHead(entry.word)).length / pool.length).toBeGreaterThanOrEqual(0.75);
    }
  });

  it('keeps the four grade pools balanced and mixed equal to the full bank', () => {
    for (const grade of ['easy', 'normal', 'hard', 'extreme']) {
      expect(WORDS_BY_DIFFICULTY[grade].length).toBeGreaterThanOrEqual(100);
      expect(WORDS_BY_DIFFICULTY[grade].length).toBeLessThanOrEqual(450);
      expect(getHangmanPool(grade)).toBe(WORDS_BY_DIFFICULTY[grade]);
    }
    expect(getHangmanPool('mixed')).toBe(WORDS);
    expect(getHangmanPool('all')).toBe(WORDS);
    expect(getHangmanPool('unknown')).toBe(WORDS);
  });

  it('retains curated sound-alike clues without duplicating their source words', () => {
    const mapped = WORDS.filter(entry => typeof entry.soundAlikeHint === 'string' && entry.soundAlikeHint.trim());
    expect(mapped.length).toBeGreaterThanOrEqual(25);
    expect(new Set(mapped.map(entry => entry.word)).size).toBe(mapped.length);
    expect(WORDS.some(entry => !entry.soundAlikeHint)).toBe(true);
  });

  it('supports twenty-question rounds and all documented difficulty aliases', () => {
    expect(QUESTIONS_PER_ROUND).toBe(20);
    expect(HANGMAN_DIFFICULTIES).toEqual(['easy', 'normal', 'hard', 'extreme', 'mixed']);
    expect(normalizeHangmanDifficulty('all')).toBe('mixed');
    expect(normalizeHangmanDifficulty('expert')).toBe('extreme');
    expect(normalizeHangmanDifficulty('medium')).toBe('normal');
    expect(normalizeHangmanDifficulty('easy')).toBe('easy');
    expect(normalizeHangmanDifficulty('invalid')).toBeNull();
  });

});

describe('Hangman command difficulty integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.getSettingOrThrow.mockResolvedValue(null);
    store.saveSettingVerified.mockResolvedValue(true);
    isGameAllowed.mockResolvedValue({ ok: true });
    clearHangmanGameCache();
  });

  it.each(['easy', 'normal', 'hard', 'extreme', 'mixed'])(
    'starts a %s round using only that difficulty pool',
    async difficulty => {
      const sock = { sendMessage: vi.fn() };
      const message = {
        key: {
          remoteJid: '12345@g.us',
          participant: 'user@s.whatsapp.net',
          fromMe: false
        }
      };
      await hangman.handler(sock, message, [difficulty], {
        chatId: '12345@g.us',
        senderId: 'user@s.whatsapp.net',
        channelInfo: {}
      });

      const saved = store.saveSettingVerified.mock.calls.find(([, key]) => key === 'hangmanGame');
      expect(saved).toBeTruthy();
      const game = saved[2];
      const pool = getHangmanPool(difficulty);
      expect(game.difficulty).toBe(difficulty);
      expect(game.roundWords).toHaveLength(Math.min(QUESTIONS_PER_ROUND, pool.length));
      expect(game.roundWords.every(item => pool.some(entry => entry.word === item.word))).toBe(true);
    }
  );

  it('accepts expert and medium aliases and rejects unknown difficulty options', async () => {
    const sock = { sendMessage: vi.fn() };
    const message = {
      key: {
        remoteJid: '12345@g.us',
        participant: 'user@s.whatsapp.net',
        fromMe: false
      }
    };
    const context = { chatId: '12345@g.us', senderId: 'user@s.whatsapp.net', channelInfo: {} };

    await hangman.handler(sock, message, ['expert'], context);
    let saved = store.saveSettingVerified.mock.calls.find(([, key]) => key === 'hangmanGame');
    expect(saved[2].difficulty).toBe('extreme');

    vi.clearAllMocks();
    clearHangmanGameCache();
    store.getSettingOrThrow.mockResolvedValue(null);
    store.saveSettingVerified.mockResolvedValue(true);
    isGameAllowed.mockResolvedValue({ ok: true });
    await hangman.handler(sock, message, ['medium'], context);
    saved = store.saveSettingVerified.mock.calls.find(([, key]) => key === 'hangmanGame');
    expect(saved[2].difficulty).toBe('normal');

    vi.clearAllMocks();
    clearHangmanGameCache();
    store.getSettingOrThrow.mockResolvedValue(null);
    store.saveSettingVerified.mockResolvedValue(true);
    isGameAllowed.mockResolvedValue({ ok: true });
    await hangman.handler(sock, message, ['impossible'], context);
    expect(store.saveSettingVerified).not.toHaveBeenCalled();
    expect(sock.sendMessage).toHaveBeenCalledWith(
      '12345@g.us',
      expect.objectContaining({ text: expect.stringContaining('Unknown Hangman option') }),
      expect.any(Object)
    );
  });
});
