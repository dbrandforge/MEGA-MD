import { SEEDS_A } from './hangmanSeedsA.js';
import { SEEDS_B } from './hangmanSeedsB.js';
import { SEEDS_C } from './hangmanSeedsC.js';
import { SEEDS_D } from './hangmanSeedsD.js';
import { NEW_EASY } from './hangmanNew_easy.js';
import { NEW_NORMAL } from './hangmanNew_normal.js';
import { NEW_HARD } from './hangmanNew_hard.js';
import { NEW_EXTREME_1 } from './hangmanNew_extreme_1.js';
import { NEW_EXTREME_2 } from './hangmanNew_extreme_2.js';
import { NEW_EXTREME_3 } from './hangmanNew_extreme_3.js';
import { NEW_EXTREME_4 } from './hangmanNew_extreme_4.js';
import { NEW_EASY_B2_1 } from './hangmanNew_easy_b2_1.js';
import { NEW_EASY_B2_2 } from './hangmanNew_easy_b2_2.js';
import { NEW_NORMAL_B2_1 } from './hangmanNew_normal_b2_1.js';
import { NEW_NORMAL_B2_2 } from './hangmanNew_normal_b2_2.js';
import { NEW_HARD_B2_1 } from './hangmanNew_hard_b2_1.js';
import { NEW_EXTREME_B2_1 } from './hangmanNew_extreme_b2_1.js';
import { NEW_EXTREME_B2_2 } from './hangmanNew_extreme_b2_2.js';
import { STREET_BAN, STREET_ADD, streetifyEntry, entryHasStreetSignal } from './hangmanStreetReplace.js';
import { STREET_HEADS } from './hangmanStreetHeads.js';
import { applyStreetHeads } from './hangmanStreetHeadsApply.js';

const SOUND_ALIKES = {
  aftercare: 'affair', arousal: 'carousal', beg: 'leg', biting: 'fighting',
  breathless: 'restless', caught: 'court', collar: 'dollar', cuddle: 'puddle',
  denial: 'trial', edging: 'pledging', filthy: 'guilty', floor: 'four', gag: 'bag',
  hard: 'card', kneeling: 'feeling', live: 'give', makeout: 'takeout', mature: 'nature',
  moaning: 'groaning', owner: 'boner', pair: 'pear', pause: 'cause', pillow: 'willow',
  pressed: 'rested', private: 'pirate', rough: 'tough', session: 'question', silent: 'violent',
  smirk: 'kirk', soft: 'loft', spooning: 'tuning', stare: 'care', stiff: 'cliff', stop: 'top',
  sweat: 'threat', timer: 'climber', toto: 'moto', trust: 'rust', vanilla: 'gorilla',
  voice: 'choice', whisper: 'sister', wink: 'pink', yansh: 'ranch', yellow: 'mellow', zaddy: 'daddy'
};

const OBSCURE = new Set(['ahegao','bukkake','dacryphilia','breedingkink','anilingusx','anilingus','felching','fisting']);

function assignDifficulty(key, category) {
  const L = key.length;
  const cat = String(category || '');
  if (OBSCURE.has(key) || L >= 12) return 'extreme';
  if (L >= 11 || (L >= 9 && ['Kink','Digital','Degrade','Toys'].includes(cat))) return 'extreme';
  if (L >= 9 || ['Kink','Digital','Degrade','Toys'].includes(cat)) return 'hard';
  if (L <= 5 && ['Sex','Acts','Response','Play'].includes(cat)) return 'easy';
  if (L <= 6) return 'easy';
  if (L <= 8) return 'normal';
  return 'hard';
}

function safeClue(value, key, fallback) {
  const clue = String(value || '').trim();
  const letters = clue.toLowerCase().replace(/[^a-z]/g, '');
  return key && letters.includes(key) ? fallback : clue;
}

function buildFromRows(rows) {
  const out = [];
  const seen = new Set();
  for (const row of rows) {
    const [word, category, hint, synonymHint, e1, e2] = row;
    const key = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!key || key.length < 3 || seen.has(key)) continue;
    seen.add(key);
    const categoryLabel = String(category || 'this category');
    out.push({
      word: key, category,
      hint: safeClue(hint, key, 'A clue connected to ' + categoryLabel + ', without naming the answer.'),
      synonymHint: safeClue(synonymHint, key, 'A related term in the same category.'),
      soundAlikeHint: safeClue(SOUND_ALIKES[key], key, '') || null,
      extraHints: [e1, e2].filter(Boolean).map(value => safeClue(value, key, 'Another clue connected to ' + categoryLabel + '.')),
      difficulty: assignDifficulty(key, category)
    });
  }
  return { entries: out, seen };
}

function addNew(rows, difficulty, seen) {
  const extra = [];
  for (const row of rows) {
    const [word, category, hint, synonymHint, e1, e2] = row;
    const key = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!key || key.length < 3 || seen.has(key)) continue;
    seen.add(key);
    const categoryLabel = String(category || 'this category');
    extra.push({
      word: key, category,
      hint: safeClue(hint, key, 'A clue connected to ' + categoryLabel + ', without naming the answer.'),
      synonymHint: safeClue(synonymHint, key, 'A related term in the same category.'),
      soundAlikeHint: safeClue(SOUND_ALIKES[key], key, '') || null,
      extraHints: [e1, e2].filter(Boolean).map(value => safeClue(value, key, 'Another clue connected to ' + categoryLabel + '.')),
      difficulty
    });
  }
  return extra;
}

const base = buildFromRows([...SEEDS_A, ...SEEDS_B, ...SEEDS_C, ...SEEDS_D]);
const seen = new Set(base.seen);
const by = { easy: [], normal: [], hard: [], extreme: [] };
for (const entry of base.entries) by[entry.difficulty].push(entry);
by.easy.push(...addNew([...NEW_EASY, ...NEW_EASY_B2_1, ...NEW_EASY_B2_2], 'easy', seen));
by.normal.push(...addNew([...NEW_NORMAL, ...NEW_NORMAL_B2_1, ...NEW_NORMAL_B2_2], 'normal', seen));
by.hard.push(...addNew([...NEW_HARD, ...NEW_HARD_B2_1], 'hard', seen));
by.extreme.push(...addNew([...NEW_EXTREME_1, ...NEW_EXTREME_2, ...NEW_EXTREME_3, ...NEW_EXTREME_4, ...NEW_EXTREME_B2_1, ...NEW_EXTREME_B2_2], 'extreme', seen));

for (const grade of Object.keys(by)) {
  by[grade] = by[grade].filter(entry => !STREET_BAN.has(entry.word));
}
for (const row of STREET_ADD) {
  const [word, category, hint, synonymHint, e1, e2, difficulty] = row;
  const key = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
  if (!key || key.length < 3 || seen.has(key)) continue;
  if (!by[difficulty]) continue;
  seen.add(key);
  const categoryLabel = String(category || 'this category');
  by[difficulty].push({
    word: key, category,
    hint: safeClue(hint, key, 'A clue connected to ' + categoryLabel + ', without naming the answer.'),
    synonymHint: safeClue(synonymHint, key, 'A related term in the same category.'),
    soundAlikeHint: safeClue(SOUND_ALIKES[key], key, '') || null,
    extraHints: [e1, e2].filter(Boolean).map(value => safeClue(value, key, 'Another clue connected to ' + categoryLabel + '.')),
    difficulty
  });
}

// Prefer pure Naija answer WORDS (>=80%)
applyStreetHeads(by, STREET_HEADS, SOUND_ALIKES);

const clueLetters = value => String(value || '').toLowerCase().replace(/[^a-z]/g, '');
function enforceAnswerHidden(entry) {
  const word = entry.word;
  const safe = (value, fallback) => clueLetters(value).includes(word) ? fallback : value;
  return {
    ...entry,
    hint: safe(entry.hint, 'A clue connected to the category without naming the answer.'),
    synonymHint: safe(entry.synonymHint, 'A related term in the same category.'),
    extraHints: (entry.extraHints || []).map((value, index) =>
      safe(value, index === 0 ? 'Another clue connected to the category.' : 'A related clue in the same category.')
    )
  };
}
for (const grade of Object.keys(by)) {
  by[grade] = by[grade].map(entry => enforceAnswerHidden(streetifyEntry(entry)));
}

export const HANGMAN_DIFFICULTIES = Object.freeze(['easy', 'normal', 'hard', 'extreme', 'mixed']);
export const WORDS_BY_DIFFICULTY = Object.freeze({
  easy: Object.freeze(by.easy),
  normal: Object.freeze(by.normal),
  hard: Object.freeze(by.hard),
  extreme: Object.freeze(by.extreme)
});
export const WORDS = Object.freeze([
  ...WORDS_BY_DIFFICULTY.easy,
  ...WORDS_BY_DIFFICULTY.normal,
  ...WORDS_BY_DIFFICULTY.hard,
  ...WORDS_BY_DIFFICULTY.extreme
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
    mixed: WORDS.length
  };
}
export default WORDS;

export { isNaijaHead } from './hangmanStreetHeadsApply.js';
export { STREET_HEADS } from './hangmanStreetHeads.js';
export { STREET_ADD } from './hangmanStreetReplace.js';
