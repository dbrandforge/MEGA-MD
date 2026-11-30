import { describe, expect, it } from 'vitest';
import { secondsForQuestion, TRIVIA_DIFFICULTY_SECONDS } from '../../plugins/trivia.js';

describe('Trivia answer windows', () => {
  it.each([
    ['easy', 20],
    ['normal', 25],
    ['medium', 25],
    ['hard', 35],
    ['expert', 45],
    ['extreme', 45]
  ])('keeps the %s grade at %i seconds', (grade, seconds) => {
    expect(TRIVIA_DIFFICULTY_SECONDS[grade]).toBe(seconds);
    expect(secondsForQuestion({ difficulty: grade }, grade)).toBe(seconds);
  });

  it('preserves Expert and Extreme as separate grades', () => {
    expect(TRIVIA_DIFFICULTY_SECONDS).toHaveProperty('expert', 45);
    expect(TRIVIA_DIFFICULTY_SECONDS).toHaveProperty('extreme', 45);
  });
});
