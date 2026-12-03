import { describe, expect, it } from 'vitest';
import familyFeud from '../../plugins/familyfeud.js';
import mafia from '../../plugins/mafia.js';
import codenames from '../../plugins/codenames.js';
import impostor from '../../plugins/impostor.js';
import pictionary from '../../plugins/pictionary.js';
import { runPartyGame, restorePartyGameTimers } from '../../lib/partyGames.js';

describe('multiplayer party-game registration', () => {
  it('registers all five requested games in the games category', () => {
    expect([familyFeud, mafia, codenames, impostor, pictionary].map(game => game.command)).toEqual([
      'familyfeud', 'mafia', 'codenames', 'impostor', 'pictionary'
    ]);
    for (const game of [familyFeud, mafia, codenames, impostor, pictionary]) {
      expect(game.category).toBe('games');
      expect(typeof game.handler).toBe('function');
    }
    expect(familyFeud.groupOnly).toBe(true);
    expect([mafia, codenames, impostor, pictionary].every(game => game.groupOnly === false)).toBe(true);
  });

  it('exposes the shared room handler and restart timer recovery', () => {
    expect(typeof runPartyGame).toBe('function');
    expect(typeof restorePartyGameTimers).toBe('function');
  });
});
