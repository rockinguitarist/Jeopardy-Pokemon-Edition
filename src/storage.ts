import { DEFAULT_HISTORY_GAMES, type History, type TurnRule } from './engine';
import type { ScoreEntry } from './scores';

// Everything is keyed per player profile so it carries over to multiplayer.
export const DEFAULT_PROFILE = 'player1';

export interface Settings {
  timerEnabled: boolean;
  timerSeconds: number;
  historyGames: number;
  soundEnabled: boolean;
  /** How many people play, 1 to MAX_PLAYERS. */
  playerCount: number;
  /** Names for every seat; only the first `playerCount` are used. */
  playerNames: string[];
  turnRule: TurnRule;
  /** After a wrong answer the other players may steal. */
  steals: boolean;
}

export const MAX_PLAYERS = 4;

export const DEFAULT_SETTINGS: Settings = {
  timerEnabled: false,
  timerSeconds: 20,
  historyGames: DEFAULT_HISTORY_GAMES,
  soundEnabled: true,
  playerCount: 1,
  playerNames: Array.from({ length: MAX_PLAYERS }, (_, i) => `Player ${i + 1}`),
  turnRule: 'keep',
  steals: true,
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable: the game still works, it just forgets.
  }
}

export const loadHistory = (profile: string): History => read(`jpk:history:${profile}`, []);
export const saveHistory = (profile: string, h: History) => write(`jpk:history:${profile}`, h);
export const resetHistory = (profile: string) => write(`jpk:history:${profile}`, []);

/** The leaderboard, best first. Older saves that only kept a single high score are carried over. */
export function loadScores(profile: string): ScoreEntry[] {
  const list = read<ScoreEntry[] | null>(`jpk:scores:${profile}`, null);
  if (list) return list;
  const legacy = read<number>(`jpk:high:${profile}`, 0);
  return legacy > 0 ? [{ score: legacy, date: new Date(0).toISOString() }] : [];
}
export const saveScores = (profile: string, list: ScoreEntry[]) => write(`jpk:scores:${profile}`, list);

export const loadSettings = (): Settings => ({ ...DEFAULT_SETTINGS, ...read('jpk:settings', {}) });
export const saveSettings = (s: Settings) => write('jpk:settings', s);
