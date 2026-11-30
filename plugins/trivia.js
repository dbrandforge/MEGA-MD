import store from '../lib/lightweight_store.js';
import { scheduleGameSessionCallback } from '../lib/gameSessionCallback.js';
import { scheduleGameRoundContinuation } from '../lib/gameRoundContinuation.js';
import { isFeatureGroup } from '../lib/featureGroups.js';
import { isGameAllowed } from './daylock.js';
import isAdmin from '../lib/isAdmin.js';
import { startNoParticipationGrace, hasNoParticipation, isNoParticipationGraceExpired } from '../lib/gameTimeouts.js';
import { NIGERIA_TRIVIA, TRIVIA_CATEGORIES } from '../data/nigeriaTrivia.js';
import { sendGroupAll } from '../lib/groupMentions.js';

const STATE_KEY = 'triviaArenaV2';
const LEGACY_STATE_KEY = 'triviaGame';
const LEGACY_IMPORTED_KEY = 'triviaLegacyImportedV2';
const RECORD_KEY = 'triviaRecords';
const QUESTIONS_PER_MATCH = 10;
const ANSWER_WINDOW_MS = 20000;
export const TRIVIA_DIFFICULTY_SECONDS = Object.freeze({ easy: 20, normal: 25, medium: 25, hard: 35, expert: 45, extreme: 45 });
const MIXED_QUESTION_COUNTS = Object.freeze({ easy: 20, normal: 15, hard: 12, expert: 10, extreme: 10 });
const CATEGORY_QUESTION_COUNTS = Object.freeze({ easy: 15, normal: 13, hard: 10, expert: 8, extreme: 8 });
const CATEGORY_ALIASES = {
  football: ['sports', 'football'], movies: ['nollywood', 'movies', 'film', 'hollywood', 'bollywood', 'animation', 'series', 'entertainment'],
  lifestyle: ['everyday', 'lifestyle'], technology: ['tech', 'technology'],
  nigeria: ['nigeria'], music: ['music'], geography: ['geography'],
  history: ['history'], culture: ['culture'], food: ['food'], business: ['business'],
  science: ['science'], gaming: ['gaming'], literature: ['literature'],
  'current-affairs': ['current-affairs'], forge: ['forge']
};
const DIFFICULTIES = ['easy', 'normal', 'hard', 'expert', 'extreme'];
const MATCH_EXPIRY_MS = 45 * 60 * 1000;
const timers = new Map();
const nextTimers = new Map();
const chatLocks = new Map();
async function withChatLock(chatId, task) {
  const previous = chatLocks.get(chatId) || Promise.resolve();
  let release;
  const current = new Promise(resolve => { release = resolve; });
  const queued = previous.then(() => current);
  chatLocks.set(chatId, queued);
  await previous;
  try { return await task(); }
  finally {
    release();
    if (chatLocks.get(chatId) === queued) chatLocks.delete(chatId);
  }
}

const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase()
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const mention = jid => '@' + String(jid || '').split('@')[0].split(':')[0];
const shuffle = values => {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

export { NIGERIA_TRIVIA, TRIVIA_CATEGORIES };

const TRIVIA_COMMAND_ALIASES = Object.freeze({
  all: 'mixed', sports: 'football', film: 'movies',
  nollywood: 'movies', hollywood: 'movies', bollywood: 'movies',
  animation: 'movies', series: 'movies', entertainment: 'movies',
  everyday: 'lifestyle', tech: 'technology'
});

export function normalizeTriviaCategory(value) {
  const raw = String(value || '').toLowerCase().trim();
  const category = TRIVIA_COMMAND_ALIASES[raw] || raw;
  return category === 'mixed' || Object.hasOwn(CATEGORY_ALIASES, category) ? category : null;
}

function questionMatchesCategory(question, category = 'mixed') {
  if (!category || category === 'all' || category === 'mixed') return true;
  if (category === 'nigeria') return String(question.id || '').startsWith('ng') || question.region === 'nigeria';
  return (CATEGORY_ALIASES[category] || [category]).includes(question.category);
}
export function shouldEndTriviaForNoParticipation(answers = {}) {
  return hasNoParticipation(answers);
}
function normalizeDifficulty(value) { return value === 'medium' ? 'normal' : value || null; }
function questionMatchesDifficulty(question, difficulty = null) {
  return !difficulty || normalizeDifficulty(question.difficulty) === normalizeDifficulty(difficulty);
}
export function secondsForQuestion(question, selectedDifficulty) {
  const selected = normalizeDifficulty(selectedDifficulty);
  const grade = TRIVIA_DIFFICULTY_SECONDS[selected] ? selected : normalizeDifficulty(question.difficulty);
  return TRIVIA_DIFFICULTY_SECONDS[grade] || 30;
}
export function getAvailableTriviaQuestions(category = 'mixed', difficulty = null, usedIds = []) {
  const used = new Set(usedIds);
  return NIGERIA_TRIVIA.filter(q => questionMatchesCategory(q, category) &&
    questionMatchesDifficulty(q, difficulty) && !used.has(q.id));
}
export function getTriviaQuestionCount(category = 'mixed', difficulty = null) {
  return getAvailableTriviaQuestions(category, difficulty).length;
}
export function getTriviaMatchQuestionCount(category = 'mixed', difficulty = null) {
  const grade = normalizeDifficulty(difficulty);
  if (!grade) return QUESTIONS_PER_MATCH;
  const counts = category === 'mixed' ? MIXED_QUESTION_COUNTS : CATEGORY_QUESTION_COUNTS;
  return counts[grade] || QUESTIONS_PER_MATCH;
}

async function importLegacyGame(chatId, { allowResume = false } = {}) {
  const imported = await store.getSettingOrThrow(chatId, LEGACY_IMPORTED_KEY);
  if (imported) return null;
  const legacy = allowResume && store.getSettingForGameResume
    ? await store.getSettingForGameResume(chatId, LEGACY_STATE_KEY)
    : await store.getSettingOrThrow(chatId, LEGACY_STATE_KEY);
  const now = Date.now();
  if (legacy?.active && legacy.questionMessageId && Array.isArray(legacy.options) &&
      legacy.question && legacy.answer && (!legacy.expiresAt || legacy.expiresAt > now)) {
    const answerIndex = legacy.options.findIndex(option => normalize(option) === normalize(legacy.answer));
    const participants = Object.fromEntries(Object.keys(legacy.attempts || {}).map(jid => [jid, true]));
    const migrated = {
      active: true,
      category: 'all',
      difficulty: ['easy', 'medium', 'hard'].includes(legacy.difficulty) ? legacy.difficulty : null,
      round: 1,
      totalRounds: QUESTIONS_PER_MATCH,
      scores: legacy.scores || {},
      answers: {},
      participants,
      usedQuestions: [],
      questionId: 'legacy-open-trivia',
      categoryName: legacy.categoryName || 'General Knowledge',
      question: legacy.question,
      options: legacy.options,
      answerIndex,
      answer: legacy.answer,
      questionMessageId: legacy.questionMessageId,
      roundStartedAt: now,
      closesAt: now + ANSWER_WINDOW_MS,
      roundToken: `legacy-${now}`,
      questionClosed: false,
      matchExpiresAt: now + MATCH_EXPIRY_MS,
      startedAt: legacy.startedAt || now,
      migratedFromLegacy: true
    };
    await saveGame(chatId, migrated);
    await store.saveSettingVerified(chatId, LEGACY_IMPORTED_KEY, { importedAt: now, mode: 'active-session' });
    return migrated;
  }
  if (legacy?.scores && Object.keys(legacy.scores).length) {
    const records = (await store.getSettingOrThrow(chatId, RECORD_KEY)) || {};
    for (const [jid, score] of Object.entries(legacy.scores)) {
      const previous = records[jid] || { points: 0, matches: 0, wins: 0 };
      records[jid] = {
        ...previous,
        points: (previous.points || 0) + Number(score || 0),
        legacyPoints: (previous.legacyPoints || 0) + Number(score || 0)
      };
    }
    await store.saveSettingVerified(chatId, RECORD_KEY, records);
  }
  await store.saveSettingVerified(chatId, LEGACY_IMPORTED_KEY, { importedAt: now, mode: 'scores-only' });
  return null;
}

async function readGame(chatId, { allowResume = false } = {}) {
  let game = allowResume && store.getSettingForGameResume
    ? await store.getSettingForGameResume(chatId, STATE_KEY)
    : await store.getSettingOrThrow(chatId, STATE_KEY);
  if (!game?.active) game = await importLegacyGame(chatId, { allowResume });
  if (allowResume && game?.active) await saveGame(chatId, game);
  if (!game?.active) return null;
  // Let the persisted no-participation deadline win over the general match expiry after a restart.
  if (isNoParticipationGraceExpired(game)) return game;
  if (game.matchExpiresAt && game.matchExpiresAt <= Date.now()) {
    await store.saveSettingVerified(chatId, STATE_KEY, { ...game, active: false, endedAt: Date.now(), reason: 'expired' });
    clearTimer(chatId);
    return null;
  }
  return game;
}
async function saveGame(chatId, game) {
  if (!await store.saveSettingVerified(chatId, STATE_KEY, game)) throw new Error('Trivia state could not be persisted.');
}
function clearTimer(chatId) {
  const timer = timers.get(chatId);
  if (timer) clearTimeout(timer);
  timers.delete(chatId);
  const next = nextTimers.get(chatId);
  if (next) clearTimeout(next);
  nextTimers.delete(chatId);
}
function formatScores(scores, limit = 5) {
  return Object.entries(scores || {}).sort((a, b) => b[1] - a[1]).slice(0, limit)
    .map(([jid, score], i) => `${i + 1}. ${mention(jid)} — ${score} pts`);
}
function getQuestion(game) {
  const used = new Set(game.usedQuestions || []);
  const pool = getAvailableTriviaQuestions(game.category, game.difficulty, [...used]);
  if (!pool.length) throw new Error('No unused questions remain for this category and grade.');
  const source = pool[Math.floor(Math.random() * pool.length)];
  game.usedQuestions = [...used, source.id];
  const choices = shuffle(source.options.map((text, index) => ({ text, correct: index === source.answer })));
  return {
    questionId: source.id, categoryName: source.category,
    questionDifficulty: normalizeDifficulty(source.difficulty), question: source.question,
    options: choices.map(item => item.text),
    answerIndex: choices.findIndex(item => item.correct),
    answer: choices.find(item => item.correct).text,
    answerSeconds: secondsForQuestion(source, game.difficulty)
  };
}
function renderQuestion(game) {
  return [
    '🎮 *FORGE GUARD — TRIVIA ARENA*',
    `📚 ${game.categoryName.toUpperCase()} · ${(game.questionDifficulty || game.difficulty || 'MIXED').toUpperCase()}`,
    `*QUESTION ${game.round}/${game.totalRounds}*`,
    '',
    game.question,
    '',
    ...game.options.map((option, i) => `${String.fromCharCode(65 + i)}. ${option}`),
    '',
    `⏱️ ${game.answerSeconds || 30} seconds. Reply directly with A, B, C, D or the full answer.`,
    'One answer per player. Results are revealed when the timer closes.',
    `🏆 ${formatScores(game.scores, 3).join(' | ') || 'No scores yet'}`
  ].join('\n');
}

async function saveMatchRecords(chatId, game) {
  const records = (await store.getSettingOrThrow(chatId, RECORD_KEY)) || {};
  const playerIds = new Set([...Object.keys(game.participants || {}), ...Object.keys(game.scores || {})]);
  for (const jid of playerIds) {
    const score = game.scores?.[jid] || 0;
    const old = records[jid] || { points: 0, matches: 0, wins: 0 };
    records[jid] = {
      ...old,
      points: (old.points || 0) + score,
      matches: (old.matches || 0) + 1,
      wins: (old.wins || 0) + (jid === game.winner ? 1 : 0),
      lastScore: score,
      lastPlayedAt: Date.now()
    };
  }
  if (!await store.saveSettingVerified(chatId, RECORD_KEY, records)) throw new Error('Trivia leaderboard could not be persisted.');
  return records;
}

async function endMatch(sock, chatId, game, reason = 'completed', quoted) {
  clearTimer(chatId);
  game.active = false;
  game.endedAt = Date.now();
  game.reason = reason;
  const ranking = Object.entries(game.scores || {}).sort((a, b) => b[1] - a[1]);
  game.winner = ranking[0]?.[0] || null;
  await saveGame(chatId, game);
  await saveMatchRecords(chatId, game);
  await sendGroupAll(sock, chatId, `🏁 *TRIVIA ARENA — ${reason === 'completed' ? 'MATCH COMPLETE' : reason === 'no-participation' ? 'MATCH ENDED: NO PARTICIPATION' : 'MATCH ENDED'}*\n\n${reason === 'no-participation' ? 'Nobody submitted an answer. After the five-minute waiting period, this match ended automatically.\n\n' : ''}${formatScores(game.scores, 10).join('\n') || 'No points were scored.'}\n\n🏆 Champion: ${game.winner ? mention(game.winner) : 'No winner'}`, { mentions: ranking.map(([jid]) => jid) }, quoted ? { quoted } : undefined);
}

async function closeQuestion(sock, chatId, roundToken, reason = 'timeout') {
  return withChatLock(chatId, async () => {
    const game = await readGame(chatId);
    if (!game || game.roundToken !== roundToken || game.questionClosed) return false;
    clearTimer(chatId);
    game.questionClosed = true;
    const correctPlayers = [];
    const answerRows = Object.entries(game.answers || {});
    for (const [jid, answer] of answerRows) {
      if (!answer.correct) continue;
      const elapsed = Math.max(0, answer.answeredAt - game.roundStartedAt);
      const roundWindow = Math.max(1, (game.answerSeconds || 30) * 1000);
      const speedBonus = Math.max(0, Math.floor(5 * (1 - elapsed / roundWindow)));
      const points = 10 + speedBonus;
      game.scores[jid] = (game.scores[jid] || 0) + points;
      correctPlayers.push({ jid, points });
    }
    correctPlayers.sort((a, b) => b.points - a.points);
    const noParticipation = shouldEndTriviaForNoParticipation(game.answers);
    if (noParticipation) Object.assign(game, startNoParticipationGrace(game));
    await saveGame(chatId, game);
    const winners = correctPlayers.map(item => item.jid);
    const result = correctPlayers.length
      ? correctPlayers.map(item => `✅ ${mention(item.jid)} +${item.points}`).join('\n')
      : 'No correct answers this round.';
    await sendGroupAll(sock, chatId, `⏱️ *QUESTION ${game.round} CLOSED*\n\nCorrect answer: *${game.answer}*\n\n${result}\n\n${answerRows.length} player(s) submitted.`, { mentions: winners });
    if (noParticipation) {
      await sendGroupAll(sock, chatId, '⏸️ *TRIVIA ARENA ON HOLD*\n\nNobody submitted an answer for this question. The match is paused for *5 minutes*. No new question will be generated during this period.\n\nThe match will end automatically when the five-minute hold expires.');
      armTimer(sock, chatId, game);
      return true;
    }
    if (game.round >= game.totalRounds) {
      await endMatch(sock, chatId, game, 'completed');
      return true;
    }
    scheduleGameRoundContinuation({
      sock,
      chatId,
      roundToken,
      nextTimers,
      withChatLock,
      readGame: () => readGame(chatId),
      postNextQuestion: latest => postNextQuestion(sock, chatId, latest),
      onError: error => console.error('[TRIVIA] Next-question continuation failed:', error.stack || error)
    });
    return true;
  });
}

function armTimer(sock, chatId, game) {
  if (!game?.active || timers.has(chatId)) return;
  const token = game.roundToken;
  if (game.questionClosed && game.noParticipationExpiresAt) {
    const delay = Math.max(0, game.noParticipationExpiresAt - Date.now());
    timers.set(chatId, scheduleGameSessionCallback(sock, () => withChatLock(chatId, async () => {
      const latest = await readGame(chatId);
      if (!latest || latest.roundToken !== token || !latest.questionClosed || !latest.noParticipationExpiresAt || latest.noParticipationExpiresAt > Date.now()) return;
      await endMatch(sock, chatId, latest, 'no-participation');
    }).catch(error => console.error('[TRIVIA] No-participation timer error:', error.stack || error)), delay));
    return;
  }
  if (game.questionClosed || !game.closesAt) return;
  const delay = Math.max(0, game.closesAt - Date.now());
  timers.set(chatId, scheduleGameSessionCallback(sock, () => closeQuestion(sock, chatId, token).catch(error => console.error('[TRIVIA] Timer error:', error.stack || error)), delay));
}

async function postNextQuestion(sock, chatId, game) {
  game.round += 1;
  game.questionClosed = false;
  game.roundStartedAt = Date.now();
  game.answers = {};
  Object.assign(game, getQuestion(game));
  game.closesAt = game.roundStartedAt + (game.answerSeconds * 1000);
  game.roundToken = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  const sent = await sendGroupAll(sock, chatId, renderQuestion(game));
  game.questionMessageId = sent?.key?.id || null;
  await saveGame(chatId, game);
  armTimer(sock, chatId, game);
}

function parseAnswer(raw, game) {
  const value = normalize(raw);
  const letter = ['a', 'b', 'c', 'd'].indexOf(value);
  if (letter >= 0) return letter === game.answerIndex;
  return value === normalize(game.answer);
}

function mentionBot(sock, message) {
  const botNumber = String(sock.user?.id || '').split(':')[0].split('@')[0];
  const mentions = message.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  return mentions.some(jid => String(jid).split(':')[0].split('@')[0] === botNumber);
}

export async function handleTriviaContinuity(sock, chatId, message, senderId) {
  if (!chatId?.endsWith('@g.us') || message?.key?.fromMe || !isFeatureGroup(chatId)) return false;
  const contextInfo = message.message?.extendedTextMessage?.contextInfo || message.message?.imageMessage?.contextInfo || {};
  const replied = !!contextInfo.stanzaId;
  const tagged = mentionBot(sock, message);
  const body = String(message.message?.conversation || message.message?.extendedTextMessage?.text ||
    message.message?.imageMessage?.caption || message.message?.videoMessage?.caption || '').trim();
  const canResume = /^(next|continue)$/i.test(body);
  // Most group messages are neither answers nor explicit resume requests.
  // Avoid reading the persisted Trivia state for those messages.
  if (!canResume && !replied && !tagged) return false;
  const pendingGame = await readGame(chatId);
  if (!pendingGame) return false;
  armTimer(sock, chatId, pendingGame);
  if (/^(next|continue)$/i.test(body) && pendingGame.questionClosed && pendingGame.noParticipationExpiresAt) {
    const resumed = await withChatLock(chatId, async () => {
      const game = await readGame(chatId);
      if (!game || !game.active || !game.questionClosed || !game.noParticipationExpiresAt) return false;
      if (Date.now() >= game.noParticipationExpiresAt) {
        await endMatch(sock, chatId, game, 'no-participation', message);
        return true;
      }
      const access = await isGameAllowed(chatId, 'trivia');
      if (!access.ok) {
        await sock.sendMessage(chatId, { text: access.msg }, { quoted: message });
        return true;
      }
      clearTimer(chatId);
      delete game.noParticipationExpiresAt;
      game.questionClosed = false;
      await saveGame(chatId, game);
      await postNextQuestion(sock, chatId, game);
      return true;
    });
    return resumed;
  }
  if (!replied && !tagged) return false;
  const result = await withChatLock(chatId, async () => {
    const game = await readGame(chatId);
    if (!game) return false;
    armTimer(sock, chatId, game);
    const isCurrentQuestion = !!(contextInfo.stanzaId && game.questionMessageId && contextInfo.stanzaId === game.questionMessageId);
    if (!isCurrentQuestion && !tagged) return false;
    const access = await isGameAllowed(chatId, 'trivia');
    if (!access.ok) {
      await sock.sendMessage(chatId, { text: access.msg }, { quoted: message });
      return true;
    }
    if (tagged && !isCurrentQuestion) return { handled: true, closeToken: game.roundToken, reason: 'skipped' };
    if (game.questionClosed || Date.now() >= game.closesAt) {
      return { handled: true, closeToken: game.roundToken, reason: 'timeout' };
    }
    const sender = senderId || message.key.participant;
    if (!sender) return true;
    if (game.answers?.[sender]) {
      await sock.sendMessage(chatId, { text: 'Your answer for this question has already been submitted.' }, { quoted: message });
      return true;
    }
    const raw = message.message?.conversation || message.message?.extendedTextMessage?.text ||
      message.message?.imageMessage?.caption || message.message?.videoMessage?.caption || '';
    if (!raw.trim()) return true;
    game.answers = game.answers || {};
    game.answers[sender] = { correct: parseAnswer(raw, game), submitted: normalize(raw), answeredAt: Date.now() };
    game.participants = game.participants || {};
    game.participants[sender] = true;
    await saveGame(chatId, game);
    await sock.sendMessage(chatId, {
      text: `📝 Answer received, ${mention(sender)}. Results will be revealed when the timer closes.`,
      mentions: [sender]
    }, { quoted: message });
    return true;
  });
  if (result?.closeToken) await closeQuestion(sock, chatId, result.closeToken, result.reason);
  return result === true || !!result?.handled;
}

async function canEnd(sock, chatId, senderId, context, message, game) {
  let admin = !!(context.isSenderAdmin || context.senderIsOwnerOrSudo || context.isOwnerOrSudoCheck || message.key.fromMe);
  if (!admin) {
    try { admin = !!(await isAdmin(sock, chatId, senderId)).isSenderAdmin; } catch {}
  }
  return admin || !!game.participants?.[senderId];
}

export async function resumeTriviaGame(sock, chatId, message, channelInfo = {}) {
  const access = await isGameAllowed(chatId, 'trivia');
  if (!access.ok) {
    await sock.sendMessage(chatId, { text: access.msg, ...channelInfo }, message ? { quoted: message } : {});
    return true;
  }
  const result = await withChatLock(chatId, async () => {
    const game = await readGame(chatId, { allowResume: true });
    if (!game?.active) {
      await sock.sendMessage(chatId, { text: 'There is no resumable Trivia match in this process.', ...channelInfo }, message ? { quoted: message } : {});
      return true;
    }
    clearTimer(chatId);
    if (game.questionClosed && game.noParticipationExpiresAt) {
      armTimer(sock, chatId, game);
      await sock.sendMessage(chatId, { text: `Trivia is on its five-minute no-participation hold. Question ${game.round}/${game.totalRounds}; use .trivia status to check the remaining time.`, ...channelInfo }, message ? { quoted: message } : {});
      return true;
    }
    if (game.questionClosed) {
      if (game.round >= game.totalRounds) {
        await endMatch(sock, chatId, game, 'completed', message);
        return true;
      }
      await postNextQuestion(sock, chatId, game);
      return true;
    }
    if (game.closesAt <= Date.now()) return { closeToken: game.roundToken };
    const sent = await sendGroupAll(sock, chatId, renderQuestion(game));
    game.questionMessageId = sent?.key?.id || null;
    await saveGame(chatId, game);
    armTimer(sock, chatId, game);
    return true;
  });
  if (result?.closeToken) await closeQuestion(sock, chatId, result.closeToken, 'resume-expired');
  return result === true || !!result?.closeToken;
}

export default {
  command: 'trivia',
  aliases: ['quiz'],
  category: 'games',
  description: 'Play worldwide multiplayer category and difficulty-based trivia.',
  usage: '.trivia | .trivia <category> [easy|normal|hard|expert] | .trivia mixed [grade] | .trivia status|score|stop',
  groupOnly: true,
  async handler(sock, message, args, context) {
    const { chatId, senderId, channelInfo } = context;
    if (!isFeatureGroup(chatId)) return sock.sendMessage(chatId, { text: 'Naija Trivia is available in the designated Forge Guard game groups.', ...channelInfo }, { quoted: message });
    const rawAction = String(args[0] || 'menu').toLowerCase();
    const access = await isGameAllowed(chatId, 'trivia');
    if (!['stop', 'end', 'status', 'score', 'scores', 'leaderboard', 'menu', 'help'].includes(rawAction) && !access.ok) {
      return sock.sendMessage(chatId, { text: access.msg, ...channelInfo }, { quoted: message });
    }
    if (['menu', 'help'].includes(rawAction)) {
      const menu = [
        '🎮 *FORGE GUARD — TRIVIA ARENA*',
        'Choose a category, then choose a grade.',
        '',
        '*CATEGORIES*',
        '🎵 Music: .trivia music',
        '⚽ Football: .trivia football',
        '🎬 Movies & Entertainment: .trivia movies',
        '🌿 Lifestyle: .trivia lifestyle',
        '🌍 Geography: .trivia geography · 📜 History: .trivia history',
        '🎭 Culture: .trivia culture · 🍲 Food: .trivia food',
        '🔬 Science: .trivia science · 💻 Technology: .trivia technology',
        '💼 Business: .trivia business · 🎮 Gaming: .trivia gaming',
        '📚 Literature: .trivia literature · 🇳🇬 Nigeria: .trivia nigeria',
        '🗞️ Current Affairs: .trivia current-affairs',
        '🔥 FORGE: .trivia forge — branding, creative, marketing and business strategy',
        '',
        '*GRADES*',
        '🟢 Easy · 🔵 Normal · 🟠 Hard · 🔴 Expert',
        '',
        '*PLAY COMMANDS*',
        '.trivia music · .trivia music easy',
        '.trivia lifestyle normal · .trivia football hard',
        '.trivia movies expert · .trivia nollywood normal',
        '.trivia hollywood hard · .trivia current-affairs',
        '.trivia forge · .trivia forge expert',
        '.trivia mixed · .trivia mixed normal',
        '',
        '*MATCH CONTROLS*',
        '.trivia status · .trivia score · .trivia stop',
        '',
        'Everyone in the group can play. Reply directly to each question.',
        'Question time: Easy 20s · Normal 30s · Hard 45s · Expert 60s.',
        'If nobody submits an answer, the match holds for 5 minutes, then ends automatically.'
      ].join('\n');
      return sock.sendMessage(chatId, { text: menu, ...channelInfo }, { quoted: message });
    }
    let game = await readGame(chatId);
    if (game) armTimer(sock, chatId, game);
    if (['stop', 'end'].includes(rawAction)) {
      if (!game) return sock.sendMessage(chatId, { text: 'There is no active Trivia match.', ...channelInfo }, { quoted: message });
      if (!await canEnd(sock, chatId, senderId, context, message, game)) {
        return sock.sendMessage(chatId, { text: 'Only an admin can end the match until you have participated in a question.', ...channelInfo }, { quoted: message });
      }
      return endMatch(sock, chatId, game, 'stopped', message);
    }
    if (rawAction === 'status') {
      if (!game) return sock.sendMessage(chatId, { text: 'No active Trivia match. Start with *.trivia*.', ...channelInfo }, { quoted: message });
      const onHold = game.questionClosed && game.noParticipationExpiresAt;
      const statusText = onHold
        ? '🇳🇬 *TRIVIA ARENA STATUS*\nQuestion ' + game.round + '/' + game.totalRounds + '\nCategory: ' + game.category + '\nStatus: ON HOLD — no submissions\nMatch ends in: ' + Math.max(0, Math.ceil((game.noParticipationExpiresAt - Date.now()) / 1000)) + 's\nAnswers submitted: 0\n\n' + (formatScores(game.scores, 10).join('\n') || 'No scores yet.')
        : '🇳🇬 *TRIVIA ARENA STATUS*\nQuestion ' + game.round + '/' + game.totalRounds + '\nCategory: ' + game.category + '\nTime left: ' + Math.max(0, Math.ceil((game.closesAt - Date.now()) / 1000)) + 's\nAnswers submitted: ' + Object.keys(game.answers || {}).length + '\n\n' + (formatScores(game.scores, 10).join('\n') || 'No scores yet.');
      return sock.sendMessage(chatId, { text: statusText, ...channelInfo }, { quoted: message });
    }
    if (['score', 'scores', 'leaderboard'].includes(rawAction)) {
      const records = (await store.getSettingOrThrow(chatId, RECORD_KEY)) || {};
      const ranking = Object.entries(records).sort((a, b) => (b[1].points || 0) - (a[1].points || 0)).slice(0, 10);
      return sock.sendMessage(chatId, { text: `🏆 *TRIVIA ARENA — GROUP LEADERBOARD*\n\n${ranking.map(([jid, r], i) => `${i + 1}. ${mention(jid)} — ${r.points || 0} pts · ${r.wins || 0} wins`).join('\n') || 'No completed matches yet.'}`, mentions: ranking.map(([jid]) => jid), ...channelInfo }, { quoted: message });
    }
    if (game) return sock.sendMessage(chatId, { text: 'A Trivia match is already active. Reply to its question, or use *.trivia status*.', ...channelInfo }, { quoted: message });

    const startArgs = (rawAction === 'start' ? args.slice(1) : args).map(v => String(v).toLowerCase().trim());
    let category = 'mixed', difficulty = null;
    for (const raw of startArgs) {
      const normalizedCategory = normalizeTriviaCategory(raw);
      if (normalizedCategory) category = normalizedCategory;
      else if (DIFFICULTIES.includes(raw) || raw === 'medium') difficulty = normalizeDifficulty(raw);
      else return sock.sendMessage(chatId, {
        text: `⚠️ Unknown Trivia category or grade: *${raw}*. Use *.trivia* to view the available categories and grades.`,
        ...channelInfo
      }, { quoted: message });
    }
    const availableQuestions = getTriviaQuestionCount(category, difficulty);
    if (!availableQuestions) return sock.sendMessage(chatId, {
      text: `⚠️ No questions are currently available for *${category} / ${difficulty || 'mixed'}*. Choose another category or grade. Questions will never be recycled within a match.`,
      ...channelInfo
    }, { quoted: message });
    const totalRounds = Math.min(getTriviaMatchQuestionCount(category, difficulty), availableQuestions);
    game = {
      active: true, category, difficulty, round: 0, totalRounds,
      scores: {}, answers: {}, participants: {}, usedQuestions: [],
      startedBy: senderId, startedAt: Date.now(), matchExpiresAt: Date.now() + MATCH_EXPIRY_MS
    };
    await saveGame(chatId, game);
    await sendGroupAll(sock, chatId, `🎮 *TRIVIA ARENA MATCH STARTED*\n\nCategory: *${category.toUpperCase()}*\nDifficulty: *${(difficulty || 'MIXED').toUpperCase()}*\nQuestions: *${totalRounds}*\n\nEveryone can play. Each player gets one answer per question. Time is grade-based: Easy 20s, Normal 30s, Hard 45s, Expert 60s.\n\n*.trivia status* · *.trivia score* · *.trivia stop*`, channelInfo, { quoted: message });
    try {
      await postNextQuestion(sock, chatId, game);
    } catch (error) {
      game.active = false;
      game.endedAt = Date.now();
      game.reason = 'question-bank-error';
      await saveGame(chatId, game);
      return sock.sendMessage(chatId, { text: '⚠️ Trivia could not load a question for that selection. Choose another category or difficulty.', ...channelInfo }, { quoted: message });
    }
  }
};
