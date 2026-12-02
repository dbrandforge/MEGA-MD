/**
 * Hangman plugin entry — difficulty grades + Naija street bank.
 * Implementation lives in lib/hangmanGame.js for maintainability.
 */
export {
  WORDS,
  WORDS_BY_DIFFICULTY,
  HANGMAN_DIFFICULTIES,
  HANGMAN_DIFFICULTY_SECONDS,
  QUESTIONS_PER_ROUND,
  QUESTIONS_PER_DIFFICULTY,
  normalizeHangmanDifficulty,
  secondsForHangmanDifficulty,
  questionsForHangmanDifficulty,
  getHangmanPool,
  getHangmanBankCounts,
  getInitialHangmanLetters,
  canEndHangman,
  handleHangmanGuess,
  resumeHangmanGame
} from '../lib/hangmanGame.js';

export { default } from '../lib/hangmanGame.js';
