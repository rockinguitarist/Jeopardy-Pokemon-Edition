export interface ScoreEntry {
  score: number;
  /** ISO date the game finished. */
  date: string;
}

export const MAX_SCORES = 10;

/**
 * Adds a finished game to the leaderboard. Only scores above zero are kept.
 * Ties rank below earlier games with the same score. `rank` is 1-based, or
 * null if the score did not make the table.
 */
export function addScore(
  list: readonly ScoreEntry[],
  entry: ScoreEntry,
  max: number = MAX_SCORES,
): { list: ScoreEntry[]; rank: number | null } {
  if (entry.score <= 0) return { list: list.slice(0, max), rank: null };
  const at = list.findIndex((e) => e.score < entry.score);
  const index = at === -1 ? list.length : at;
  const next = [...list.slice(0, index), entry, ...list.slice(index)].slice(0, max);
  return { list: next, rank: index < max ? index + 1 : null };
}

export const bestScore = (list: readonly ScoreEntry[]): number => list[0]?.score ?? 0;
