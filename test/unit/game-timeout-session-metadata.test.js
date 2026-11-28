import { describe, expect, it } from 'vitest';
import { startNoParticipationGrace, NO_PARTICIPATION_GRACE_MS } from '../../lib/gameTimeouts.js';
import { stampGameSessionValue, isCurrentGameSessionValue } from '../../lib/gameSessionRuntime.js';

describe('game no-participation grace metadata safety', () => {
  it.each(['mathGame', 'triviaArenaV2'])('updates %s without reassigning its protected runtime Symbol', key => {
    const now = 1_800_000_000_000;
    const game = stampGameSessionValue(key, {
      active: true,
      questionClosed: false,
      matchExpiresAt: now + 60_000
    });

    const grace = startNoParticipationGrace(game, now);
    Object.assign(game, grace);

    expect(game.questionClosed).toBe(true);
    expect(game.noParticipationExpiresAt).toBe(now + NO_PARTICIPATION_GRACE_MS);
    expect(game.matchExpiresAt).toBe(now + NO_PARTICIPATION_GRACE_MS + 60_000);
    expect(isCurrentGameSessionValue(key, game)).toBe(true);
  });

  it('does not leak runtime metadata into the grace patch', () => {
    const game = stampGameSessionValue('mathGame', { active: true, matchExpiresAt: 0 });
    const grace = startNoParticipationGrace(game, 1000);
    expect(Reflect.ownKeys(grace)).toEqual([
      'questionClosed', 'noParticipationExpiresAt', 'matchExpiresAt'
    ]);
  });
});
