import { describe, expect, it } from 'vitest';
import {
  buildRound,
  cellValue,
  isCategoryComplete,
  placeDailyDoubles,
  pickQuestion,
  selectCategories,
} from './board';
import { recencyMap } from './history';
import { seededRng } from './rng';
import { makeCategory, makePool } from './testUtils';

describe('cellValue', () => {
  it('doubles values in round 2', () => {
    expect([1, 2, 3, 4, 5].map((d) => cellValue(1, d as 1))).toEqual([200, 400, 600, 800, 1000]);
    expect([1, 2, 3, 4, 5].map((d) => cellValue(2, d as 1))).toEqual([400, 800, 1200, 1600, 2000]);
  });
});

describe('isCategoryComplete', () => {
  it('requires 5 questions at every difficulty', () => {
    expect(isCategoryComplete(makeCategory('a'))).toBe(true);
    expect(isCategoryComplete(makeCategory('a', false, 4))).toBe(false);
    const c = makeCategory('a');
    c.questions = c.questions.filter((q) => q.difficulty !== 3);
    expect(isCategoryComplete(c)).toBe(false);
  });
});

describe('selectCategories', () => {
  it('draws 13 unique categories with an eligible final', () => {
    const pool = makePool(30);
    const { round1, round2, final } = selectCategories(pool, seededRng(1));
    const ids = [...round1, ...round2, final].map((c) => c.id);
    expect(round1).toHaveLength(6);
    expect(round2).toHaveLength(6);
    expect(new Set(ids).size).toBe(13);
    expect(final.finalEligible).toBe(true);
  });

  it('skips incomplete categories', () => {
    const pool = [...makePool(14), makeCategory('short', true, 4)];
    for (let seed = 0; seed < 20; seed++) {
      const { round1, round2, final } = selectCategories(pool, seededRng(seed));
      expect([...round1, ...round2, final].some((c) => c.id === 'short')).toBe(false);
    }
  });

  it('shrinks the boards for tiny pools', () => {
    const { round1, round2 } = selectCategories(makePool(3, 1), seededRng(1));
    expect(round1).toHaveLength(1);
    expect(round2).toHaveLength(1);
  });

  it('throws when nothing can be the final category', () => {
    expect(() => selectCategories(makePool(13, 0), seededRng(1))).toThrow();
  });
});

describe('placeDailyDoubles', () => {
  it('puts round 2 doubles in different columns and favours lower rows', () => {
    const rowCounts = [0, 0, 0, 0, 0];
    for (let seed = 0; seed < 300; seed++) {
      const dds = placeDailyDoubles(6, 5, 2, seededRng(seed));
      expect(dds).toHaveLength(2);
      expect(dds[0].col).not.toBe(dds[1].col);
      dds.forEach((d) => rowCounts[d.row]++);
    }
    expect(rowCounts[4]).toBeGreaterThan(rowCounts[0]);
  });
});

describe('pickQuestion', () => {
  it('prefers unseen questions', () => {
    const cat = makeCategory('a');
    const seen = cat.questions.filter((q) => q.difficulty === 1).slice(0, 4).map((q) => q.id);
    for (let seed = 0; seed < 20; seed++) {
      const q = pickQuestion(cat, 1, recencyMap([seen]), seededRng(seed));
      expect(q.id).toBe('a-d1-4');
    }
  });

  it('falls back to the least recently seen when all were seen', () => {
    const cat = makeCategory('a');
    const ids = cat.questions.filter((q) => q.difficulty === 1).map((q) => q.id);
    // ids[0] was shown longest ago; ids[1..4] more recently.
    const history = [ids.slice(1), [], [ids[0]]];
    for (let seed = 0; seed < 20; seed++) {
      expect(pickQuestion(cat, 1, recencyMap(history), seededRng(seed)).id).toBe(ids[0]);
    }
  });
});

describe('buildRound', () => {
  it('builds correct values and the right number of Daily Doubles', () => {
    const cats = makePool(6);
    const r1 = buildRound(cats, 1, [], seededRng(3));
    const r2 = buildRound(cats, 2, [], seededRng(3));
    expect(r1.board.flatMap((c) => c.cells).filter((c) => c.dailyDouble)).toHaveLength(1);
    expect(r2.board.flatMap((c) => c.cells).filter((c) => c.dailyDouble)).toHaveLength(2);
    expect(r1.board[0].cells.map((c) => c.value)).toEqual([200, 400, 600, 800, 1000]);
    expect(r2.board[0].cells.map((c) => c.value)).toEqual([400, 800, 1200, 1600, 2000]);
    expect(r1.questionIds).toHaveLength(30);
  });

  it('shuffles choices without losing any', () => {
    const { board } = buildRound(makePool(6), 1, [], seededRng(9));
    for (const cell of board.flatMap((c) => c.cells)) {
      expect([...cell.choices].sort()).toEqual([...cell.question.choices].sort());
    }
  });
});
