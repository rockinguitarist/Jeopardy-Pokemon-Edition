import { recencyMap } from './history';
import { pickOne, shuffle, weightedIndex } from './rng';
import type {
  BoardCategory,
  Category,
  Cell,
  Difficulty,
  History,
  Question,
  Rng,
  Round,
} from './types';

export const DIFFICULTIES: Difficulty[] = [1, 2, 3, 4, 5];
export const MAX_CATEGORIES_PER_ROUND = 6;
export const DAILY_DOUBLES: Record<Round, number> = { 1: 1, 2: 2 };
/** Relative odds of a Daily Double landing in each row (top row first). */
export const DAILY_DOUBLE_ROW_WEIGHTS = [1, 2, 4, 5, 5];

export function cellValue(round: Round, difficulty: Difficulty): number {
  return difficulty * 200 * round;
}

export function maxBoardValue(round: Round): number {
  return cellValue(round, 5);
}

/** A category is playable only with at least 5 questions at every difficulty. */
export function isCategoryComplete(category: Category): boolean {
  return DIFFICULTIES.every(
    (d) => category.questions.filter((q) => q.difficulty === d).length >= 5,
  );
}

/**
 * Picks unseen questions first; when a difficulty has none left, falls back
 * to the least recently seen. Ties are broken randomly.
 */
export function pickQuestion(
  category: Category,
  difficulty: Difficulty,
  recency: Map<string, number>,
  rng: Rng,
  exclude: ReadonlySet<string> = new Set(),
): Question {
  const pool = category.questions.filter(
    (q) => q.difficulty === difficulty && !exclude.has(q.id),
  );
  if (pool.length === 0) {
    throw new Error(`Category "${category.id}" has no question at difficulty ${difficulty}`);
  }
  const score = (q: Question) => (recency.has(q.id) ? recency.get(q.id)! : Infinity);
  const best = Math.max(...pool.map(score));
  return pickOne(
    pool.filter((q) => score(q) === best),
    rng,
  );
}

export function placeDailyDoubles(
  columns: number,
  rows: number,
  count: number,
  rng: Rng,
): { col: number; row: number }[] {
  const placed: { col: number; row: number }[] = [];
  const total = Math.min(count, columns * rows);
  // Like the real show, avoid two in one column when there are enough columns.
  const spreadColumns = total <= columns;
  for (let n = 0; n < total; n++) {
    const options: { col: number; row: number; weight: number }[] = [];
    for (let col = 0; col < columns; col++) {
      if (spreadColumns && placed.some((p) => p.col === col)) continue;
      for (let row = 0; row < rows; row++) {
        if (placed.some((p) => p.col === col && p.row === row)) continue;
        options.push({ col, row, weight: DAILY_DOUBLE_ROW_WEIGHTS[row] ?? 1 });
      }
    }
    const chosen = options[weightedIndex(options.map((o) => o.weight), rng)];
    placed.push({ col: chosen.col, row: chosen.row });
  }
  return placed;
}

export interface BuildRoundResult {
  board: BoardCategory[];
  questionIds: string[];
}

export function buildRound(
  categories: readonly Category[],
  round: Round,
  history: History,
  rng: Rng,
): BuildRoundResult {
  const recency = recencyMap(history);
  const dailyDoubles = placeDailyDoubles(
    categories.length,
    DIFFICULTIES.length,
    DAILY_DOUBLES[round],
    rng,
  );
  const questionIds: string[] = [];
  const board = categories.map((category, col): BoardCategory => {
    const cells = DIFFICULTIES.map((difficulty, row): Cell => {
      const question = pickQuestion(category, difficulty, recency, rng);
      questionIds.push(question.id);
      return {
        question,
        choices: shuffle(question.choices, rng),
        value: cellValue(round, difficulty),
        dailyDouble: dailyDoubles.some((p) => p.col === col && p.row === row),
        status: 'open',
      };
    });
    return { id: category.id, name: category.name, cells };
  });
  return { board, questionIds };
}

/**
 * Chooses the categories for a whole game. The Final Jeopardy category is
 * drawn first from the finalEligible ones, then the round categories are
 * drawn at random from the rest, with no repeats.
 */
export function selectCategories(
  pool: readonly Category[],
  rng: Rng,
  perRound: number = MAX_CATEGORIES_PER_ROUND,
): { round1: Category[]; round2: Category[]; final: Category } {
  const playable = pool.filter(isCategoryComplete);
  const eligible = playable.filter((c) => c.finalEligible);
  if (eligible.length === 0) {
    throw new Error('No playable category is flagged finalEligible');
  }
  const final = pickOne(eligible, rng);
  const rest = shuffle(
    playable.filter((c) => c.id !== final.id),
    rng,
  );
  // Small pools (early development) get smaller boards instead of failing.
  const size = Math.min(perRound, Math.floor(rest.length / 2));
  if (size < 1) {
    throw new Error('Need at least 3 playable categories to start a game');
  }
  return { round1: rest.slice(0, size), round2: rest.slice(size, size * 2), final };
}
