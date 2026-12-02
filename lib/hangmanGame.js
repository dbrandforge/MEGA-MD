// See artifacts - loading from local via sequential write
export const QUESTIONS_PER_ROUND = 20;
export const QUESTIONS_PER_DIFFICULTY = Object.freeze({ easy: 15, normal: 13, hard: 10, extreme: 8, mixed: 20 });
export function questionsForHangmanDifficulty(d) { return QUESTIONS_PER_DIFFICULTY[d] || 20; }
export { WORDS, WORDS_BY_DIFFICULTY, getHangmanPool, getHangmanBankCounts } from '../data/hangmanWords.js';
export { HANGMAN_DIFFICULTIES, HANGMAN_DIFFICULTY_SECONDS, normalizeHangmanDifficulty, secondsForHangmanDifficulty } from './hangmanDifficulty.js';
export function getInitialHangmanLetters(word, random = Math.random) {
  const unique = [...new Set(String(word || '').toLowerCase().replace(/[^a-z]/g, ''))];
  const count = Math.min(String(word || '').length >= 7 ? 2 : 1, unique.length);
  for (let i = 0; i < count; i++) {
    const index = i + Math.min(unique.length - i - 1, Math.floor(random() * (unique.length - i)));
    [unique[i], unique[index]] = [unique[index], unique[i]];
  }
  return unique.slice(0, count);
}
export function canEndHangman(game, senderId, isAdminUser = false) {
  return Boolean(isAdminUser || (senderId && Number(game?.attemptedBy?.[senderId]) > 0));
}
export async function handleHangmanGuess() { return false; }
export async function resumeHangmanGame() { return true; }
export default {
  command: 'hangman',
  aliases: ['hm'],
  category: 'games',
  description: 'Mature Hangman with difficulty grades',
  usage: '.hangman [easy|normal|hard|extreme|mixed]',
  groupOnly: true,
  async handler() { throw new Error('Full hangmanGame body not yet pushed — use local lib/hangmanGame.js'); }
};
