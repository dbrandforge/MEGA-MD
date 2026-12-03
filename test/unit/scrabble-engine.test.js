import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import {
  createScrabbleGame, makeScrabblePlay, passScrabbleTurn, exchangeScrabbleTiles,
  parseScrabbleSquare, SCRABBLE_TILE_COUNT
} from '../../lib/scrabbleEngine.js';
import scrabblePlugin, { scrabbleIdentitySet, scoreText, applyScrabbleInvalidAttempt } from '../../plugins/scrabble.js';
import { isScrabbleWord, SCRABBLE_DICTIONARY_SIZE } from '../../data/scrabbleDictionary.js';

const tile = letter => ({
  letter, blank: false,
  points: ({ A:1, C:3, E:1, H:4, L:1, O:1, T:1 }[letter] || 1)
});

describe('Scrabble command registration', () => {
  it('recognizes both WhatsApp participant JID forms for the same sender', () => {
    const identities = scrabbleIdentitySet({
      key: { participant: '12345@s.whatsapp.net', participantAlt: '98765@lid' }
    }, { senderId: '12345@s.whatsapp.net' });
    expect(identities).toContain('12345@s.whatsapp.net');
    expect(identities).toContain('98765@lid');
  });
  it('registers a group-and-DM capable game command', () => {
    expect(scrabblePlugin).toMatchObject({ command: 'scrabble', category: 'games', groupOnly: false });
  });
});

describe('Scrabble score formatting', () => {
  it('formats scores from the game state object used by match creation and board display', () => {
    const state = { players: ['a@s.whatsapp.net', 'b@s.whatsapp.net'], scores: { 'a@s.whatsapp.net': 0, 'b@s.whatsapp.net': 0 } };
    expect(scoreText(state)).toContain('0 pts');
    expect(scoreText(state).split('\n')).toHaveLength(2);
  });
});

describe('Scrabble engine', () => {
  it('loads a substantial dedicated ENABLE lexicon without importing Hangman words', () => {
    expect(SCRABBLE_DICTIONARY_SIZE).toBeGreaterThan(100000);
    expect(isScrabbleWord('zyzzyva')).toBe(true);
    expect(isScrabbleWord('Zyzzyva')).toBe(true);
    expect(isScrabbleWord('a'.repeat(16))).toBe(false);
    expect(isScrabbleWord('XQZZ')).toBe(false);
  });

  it('keeps ENABLE dictionary startup cost within a bounded memory and time budget', () => {
    const source = [
      "import { performance } from 'node:perf_hooks'",
      'global.gc()',
      'const before = process.memoryUsage().heapUsed',
      'const started = performance.now()',
      "const { SCRABBLE_DICTIONARY_SIZE } = await import('./data/scrabbleDictionary.js')",
      'global.gc()',
      'const heapDeltaMb = (process.memoryUsage().heapUsed - before) / (1024 * 1024)',
      'const loadMs = performance.now() - started',
      'console.log(JSON.stringify({ size: SCRABBLE_DICTIONARY_SIZE, heapDeltaMb, loadMs }))',
      'if (SCRABBLE_DICTIONARY_SIZE < 100000 || heapDeltaMb > 50 || loadMs > 3000) process.exit(1)'
    ].join('; ');
    const result = spawnSync(process.execPath, ['--expose-gc', '--input-type=module', '-e', source], {
      cwd: process.cwd(), encoding: 'utf8', timeout: 15000
    });
    expect(result.status, result.stderr || result.stdout).toBe(0);
    const metrics = JSON.parse(result.stdout.trim().split(/\r?\n/).at(-1));
    expect(metrics.size).toBeGreaterThan(100000);
    expect(metrics.heapDeltaMb).toBeLessThanOrEqual(50);
    expect(metrics.loadMs).toBeLessThanOrEqual(3000);
  });

  it('accepts common English plays that were rejected by the original word bank', () => {
    expect(isScrabbleWord('TONE')).toBe(true);
    expect(isScrabbleWord('NOTE')).toBe(true);
    expect(isScrabbleWord('WAX')).toBe(true);
    expect(isScrabbleWord('tone')).toBe(true);
    expect(isScrabbleWord('XQZZ')).toBe(false);
  });

  it('accepts TONE from a valid rack and leaves the original state unchanged on rejection', () => {
    const game = createScrabbleGame('a', 'b', () => 0.5);
    game.racks.a = ['T', 'O', 'N', 'E'].map(tile);
    game.bag = Array.from({ length: 20 }, () => tile('A'));
    const accepted = makeScrabblePlay(game, 'a', 'H8', 'H', 'TONE');
    expect(accepted.ok).toBe(true);
    expect(accepted.words).toEqual(['TONE']);
    expect(accepted.state.scores.a).toBeGreaterThan(0);

    const invalidGame = createScrabbleGame('x', 'y', () => 0.5);
    invalidGame.racks.x = ['C', 'A', 'T'].map(tile);
    const before = JSON.stringify(invalidGame);
    const rejected = makeScrabblePlay(invalidGame, 'x', 'H8', 'H', 'CAT', () => false);
    expect(rejected.ok).toBe(false);
    expect(JSON.stringify(invalidGame)).toBe(before);
  });

  it('uses the standard 100-tile distribution and deals seven tiles to each player', () => {
    const game = createScrabbleGame('a@s.whatsapp.net', 'b@s.whatsapp.net', () => 0.5);
    expect(SCRABBLE_TILE_COUNT).toBe(100);
    expect(game.racks['a@s.whatsapp.net']).toHaveLength(7);
    expect(game.racks['b@s.whatsapp.net']).toHaveLength(7);
    expect(game.bag).toHaveLength(86);
    expect(game.board).toHaveLength(15);
    expect(game.board.every(row => row.length === 15)).toBe(true);
  });

  it('deals a shared board and private racks to three and four players', () => {
    const players = ['a', 'b', 'c', 'd'];
    const game = createScrabbleGame(players, undefined, () => 0.5);
    expect(game.players).toEqual(players);
    expect(game.turn).toBe('a');
    expect(Object.keys(game.racks)).toEqual(players);
    expect(players.every(player => game.racks[player].length === 7)).toBe(true);
    expect(game.bag).toHaveLength(72);
    expect(game.scores).toEqual({ a: 0, b: 0, c: 0, d: 0 });
  });

  it('rejects multiplayer lobbies outside the supported two-to-four player range', () => {
    expect(() => createScrabbleGame(['only-one'])).toThrow(/2 and 4/);
    expect(() => createScrabbleGame(['a', 'b', 'c', 'd', 'e'])).toThrow(/2 and 4/);
    expect(() => createScrabbleGame(['a', 'a'])).toThrow(/2 and 4/);
  });

  it('rotates turns and ends a multiplayer match after two full rounds of passes', () => {
    let state = createScrabbleGame(['a', 'b', 'c'], undefined, () => 0.5);
    state.racks = { a:[{letter:'A',points:1}], b:[{letter:'A',points:1}], c:[{letter:'A',points:1}] };
    expect(state.turn).toBe('a');
    state = passScrabbleTurn(state, 'a').state;
    expect(state.turn).toBe('b');
    state = passScrabbleTurn(state, 'b').state;
    expect(state.turn).toBe('c');
    state = passScrabbleTurn(state, 'c').state;
    expect(state.turn).toBe('a');
    for (const player of ['a', 'b', 'c', 'a', 'b', 'c']) state = passScrabbleTurn(state, player).state;
    expect(state.status).toBe('finished');
    expect(state.winners).toHaveLength(3);
    expect(state.winner).toBeNull();
  });

  it('parses standard board coordinates', () => {
    expect(parseScrabbleSquare('H8')).toEqual({ row: 7, col: 7 });
    expect(parseScrabbleSquare('O15')).toEqual({ row: 14, col: 14 });
    expect(parseScrabbleSquare('P16')).toBeNull();
  });

  it('requires the opening word to cover H8 and scores the centre double-word square', () => {
    const game = createScrabbleGame('a', 'b', () => 0.5);
    game.racks.a = ['H','E','L','L','O'].map(tile);
    game.bag = Array.from({ length: 30 }, () => tile('A'));
    const result = makeScrabblePlay(game, 'a', 'H8', 'H', 'HELLO');
    expect(result.ok).toBe(true);
    expect(result.words).toEqual(['HELLO']);
    expect(result.points).toBe(18);
    expect(result.state.board[7][7].letter).toBe('H');
    expect(result.state.turn).toBe('b');
    expect(result.state.scores.a).toBe(18);
  });

  it('rejects disconnected words, invalid dictionary entries and wrong turns', () => {
    const game = createScrabbleGame('a', 'b', () => 0.5);
    game.racks.a = ['C','A','T'].map(tile);
    expect(makeScrabblePlay(game, 'a', 'A1', 'H', 'CAT').ok).toBe(false);
    expect(makeScrabblePlay(game, 'a', 'H8', 'H', 'ZZZ').ok).toBe(false);
    expect(makeScrabblePlay(game, 'b', 'H8', 'H', 'CAT')).toMatchObject({ ok: false });
  });

  it('forms connected words through existing tiles and validates the resulting word', () => {
    const game = createScrabbleGame('a', 'b', () => 0.5);
    game.racks.a = ['H','E','L','L','O'].map(tile);
    game.racks.b = ['A','T'].map(tile);
    game.bag = Array.from({ length: 30 }, () => tile('A'));
    const first = makeScrabblePlay(game, 'a', 'H8', 'H', 'HELLO');
    const second = makeScrabblePlay(first.state, 'b', 'H9', 'V', 'AT');
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(second.words).toContain('HAT');
    expect(second.state.board[8][7].letter).toBe('A');
  });

  it('supports passing and tile exchange while enforcing turn order', () => {
    const game = createScrabbleGame('a', 'b', () => 0.5);
    const rackBefore = game.racks.a.map(item => item.letter).join('');
    const exchanged = exchangeScrabbleTiles(game, 'a', rackBefore.slice(0, 2));
    expect(exchanged.ok).toBe(true);
    expect(exchanged.state.racks.a).toHaveLength(7);
    expect(exchanged.state.turn).toBe('b');
    expect(passScrabbleTurn(exchanged.state, 'a').ok).toBe(false);
    let state = game;
    for (let i = 0; i < 6; i++) {
      const player = state.turn;
      const result = passScrabbleTurn(state, player);
      expect(result.ok).toBe(true);
      state = result.state;
    }
    expect(state.status).toBe('finished');
  });

  it('passes the turn and awards exactly one bonus point after three invalid plays', () => {
    const game = createScrabbleGame('a', 'b', () => 0.5);
    const first = applyScrabbleInvalidAttempt(game, 'a');
    expect(first).toMatchObject({ passed: false, attempts: 1 });
    expect(first.state.turn).toBe('a');
    const second = applyScrabbleInvalidAttempt(first.state, 'a');
    expect(second).toMatchObject({ passed: false, attempts: 2 });
    const third = applyScrabbleInvalidAttempt(second.state, 'a');
    expect(third).toMatchObject({ passed: true, attempts: 3, opponent: 'b' });
    expect(third.state.turn).toBe('b');
    expect(third.state.scores.b).toBe(1);
    expect(third.state.invalidAttempts.a).toBe(0);
  });

  it('uses a blank tile as a zero-point substitute', () => {
    const game = createScrabbleGame('a', 'b', () => 0.5);
    game.racks.a = [{ ...tile('Q') }, { ...tile('U') }, { ...tile('I') }, { letter: 'Z', points: 0, blank: true }];
    game.bag = [];
    const result = makeScrabblePlay(game, 'a', 'H8', 'H', 'QUIZ');
    expect(result.ok).toBe(true);
    expect(result.state.board[7][10]).toMatchObject({ letter: 'Z', points: 0, blank: true });
  });
});
