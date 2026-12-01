import { describe, expect, it } from 'vitest';
import { createMiniSudoku, setMiniSudokuCell, checkMiniSudoku } from '../../lib/miniSudoku.js';
import { chessInitialState, makeChessMove, chessStatus } from '../../lib/chessEngine.js';
import { checkersInitialState, checkersLegalMoves, makeCheckersMove, checkersStatus } from '../../lib/checkersEngine.js';
import chessPlugin from '../../plugins/chess.js';
import checkersPlugin from '../../plugins/checkers.js';
import sudokuPlugin from '../../plugins/sudoku.js';
import scrabblePlugin from '../../plugins/scrabble.js';

describe('Game command registration', () => {
  it('registers all four games in the games category', () => {
    expect(chessPlugin).toMatchObject({ command: 'chess', category: 'games', groupOnly: true });
    expect(checkersPlugin).toMatchObject({ command: 'checkers', category: 'games', groupOnly: true, aliases: ['draughts'] });
    expect(sudokuPlugin).toMatchObject({ command: 'sudoku', category: 'games' });
    expect(scrabblePlugin).toMatchObject({ command: 'scrabble', category: 'games', groupOnly: false });
  });
});

describe('Mini Sudoku', () => {
  it.each([['easy', 3], ['medium', 4], ['hard', 6]])('generates a playable %s %sx%s board', (difficulty, size) => {
    const game = createMiniSudoku(difficulty);
    expect(game.size).toBe(size);
    expect(game.puzzle).toHaveLength(size);
    expect(game.givens).toHaveLength(size);
    expect(checkMiniSudoku(game).empty).toBeGreaterThan(0);
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      if (!game.puzzle[r][c]) {
        const result = setMiniSudokuCell(game, r + 1, c + 1, game.solution[r][c]);
        expect(result.ok).toBe(true);
      }
    }
    expect(checkMiniSudoku(game).solved).toBe(true);
  });

  it('rejects conflicting entries and preserves fixed clues', () => {
    const game = createMiniSudoku('easy');
    const fixed = game.givens.findIndex(row => row.some(Boolean));
    const row = game.givens[fixed].findIndex(Boolean);
    expect(setMiniSudokuCell(game, fixed + 1, row + 1, game.solution[fixed][row]).ok).toBe(false);
  });
});

describe('Chess engine', () => {
  it('accepts legal moves and rejects illegal moves', () => {
    const state = chessInitialState();
    expect(makeChessMove(state, 'e2', 'e4').ok).toBe(true);
    expect(makeChessMove(state, 'e2', 'e5').ok).toBe(false);
  });

  it('supports castling after the king and rook paths are cleared', () => {
    let state = chessInitialState();
    for (const [from, to] of [
      ['e2', 'e4'], ['a7', 'a6'], ['g1', 'f3'], ['a6', 'a5'],
      ['f1', 'e2'], ['b7', 'b6'], ['e1', 'g1']
    ]) {
      const result = makeChessMove(state, from, to);
      expect(result.ok).toBe(true);
      state = result.state;
    }
    expect(state.board[7][6]).toBe('K');
    expect(state.board[7][5]).toBe('R');
    expect(state.castling).not.toContain('K');
  });

  it('supports en passant and all four promotion choices', () => {
    let state = chessInitialState();
    for (const [from, to] of [
      ['e2', 'e4'], ['a7', 'a6'], ['e4', 'e5'], ['d7', 'd5'], ['e5', 'd6']
    ]) {
      const result = makeChessMove(state, from, to);
      expect(result.ok).toBe(true);
      state = result.state;
    }
    expect(state.board[2][3]).toBe('P');
    expect(state.board[3][3]).toBe('');

    for (const promotion of ['q', 'r', 'b', 'n']) {
      const board = Array.from({ length: 8 }, () => Array(8).fill(''));
      board[7][7] = 'K';
      board[0][7] = 'k';
      board[1][0] = 'P';
      const position = { board, turn: 'w', castling: '', enPassant: null, halfmove: 0, fullmove: 1, history: [] };
      const result = makeChessMove(position, 'a7', 'a8', promotion);
      expect(result.ok).toBe(true);
      expect(result.state.board[0][0]).toBe(promotion.toUpperCase());
    }
  });

  it('detects checkmate (Fool’s Mate)', () => {
    let state = chessInitialState();
    for (const [from, to] of [['f2','f3'], ['e7','e5'], ['g2','g4'], ['d8','h4']]) {
      const result = makeChessMove(state, from, to);
      expect(result.ok).toBe(true);
      state = result.state;
    }
    expect(chessStatus(state)).toMatchObject({ over: true, checkmate: true, winner: 'b' });
  });
});

describe('Checkers engine', () => {
  it('starts with legal moves and supports a normal move', () => {
    const state = checkersInitialState();
    expect(checkersLegalMoves(state).length).toBeGreaterThan(0);
    expect(makeCheckersMove(state, 'a3', 'b4').ok).toBe(true);
  });

  it('enforces compulsory captures', () => {
    const board = Array.from({ length: 8 }, () => Array(8).fill(''));
    board[5][0] = 'w'; board[4][1] = 'b'; board[5][4] = 'w'; board[2][7] = 'b';
    const state = { board, turn: 'w', forcedFrom: null, history: [] };
    const moves = checkersLegalMoves(state);
    expect(moves).toHaveLength(1);
    expect(moves[0].capture).toEqual([4, 1]);
    const result = makeCheckersMove(state, 'a3', 'c5');
    expect(result.ok).toBe(true);
    expect(result.state.board[4][1]).toBe('');
  });

  it('continues compulsory multi-jumps and promotes a man to king', () => {
    const board = Array.from({ length: 8 }, () => Array(8).fill(''));
    board[4][1] = 'w';
    board[3][2] = 'b';
    board[1][4] = 'b';
    let state = { board, turn: 'w', forcedFrom: null, history: [] };

    const first = makeCheckersMove(state, 'b4', 'd6');
    expect(first.ok).toBe(true);
    expect(first.state.forcedFrom).toEqual([2, 3]);
    expect(first.state.turn).toBe('w');
    expect(checkersLegalMoves(first.state)).toEqual([{ from: [2, 3], to: [0, 5], capture: [1, 4] }]);

    const second = makeCheckersMove(first.state, 'd6', 'f8');
    expect(second.ok).toBe(true);
    expect(second.state.board[0][5]).toBe('W');
    expect(second.state.turn).toBe('b');
    expect(second.state.forcedFrom).toBeNull();
    expect(second.state.board[3][2]).toBe('');
    expect(second.state.board[1][4]).toBe('');

    const promotionBoard = Array.from({ length: 8 }, () => Array(8).fill(''));
    promotionBoard[1][0] = 'w';
    promotionBoard[7][7] = 'b';
    const promotion = makeCheckersMove(
      { board: promotionBoard, turn: 'w', forcedFrom: null, history: [] },
      'a7', 'b8'
    );
    expect(promotion.ok).toBe(true);
    expect(promotion.state.board[0][1]).toBe('W');
  });

  it('detects a winner when a side has no pieces', () => {
    const state = checkersInitialState();
    state.board = Array.from({ length: 8 }, () => Array(8).fill(''));
    state.board[5][0] = 'w';
    expect(checkersStatus(state)).toMatchObject({ over: true, winner: 'w' });
  });
});
