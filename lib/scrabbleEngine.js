import { isScrabbleWord } from '../data/scrabbleDictionary.js';

const TILE_DISTRIBUTION = {
  A: [9, 1], B: [2, 3], C: [2, 3], D: [4, 2], E: [12, 1], F: [2, 4],
  G: [3, 2], H: [2, 4], I: [9, 1], J: [1, 8], K: [1, 5], L: [4, 1],
  M: [2, 3], N: [6, 1], O: [8, 1], P: [2, 3], Q: [1, 10], R: [6, 1],
  S: [4, 1], T: [6, 1], U: [4, 1], V: [2, 4], W: [2, 4], X: [1, 8],
  Y: [2, 4], Z: [1, 10], '?': [2, 0]
};
const LETTERS = 'ABCDEFGHIJKLMNO';
const keyOf = (row, col) => row + ',' + col;
const premium = new Map();
function addPremium(kind, squares) {
  for (const [row, col] of squares) premium.set(keyOf(row, col), kind);
}
addPremium('TW', [[0,0],[0,7],[0,14],[7,0],[7,14],[14,0],[14,7],[14,14]]);
addPremium('DW', [[1,1],[2,2],[3,3],[4,4],[7,7],[10,10],[11,11],[12,12],[13,13],[1,13],[2,12],[3,11],[4,10],[10,4],[11,3],[12,2],[13,1]]);
addPremium('TL', [[1,5],[1,9],[5,1],[5,5],[5,9],[5,13],[9,1],[9,5],[9,9],[9,13],[13,5],[13,9]]);
addPremium('DL', [[0,3],[0,11],[2,6],[2,8],[3,0],[3,7],[3,14],[6,2],[6,6],[6,8],[6,12],[7,3],[7,11],[8,2],[8,6],[8,8],[8,12],[11,0],[11,7],[11,14],[12,6],[12,8],[14,3],[14,11]]);

const clone = value => JSON.parse(JSON.stringify(value));
function shuffle(values, random = Math.random) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
function makeBag() {
  const bag = [];
  for (const [letter, [count, points]] of Object.entries(TILE_DISTRIBUTION)) {
    for (let i = 0; i < count; i++) bag.push({ letter, points, blank: letter === '?' });
  }
  return bag;
}
function drawTiles(bag, rack, count = 7) {
  const nextBag = [...bag];
  const nextRack = [...rack];
  while (nextRack.length < 7 && nextBag.length && count-- > 0) nextRack.push(nextBag.pop());
  return { bag: nextBag, rack: nextRack };
}
function parseSquare(square) {
  const match = String(square || '').trim().toUpperCase().match(/^([A-O])(1[0-5]|[1-9])$/);
  if (!match) return null;
  return { row: Number(match[2]) - 1, col: LETTERS.indexOf(match[1]) };
}
function squareLabel(row, col) { return LETTERS[col] + (row + 1); }
function rackValue(rack = []) { return rack.reduce((sum, tile) => sum + (tile.points || 0), 0); }
function inside(row, col) { return row >= 0 && row < 15 && col >= 0 && col < 15; }
function scanWord(board, row, col, dr, dc) {
  let r = row, c = col;
  while (inside(r - dr, c - dc) && board[r - dr][c - dc]) { r -= dr; c -= dc; }
  const cells = [];
  while (inside(r, c) && board[r][c]) {
    cells.push({ row: r, col: c, tile: board[r][c] });
    r += dr; c += dc;
  }
  return cells;
}
function scoreWord(cells, newTileKeys) {
  let points = 0, wordMultiplier = 1;
  for (const cell of cells) {
    let letterPoints = cell.tile.points || 0;
    if (newTileKeys.has(keyOf(cell.row, cell.col))) {
      const square = premium.get(keyOf(cell.row, cell.col));
      if (square === 'DL') letterPoints *= 2;
      if (square === 'TL') letterPoints *= 3;
      if (square === 'DW') wordMultiplier *= 2;
      if (square === 'TW') wordMultiplier *= 3;
    }
    points += letterPoints;
  }
  return points * wordMultiplier;
}
function finishGame(state, emptyRackPlayer = null) {
  const players = state.players || [];
  if (emptyRackPlayer) {
    let bonus = 0;
    for (const player of players) {
      if (player === emptyRackPlayer) continue;
      const value = rackValue(state.racks[player]);
      bonus += value;
      state.scores[player] = (state.scores[player] || 0) - value;
    }
    state.scores[emptyRackPlayer] = (state.scores[emptyRackPlayer] || 0) + bonus;
  } else {
    for (const player of players) state.scores[player] = (state.scores[player] || 0) - rackValue(state.racks[player]);
  }
  state.status = 'finished';
  state.endedAt = Date.now();
  const highScore = Math.max(...players.map(player => Number(state.scores[player]) || 0));
  const winners = players.filter(player => Number(state.scores[player]) === highScore);
  state.winners = winners;
  state.winner = winners.length === 1 ? winners[0] : null;
  return state;
}

export function createScrabbleGame(playerA, playerB, random = Math.random) {
  const players = Array.isArray(playerA) ? [...new Set(playerA)] : [playerA, playerB];
  if (players.length < 2 || players.length > 4 || players.some(player => typeof player !== 'string' || !player)) {
    throw new RangeError('Scrabble requires between 2 and 4 unique players.');
  }
  const bag = shuffle(makeBag(), random);
  const racks = Object.fromEntries(players.map(player => [player, []]));
  const scores = Object.fromEntries(players.map(player => [player, 0]));
  let remaining = bag;
  for (const player of players) {
    const drawn = drawTiles(remaining, racks[player], 7);
    remaining = drawn.bag;
    racks[player] = drawn.rack;
  }
  return {
    board: Array.from({ length: 15 }, () => Array(15).fill(null)),
    players, racks, bag: remaining, scores, turn: players[0],
    status: 'active', consecutivePasses: 0, moves: [], startedAt: Date.now()
  };
}

function nextPlayer(players, current) {
  const index = players.indexOf(current);
  return players[(index + 1 + players.length) % players.length];
}

export function parseScrabbleSquare(square) { return parseSquare(square); }

export function getScrabbleBoardText(board) {
  const lines = ['    A  B  C  D  E  F  G  H  I  J  K  L  M  N  O'];
  for (let row = 0; row < 15; row++) {
    const cells = board[row].map((tile, col) => {
      if (tile) return String(tile.letter).toUpperCase().padStart(2, ' ') + ' ';
      return (premium.get(keyOf(row, col)) || '·').padStart(2, ' ') + ' ';
    }).join('');
    lines.push(String(row + 1).padStart(2, ' ') + '  ' + cells);
  }
  return lines.join('\n');
}

export function makeScrabblePlay(state, player, square, direction, rawWord, dictionary = isScrabbleWord) {
  if (!state || state.status !== 'active') return { ok: false, error: 'This Scrabble match is not active.' };
  if (state.turn !== player) return { ok: false, error: 'It is not your turn.' };
  const start = parseSquare(square);
  const axis = String(direction || '').toUpperCase();
  const word = String(rawWord || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!start || !['H', 'V'].includes(axis) || word.length < 2 || word.length > 15) {
    return { ok: false, error: 'Use .scrabble play <square> <H|V> <word>, e.g. .scrabble play H8 H HELLO.' };
  }
  const dr = axis === 'V' ? 1 : 0;
  const dc = axis === 'H' ? 1 : 0;
  const board = clone(state.board);
  const rack = [...(state.racks[player] || [])];
  const newTiles = [];
  const usedRackIndices = new Set();
  for (let i = 0; i < word.length; i++) {
    const row = start.row + dr * i, col = start.col + dc * i;
    if (!inside(row, col)) return { ok: false, error: 'That word runs beyond the 15×15 board.' };
    const existing = board[row][col];
    const letter = word[i];
    if (existing) {
      if (existing.letter !== letter) return { ok: false, error: 'The tile at ' + squareLabel(row, col) + ' is ' + existing.letter + ', not ' + letter + '.' };
      continue;
    }
    let rackIndex = rack.findIndex((tile, index) => !usedRackIndices.has(index) && !tile.blank && tile.letter === letter);
    let tile;
    if (rackIndex >= 0) {
      usedRackIndices.add(rackIndex);
      tile = { ...rack[rackIndex] };
    } else {
      rackIndex = rack.findIndex((candidate, index) => !usedRackIndices.has(index) && candidate.blank);
      if (rackIndex < 0) return { ok: false, error: 'Your rack does not contain the letters needed for ' + word + '.' };
      usedRackIndices.add(rackIndex);
      tile = { letter, points: 0, blank: true };
    }
    board[row][col] = tile;
    newTiles.push({ row, col, tile });
  }
  if (!newTiles.length) return { ok: false, error: 'Your play must place at least one new tile.' };
  const firstMove = state.moves.length === 0;
  if (firstMove && !newTiles.some(({ row, col }) => row === 7 && col === 7)) {
    return { ok: false, error: 'The first word must cover the centre star at H8.' };
  }
  if (!firstMove) {
    const connected = newTiles.some(({ row, col }) =>
      [[-1,0],[1,0],[0,-1],[0,1]].some(([r,c]) => inside(row+r,col+c) && state.board[row+r][col+c])
    );
    if (!connected) return { ok: false, error: 'Your word must connect to a tile already on the board.' };
  }
  const mainCells = scanWord(board, start.row, start.col, dr, dc);
  if (mainCells.length < 2) return { ok: false, error: 'A play must form a word of at least two letters.' };
  const mainTileKeys = new Set(mainCells.map(cell => keyOf(cell.row, cell.col)));
  if (newTiles.some(({ row, col }) => !mainTileKeys.has(keyOf(row, col)))) {
    return { ok: false, error: 'All placed tiles must form one continuous word. No gaps are allowed.' };
  }
  const words = [{ cells: mainCells, word: mainCells.map(cell => cell.tile.letter).join('') }];
  const crossDr = axis === 'H' ? 1 : 0;
  const crossDc = axis === 'H' ? 0 : 1;
  for (const placed of newTiles) {
    const crossCells = scanWord(board, placed.row, placed.col, crossDr, crossDc);
    if (crossCells.length > 1) {
      const crossWord = crossCells.map(cell => cell.tile.letter).join('');
      if (!words.some(item => item.word === crossWord && item.cells[0].row === crossCells[0].row && item.cells[0].col === crossCells[0].col)) {
        words.push({ cells: crossCells, word: crossWord });
      }
    }
  }
  const invalid = words.find(item => !dictionary(item.word));
  if (invalid) return { ok: false, error: '“' + invalid.word + '” is not in the built-in Scrabble word bank.' };
  const newTileKeys = new Set(newTiles.map(({ row, col }) => keyOf(row, col)));
  const points = words.reduce((sum, item) => sum + scoreWord(item.cells, newTileKeys), 0) + (newTiles.length === 7 ? 50 : 0);
  const next = clone(state);
  next.board = board;
  next.racks[player] = rack.filter((_, index) => !usedRackIndices.has(index));
  const drawn = drawTiles(next.bag, next.racks[player], 7);
  next.bag = drawn.bag;
  next.racks[player] = drawn.rack;
  next.scores[player] += points;
  next.turn = nextPlayer(state.players, player);
  next.consecutivePasses = 0;
  next.moves.push({ player, word: words[0].word, words: words.map(item => item.word), square: squareLabel(start.row, start.col), direction: axis, points, at: Date.now() });
  if (!next.bag.length && !next.racks[player].length) finishGame(next, player);
  return { ok: true, state: next, points, words: words.map(item => item.word), tilesPlaced: newTiles.length };
}

export function passScrabbleTurn(state, player) {
  if (!state || state.status !== 'active') return { ok: false, error: 'This Scrabble match is not active.' };
  if (state.turn !== player) return { ok: false, error: 'It is not your turn.' };
  const next = clone(state);
  next.consecutivePasses += 1;
  next.turn = nextPlayer(state.players, player);
  if (next.consecutivePasses >= state.players.length * 2) finishGame(next);
  return { ok: true, state: next };
}

export function exchangeScrabbleTiles(state, player, letters) {
  if (!state || state.status !== 'active') return { ok: false, error: 'This Scrabble match is not active.' };
  if (state.turn !== player) return { ok: false, error: 'It is not your turn.' };
  const requested = String(letters || '').toUpperCase().replace(/[^A-Z?]/g, '').split('');
  if (!requested.length || requested.length > 7 || state.bag.length < requested.length) {
    return { ok: false, error: 'Specify 1–7 rack letters to exchange; the bag must contain enough replacement tiles.' };
  }
  const next = clone(state);
  const rack = [...next.racks[player]];
  const returned = [];
  for (const letter of requested) {
    const index = rack.findIndex(tile => letter === '?' ? tile.blank : tile.letter === letter && !tile.blank);
    if (index < 0) return { ok: false, error: 'You do not have ' + letter + ' in your rack.' };
    returned.push({ ...rack[index] });
    rack.splice(index, 1);
  }
  const bag = shuffle([...next.bag, ...returned]);
  const drawn = drawTiles(bag, rack, requested.length);
  next.bag = drawn.bag;
  next.racks[player] = drawn.rack;
  next.turn = state.players.find(id => id !== player);
  next.consecutivePasses = 0;
  return { ok: true, state: next };
}

export function scrabbleRackValue(rack) { return rackValue(rack); }
export const SCRABBLE_TILE_COUNT = Object.values(TILE_DISTRIBUTION).reduce((sum, [count]) => sum + count, 0);
