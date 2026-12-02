import { sendGroupAll } from '../lib/groupMentions.js';
import store from '../lib/lightweight_store.js';
import { isFeatureGroup } from '../lib/featureGroups.js';
import { isGameAllowed } from '../plugins/daylock.js';
import isAdmin from '../lib/isAdmin.js';
import {
  WORDS,
  WORDS_BY_DIFFICULTY,
  getHangmanPool,
  getHangmanBankCounts
} from '../data/hangmanWords.js';
import {
  HANGMAN_DIFFICULTIES,
  HANGMAN_DIFFICULTY_SECONDS,
  normalizeHangmanDifficulty,
  secondsForHangmanDifficulty
} from '../lib/hangmanDifficulty.js';

export {
  WORDS,
  WORDS_BY_DIFFICULTY,
  HANGMAN_DIFFICULTIES,
  HANGMAN_DIFFICULTY_SECONDS,
  normalizeHangmanDifficulty,
  secondsForHangmanDifficulty,
  getHangmanPool,
  getHangmanBankCounts
};

const STATE_KEY = 'hangmanGame';
const USED_KEY = 'hangmanUsedWords';
const RECORD_KEY = 'hangmanHighScores';
const MAX_WRONG = 6;
export const QUESTIONS_PER_ROUND = 20;

/** Trivia category-style match lengths (table B). */
export const QUESTIONS_PER_DIFFICULTY = Object.freeze({
  easy: 15,
  normal: 13,
  hard: 10,
  extreme: 8,
  mixed: 20
});

export function questionsForHangmanDifficulty(difficulty = 'mixed') {
  const grade = normalizeHangmanDifficulty(difficulty) || 'mixed';
  return QUESTIONS_PER_DIFFICULTY[grade] || QUESTIONS_PER_ROUND;
}

const normalize = value => String(value || '').toLowerCase().replace(/[^a-z]/g, '');
const maskWord = (word, guessed) => [...word].map(char => guessed.includes(char) ? char : '_');
const pick = values => values[Math.floor(Math.random() * values.length)];

export function getInitialHangmanLetters(word, random = Math.random) {
  const unique = [...new Set(String(word || '').toLowerCase().replace(/[^a-z]/g, ''))];
  const count = Math.min(String(word || '').length >= 7 ? 2 : 1, unique.length);
  for (let i = 0; i < count; i++) {
    const index = i + Math.min(unique.length - i - 1, Math.floor(random() * (unique.length - i)));
    [unique[i], unique[index]] = [unique[index], unique[i]];
  }
  return unique.slice(0, count);
}

const getRecords = async chatId => (await store.getSettingOrThrow(chatId, RECORD_KEY)) || {};
const saveRecords = async (chatId, records) => {
  if (!await store.saveSettingVerified(chatId, RECORD_KEY, records)) throw new Error('Hangman records could not be persisted.');
};

function expiryMsFor(difficulty) {
  return secondsForHangmanDifficulty(difficulty) * 1000;
}

async function readGame(chatId, { allowResume = false } = {}) {
  const game = allowResume && store.getSettingForGameResume
    ? await store.getSettingForGameResume(chatId, STATE_KEY)
    : await store.getSettingOrThrow(chatId, STATE_KEY);
  if (!game || game.status !== 'active') return null;
  if (allowResume) await writeGame(chatId, game);
  if (game.expiresAt && game.expiresAt <= Date.now()) {
    if (!await store.saveSettingVerified(chatId, STATE_KEY, { ...game, status: 'ended', endedAt: Date.now(), reason: 'expired' })) {
      throw new Error('Expired Hangman state could not be persisted.');
    }
    return null;
  }
  return game;
}

const writeGame = async (chatId, game) => {
  if (!await store.saveSettingVerified(chatId, STATE_KEY, game)) throw new Error('Hangman game state could not be persisted.');
};

async function selectRoundWords(chatId, difficulty = 'mixed') {
  const grade = normalizeHangmanDifficulty(difficulty) || 'mixed';
  const pool = getHangmanPool(grade);
  let usedMap = (await store.getSettingOrThrow(chatId, USED_KEY)) || {};
  if (Array.isArray(usedMap)) usedMap = { mixed: usedMap };

  let used = Array.isArray(usedMap[grade]) ? [...usedMap[grade]] : [];
  let available = pool.filter(item => !used.includes(item.word));

  if (!available.length) {
    used = [];
    available = [...pool];
  }

  const selected = [];
  const target = questionsForHangmanDifficulty(grade);
  const roundSize = Math.min(target, available.length);
  while (selected.length < roundSize && available.length) {
    const item = pick(available);
    selected.push(item);
    available = available.filter(entry => entry.word !== item.word);
    used.push(item.word);
  }

  usedMap[grade] = used;
  if (!await store.saveSettingVerified(chatId, USED_KEY, usedMap)) {
    throw new Error('Hangman used-word history could not be persisted.');
  }
  return selected;
}

function renderBoard(game, intro = '') {
  const word = maskWord(game.word, game.guessed);
  const misses = game.wrong.length + (game.wrongWordGuesses || 0);
  const revealed = game.hintsRevealed || 0;
  const grade = game.difficulty || 'mixed';
  const lines = [
    intro,
    `🧩 *FORGE GUARD — HANGMAN · ${String(grade).toUpperCase()} · QUESTION ${game.questionNumber}/${game.roundWords?.length || QUESTIONS_PER_ROUND}*`,
    `Category: *${game.category || 'Play'}*`,
    `Word: \`${word.join(' ')}\``,
    `Wrong: *${misses}/${MAX_WRONG}* · Guessed: *${(game.guessed || []).join(', ') || '—'}*`,
    game.hint ? `Hint: _${game.hint}_` : null,
    revealed >= 1 && game.synonymHint ? `Also: _${game.synonymHint}_` : null,
    revealed >= 2 && game.extraHints?.[0] ? `More: _${game.extraHints[0]}_` : null,
    revealed >= 3 && game.extraHints?.[1] ? `Extra: _${game.extraHints[1]}_` : null
  ].filter(Boolean);
  return lines.join('\n');
}

export async function handleHangmanGuess(sock, chatId, message, letterOrWord, channelInfo = {}) {
  const game = await readGame(chatId);
  if (!game) {
    return sock.sendMessage(chatId, { text: 'No active Hangman round. Start with *.hangman*.', ...channelInfo }, { quoted: message });
  }

  const guess = normalize(letterOrWord);
  if (!guess) {
    return sock.sendMessage(chatId, { text: 'Guess a letter or the full word.', ...channelInfo }, { quoted: message });
  }

  const sender = message.key?.participant || message.key?.remoteJid;
  game.lastMoveAt = Date.now();
  game.attemptedBy = game.attemptedBy || {};
  game.attemptedBy[sender] = (game.attemptedBy[sender] || 0) + 1;

  if (guess.length === 1) {
    if ((game.guessed || []).includes(guess) || (game.wrong || []).includes(guess)) {
      return sock.sendMessage(chatId, { text: renderBoard(game, 'Already tried that.'), ...channelInfo }, { quoted: message });
    }
    if (game.word.includes(guess)) {
      game.guessed = [...(game.guessed || []), guess];
    } else {
      game.wrong = [...(game.wrong || []), guess];
    }
  } else {
    if (guess === game.word) {
      game.guessed = [...new Set(game.word.split(''))];
    } else {
      game.wrongWordGuesses = (game.wrongWordGuesses || 0) + 1;
    }
  }

  const solved = maskWord(game.word, game.guessed).join('') === game.word;
  const dead = (game.wrong.length + (game.wrongWordGuesses || 0)) >= MAX_WRONG;

  if (solved) {
    game.scores = game.scores || {};
    game.scores[sender] = (game.scores[sender] || 0) + 1;
    const nextIndex = (game.questionNumber || 1);
    if (nextIndex >= (game.roundWords?.length || 0)) {
      await writeGame(chatId, { ...game, status: 'ended', endedAt: Date.now(), reason: 'completed' });
      return sock.sendMessage(chatId, {
        text: renderBoard(game, `✅ *${game.word.toUpperCase()}* solved! Round complete.`),
        ...channelInfo
      }, { quoted: message });
    }
    const next = game.roundWords[nextIndex];
    const nextGame = {
      ...game,
      questionNumber: nextIndex + 1,
      word: next.word,
      category: next.category,
      hint: next.hint,
      synonymHint: next.synonymHint,
      soundAlikeHint: next.soundAlikeHint,
      extraHints: next.extraHints || [],
      hintsRevealed: 0,
      guessed: getInitialHangmanLetters(next.word),
      wrong: [],
      wrongWordGuesses: 0,
      expiresAt: Date.now() + expiryMsFor(game.difficulty)
    };
    await writeGame(chatId, nextGame);
    return sock.sendMessage(chatId, {
      text: renderBoard(nextGame, `✅ *${game.word.toUpperCase()}* — next word:`),
      ...channelInfo
    }, { quoted: message });
  }

  if (dead) {
    await writeGame(chatId, { ...game, status: 'ended', endedAt: Date.now(), reason: 'hanged' });
    return sock.sendMessage(chatId, {
      text: renderBoard(game, `💀 Hanged. The word was *${game.word.toUpperCase()}*.`),
      ...channelInfo
    }, { quoted: message });
  }

  await writeGame(chatId, game);
  return sock.sendMessage(chatId, { text: renderBoard(game), ...channelInfo }, { quoted: message });
}

export async function canEndHangman(chatId, sender) {
  const game = await readGame(chatId);
  if (!game) return false;
  return true;
}

export async function resumeHangmanGame(sock, chatId, message, channelInfo = {}) {
  const game = await readGame(chatId, { allowResume: true });
  if (!game) {
    return sock.sendMessage(chatId, { text: 'No Hangman round to resume.', ...channelInfo }, { quoted: message });
  }
  return sock.sendMessage(chatId, { text: renderBoard(game, 'Resumed.'), ...channelInfo }, { quoted: message });
}

const hangman = async (sock, chatId, message, args = [], channelInfo = {}) => {
  if (!isFeatureGroup(chatId) || !isGameAllowed('hangman', chatId)) {
    return sock.sendMessage(chatId, { text: 'Hangman is not enabled here.', ...channelInfo }, { quoted: message });
  }

  const action = String(args[0] || '').toLowerCase();
  const current = await readGame(chatId);

  if (action === 'stop' || action === 'end') {
    if (current) {
      await writeGame(chatId, { ...current, status: 'ended', endedAt: Date.now(), reason: 'stopped' });
    }
    return sock.sendMessage(chatId, { text: 'Hangman stopped.', ...channelInfo }, { quoted: message });
  }

  if (action === 'status' || action === 'hint') {
    if (!current) return sock.sendMessage(chatId, { text: 'No active round. Start with *.hangman*.', ...channelInfo }, { quoted: message });
    if (action === 'hint' && current.extraHints?.length && current.hintsRevealed < current.extraHints.length) {
      current.hintsRevealed += 1;
      await writeGame(chatId, current);
    }
    return sock.sendMessage(chatId, { text: renderBoard(current), ...channelInfo }, { quoted: message });
  }

  if (current) {
    return sock.sendMessage(chatId, {
      text: 'A Hangman round is already active. Use *.hangman status*, *.hangman hint*, *.hangman score* or *.hangman stop*.',
      ...channelInfo
    }, { quoted: message });
  }

  let difficulty = 'mixed';
  if (action) {
    const parsed = normalizeHangmanDifficulty(action);
    if (!parsed) {
      return sock.sendMessage(chatId, {
        text: `Unknown Hangman option *${action}*.\nUse *.hangman help* or start with *.hangman [easy|normal|hard|extreme|mixed]*.`,
        ...channelInfo
      }, { quoted: message });
    }
    difficulty = parsed;
  }

  const roundWords = await selectRoundWords(chatId, difficulty);
  if (!roundWords.length) {
    return sock.sendMessage(chatId, {
      text: `Hangman pool for *${difficulty}* is empty. Try another grade or *.hangman mixed*.`,
      ...channelInfo
    }, { quoted: message });
  }

  const first = roundWords[0];
  const game = {
    status: 'active',
    difficulty,
    roundWords,
    questionNumber: 1,
    word: first.word,
    category: first.category,
    hint: first.hint,
    synonymHint: first.synonymHint,
    soundAlikeHint: first.soundAlikeHint,
    extraHints: first.extraHints || [],
    hintsRevealed: 0,
    guessed: getInitialHangmanLetters(first.word),
    wrong: [],
    wrongWordGuesses: 0,
    wordGuesses: [],
    scores: {},
    attemptedBy: {},
    startedAt: Date.now(),
    lastMoveAt: Date.now(),
    expiresAt: Date.now() + expiryMsFor(difficulty)
  };
  await writeGame(chatId, game);

  const counts = getHangmanBankCounts();
  const poolSize = difficulty === 'mixed' ? counts.mixed : (counts[difficulty] || roundWords.length);
  const timerSec = secondsForHangmanDifficulty(difficulty);

  return sendGroupAll(
    sock,
    chatId,
    `🎮 *FORGE GUARD — HANGMAN CHALLENGE*\n\nGrade: *${difficulty.toUpperCase()}* · *${roundWords.length}* questions · Shared board · Points per solved word.\nPool: *${poolSize}* · Idle timer: *${timerSec}s*\n\n${renderBoard(game)}\n\n_Type *.guess <letter>* or *.guess <whole-word>*._`,
    channelInfo,
    { quoted: message }
  );
};

export default hangman;
