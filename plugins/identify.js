import store from '../lib/lightweight_store.js';
import { isGameAllowed } from './daylock.js';
import { GUESS_QUESTIONS, GUESS_DIFFICULTIES } from '../data/guessQuestions.js';
import { scheduleGameSessionCallback } from '../lib/gameSessionCallback.js';
import { sendGroupAll } from '../lib/groupMentions.js';
import { startNoParticipationGrace, hasNoParticipation } from '../lib/gameTimeouts.js';
import { getPickYourSinMessageContext } from '../lib/pickYourSinResponse.js';

const STATE_KEY = 'partyGame_identify';
const RECORD_KEY = 'identifyHighScores';
const HISTORY_KEY = 'identifyQuestionHistory';
const QUESTIONS_PER_SESSION = 15;
const queues = new Map();
const roundTimers = new Map();
const ROUND_MS = { easy: 20_000, normal: 30_000, hard: 45_000, extreme: 60_000 };
const mention = jid => '@' + String(jid || '').split('@')[0].split(':')[0];
const normalizeAnswer = value => String(value || '')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/&/g, ' and ')
  .replace(/[^a-z0-9 ]/g, ' ')
  .trim()
  .replace(/\s+/g, ' ');

function isSingleAdjacentTransposition(left, right) {
  if (left.length !== right.length) return false;
  const differences = [];
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) differences.push(index);
    if (differences.length > 2) return false;
  }
  return differences.length === 2
    && differences[1] === differences[0] + 1
    && left[differences[0]] === right[differences[1]]
    && left[differences[1]] === right[differences[0]];
}

function editDistance(left, right) {
  if (left === right) return 0;
  if (!left.length) return right.length;
  if (!right.length) return left.length;
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= right.length; j += 1) {
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1)
      );
    }
    previous = current;
  }
  return previous[right.length];
}

export function matchGuessAnswer(question, submitted) {
  const answer = normalizeAnswer(submitted);
  if (!answer || !question) return false;
  const accepted = [question.answer, ...(question.acceptedAnswers || [])]
    .map(normalizeAnswer).filter(Boolean);
  if (accepted.includes(answer) || accepted.some(candidate => answer.includes(' ' + candidate + ' ') || answer.startsWith(candidate + ' ') || answer.endsWith(' ' + candidate))) return true;
  if (answer.length < 5) return false;

  const maxDistance = answer.length >= 10 ? 2 : 1;
  let bestDistance = maxDistance + 1;
  for (const candidate of accepted) {
    if (candidate.length < 5 || Math.abs(candidate.length - answer.length) > maxDistance) continue;
    const rawDistance = editDistance(answer, candidate);
    const distance = rawDistance === 2 && isSingleAdjacentTransposition(answer, candidate) ? 1 : rawDistance;
    if (distance < bestDistance) bestDistance = distance;
  }
  // Every candidate here is a curated alias for the same canonical answer;
  // equal-distance matches across aliases are not competing survey answers.
  return bestDistance <= maxDistance;
}

function shuffle(values) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function withQueue(chatId, operation) {
  const previous = queues.get(chatId) || Promise.resolve();
  const current = previous.then(operation, operation);
  const tail = current.then(() => undefined, () => undefined);
  queues.set(chatId, tail);
  try { return await current; }
  finally { if (queues.get(chatId) === tail) queues.delete(chatId); }
}

async function readGame(chatId) {
  const result = await store.getSettingOrThrow(chatId, STATE_KEY);
  return result || null;
}

async function saveGame(chatId, game) {
  let saved = await store.saveSettingVerified(chatId, STATE_KEY, game);
  // Retry once so a transient Mongo write rejection does not silently lose a timed callback.
  if (!saved) saved = await store.saveSettingVerified(chatId, STATE_KEY, game);
  if (!saved) throw new Error('GUESS session could not be saved after retry.');
}

function currentQuestion(game) {
  return GUESS_QUESTIONS.find(question => question.id === game.questionIds[game.questionIndex]) || null;
}

function difficultyPoints(difficulty) {
  return ({ easy: 10, normal: 15, hard: 20, extreme: 25 })[difficulty] || 10;
}

export function renderClue(prompt) {
  const original = String(prompt || '').trim();
  if (/_{3,}|\bdash\b/i.test(original)) return original.replace(/\bdash\b/gi, '_____');
  const text = original.replace(/[?؟]+$/, '');
  let match;

  match = text.match(/^Which (.+?) (is|was|are|were) (.+)$/i);
  if (match) return 'The ' + match[1] + ' that ' + match[2].toLowerCase() + ' ' + match[3] + ' is _____.';
  match = text.match(/^Which (.+?) (.+)$/i);
  if (match) return 'The ' + match[1] + ' that ' + match[2] + ' is _____.';

  match = text.match(/^On what (date|day|year|month) does (.+?) ([a-z]+) (.+)$/i);
  if (match) {
    const verb = match[3].toLowerCase();
    const thirdPerson = /[^aeiou]y$/.test(verb) ? verb.slice(0, -1) + 'ies'
      : /(s|x|ch|sh|o)$/.test(verb) ? verb + 'es' : verb + 's';
    return 'The ' + match[1].toLowerCase() + ' on which ' + match[2] + ' ' + thirdPerson + ' ' + match[4] + ' is _____.';
  }
  match = text.match(/^On what (date|day|year|month) did (.+)$/i);
  if (match) return 'The ' + match[1].toLowerCase() + ' for this event is _____: ' + match[2] + '.';

  match = text.match(/^In which (?:Nigerian )?state (is|are) (.+?) located$/i);
  if (match) return 'The state where ' + match[2] + ' ' + match[1].toLowerCase() + ' located is _____.';
  match = text.match(/^In which (.+?) area is (.+?) located$/i);
  if (match) return 'The ' + match[1] + ' area where ' + match[2] + ' is located is _____.';
  match = text.match(/^In which (city|country|state) is (.+?) located$/i);
  if (match) return match[2] + ' is located in _____.';
  match = text.match(/^In which (city|country|state) is (.+)$/i);
  if (match) return match[2] + ' is in _____.';
  match = text.match(/^In (?:which|what) (year|date|month) did (.+)$/i);
  if (match) return 'The ' + match[1].toLowerCase() + ' for this event is _____: ' + match[2] + '.';
  match = text.match(/^In which (year|month|date) was (.+)$/i);
  if (match) return 'The ' + match[1].toLowerCase() + ' associated with this event is _____: ' + match[2] + '.';

  match = text.match(/^What are (.+)$/i);
  if (match) return 'The ' + match[1].replace(/^the\s+/i, '') + ' are _____.';
  match = text.match(/^What does (.+?) (symbolise|symbolize|represent|mean)$/i);
  if (match) return 'The ' + match[1].replace(/^the\s+/i, '') + ' ' + (match[2].toLowerCase() === 'mean' ? 'means' : match[2].toLowerCase() + 's') + ' _____.';
  match = text.match(/^What do (.+?) (symbolise|symbolize|represent|mean)$/i);
  if (match) return 'The ' + match[1].replace(/^the\s+/i, '') + ' ' + match[2].toLowerCase() + ' _____.';
  match = text.match(/^What (.+?) is (.+)$/i);
  if (match) return 'The ' + match[1] + ' ' + match[2] + ' is _____.';

  match = text.match(/^What is (.+?) commonly abbreviated as$/i);
  if (match) return match[1] + ' is commonly abbreviated as _____.';
  match = text.match(/^What is (.+?) called$/i);
  if (match) return match[1] + ' is called _____.';
  match = text.match(/^What is (.+)$/i);
  if (match) return match[1] + ' is _____.';
  match = text.match(/^What was (.+)$/i);
  if (match) return match[1] + ' was _____.';
  match = text.match(/^What (year|date|day|month) did (.+)$/i);
  if (match) return 'The ' + match[1].toLowerCase() + ' when ' + match[2] + ' was _____.';

  match = text.match(/^Who wrote (.+)$/i);
  if (match) return match[1] + ' was written by _____.';
  match = text.match(/^Who was (.+)$/i);
  if (match) return match[1] + ' was _____.';
  match = text.match(/^Who became (.+)$/i);
  if (match) return 'The person who became ' + match[1] + ' was _____.';
  match = text.match(/^Who (.+)$/i);
  if (match) return 'The person who ' + match[1].replace(/[.]$/, '') + ' is _____.';

  match = text.match(/^How many (.+?) make up (.+)$/i);
  if (match) return 'The number of ' + match[1] + ' in ' + match[2] + ' is _____.';
  match = text.match(/^How many (.+?) does (.+?) have$/i);
  if (match) return 'The number of ' + match[1] + ' in ' + match[2] + ' is _____.';
  match = text.match(/^How many (.+?) has (.+?) won (.+)$/i);
  if (match) return 'The number of ' + match[1] + ' ' + match[2] + ' has won ' + match[3] + ' is _____.';
  match = text.match(/^How many (.+?) were created in (.+)$/i);
  if (match) return 'The number of ' + match[1] + ' created in ' + match[2] + ' is _____.';
  match = text.match(/^Why (.+)$/i);
  if (match) return 'The reason ' + match[1] + ' is _____.';

  return 'Complete the statement: ' + text + ' — _____.';
}

function questionText(game) {
  const question = currentQuestion(game);
  if (!question) return 'The question bank has no question for this round.';
  const remaining = Math.max(0, Math.ceil((Number(game.closesAt || 0) - Date.now()) / 1000));
  return '🇳🇬 *FORGE GUARD — GUESS*\n'
    + 'Question *' + (game.questionIndex + 1) + '/' + QUESTIONS_PER_SESSION + '* · *' + game.difficulty.toUpperCase() + '*\n'
    + 'Time: *' + remaining + 's*\n\n'
    + renderClue(question.prompt)
    + '\n\n_Reply directly to this question with your guess. One submission per player. First correct answer wins._';
}

function scoreLines(scores, limit = 10) {
  const rows = Object.entries(scores || {}).sort((a, b) => b[1] - a[1]).slice(0, limit);
  return rows.length
    ? rows.map(([jid, points], index) => (index + 1) + '. ' + mention(jid) + ' — *' + points + '* pts').join('\n')
    : 'No points recorded yet.';
}

async function finishGame(sock, chatId, game, send, reason = 'completed') {
  if (roundTimers.has(chatId)) clearTimeout(roundTimers.get(chatId));
  roundTimers.delete(chatId);
  game.status = 'finished';
  game.finishedAt = Date.now();
  game.finishReason = reason;
  delete game.noParticipationExpiresAt;
  delete game.noParticipationMessageId;
  await saveGame(chatId, game);

  const records = await store.getSettingOrThrow(chatId, RECORD_KEY) || {};
  for (const [jid, score] of Object.entries(game.scores || {})) {
    const previous = records[jid] || {};
    records[jid] = {
      points: Number(previous.points || 0) + Number(score || 0),
      matches: Number(previous.matches || 0) + 1,
      bestScore: Math.max(Number(previous.bestScore || 0), Number(score || 0)),
      lastScore: Number(score || 0),
      lastPlayedAt: Date.now()
    };
  }
  if (!await store.saveSettingVerified(chatId, RECORD_KEY, records)) {
    throw new Error('GUESS leaderboard could not be saved.');
  }
  const noParticipation = reason === 'no-participation';
  return send((noParticipation ? '⏹️ *GUESS SESSION ENDED: NO PARTICIPATION*' : '🏁 *GUESS COMPLETE*')
    + (noParticipation ? '\n\nNobody replied with *next* during the five-minute waiting period. The session has ended automatically.' : '')
    + '\n\n' + scoreLines(game.scores)
    + '\n\nQuestions: *' + QUESTIONS_PER_SESSION + '* · Difficulty: *' + game.difficulty.toUpperCase() + '*');
}

export function getGuessQuestionBankStats() {
  const stats = { total: GUESS_QUESTIONS.length, byDifficulty: {}, byRegion: {}, byCategory: {} };
  for (const question of GUESS_QUESTIONS) {
    stats.byDifficulty[question.difficulty] = (stats.byDifficulty[question.difficulty] || 0) + 1;
    stats.byRegion[question.region] = (stats.byRegion[question.region] || 0) + 1;
    stats.byCategory[question.category] = (stats.byCategory[question.category] || 0) + 1;
  }
  return stats;
}

function roundDuration(game) {
  return ROUND_MS[game.difficulty] || ROUND_MS.easy;
}

async function postNextQuestion(sock, chatId, game, send = null, roundTokenOverride = null) {
  if (game.questionIndex >= QUESTIONS_PER_SESSION) {
    if (roundTimers.has(chatId)) clearTimeout(roundTimers.get(chatId));
    roundTimers.delete(chatId);
    await saveGame(chatId, game);
    const sendResult = send || (text => sendGroupAll(sock, chatId, text));
    return finishGame(sock, chatId, game, sendResult);
  }
  game.roundToken = roundTokenOverride || (String(Date.now()) + '-' + String(game.questionIndex) + '-' + Math.random().toString(36).slice(2,8));
  game.roundStartedAt = Date.now();
  game.roundDurationMs = roundDuration(game);
  game.closesAt = game.roundStartedAt + game.roundDurationMs;
  game.submittedBy = {};
  delete game.noParticipationExpiresAt;
  delete game.noParticipationMessageId;
  game.questionClosed = false;
  game.updatedAt = Date.now();
  await saveGame(chatId, game);
  const sent = await sendGroupAll(sock, chatId,
    '🔥 *GUESS — QUESTION ' + (game.questionIndex + 1) + '/' + QUESTIONS_PER_SESSION + '*\n'
    + 'Difficulty: *' + game.difficulty.toUpperCase() + '* · Time: *' + Math.ceil(game.roundDurationMs / 1000) + ' seconds*\n\n'
    + renderClue(currentQuestion(game)?.prompt || '') + '\n\n_Reply directly to this message with your guess. First correct answer wins._');
  game.questionMessageId = sent?.key?.id || null;
  await saveGame(chatId, game);
  armRoundTimer(sock, chatId, game);
}

function armRoundTimer(sock, chatId, game) {
  if (!game || game.status !== 'active' || !game.roundToken) return;
  const existing = roundTimers.get(chatId);
  if (existing) clearTimeout(existing);
  const token = game.roundToken;
  const allowedRoundTokens = new Set([token]);
  if (Number(game.noParticipationExpiresAt) > 0) {
    const expiresAt = Number(game.noParticipationExpiresAt);
    const timer = scheduleGameSessionCallback(sock, async () => {
      await withQueue(chatId, async () => {
        const latest = await readGame(chatId);
        if (!latest || latest.status !== 'active' || latest.roundToken !== token
          || Number(latest.noParticipationExpiresAt) !== expiresAt) return;
        if (Date.now() < expiresAt) return armRoundTimer(sock, chatId, latest);
        await finishGame(sock, chatId, latest, text => sendGroupAll(sock, chatId, text), 'no-participation');
      });
    }, Math.max(0, expiresAt - Date.now()), {
      isCurrent: async () => {
        const latest = await readGame(chatId);
        return Boolean(latest && allowedRoundTokens.has(latest.roundToken) && (
          (latest.status === 'active' && Number(latest.noParticipationExpiresAt) === expiresAt)
          || (latest.status === 'finished' && latest.finishReason === 'no-participation')
        ));
      },
      onFire: () => { if (roundTimers.get(chatId) === timer) roundTimers.delete(chatId); }
    });
    roundTimers.set(chatId, timer);
    return;
  }
  if (!game.closesAt) return;
  const timer = scheduleGameSessionCallback(sock, async () => {
    await withQueue(chatId, async () => {
      const latest = await readGame(chatId);
      if (!latest || latest.status !== 'active' || latest.roundToken !== token || latest.questionIndex !== game.questionIndex) return;
      if (Date.now() < latest.closesAt) return armRoundTimer(sock, chatId, latest);
      const question = currentQuestion(latest);
      if (!question) {
        latest.questionIndex = QUESTIONS_PER_SESSION;
        return postNextQuestion(sock, chatId, latest);
      }
      await sendGroupAll(sock, chatId, '⏱️ *TIME UP!*\nThe answer was: *' + question.answer + '*');
      if (hasNoParticipation(latest.submittedBy)) {
        latest.questionIndex += 1;
        Object.assign(latest, startNoParticipationGrace(latest));
        await saveGame(chatId, latest);
        const notice = await sendGroupAll(sock, chatId,
          '⏸️ *GUESS SESSION ON HOLD*\n\nNobody submitted an answer for this question. The session is paused for *5 minutes*.\n\nReply directly to this message with *next* to continue. If nobody does, the session ends automatically.');
        latest.noParticipationMessageId = notice?.key?.id || null;
        await saveGame(chatId, latest);
        armRoundTimer(sock, chatId, latest);
        return;
      }
      latest.questionIndex += 1;
      const nextRoundToken = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      allowedRoundTokens.add(nextRoundToken);
      await postNextQuestion(sock, chatId, latest, undefined, nextRoundToken);
    });
  }, Math.max(0, game.closesAt - Date.now()), {
    isCurrent: async () => {
      const latest = await readGame(chatId);
      return Boolean(latest && allowedRoundTokens.has(latest.roundToken) && (
        latest.status === 'active' || (latest.status === 'finished' && latest.finishReason === 'completed')
      ));
    },
    onFire: () => { if (roundTimers.get(chatId) === timer) roundTimers.delete(chatId); }
  });
  roundTimers.set(chatId, timer);
}

export async function handleIdentifyContinuity(sock, chatId, message, senderId) {
  if (!chatId?.endsWith('@g.us') || !message || message.key?.fromMe) return false;
  const contextInfo = getPickYourSinMessageContext(message);
  const quotedId = contextInfo.stanzaId;
  const raw = message.message?.conversation || message.message?.extendedTextMessage?.text
    || message.message?.imageMessage?.caption || message.message?.videoMessage?.caption || '';
  const submitted = String(raw).trim();
  if (!submitted || submitted.startsWith('.')) return false;
  const canResume = /^(next|continue)$/i.test(submitted);
  if (!quotedId && !canResume) return false;
  return withQueue(chatId, async () => {
    const game = await readGame(chatId);
    if (!game || game.status !== 'active') return false;
    if (Number(game.noParticipationExpiresAt) > 0) {
      if (!canResume) {
        if (quotedId && quotedId === game.noParticipationMessageId) {
          await sock.sendMessage(chatId, { text: 'The GUESS session is on hold. Reply with *next* within the five-minute window to continue.' }, { quoted: message });
          return true;
        }
        return false;
      }
      if (Date.now() >= Number(game.noParticipationExpiresAt)) {
        await finishGame(sock, chatId, game, text => sendGroupAll(sock, chatId, text), 'no-participation');
        return true;
      }
      if (quotedId && game.noParticipationMessageId && quotedId !== game.noParticipationMessageId) return false;
      if (roundTimers.has(chatId)) clearTimeout(roundTimers.get(chatId));
      roundTimers.delete(chatId);
      delete game.noParticipationExpiresAt;
      delete game.noParticipationMessageId;
      game.questionClosed = false;
      await saveGame(chatId, game);
      await postNextQuestion(sock, chatId, game);
      return true;
    }
    if (!quotedId || quotedId !== game.questionMessageId) return false;
    armRoundTimer(sock, chatId, game);
    if (Date.now() >= game.closesAt) return true;
    const player = senderId || message.key.participant;
    if (!player) return true;
    game.submittedBy = game.submittedBy || {};
    if (game.submittedBy[player]) {
      await sock.sendMessage(chatId, { text: 'You have already submitted a guess for this question.' }, { quoted: message });
      return true;
    }
    const submittedAt = Date.now();
    game.submittedBy[player] = { answer: submitted, submittedAt };
    game.updatedAt = submittedAt;
    const question = currentQuestion(game);
    if (question && matchGuessAnswer(question, submitted)) {
      if (roundTimers.has(chatId)) clearTimeout(roundTimers.get(chatId));
      roundTimers.delete(chatId);
      const remainingSeconds = Math.max(0, Math.ceil((game.closesAt - submittedAt) / 1000));
      const base = difficultyPoints(game.difficulty);
      const points = base + remainingSeconds;
      game.scores[player] = Number(game.scores[player] || 0) + points;
      game.answeredBy[question.id] = player;
      game.questionIndex += 1;
      await saveGame(chatId, game);
      const winnerText = '✅ *CORRECT!* ' + mention(player) + ' got it first — *' + question.answer + '*\n'
        + 'Points earned: *' + points + '* (base ' + base + ' + ' + remainingSeconds + ' speed bonus).';
      await sendGroupAll(sock, chatId, winnerText, { mentions: [player] });
      await postNextQuestion(sock, chatId, game);
      return true;
    }
    await saveGame(chatId, game);
    await sock.sendMessage(chatId, {
      text: '📝 Guess submitted. The round is still open; the answer will be revealed when someone gets it or time expires.'
    }, { quoted: message });
    return true;
  });
}

export default {
  command: 'identify',
  aliases: ['identifygame'],
  category: 'games',
  description: 'Mixed Nigerian-first recognition and deduction guessing game.',
  usage: '.identify <easy|normal|hard|extreme> | status | score | leaderboard | stop',
  groupOnly: true,
  cooldown: 700,
  async handler(sock, message, args, context) {
    const chatId = context.chatId || message.key.remoteJid;
    const senderId = context.senderId || message.key.participant || chatId;
    const action = String(args?.[0] || 'help').toLowerCase();
    const send = text => sock.sendMessage(chatId, { text, ...(context.channelInfo || {}) }, message ? { quoted: message } : {});

    if (!String(chatId).endsWith('@g.us')) {
      return sock.sendMessage(chatId, { text: 'GUESS is a group game. Start it in a WhatsApp group.' });
    }

    return withQueue(chatId, async () => {
      const game = await readGame(chatId);
      if (game?.status === 'active' && Date.now() - Number(game.updatedAt || game.startedAt || 0) > 12 * 60 * 60 * 1000) {
        game.status = 'expired';
        game.finishedAt = Date.now();
        await saveGame(chatId, game);
      }
      const controlActions = ['help', 'rules', 'status', 'score', 'leaderboard', 'stop'];
      const access = await isGameAllowed(chatId, 'identify');
      if (!access.ok && !controlActions.includes(action)) return send(access.msg);

      if (action === 'help' || action === 'rules') {
        return send('🎯 *GUESS — FORGE GUARD*\n\nA timed, mixed Nigerian-first multiplayer guessing game. Clues are presented as fill-in-the-blank statements.\n\n*Start:* .identify easy | normal | hard | extreme\n*Answer:* Reply directly to the current question with your guess. No answer command, options, hints or passes.\n*Status:* .identify status\n*Scores:* .identify score\n*Leaderboard:* .identify leaderboard\n*Stop:* .identify stop\n\n15 questions per session. Easy 20s · Normal 30s · Hard 45s · Extreme 60s. One submission per player per question. The first correct answer wins and immediately advances the game. If nobody submits an answer before time expires, the answer is revealed and the session pauses for five minutes. Reply to the hold notice with *next* to continue; otherwise the session ends automatically.');
      }

      if (GUESS_DIFFICULTIES.includes(action)) {
        if (game?.status === 'active') return send('A GUESS session is already active. Use *.identify status* or finish it first.');
        const history = await store.getSettingOrThrow(chatId, HISTORY_KEY) || {};
        const previouslyUsed = new Set(Array.isArray(history[action]) ? history[action] : []);
        const pool = shuffle(GUESS_QUESTIONS.filter(question =>
          question.difficulty === action && !previouslyUsed.has(question.id)
        ));
        if (pool.length < QUESTIONS_PER_SESSION) {
          return send('Only ' + pool.length + ' fresh questions remain at this difficulty. GUESS will not recycle recent questions. The bank needs more questions at this grade before another full session can start.');
        }
        const selected = pool.slice(0, QUESTIONS_PER_SESSION);
        history[action] = [...previouslyUsed, ...selected.map(question => question.id)];
        if (!await store.saveSettingVerified(chatId, HISTORY_KEY, history)) {
          throw new Error('GUESS question history could not be saved.');
        }
        const nextGame = {
          type: 'identify',
          status: 'active',
          host: senderId,
          difficulty: action,
          questionIds: selected.map(question => question.id),
          questionIndex: 0,
          scores: {},
          answeredBy: {},
          submittedBy: {},
          startedAt: Date.now(),
          updatedAt: Date.now()
        };
        await send('🔥 *GUESS SESSION STARTED*\nDifficulty: *' + action.toUpperCase() + '*\nQuestions: *' + QUESTIONS_PER_SESSION + '*\nParticipation: *OPEN TO EVERYONE*\n\nFirst correct answer wins each round.');
        await postNextQuestion(sock, chatId, nextGame, send);
        return;
      }

      if (action === 'leaderboard') {
        const records = await store.getSettingOrThrow(chatId, RECORD_KEY) || {};
        const rows = Object.entries(records).sort((a, b) => Number(b[1]?.points || 0) - Number(a[1]?.points || 0)).slice(0, 10);
        return send('🏆 *GUESS ALL-TIME LEADERBOARD*\n\n' + (rows.length
          ? rows.map(([jid, record], index) => (index + 1) + '. ' + mention(jid) + ' — *' + record.points + '* pts · ' + record.matches + ' matches').join('\n')
          : 'No completed GUESS sessions yet.'));
      }

      if (action === 'score') {
        if (!game) return send('No GUESS session has been recorded in this group yet.');
        return send('📊 *GUESS SCORES*\n\n' + scoreLines(game.scores));
      }

      if (action === 'status') {
        if (!game || game.status !== 'active') return send('There is no active GUESS session.');
        armRoundTimer(sock, chatId, game);
        if (Number(game.noParticipationExpiresAt) > 0) {
          return send('⏸️ *GUESS SESSION ON HOLD*\nQuestion: *' + Math.min(game.questionIndex, QUESTIONS_PER_SESSION) + '/' + QUESTIONS_PER_SESSION + '*\nDifficulty: *' + game.difficulty.toUpperCase() + '*\nTime remaining: *' + Math.max(0, Math.ceil((game.noParticipationExpiresAt - Date.now()) / 1000)) + ' seconds*\n\nReply to the hold notice with *next* to continue.\n\n' + scoreLines(game.scores));
        }
        return send('🎯 *GUESS STATUS*\nQuestion: *' + (game.questionIndex + 1) + '/' + QUESTIONS_PER_SESSION + '*\nDifficulty: *' + game.difficulty.toUpperCase() + '*\n\n' + scoreLines(game.scores) + '\n\n' + questionText(game));
      }

      if (action === 'stop') {
        if (!game || game.status !== 'active') return send('There is no active GUESS session.');
        if (game.host !== senderId && !context.isCreatorOrBot) return send('Only the session host or a creator can stop this game.');
        if (roundTimers.has(chatId)) clearTimeout(roundTimers.get(chatId));
        roundTimers.delete(chatId);
        game.status = 'stopped';
        game.finishedAt = Date.now();
        await saveGame(chatId, game);
        return send('🛑 GUESS session stopped by ' + mention(senderId) + '.');
      }

      if (!game || game.status !== 'active') {
        return send('There is no active GUESS session. Start one with *.identify easy*, *.identify normal*, *.identify hard* or *.identify extreme*.');
      }

      return send('GUESS answers are submitted by replying directly to the current question. Use *.identify status* to check the round or *.identify stop* to end the session.');
    });
  }


};
