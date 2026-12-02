export const HANGMAN_DIFFICULTIES = Object.freeze(['easy', 'normal', 'hard', 'extreme', 'mixed']);

export function normalizeHangmanDifficulty(value) {
  const raw = String(value || '').toLowerCase().trim();
  if (!raw || raw === 'all') return 'mixed';
  if (raw === 'expert') return 'extreme';
  if (raw === 'medium') return 'normal';
  if (HANGMAN_DIFFICULTIES.includes(raw)) return raw;
  return null;
}
