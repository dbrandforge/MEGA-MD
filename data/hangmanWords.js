import { POOL_EASY } from './hangmanPool_easy.js';
import { POOL_NORMAL } from './hangmanPool_normal.js';
import { POOL_HARD } from './hangmanPool_hard.js';
import { POOL_EXTREME } from './hangmanPool_extreme.js';

const SOUND_ALIKES = {
  aftercare: 'affair',
  arousal: 'carousal',
  beg: 'leg',
  biting: 'fighting',
  breathless: 'restless',
  caught: 'court',
  collar: 'dollar',
  cuddle: 'puddle',
  denial: 'trial',
  edging: 'pledging',
  filthy: 'guilty',
  floor: 'four',
  gag: 'bag',
  hard: 'card',
  kneeling: 'feeling',
  live: 'give',
  makeout: 'takeout',
  mature: 'nature',
  moaning: 'groaning',
  owner: 'boner',
  pair: 'pear',
  pause: 'cause',
  pillow: 'willow',
  pressed: 'rested',
  private: 'pirate',
  rough: 'tough',
  session: 'question',
  silent: 'violent',
  smirk: 'kirk',
  soft: 'loft',
  spooning: 'tuning',
  stare: 'care',
  stiff: 'cliff',
  stop: 'top',
  sweat: 'threat',
  timer: 'climber',
  toto: 'moto',
  trust: 'rust',
  vanilla: 'gorilla',
  voice: 'choice',
  whisper: 'sister',
  wink: 'pink',
  yansh: 'ranch',
  yellow: 'mellow',
  zaddy: 'daddy'
};

function build(difficulty, rows) {
  const out = [];
  const seen = new Set();
  for (const row of rows) {
    const [word, category, hint, synonymHint, e1, e2] = row;
    const key = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!key || key.length < 3 || seen.has(key)) continue;
    seen.add(key);
    out.push({
      word: key,
      category,
      hint,
      synonymHint,
      soundAlikeHint: SOUND_ALIKES[key] || null,
      extraHints: [e1, e2].filter(Boolean),
      difficulty,
    });
  }
  return out;
}

export const HANGMAN_DIFFICULTIES = Object.freeze(['easy', 'normal', 'hard', 'extreme', 'mixed']);

export const WORDS_BY_DIFFICULTY = Object.freeze({
  easy: build('easy', POOL_EASY),
  normal: build('normal', POOL_NORMAL),
  hard: build('hard', POOL_HARD),
  extreme: build('extreme', POOL_EXTREME),
});

export const WORDS = Object.freeze([
  ...WORDS_BY_DIFFICULTY.easy,
  ...WORDS_BY_DIFFICULTY.normal,
  ...WORDS_BY_DIFFICULTY.hard,
  ...WORDS_BY_DIFFICULTY.extreme,
]);

export function getHangmanPool(difficulty = 'mixed') {
  const grade = String(difficulty || 'mixed').toLowerCase();
  if (grade === 'mixed' || grade === 'all' || !grade) return WORDS;
  return WORDS_BY_DIFFICULTY[grade] || WORDS;
}

export function getHangmanBankCounts() {
  return {
    easy: WORDS_BY_DIFFICULTY.easy.length,
    normal: WORDS_BY_DIFFICULTY.normal.length,
    hard: WORDS_BY_DIFFICULTY.hard.length,
    extreme: WORDS_BY_DIFFICULTY.extreme.length,
    mixed: WORDS.length,
  };
}

export default WORDS;
