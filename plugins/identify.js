import store from '../lib/lightweight_store.js';
import { isGameAllowed } from './daylock.js';
import { GUESS_QUESTIONS, GUESS_DIFFICULTIES } from '../data/guessQuestions.js';

const STATE_KEY = 'partyGame_identify';
const RECORD_KEY = 'identifyHighScores';
const HISTORY_KEY = 'identifyQuestionHistory';
const QUESTIONS_PER_SESSION = 15;
const queues = new Map();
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
  if (accepted.includes(answer)) return true;
  if (answer.length < 5) return false;

  const maxDistance = answer.length >= 10 ? 2 : 1;
  let bestDistance = maxDistance + 1;
  let bestCount = 0;
  for (const candidate of accepted) {
    if (candidate.length < 5 || Math.abs(candidate.length - answer.length) > maxDistance) continue;
    const rawDistance = editDistance(answer, candidate);
    const distance = rawDistance === 2 && isSingleAdjacentTransposition(answer, candidate) ? 1 : rawDistance;
    if (distance < bestDistance) {
      bestDistance = distance;
      bestCount = 1;
    } else if (distance === bestDistance && distance <= maxDistance) {
      bestCount += 1;
    }
  }
  return bestDistance <= maxDistance && bestCount === 1;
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
  if (!await store.saveSettingVerified(chatId, STATE_KEY, game)) {
    throw new Error('GUESS session could not be saved.');
  }
}

function currentQuestion(game) {
  return GUESS_QUESTIONS.find(question => question.id === game.questionIds[game.questionIndex]) || null;
}

function difficultyPoints(difficulty) {
  return ({ easy: 10, normal: 15, hard: 20, extreme: 25 })[difficulty] || 10;
}

function questionText(game) {
  const question = currentQuestion(game);
  if (!question) return 'The question bank has no question for this round.';
  return '🇳🇬 *FORGE GUARD — GUESS*\n'
    + 'Question *' + (game.questionIndex + 1) + '/' + QUESTIONS_PER_SESSION + '* · *' + game.difficulty.toUpperCase() + '*\n\n'
    + question.prompt
    + '\n\n_Answer with *.identify <your answer>* · Hint: *.identify hint* · Pass: *.identify pass*_';
}

function scoreLines(scores, limit = 10) {
  const rows = Object.entries(scores || {}).sort((a, b) => b[1] - a[1]).slice(0, limit);
  return rows.length
    ? rows.map(([jid, points], index) => (index + 1) + '. ' + mention(jid) + ' — *' + points + '* pts').join('\n')
    : 'No points recorded yet.';
}

async function finishGame(sock, chatId, game, send) {
  game.status = 'finished';
  game.finishedAt = Date.now();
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
  return send('🏁 *GUESS COMPLETE*\n\n' + scoreLines(game.scores)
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

export default {
  command: 'identify',
  aliases: ['identifygame'],
  category: 'games',
  description: 'Mixed Nigerian-first recognition and deduction guessing game.',
  usage: '.identify <easy|normal|hard|extreme> | answer <answer> | hint | pass | status | score | leaderboard | stop',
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
        return send('🎯 *GUESS — FORGE GUARD*\n\nA mixed Nigerian-first guessing game. Every question can come from a different subject.\n\n*Start:* .identify easy | normal | hard | extreme\n*Answer:* .identify <answer> (or .identify answer <answer>)\n*Hint:* .identify hint\n*Pass:* .identify pass\n*Status:* .identify status\n*Scores:* .identify score\n*Leaderboard:* .identify leaderboard\n*Stop:* .identify stop\n\n15 questions per session. Anyone in the group can answer; there are no assigned turns. Answers accept known aliases and minor spelling variations.');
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
          hintLevel: 0,
          scores: {},
          answeredBy: {},
          startedAt: Date.now(),
          updatedAt: Date.now()
        };
        await saveGame(chatId, nextGame);
        return send('🔥 *GUESS SESSION STARTED*\nDifficulty: *' + action.toUpperCase() + '*\nQuestions: *' + QUESTIONS_PER_SESSION + '*\nParticipation: *OPEN TO EVERYONE*\n\n' + questionText(nextGame));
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
        return send('🎯 *GUESS STATUS*\nQuestion: *' + (game.questionIndex + 1) + '/' + QUESTIONS_PER_SESSION + '*\nDifficulty: *' + game.difficulty.toUpperCase() + '*\n\n' + scoreLines(game.scores) + '\n\n' + questionText(game));
      }

      if (action === 'stop') {
        if (!game || game.status !== 'active') return send('There is no active GUESS session.');
        if (game.host !== senderId && !context.isCreatorOrBot) return send('Only the session host or a creator can stop this game.');
        game.status = 'stopped';
        game.finishedAt = Date.now();
        await saveGame(chatId, game);
        return send('🛑 GUESS session stopped by ' + mention(senderId) + '.');
      }

      if (!game || game.status !== 'active') {
        return send('There is no active GUESS session. Start one with *.identify easy*, *.identify normal*, *.identify hard* or *.identify extreme*.');
      }

      if (action === 'hint') {
        const question = currentQuestion(game);
        if (!question) return send('The current question is unavailable.');
        const hints = question.hints || [];
        if (game.hintLevel >= hints.length) return send('No more hints are available for this question.');
        const hint = hints[game.hintLevel];
        game.hintLevel += 1;
        game.updatedAt = Date.now();
        await saveGame(chatId, game);
        return send('💡 *HINT ' + game.hintLevel + '*\n' + hint + '\n\n' + questionText(game));
      }

      if (action === 'pass' || action === 'skip') {
        const question = currentQuestion(game);
        if (!question) return finishGame(sock, chatId, game, send);
        const reveal = '⏭️ The answer was *' + question.answer + '*.';
        game.questionIndex += 1;
        game.hintLevel = 0;
        game.updatedAt = Date.now();
        if (game.questionIndex >= QUESTIONS_PER_SESSION) {
          await saveGame(chatId, game);
          return finishGame(sock, chatId, game, send);
        }
        await saveGame(chatId, game);
        return send(reveal + '\n\n' + questionText(game));
      }

      const answerActions = ['hint', 'pass', 'skip', 'status', 'score', 'leaderboard', 'stop', 'help', 'rules'];
      const isAnswerSubmission = action === 'answer' || !answerActions.includes(action);
      if (isAnswerSubmission) {
        const submitted = (action === 'answer' ? args.slice(1) : args).join(' ').trim();
        if (!submitted) return send('Submit an answer: *.identify answer <your answer>*.');
        const question = currentQuestion(game);
        if (!question) return finishGame(sock, chatId, game, send);
        if (!matchGuessAnswer(question, submitted)) {
          return send('❌ Not quite. Try another answer, request a hint with *.identify hint*, or pass with *.identify pass*.');
        }
        const basePoints = difficultyPoints(game.difficulty);
        const points = Math.max(1, basePoints - (game.hintLevel * 3));
        game.scores[senderId] = Number(game.scores[senderId] || 0) + points;
        game.answeredBy[question.id] = senderId;
        game.questionIndex += 1;
        game.hintLevel = 0;
        game.updatedAt = Date.now();
        if (game.questionIndex >= QUESTIONS_PER_SESSION) {
          await saveGame(chatId, game);
          await send('✅ Correct, ' + mention(senderId) + '! *' + question.answer + '* — +' + points + ' points.');
          return finishGame(sock, chatId, game, send);
        }
        await saveGame(chatId, game);
        return send('✅ Correct, ' + mention(senderId) + '! *' + question.answer + '* — +' + points + ' points.\n\n' + questionText(game));
      }

      return send('Unknown GUESS action. Use *.identify help* to see the game commands.');
    });
  }
};
