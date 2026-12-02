import { C0 } from './hangmanGameChunk_0.js';
import { C1 } from './hangmanGameChunk_1.js';
import { C2 } from './hangmanGameChunk_2.js';
import { C3 } from './hangmanGameChunk_3.js';
import { C4 } from './hangmanGameChunk_4.js';
import { pathToFileURL } from 'url';
import { writeFileSync, unlinkSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
const __dirname = dirname(fileURLToPath(import.meta.url));
const code = Buffer.from([C0,C1,C2,C3,C4].join(''), 'base64').toString('utf8');
const tmp = join(__dirname, '.hangmanGame.generated.js');
writeFileSync(tmp, code);
const mod = await import(pathToFileURL(tmp).href + '?t=' + Date.now());
try { unlinkSync(tmp); } catch {}
export const {
  WORDS, WORDS_BY_DIFFICULTY, HANGMAN_DIFFICULTIES, HANGMAN_DIFFICULTY_SECONDS,
  QUESTIONS_PER_ROUND, QUESTIONS_PER_DIFFICULTY, normalizeHangmanDifficulty,
  secondsForHangmanDifficulty, questionsForHangmanDifficulty, getHangmanPool,
  getHangmanBankCounts, getInitialHangmanLetters, canEndHangman,
  handleHangmanGuess, resumeHangmanGame
} = mod;
export default mod.default;
