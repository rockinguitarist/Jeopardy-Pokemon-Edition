import type { History } from './types';

export const DEFAULT_HISTORY_GAMES = 5;

/**
 * Maps each remembered question ID to how many games ago it was last shown
 * (0 = the most recent game). Unseen IDs are absent from the map.
 */
export function recencyMap(history: History): Map<string, number> {
  const map = new Map<string, number>();
  history.forEach((ids, gamesAgo) => {
    for (const id of ids) {
      if (!map.has(id)) map.set(id, gamesAgo);
    }
  });
  return map;
}

/** Adds a finished game to the front of the history, keeping only `keep` games. */
export function recordGame(
  history: History,
  shownIds: readonly string[],
  keep: number = DEFAULT_HISTORY_GAMES,
): History {
  return [Array.from(new Set(shownIds)), ...history].slice(0, Math.max(0, keep));
}
