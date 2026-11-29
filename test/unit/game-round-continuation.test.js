import { afterEach, describe, expect, it, vi } from 'vitest';
import { scheduleGameRoundContinuation } from '../../lib/gameRoundContinuation.js';
import { startNoParticipationGrace } from '../../lib/gameTimeouts.js';
import {
  isCurrentGameSessionValue, restoreGameSessionValue, serializeGameSessionValue, stampGameSessionValue
} from '../../lib/gameSessionRuntime.js';

describe.each([
  ['mathGame', 'answered'],
  ['mathGame', 'unanswered'],
  ['triviaArenaV2', 'answered'],
  ['triviaArenaV2', 'unanswered']
])('%s %s round continuation', (key, participation) => {
  afterEach(() => vi.useRealTimers());

  it('continues through twelve persisted rounds without losing the runtime fence', async () => {
    vi.useFakeTimers();
    const nextTimers = new Map();
    const sock = { sendMessage: vi.fn().mockResolvedValue({ key: { id: 'sent' } }) };
    let game = stampGameSessionValue(key, {
      active: true, round: 0, totalRounds: 12, questionClosed: true,
      roundToken: 'round-0', matchExpiresAt: Date.now() + 60 * 60 * 1000,
      attemptedBy: {}, answers: {}, scores: {}
    });
    const withChatLock = async (_chatId, task) => task();
    const readGame = async () => restoreGameSessionValue(key, serializeGameSessionValue(key, game));
    const postNextQuestion = async latest => {
      latest.round += 1;
      latest.questionClosed = false;
      latest.roundToken = 'round-' + latest.round;
      if (participation === 'answered') {
        latest.attemptedBy = { 'player@s.whatsapp.net': 1 };
        latest.answers = { 'player@s.whatsapp.net': { correct: true } };
      } else {
        latest.attemptedBy = {};
        latest.answers = {};
      }
      delete latest.noParticipationExpiresAt;
      game = restoreGameSessionValue(key, serializeGameSessionValue(key, latest));
    };

    for (let round = 0; round < 12; round++) {
      game.questionClosed = true;
      game.roundToken = 'round-' + round;
      if (participation === 'unanswered') {
        Object.assign(game, startNoParticipationGrace(game, Date.now()));
        // This models the explicit continue action after the no-participation hold.
        delete game.noParticipationExpiresAt;
      }
      scheduleGameRoundContinuation({
        sock,
        chatId: 'test@g.us',
        roundToken: game.roundToken,
        nextTimers,
        withChatLock,
        readGame,
        postNextQuestion,
        onError: error => { throw error; }
      });
      await vi.advanceTimersByTimeAsync(1800);
      expect(game.round).toBe(round + 1);
      expect(game.questionClosed).toBe(false);
      expect(isCurrentGameSessionValue(key, game)).toBe(true);
    }
    expect(game.round).toBe(12);
    expect(nextTimers.size).toBe(0);
  });

  it('ignores stale callbacks and inactive matches', async () => {
    vi.useFakeTimers();
    const nextTimers = new Map();
    const sock = { sendMessage: vi.fn() };
    const onError = vi.fn();
    const postNextQuestion = vi.fn();
    const game = { active: true, roundToken: 'new-token', questionClosed: true };
    scheduleGameRoundContinuation({
      sock,
      chatId: 'stale@g.us', roundToken: 'old-token', nextTimers,
      withChatLock: async (_chatId, task) => task(),
      readGame: async () => game, postNextQuestion, onError
    });
    await vi.advanceTimersByTimeAsync(1800);
    expect(postNextQuestion).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });
});
