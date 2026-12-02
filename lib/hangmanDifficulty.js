export const HANGMAN_DIFFICULTIES = Object.freeze(['easy', 'normal', 'hard', 'extreme', 'mixed']);

// Trivia scale * 6 for letter-by-letter play
export const HANGMAN_DIFFICULTY_SECONDS = Object.freeze({
  easy: 120,
  normal: 180,
  hard: 270,
  extreme: 360,
  mixed: 180
});

export function normalizeHangmanDifficulty(value) {
  const raw = String(value || '').toLowerCase().trim();
  if (!raw || raw === 'all') return 'mixed';
  if (raw === 'expert') return 'extreme';
  if (raw === 'medium') return 'normal';
  if (HANGMAN_DIFFICULTIES.includes(raw)) return raw;
  return null;
}

export function secondsForHangmanDifficulty(difficulty) {
  const grade = normalizeHangmanDifficulty(difficulty) || 'mixed';
  return HANGMAN_DIFFICULTY_SECONDS[grade] || HANGMAN_DIFFICULTY_SECONDS.mixed;
}
