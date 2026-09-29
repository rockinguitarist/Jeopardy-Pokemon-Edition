import { describe, expect, it } from 'vitest';
import { addScore, bestScore, MAX_SCORES, type ScoreEntry } from './scores';

const e = (score: number, date = '2026-01-01'): ScoreEntry => ({ score, date });

describe('addScore', () => {
  it('ranks a new best first', () => {
    const { list, rank } = addScore([e(500), e(300)], e(900));
    expect(rank).toBe(1);
    expect(list.map((x) => x.score)).toEqual([900, 500, 300]);
  });

  it('inserts in the middle', () => {
    const { list, rank } = addScore([e(900), e(300)], e(500));
    expect(rank).toBe(2);
    expect(list.map((x) => x.score)).toEqual([900, 500, 300]);
  });

  it('ranks ties below the earlier game', () => {
    const { list, rank } = addScore([e(500, 'old')], e(500, 'new'));
    expect(rank).toBe(2);
    expect(list.map((x) => x.date)).toEqual(['old', 'new']);
  });

  it('drops the lowest score when the table is full', () => {
    const full = Array.from({ length: MAX_SCORES }, (_, i) => e(1000 - i * 10));
    const { list, rank } = addScore(full, e(995));
    expect(list).toHaveLength(MAX_SCORES);
    expect(rank).toBe(2);
    expect(list[list.length - 1].score).toBe(920);
  });

  it('rejects a score that does not beat a full table', () => {
    const full = Array.from({ length: MAX_SCORES }, (_, i) => e(1000 - i * 10));
    const { list, rank } = addScore(full, e(10));
    expect(rank).toBeNull();
    expect(list).toEqual(full);
  });

  it('ignores zero and negative scores', () => {
    expect(addScore([], e(0)).rank).toBeNull();
    expect(addScore([e(100)], e(-50)).list).toEqual([e(100)]);
  });

  it('does not mutate its input', () => {
    const input = [e(100)];
    addScore(input, e(200));
    expect(input).toEqual([e(100)]);
  });
});

describe('bestScore', () => {
  it('is the top entry, or 0 when empty', () => {
    expect(bestScore([e(700), e(200)])).toBe(700);
    expect(bestScore([])).toBe(0);
  });
});
