import { describe, expect, it } from 'vitest';
import { recencyMap, recordGame } from './history';

describe('recordGame', () => {
  it('keeps only the last N games, newest first', () => {
    let h: string[][] = [];
    for (let i = 0; i < 7; i++) h = recordGame(h, [`q${i}`], 5);
    expect(h).toHaveLength(5);
    expect(h[0]).toEqual(['q6']);
    expect(h[4]).toEqual(['q2']);
  });

  it('dedupes ids within a game', () => {
    expect(recordGame([], ['a', 'a', 'b'])).toEqual([['a', 'b']]);
  });
});

describe('recencyMap', () => {
  it('records the most recent game each id appeared in', () => {
    const map = recencyMap([['a'], ['a', 'b']]);
    expect(map.get('a')).toBe(0);
    expect(map.get('b')).toBe(1);
    expect(map.has('c')).toBe(false);
  });
});
