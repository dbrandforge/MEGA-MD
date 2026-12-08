import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ values: new Map() }));
vi.mock('../../lib/lightweight_store.js', () => ({
  default: {
    getSettingOrThrow: vi.fn(async (chatId, key) => structuredClone(state.values.get(chatId + ':' + key) ?? null)),
    saveSettingVerified: vi.fn(async (chatId, key, value) => {
      state.values.set(chatId + ':' + key, structuredClone(value));
      return true;
    })
  }
}));
vi.mock('../../plugins/daylock.js', () => ({
  isGameAllowed: vi.fn(async () => ({ ok: true }))
}));

import identify from '../../plugins/identify.js';
import { matchGuessAnswer, getGuessQuestionBankStats } from '../../plugins/identify.js';
import { GUESS_QUESTIONS, getGuessQuestionId } from '../../data/guessQuestions.js';

const GROUP = '120363000000000001@g.us';
const HOST = '2348000000001@s.whatsapp.net';
const context = (senderId = HOST) => ({ chatId: GROUP, senderId, channelInfo: {}, config: { prefix: '.' } });
const message = (senderId = HOST, text = '.identify') => ({
  key: { remoteJid: GROUP, participant: senderId },
  message: { conversation: text }
});
const run = (sender, args) => identify.handler(
  { sendMessage: vi.fn(async () => ({})) },
  message(sender, '.identify ' + args.join(' ')),
  args,
  context(sender)
);

describe('GUESS game', () => {
  beforeEach(() => state.values.clear());

  it('ships at least fifteen unique questions for every selectable difficulty', () => {
    const stats = getGuessQuestionBankStats();
    expect(stats.total).toBeGreaterThan(1000);
    for (const difficulty of ['easy', 'normal', 'hard', 'extreme']) {
      expect(stats.byDifficulty[difficulty]).toBeGreaterThanOrEqual(200);
    }
    expect(new Set(GUESS_QUESTIONS.map(question => question.id)).size).toBe(GUESS_QUESTIONS.length);
    expect(GUESS_QUESTIONS.every(question => question.id === getGuessQuestionId(question.prompt))).toBe(true);
    expect(GUESS_QUESTIONS.every(question => question.prompt && question.answer && question.reviewStatus === 'initial-seed')).toBe(true);
  });


  it('keeps prompts unique and the bank Nigeria-first with usable clues', () => {
    const normalize = value => value.normalize('NFKD')
      .replace(/\p{M}/gu, '').toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ').trim().replace(/\s+/g, ' ');
    const prompts = GUESS_QUESTIONS.map(question => normalize(question.prompt));
    expect(new Set(prompts).size).toBe(prompts.length);
    const nigeriaCount = GUESS_QUESTIONS.filter(question => question.region === 'nigeria').length;
    expect(nigeriaCount / GUESS_QUESTIONS.length).toBeGreaterThanOrEqual(0.75);
    expect(GUESS_QUESTIONS.every(question =>
      question.hints.length >= 2
      && question.acceptedAnswers.every(alias => alias.trim().length > 0)
    )).toBe(true);
  });

  it('accepts canonical answers, known aliases and small spelling mistakes', () => {
    const question = {
      answer: 'Jewelry',
      acceptedAnswers: ['jewellery', 'ornament']
    };
    expect(matchGuessAnswer(question, 'JEWELRY!')).toBe(true);
    expect(matchGuessAnswer(question, 'jewellry')).toBe(true);
    expect(matchGuessAnswer(question, 'jewellery')).toBe(true);
    expect(matchGuessAnswer(question, 'ornament')).toBe(true);
    expect(matchGuessAnswer(question, 'carpet')).toBe(false);
  });

  it('does not accept ambiguous fuzzy matches or short guesses by typo alone', () => {
    const question = { answer: 'cat', acceptedAnswers: ['car', 'bat'] };
    expect(matchGuessAnswer(question, 'cap')).toBe(false);
  });

  it('starts a mixed 15-question session at the selected difficulty', async () => {
    await run(HOST, ['easy']);
    const game = state.values.get(GROUP + ':partyGame_identify');
    expect(game).toMatchObject({
      type: 'identify',
      status: 'active',
      host: HOST,
      difficulty: 'easy',
      questionIndex: 0
    });
    expect(game.questionIds).toHaveLength(15);
    expect(new Set(game.questionIds).size).toBe(15);
  });

  it('allows any group member to answer and advances only once per question', async () => {
    await run(HOST, ['normal']);
    const game = state.values.get(GROUP + ':partyGame_identify');
    const question = GUESS_QUESTIONS.find(item => item.id === game.questionIds[0]);
    const player = '2348000000002@s.whatsapp.net';
    await run(player, ['answer', question.acceptedAnswers[0] || question.answer]);
    const updated = state.values.get(GROUP + ':partyGame_identify');
    expect(updated.questionIndex).toBe(1);
    expect(updated.scores[player]).toBeGreaterThan(0);
  });

  it('accepts direct concise answers without an answer subcommand', async () => {
    await run(HOST, ['easy']);
    const game = state.values.get(GROUP + ':partyGame_identify');
    const question = GUESS_QUESTIONS.find(item => item.id === game.questionIds[0]);
    await run('2348000000003@s.whatsapp.net', [question.answer]);
    expect(state.values.get(GROUP + ':partyGame_identify').questionIndex).toBe(1);
  });

  it('keeps a question open after an incorrect answer', async () => {
    await run(HOST, ['hard']);
    const before = state.values.get(GROUP + ':partyGame_identify');
    await run('2348000000002@s.whatsapp.net', ['answer', 'definitely incorrect']);
    const after = state.values.get(GROUP + ':partyGame_identify');
    expect(after.questionIndex).toBe(before.questionIndex);
    expect(after.scores).toEqual({});
  });

  it('does not recycle questions for the same group and difficulty across sessions', async () => {
    await run(HOST, ['easy']);
    await run(HOST, ['stop']);
    const history = state.values.get(GROUP + ':identifyQuestionHistory');
    expect(history.easy).toHaveLength(15);
    await run(HOST, ['easy']);
    const nextGame = state.values.get(GROUP + ':partyGame_identify');
    expect(nextGame.status).toBe('active');
    expect(nextGame.questionIds).toHaveLength(15);
    expect(nextGame.questionIds.some(questionId => history.easy.includes(questionId))).toBe(false);
  });

  it('rejects starting a second session while one is active', async () => {
    await run(HOST, ['extreme']);
    await run('2348000000002@s.whatsapp.net', ['easy']);
    expect(state.values.get(GROUP + ':partyGame_identify').difficulty).toBe('extreme');
  });
});
