import { describe, expect, it } from 'vitest';
import {
  WORDS,
  WORDS_BY_DIFFICULTY,
  HANGMAN_DIFFICULTIES,
  QUESTIONS_PER_ROUND,
  HANGMAN_DIFFICULTY_SECONDS,
  normalizeHangmanDifficulty,
  secondsForHangmanDifficulty,
  getHangmanPool,
  getHangmanBankCounts
} from '../../plugins/hangman.js';

describe('Hangman quality — isolated bank gate', () => {
  it('provides at least 1000 unique mature Hangman words with full clues', () => {
    expect(WORDS.length).toBeGreaterThanOrEqual(1000);
    expect(new Set(WORDS.map(entry => entry.word)).size).toBe(WORDS.length);
    for (const entry of WORDS) {
      expect(entry.word).toMatch(/^[a-z]+$/);
      expect(entry.hint.length).toBeGreaterThan(5);
      expect(entry.synonymHint.length).toBeGreaterThan(0);
      expect(entry.extraHints.length).toBeGreaterThanOrEqual(1);
      expect(['easy', 'normal', 'hard', 'extreme']).toContain(entry.difficulty);
    }
  });

  it('keeps each grade at least 250 words', () => {
    const counts = getHangmanBankCounts();
    for (const grade of ['easy', 'normal', 'hard', 'extreme']) {
      expect(counts[grade]).toBeGreaterThanOrEqual(250);
      expect(counts[grade]).toBeLessThanOrEqual(500);
    }
    expect(counts.mixed).toBe(WORDS.length);
  });

  it('provides curated sound-alike clues only where mapped', () => {
    const withSoundAlike = WORDS.filter(entry => typeof entry.soundAlikeHint === 'string' && entry.soundAlikeHint.trim());
    expect(withSoundAlike.length).toBeGreaterThanOrEqual(37);
    expect(new Set(withSoundAlike.map(entry => entry.word)).size).toBe(withSoundAlike.length);
    expect(WORDS.some(entry => !entry.soundAlikeHint)).toBe(true);
  });

  it('uses twenty questions per Hangman round and supports mixed grade', () => {
    expect(QUESTIONS_PER_ROUND).toBe(20);
    expect(HANGMAN_DIFFICULTIES).toEqual(['easy', 'normal', 'hard', 'extreme', 'mixed']);
    expect(getHangmanPool('mixed').length).toBe(WORDS.length);
    expect(getHangmanPool('easy').length).toBe(WORDS_BY_DIFFICULTY.easy.length);
    expect(WORDS.every(entry => typeof entry.synonymHint === 'string' && entry.synonymHint.trim().length > 0)).toBe(true);
  });

  it('mirrors Trivia-style timing scale for hangman grades', () => {
    expect(HANGMAN_DIFFICULTY_SECONDS.easy).toBe(120);
    expect(HANGMAN_DIFFICULTY_SECONDS.normal).toBe(180);
    expect(HANGMAN_DIFFICULTY_SECONDS.hard).toBe(270);
    expect(HANGMAN_DIFFICULTY_SECONDS.extreme).toBe(360);
    expect(normalizeHangmanDifficulty('expert')).toBe('extreme');
    expect(normalizeHangmanDifficulty('medium')).toBe('normal');
    expect(secondsForHangmanDifficulty('hard')).toBe(270);
  });
});
