import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createGame,
  currentBoard,
  nextFinalAnswerer,
  nextFinalWagerer,
  standings,
} from './game';
import { seededRng } from './rng';
import { makePool } from './testUtils';
import type { GameState, TurnRule } from './types';

const PLAYERS = [
  { id: 'p1', name: 'Ann' },
  { id: 'p2', name: 'Ben' },
  { id: 'p3', name: 'Cy' },
];

function newGame(turnRule: TurnRule, count = 3, seed = 1, steals = false): GameState {
  const s = createGame(makePool(14), { rng: seededRng(seed), players: PLAYERS.slice(0, count), turnRule, steals });
  return applyAction(s, { type: 'continue' });
}

/**
 * Plays out the rest of the current round. Whoever is in control picks the next open
 * tile, and each player answers the way `answers` says ('right' or 'wrong-1').
 */
function playRound(s: GameState, answers: Record<string, string>): GameState {
  let st = s;
  for (let i = 0; i < 300; i++) {
    if (st.phase === 'board') {
      const open = currentBoard(st)
        .flatMap((c, category) => c.cells.map((cell, row) => ({ category, row, cell })))
        .find((x) => x.cell.status === 'open')!;
      st = applyAction(st, { type: 'pick', playerId: st.activePlayerId, category: open.category, row: open.row });
    } else if (st.phase === 'wager') {
      st = applyAction(st, { type: 'wager', playerId: st.current!.playerId, amount: 5 });
    } else if (st.phase === 'question') {
      const who = st.current!.playerId;
      st = applyAction(st, { type: 'answer', playerId: who, choice: answers[who] });
    } else if (st.phase === 'steal') {
      // Everyone declines, so these tests stay about the plain turn rules.
      st = applyAction(st, { type: 'answer', playerId: st.steal!.queue[0], choice: null });
    } else if (st.phase === 'feedback') {
      st = applyAction(st, { type: 'continue' });
    } else {
      return st;
    }
  }
  throw new Error('round did not finish');
}

describe('turn rules', () => {
  it("'keep' lets a correct answer hold control and passes it after a miss", () => {
    let s = newGame('keep');
    const tile = { category: 0, row: 0 };
    s = applyAction(s, { type: 'pick', playerId: 'p1', ...tile });
    s = applyAction(s, { type: 'answer', playerId: 'p1', choice: 'right' });
    expect(s.activePlayerId).toBe('p1');
    s = applyAction(s, { type: 'continue' });
    s = applyAction(s, { type: 'pick', playerId: 'p1', category: 0, row: 1 });
    s = applyAction(s, { type: 'answer', playerId: 'p1', choice: 'wrong-1' });
    expect(s.activePlayerId).toBe('p2');
  });

  it("'rotate' passes control on even after a correct answer", () => {
    let s = newGame('rotate');
    s = applyAction(s, { type: 'pick', playerId: 'p1', category: 0, row: 0 });
    s = applyAction(s, { type: 'answer', playerId: 'p1', choice: 'right' });
    expect(s.activePlayerId).toBe('p2');
    s = applyAction(s, { type: 'continue' });
    s = applyAction(s, { type: 'pick', playerId: 'p2', category: 0, row: 1 });
    s = applyAction(s, { type: 'answer', playerId: 'p2', choice: 'right' });
    expect(s.activePlayerId).toBe('p3');
    s = applyAction(s, { type: 'continue' });
    s = applyAction(s, { type: 'pick', playerId: 'p3', category: 0, row: 2 });
    s = applyAction(s, { type: 'answer', playerId: 'p3', choice: 'right' });
    expect(s.activePlayerId).toBe('p1');
  });

  it('a player who is not in control cannot pick or answer', () => {
    let s = newGame('keep');
    expect(applyAction(s, { type: 'pick', playerId: 'p2', category: 0, row: 0 })).toBe(s);
    s = applyAction(s, { type: 'pick', playerId: 'p1', category: 0, row: 0 });
    expect(applyAction(s, { type: 'answer', playerId: 'p2', choice: 'right' })).toBe(s);
  });
});

describe('Double Jeopardy', () => {
  it('starts with the player who is furthest behind', () => {
    // Ann answers correctly and Ben and Cy miss, so Ann leads at the end of round 1.
    const s = playRound(newGame('rotate'), { p1: 'right', p2: 'wrong-1', p3: 'wrong-1' });
    expect(s.phase).toBe('roundIntro');
    expect(s.round).toBe(2);
    const lowest = Math.min(...s.players.map((p) => p.score));
    const first = s.players.find((p) => p.score === lowest)!;
    expect(s.activePlayerId).toBe(first.id);
    expect(s.activePlayerId).not.toBe('p1');
  });

  it('picks the single lowest scorer even when they sit later in the order', () => {
    let s = newGame('rotate');
    // Give Cy a clearly lower score than Ben by making only Cy miss.
    s = playRound(s, { p1: 'right', p2: 'right', p3: 'wrong-1' });
    expect(s.activePlayerId).toBe('p3');
  });
});

describe('Final Jeopardy with several players', () => {
  function toFinal(): GameState {
    // Ann and Cy answer right, Ben always wrong, so Ben ends at or below zero.
    let s = playRound(newGame('rotate'), { p1: 'right', p2: 'wrong-1', p3: 'right' });
    s = applyAction(s, { type: 'continue' });
    s = playRound(s, { p1: 'right', p2: 'wrong-1', p3: 'right' });
    expect(s.phase).toBe('finalCategory');
    return applyAction(s, { type: 'continue' });
  }

  it('only includes players with a score above zero', () => {
    const s = toFinal();
    expect(s.final.eligible).toEqual(['p1', 'p3']);
    expect(s.players.find((p) => p.id === 'p2')!.score).toBeLessThanOrEqual(0);
  });

  it('takes wagers from eligible players only, in seat order', () => {
    let s = toFinal();
    expect(nextFinalWagerer(s)?.id).toBe('p1');
    expect(applyAction(s, { type: 'wager', playerId: 'p2', amount: 0 })).toBe(s);
    s = applyAction(s, { type: 'wager', playerId: 'p1', amount: 100 });
    expect(s.phase).toBe('finalWager');
    expect(nextFinalWagerer(s)?.id).toBe('p3');
    // A player cannot wager twice.
    expect(applyAction(s, { type: 'wager', playerId: 'p1', amount: 5 })).toBe(s);
    s = applyAction(s, { type: 'wager', playerId: 'p3', amount: 0 });
    expect(s.phase).toBe('finalQuestion');
    expect(nextFinalWagerer(s)).toBeUndefined();
  });

  it('keeps every result hidden and every score unchanged until all have answered', () => {
    let s = toFinal();
    const before = Object.fromEntries(s.players.map((p) => [p.id, p.score]));
    s = applyAction(s, { type: 'wager', playerId: 'p1', amount: 200 });
    s = applyAction(s, { type: 'wager', playerId: 'p3', amount: 300 });

    s = applyAction(s, { type: 'answer', playerId: 'p1', choice: 'right' });
    expect(s.phase).toBe('finalQuestion');
    expect(s.lastResult).toBeNull();
    expect(s.players.find((p) => p.id === 'p1')!.score).toBe(before.p1);
    expect(nextFinalAnswerer(s)?.id).toBe('p3');

    s = applyAction(s, { type: 'answer', playerId: 'p3', choice: 'wrong-1' });
    expect(s.phase).toBe('finalFeedback');
    const after = Object.fromEntries(s.players.map((p) => [p.id, p.score]));
    expect(after.p1).toBe(before.p1 + 200);
    expect(after.p3).toBe(before.p3 - 300);
    expect(after.p2).toBe(before.p2);
    expect(s.final.results.p1.outcome).toBe('correct');
    expect(s.final.results.p3.outcome).toBe('wrong');
  });

  it('ends in results after the reveal', () => {
    let s = toFinal();
    s = applyAction(s, { type: 'wager', playerId: 'p1', amount: 0 });
    s = applyAction(s, { type: 'wager', playerId: 'p3', amount: 0 });
    s = applyAction(s, { type: 'answer', playerId: 'p1', choice: null });
    s = applyAction(s, { type: 'answer', playerId: 'p3', choice: null });
    expect(s.phase).toBe('finalFeedback');
    expect(applyAction(s, { type: 'continue' }).phase).toBe('results');
  });

  it('skips Final Jeopardy when nobody has a positive score', () => {
    let s = playRound(newGame('rotate', 2), { p1: 'wrong-1', p2: 'wrong-1' });
    s = applyAction(s, { type: 'continue' });
    s = playRound(s, { p1: 'wrong-1', p2: 'wrong-1' });
    expect(s.phase).toBe('results');
  });
});

describe('standings', () => {
  it('orders by score and shares a rank for ties', () => {
    const s = newGame('keep');
    const withScores = {
      ...s,
      players: [
        { ...s.players[0], score: 500 },
        { ...s.players[1], score: 900 },
        { ...s.players[2], score: 500 },
      ],
    };
    const rows = standings(withScores).map((r) => [r.player.id, r.rank]);
    expect(rows).toEqual([
      ['p2', 1],
      ['p1', 2],
      ['p3', 2],
    ]);
  });
});
