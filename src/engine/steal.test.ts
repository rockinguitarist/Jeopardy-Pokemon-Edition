import { describe, expect, it } from 'vitest';
import { applyAction, createGame, currentBoard } from './game';
import { seededRng } from './rng';
import { makePool } from './testUtils';
import type { GameState, TurnRule } from './types';

const PLAYERS = [
  { id: 'p1', name: 'Ann' },
  { id: 'p2', name: 'Ben' },
  { id: 'p3', name: 'Cy' },
];
const TILE = { category: 0, row: 1 };
const VALUE = 400;

function game(turnRule: TurnRule, options: { steals?: boolean; count?: number } = {}): GameState {
  const s = createGame(makePool(14), {
    rng: seededRng(1),
    players: PLAYERS.slice(0, options.count ?? 3),
    turnRule,
    steals: options.steals ?? true,
  });
  return applyAction(s, { type: 'continue' });
}

/** Ann picks a normal tile and misses, which opens the steal to Ben and then Cy. */
function annMisses(turnRule: TurnRule = 'keep', options: { steals?: boolean; count?: number } = {}): GameState {
  const s = applyAction(game(turnRule, options), { type: 'pick', playerId: 'p1', ...TILE });
  expect(currentBoard(s)[TILE.category].cells[TILE.row].dailyDouble).toBe(false);
  return applyAction(s, { type: 'answer', playerId: 'p1', choice: 'wrong-1' });
}

const score = (s: GameState, id: string) => s.players.find((p) => p.id === id)!.score;
const status = (s: GameState) => currentBoard(s)[TILE.category].cells[TILE.row].status;

describe('steals', () => {
  it('open to the other players, in seat order, after a wrong answer', () => {
    const s = annMisses();
    expect(s.phase).toBe('steal');
    expect(s.steal).toEqual({ queue: ['p2', 'p3'], eliminated: ['wrong-1'] });
    expect(score(s, 'p1')).toBe(-VALUE);
    // The tile stays open until the question is settled.
    expect(status(s)).toBe('open');
  });

  it('can only be answered by the player whose turn it is', () => {
    const s = annMisses();
    expect(applyAction(s, { type: 'answer', playerId: 'p3', choice: 'right' })).toBe(s);
    expect(applyAction(s, { type: 'answer', playerId: 'p1', choice: 'right' })).toBe(s);
  });

  it('reject a choice that was already crossed out', () => {
    const s = annMisses();
    expect(applyAction(s, { type: 'answer', playerId: 'p2', choice: 'wrong-1' })).toBe(s);
  });

  it('award a correct steal the tile value and settle the question', () => {
    const s = applyAction(annMisses(), { type: 'answer', playerId: 'p2', choice: 'right' });
    expect(s.phase).toBe('feedback');
    expect(score(s, 'p2')).toBe(VALUE);
    expect(score(s, 'p1')).toBe(-VALUE);
    expect(status(s)).toBe('correct');
    expect(s.attempts.map((a) => [a.playerId, a.outcome])).toEqual([
      ['p1', 'wrong'],
      ['p2', 'correct'],
    ]);
    expect(s.steal).toBeNull();
  });

  it('give a successful stealer control when the winner keeps the board', () => {
    let s = annMisses('keep');
    s = applyAction(s, { type: 'answer', playerId: 'p2', choice: null });
    s = applyAction(s, { type: 'answer', playerId: 'p3', choice: 'right' });
    expect(s.activePlayerId).toBe('p3');
  });

  it('pass control to the player after the picker when turns rotate', () => {
    let s = annMisses('rotate');
    s = applyAction(s, { type: 'answer', playerId: 'p2', choice: null });
    s = applyAction(s, { type: 'answer', playerId: 'p3', choice: 'right' });
    expect(s.activePlayerId).toBe('p2');
  });

  it('charge a wrong steal, cross out the choice and offer it to the next player', () => {
    const s = applyAction(annMisses(), { type: 'answer', playerId: 'p2', choice: 'wrong-2' });
    expect(s.phase).toBe('steal');
    expect(score(s, 'p2')).toBe(-VALUE);
    expect(s.steal).toEqual({ queue: ['p3'], eliminated: ['wrong-1', 'wrong-2'] });
  });

  it('let a player decline for free', () => {
    const s = applyAction(annMisses(), { type: 'answer', playerId: 'p2', choice: null });
    expect(score(s, 'p2')).toBe(0);
    expect(s.phase).toBe('steal');
    expect(s.steal!.queue).toEqual(['p3']);
    expect(s.steal!.eliminated).toEqual(['wrong-1']);
  });

  it('reveal the answer when nobody gets it, then pass control on from the picker', () => {
    let s = annMisses('keep');
    s = applyAction(s, { type: 'answer', playerId: 'p2', choice: 'wrong-2' });
    s = applyAction(s, { type: 'answer', playerId: 'p3', choice: 'wrong-3' });
    expect(s.phase).toBe('feedback');
    expect(status(s)).toBe('wrong');
    expect(s.attempts).toHaveLength(3);
    expect(s.activePlayerId).toBe('p2');
    expect(score(s, 'p1') + score(s, 'p2') + score(s, 'p3')).toBe(-3 * VALUE);
  });

  it('settle the tile when everyone declines', () => {
    let s = annMisses();
    s = applyAction(s, { type: 'answer', playerId: 'p2', choice: null });
    s = applyAction(s, { type: 'answer', playerId: 'p3', choice: null });
    expect(s.phase).toBe('feedback');
    expect(status(s)).toBe('wrong');
    expect(score(s, 'p2')).toBe(0);
    expect(score(s, 'p3')).toBe(0);
  });

  it('clear the attempts when play returns to the board', () => {
    let s = applyAction(annMisses(), { type: 'answer', playerId: 'p2', choice: 'right' });
    s = applyAction(s, { type: 'continue' });
    expect(s.phase).toBe('board');
    expect(s.attempts).toEqual([]);
  });

  it('do not open after a pass or a correct answer', () => {
    const s = applyAction(game('keep'), { type: 'pick', playerId: 'p1', ...TILE });
    expect(applyAction(s, { type: 'answer', playerId: 'p1', choice: null }).phase).toBe('feedback');
    expect(applyAction(s, { type: 'answer', playerId: 'p1', choice: 'right' }).phase).toBe('feedback');
  });

  it('do not open on a Daily Double', () => {
    let s = game('keep');
    const dd = currentBoard(s)
      .flatMap((c, category) => c.cells.map((cell, row) => ({ category, row, cell })))
      .find((x) => x.cell.dailyDouble)!;
    s = applyAction(s, { type: 'pick', playerId: 'p1', category: dd.category, row: dd.row });
    s = applyAction(s, { type: 'wager', playerId: 'p1', amount: 5 });
    expect(applyAction(s, { type: 'answer', playerId: 'p1', choice: 'wrong-1' }).phase).toBe('feedback');
  });

  it('can be switched off, and never apply to a single player', () => {
    expect(annMisses('keep', { steals: false }).phase).toBe('feedback');
    expect(annMisses('keep', { count: 1 }).phase).toBe('feedback');
  });
});
