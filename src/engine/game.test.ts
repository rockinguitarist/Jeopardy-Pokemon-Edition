import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createGame,
  currentBoard,
  currentCell,
  dailyDoubleBounds,
  finalBounds,
  halfWager,
} from './game';
import { seededRng } from './rng';
import { makePool } from './testUtils';
import type { GameState } from './types';

const P = 'p1';

function newGame(seed = 1, players?: { id: string; name: string }[]): GameState {
  return createGame(makePool(14), { rng: seededRng(seed), players });
}

function start(s: GameState): GameState {
  return applyAction(s, { type: 'continue' });
}

/** Finds an open cell matching the predicate on the current board. */
function find(s: GameState, dd: boolean) {
  const board = currentBoard(s);
  for (let c = 0; c < board.length; c++) {
    for (let r = 0; r < board[c].cells.length; r++) {
      const cell = board[c].cells[r];
      if (cell.status === 'open' && cell.dailyDouble === dd) return { category: c, row: r, cell };
    }
  }
  throw new Error('no cell');
}

function answerRight(s: GameState, playerId = P): GameState {
  return applyAction(s, { type: 'answer', playerId, choice: 'right' });
}

/** Plays every remaining cell of the current round, answering correctly. */
function clearRound(s: GameState, choice = 'right'): GameState {
  let state = s;
  for (;;) {
    if (state.phase === 'feedback') {
      state = applyAction(state, { type: 'continue' });
      continue;
    }
    if (state.phase !== 'board') return state;
    const open = currentBoard(state)
      .flatMap((c, category) => c.cells.map((cell, row) => ({ category, row, cell })))
      .find((x) => x.cell.status === 'open');
    if (!open) return state;
    state = applyAction(state, { type: 'pick', playerId: P, category: open.category, row: open.row });
    if (state.phase === 'wager') {
      state = applyAction(state, { type: 'wager', playerId: P, amount: 5 });
    }
    state = applyAction(state, { type: 'answer', playerId: P, choice });
  }
}

describe('createGame', () => {
  it('builds two boards and a final question', () => {
    const s = newGame();
    expect(s.boards[0]).toHaveLength(6);
    expect(s.boards[1]).toHaveLength(6);
    expect(s.phase).toBe('roundIntro');
    expect(s.final.question.difficulty).toBe(5);
    expect(s.players).toEqual([{ id: 'p1', name: 'Player 1', score: 0 }]);
  });

  it('never repeats a category within a game', () => {
    const s = newGame(5);
    const ids = [...s.boards[0], ...s.boards[1]].map((c) => c.id).concat(s.final.category.id);
    expect(new Set(ids).size).toBe(13);
  });

  it('is reproducible from a seed', () => {
    expect(newGame(7)).toEqual(newGame(7));
  });
});

describe('regular questions', () => {
  it('adds the value for a correct answer', () => {
    let s = start(newGame());
    const { category, row, cell } = find(s, false);
    s = applyAction(s, { type: 'pick', playerId: P, category, row });
    expect(s.phase).toBe('question');
    s = answerRight(s);
    expect(s.players[0].score).toBe(cell.value);
    expect(s.phase).toBe('feedback');
    expect(currentBoard(s)[category].cells[row].status).toBe('correct');
  });

  it('subtracts the value for a wrong answer', () => {
    let s = start(newGame());
    const { category, row, cell } = find(s, false);
    s = applyAction(s, { type: 'pick', playerId: P, category, row });
    s = applyAction(s, { type: 'answer', playerId: P, choice: 'wrong-1' });
    expect(s.players[0].score).toBe(-cell.value);
  });

  it('leaves the score unchanged on a pass', () => {
    let s = start(newGame());
    const { category, row } = find(s, false);
    s = applyAction(s, { type: 'pick', playerId: P, category, row });
    s = applyAction(s, { type: 'answer', playerId: P, choice: null });
    expect(s.players[0].score).toBe(0);
    expect(s.lastResult?.outcome).toBe('pass');
  });

  it('cannot pick a used cell or act out of turn', () => {
    let s = start(newGame(1, [
      { id: 'p1', name: 'A' },
      { id: 'p2', name: 'B' },
    ]));
    const { category, row } = find(s, false);
    expect(applyAction(s, { type: 'pick', playerId: 'p2', category, row })).toBe(s);
    s = applyAction(s, { type: 'pick', playerId: 'p1', category, row });
    s = answerRight(s, 'p1');
    s = applyAction(s, { type: 'continue' });
    expect(applyAction(s, { type: 'pick', playerId: 'p1', category, row })).toBe(s);
  });

  it('passes control to the next player after a miss when steals are off', () => {
    let s = start(
      createGame(makePool(14), {
        rng: seededRng(1),
        steals: false,
        players: [
          { id: 'p1', name: 'A' },
          { id: 'p2', name: 'B' },
        ],
      }),
    );
    const { category, row } = find(s, false);
    s = applyAction(s, { type: 'pick', playerId: 'p1', category, row });
    s = applyAction(s, { type: 'answer', playerId: 'p1', choice: 'wrong-1' });
    expect(s.activePlayerId).toBe('p2');
  });

  it('rejects an answer that is not one of the choices', () => {
    let s = start(newGame());
    const { category, row } = find(s, false);
    s = applyAction(s, { type: 'pick', playerId: P, category, row });
    expect(applyAction(s, { type: 'answer', playerId: P, choice: 'nope' })).toBe(s);
  });
});

describe('daily doubles', () => {
  it('asks for a wager before revealing the question', () => {
    let s = start(newGame());
    const { category, row, cell } = find(s, true);
    s = applyAction(s, { type: 'pick', playerId: P, category, row });
    expect(s.phase).toBe('wager');
    expect(s.shownQuestionIds).not.toContain(cell.question.id);
    s = applyAction(s, { type: 'wager', playerId: P, amount: 500 });
    expect(s.phase).toBe('question');
    expect(s.shownQuestionIds).toContain(cell.question.id);
  });

  it('bounds wagers: min 5, max is the board maximum when score is low', () => {
    const s = newGame();
    expect(dailyDoubleBounds(s, P)).toEqual({ min: 5, max: 1000 });
    expect(dailyDoubleBounds({ ...s, round: 2 }, P)).toEqual({ min: 5, max: 2000 });
  });

  it('allows wagering the whole score when it exceeds the board maximum', () => {
    const s = newGame();
    const rich = { ...s, players: [{ ...s.players[0], score: 4200 }] };
    expect(dailyDoubleBounds(rich, P).max).toBe(4200);
  });

  it('rejects out-of-range wagers', () => {
    let s = start(newGame());
    const { category, row } = find(s, true);
    s = applyAction(s, { type: 'pick', playerId: P, category, row });
    expect(applyAction(s, { type: 'wager', playerId: P, amount: 4 })).toBe(s);
    expect(applyAction(s, { type: 'wager', playerId: P, amount: 1001 })).toBe(s);
  });

  it('scores the wager, not the cell value', () => {
    let s = start(newGame());
    const { category, row } = find(s, true);
    s = applyAction(s, { type: 'pick', playerId: P, category, row });
    s = applyAction(s, { type: 'wager', playerId: P, amount: 700 });
    s = applyAction(s, { type: 'answer', playerId: P, choice: 'wrong-2' });
    expect(s.players[0].score).toBe(-700);
  });

  it('forfeits the wager on a pass', () => {
    let s = start(newGame());
    const { category, row } = find(s, true);
    s = applyAction(s, { type: 'pick', playerId: P, category, row });
    s = applyAction(s, { type: 'wager', playerId: P, amount: 300 });
    s = applyAction(s, { type: 'answer', playerId: P, choice: null });
    expect(s.players[0].score).toBe(-300);
  });
});

describe('halfWager', () => {
  it('is exactly half the largest wager', () => {
    expect(halfWager({ min: 5, max: 3800 })).toBe(1900);
    expect(halfWager({ min: 0, max: 2500 })).toBe(1250);
  });

  it('rounds down and never goes below the minimum', () => {
    expect(halfWager({ min: 5, max: 3801 })).toBe(1900);
    expect(halfWager({ min: 5, max: 1000 })).toBe(500);
    expect(halfWager({ min: 5, max: 6 })).toBe(5);
    expect(halfWager({ min: 0, max: 0 })).toBe(0);
  });
});

describe('round flow', () => {
  it('moves to round 2 and then Final Jeopardy', () => {
    let s = start(newGame());
    s = clearRound(s);
    expect(s.round).toBe(2);
    expect(s.phase).toBe('roundIntro');
    s = clearRound(start(s));
    expect(s.phase).toBe('finalCategory');
    expect(s.final.eligible).toEqual([P]);
  });

  it('records every revealed question id', () => {
    const s = clearRound(start(newGame()));
    expect(s.shownQuestionIds).toHaveLength(30);
  });
});

describe('final jeopardy', () => {
  function toFinal(): GameState {
    const s = clearRound(start(newGame()));
    return clearRound(start(s));
  }

  it('shows the category, then takes a wager, then the question', () => {
    let s = toFinal();
    expect(s.phase).toBe('finalCategory');
    s = applyAction(s, { type: 'continue' });
    expect(s.phase).toBe('finalWager');
    expect(s.shownQuestionIds).not.toContain(s.final.question.id);
    s = applyAction(s, { type: 'wager', playerId: P, amount: 100 });
    expect(s.phase).toBe('finalQuestion');
    expect(s.shownQuestionIds).toContain(s.final.question.id);
  });

  it('limits the wager to 0..score', () => {
    const s = applyAction(toFinal(), { type: 'continue' });
    const score = s.players[0].score;
    expect(finalBounds(s, P)).toEqual({ min: 0, max: score });
    expect(applyAction(s, { type: 'wager', playerId: P, amount: score + 1 })).toBe(s);
    expect(applyAction(s, { type: 'wager', playerId: P, amount: -1 })).toBe(s);
  });

  it('pays or charges the wager and ends in results', () => {
    let s = applyAction(toFinal(), { type: 'continue' });
    const before = s.players[0].score;
    s = applyAction(s, { type: 'wager', playerId: P, amount: 1000 });
    s = answerRight(s);
    expect(s.players[0].score).toBe(before + 1000);
    expect(s.phase).toBe('finalFeedback');
    s = applyAction(s, { type: 'continue' });
    expect(s.phase).toBe('results');
  });

  it('is skipped when the score is not above zero', () => {
    let s = clearRound(start(newGame()), 'wrong-1');
    s = clearRound(start(s), 'wrong-1');
    expect(s.players[0].score).toBeLessThan(0);
    expect(s.phase).toBe('results');
  });
});

describe('currentCell', () => {
  it('is null on the board and the picked cell during a question', () => {
    let s = start(newGame());
    expect(currentCell(s)).toBeNull();
    const { category, row, cell } = find(s, false);
    s = applyAction(s, { type: 'pick', playerId: P, category, row });
    expect(currentCell(s)).toBe(currentBoard(s)[category].cells[row]);
    expect(currentCell(s)?.value).toBe(cell.value);
  });
});
