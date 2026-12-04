import { describe, expect, it } from 'vitest';
import { startNoParticipationGrace } from '../../lib/gameTimeouts.js';
import {
  GAME_SESSION_SETTING_KEYS,
  isCurrentGameSessionValue,
  isGameSessionSetting,
  claimGameSessionValue,
  restoreGameSessionValue,
  rotateGameSessionRuntime,
  serializeGameSessionValue,
  stampGameSessionValue
} from '../../lib/gameSessionRuntime.js';

describe('global game-session runtime fence', () => {
  it('does not runtime-fence temporary Pick Your Sin selection setup state', () => {
    const selection = { status: 'pending', players: ['user@s.whatsapp.net'] };
    expect(isGameSessionSetting('pickYourSinSelection')).toBe(false);
    expect(isGameSessionSetting('pickYourSinSessions')).toBe(true);
    expect(stampGameSessionValue('pickYourSinSelection', selection)).toBe(selection);
  });

  it('stamps live game state without exposing metadata to normal session iteration', () => {
    const session = stampGameSessionValue('hotseatSession', {
      status: 'active',
      players: ['user@s.whatsapp.net']
    });

    expect(isCurrentGameSessionValue('hotseatSession', session)).toBe(true);
    expect(Object.keys(session)).toEqual(['status', 'players']);
    expect(Object.values(session)).toEqual(['active', ['user@s.whatsapp.net']]);
    expect(JSON.parse(JSON.stringify(session)).__forgeGameRuntimeId).toBeTruthy();
  });

  it('rejects persisted sessions and stale callback writes after runtime rotation', () => {
    const oldSession = stampGameSessionValue('triviaArenaV2', {
      active: true,
      question: 'old question'
    });
    const persisted = JSON.parse(JSON.stringify(oldSession));

    rotateGameSessionRuntime('test-reconnect');

    expect(isCurrentGameSessionValue('triviaArenaV2', oldSession)).toBe(false);
    const staleSpread = { ...oldSession, question: 'late timer result' };
    expect(isCurrentGameSessionValue('triviaArenaV2', stampGameSessionValue('triviaArenaV2', staleSpread))).toBe(false);
    expect(isCurrentGameSessionValue('triviaArenaV2', persisted)).toBe(false);
    expect(isCurrentGameSessionValue('triviaArenaV2', restoreGameSessionValue('triviaArenaV2', persisted))).toBe(false);
    expect(stampGameSessionValue('triviaArenaV2', oldSession).__forgeGameRuntimeId)
      .toBe(oldSession.__forgeGameRuntimeId);
  });

  it('clones frozen persisted values before restoring or restamping runtime metadata', () => {
    const original = stampGameSessionValue('mathGame', {
      active: true,
      round: 7
    });
    const frozen = Object.freeze(original);

    const restored = restoreGameSessionValue('mathGame', frozen);
    expect(restored).not.toBe(frozen);
    expect(restored.active).toBe(true);
    expect(isCurrentGameSessionValue('mathGame', restored)).toBe(true);

    const restamped = stampGameSessionValue('mathGame', frozen);
    expect(restamped).not.toBe(frozen);
    expect(restamped.__forgeGameRuntimeId).toBe(original.__forgeGameRuntimeId);
    expect(isCurrentGameSessionValue('mathGame', restamped)).toBe(true);
  });

  it('restores legacy frozen Symbol-stamped values without mutating the Symbol property', () => {
    const legacySymbol = Symbol.for('forge.gameSessionRuntimeId');
    const id = 'legacy-runtime-id';
    const legacy = { active: true, round: 4 };
    Object.defineProperty(legacy, legacySymbol, {
      value: id, enumerable: true, configurable: false, writable: false
    });
    Object.freeze(legacy);

    const restored = restoreGameSessionValue('mathGame', legacy);
    expect(restored).not.toBe(legacy);
    expect(restored.active).toBe(true);
    expect(restored[legacySymbol]).toBe(id);
    expect(restored.__forgeGameRuntimeId).toBe(id);
    expect(JSON.parse(JSON.stringify(restored)).__forgeGameRuntimeId).toBe(id);
  });

  it('explicitly claims a persisted prior-runtime session only when resume is requested', () => {
    const prior = stampGameSessionValue('mathGame', { active: true, round: 3 });
    const persisted = JSON.parse(JSON.stringify(prior));
    rotateGameSessionRuntime('explicit-resume-test');
    expect(isCurrentGameSessionValue('mathGame', persisted)).toBe(false);
    const claimed = claimGameSessionValue('mathGame', persisted);
    expect(isCurrentGameSessionValue('mathGame', claimed)).toBe(true);
    expect(claimed.round).toBe(3);
  });

  it('allows same-runtime Symbol copies during Object.assign but rejects stale runtime replacement', () => {
    const key = 'mathGame';
    const session = stampGameSessionValue(key, { active: true, round: 1 });
    const runtimeSymbol = Symbol.for('forge.gameSessionRuntimeId');
    const runtime = session[runtimeSymbol];

    expect(() => Object.assign(session, { [runtimeSymbol]: runtime, round: 2 })).not.toThrow();
    expect(session.round).toBe(2);
    expect(session[runtimeSymbol]).toBe(runtime);

    expect(() => Object.assign(session, { [runtimeSymbol]: 'stale-runtime' })).toThrow(
      'Cannot replace a game session runtime ID.'
    );
    expect(session[runtimeSymbol]).toBe(runtime);
    expect(isCurrentGameSessionValue(key, session)).toBe(true);
  });

  it.each(['mathGame', 'triviaArenaV2'])('%s survives 12 successive answered and unanswered round transitions', key => {
    const runtimeSymbol = Symbol.for('forge.gameSessionRuntimeId');
    const runRounds = unanswered => {
      let game = stampGameSessionValue(key, {
        active: true,
        round: 0,
        questionClosed: false,
        matchExpiresAt: 1_900_000_000_000,
        attemptedBy: {},
        answers: {}
      });

      for (let round = 1; round <= 12; round++) {
        const runtime = game[runtimeSymbol];
        const roundPatch = {
          ...game,
          round,
          questionClosed: false,
          attemptedBy: unanswered ? {} : { 'player@s.whatsapp.net': 1 },
          answers: unanswered ? {} : { 'player@s.whatsapp.net': { correct: true } },
          [runtimeSymbol]: runtime
        };
        expect(() => Object.assign(game, roundPatch)).not.toThrow();

        if (unanswered) {
          expect(() => Object.assign(game, startNoParticipationGrace(game, round * 1000))).not.toThrow();
          expect(game.questionClosed).toBe(true);
        } else {
          expect(game.questionClosed).toBe(false);
          expect(Object.keys(game.attemptedBy)).toHaveLength(1);
        }

        const persisted = serializeGameSessionValue(key, game);
        game = restoreGameSessionValue(key, persisted);
        expect(isCurrentGameSessionValue(key, game)).toBe(true);
        expect(game.round).toBe(round);
        expect(game[runtimeSymbol]).toBe(runtime);
      }
    };

    runRounds(false);
    runRounds(true);
  });

  it('fences only live game state, not durable scores or history', () => {
    expect(isGameSessionSetting('pendingGenderGame')).toBe(true);
    expect(isGameSessionSetting('scrabbleSessions')).toBe(true);
    expect(isGameSessionSetting('pickYourSinSelection')).toBe(false);
    expect(isGameSessionSetting('triviaRecords')).toBe(false);
    expect(isGameSessionSetting('hangmanHighScores')).toBe(false);
    expect(GAME_SESSION_SETTING_KEYS.size).toBeGreaterThanOrEqual(12);
  });
});
