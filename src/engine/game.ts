import { buildRound, maxBoardValue, pickQuestion, selectCategories } from './board';
import { recencyMap } from './history';
import { shuffle } from './rng';
import type {
  Action,
  BoardCategory,
  Category,
  Cell,
  GameState,
  History,
  LastResult,
  Player,
  Rng,
  TurnRule,
} from './types';

export const MIN_WAGER = 5;

export interface GameOptions {
  players?: { id: string; name: string }[];
  history?: History;
  rng?: Rng;
  categoriesPerRound?: number;
  turnRule?: TurnRule;
  /** Let the other players steal after a wrong answer. Default true; needs 2+ players. */
  steals?: boolean;
}

export function createGame(
  pool: readonly Category[],
  options: GameOptions = {},
): GameState {
  const rng = options.rng ?? Math.random;
  const history = options.history ?? [];
  const players: Player[] = (options.players ?? [{ id: 'p1', name: 'Player 1' }]).map((p) => ({
    ...p,
    score: 0,
  }));
  const picked = selectCategories(pool, rng, options.categoriesPerRound);
  const r1 = buildRound(picked.round1, 1, history, rng);
  const r2 = buildRound(picked.round2, 2, history, rng);
  const finalQuestion = pickQuestion(picked.final, 5, recencyMap(history), rng);

  return {
    players,
    activePlayerId: players[0].id,
    turnRule: options.turnRule ?? 'keep',
    stealsEnabled: options.steals ?? true,
    round: 1,
    boards: [r1.board, r2.board],
    phase: 'roundIntro',
    current: null,
    lastResult: null,
    steal: null,
    attempts: [],
    final: {
      category: { id: picked.final.id, name: picked.final.name },
      question: finalQuestion,
      choices: shuffle(finalQuestion.choices, rng),
      eligible: [],
      wagers: {},
      results: {},
    },
    shownQuestionIds: [],
  };
}

// ---------- selectors ----------

export function currentBoard(state: GameState): BoardCategory[] {
  return state.boards[state.round - 1];
}

export function currentCell(state: GameState): Cell | null {
  if (!state.current) return null;
  return currentBoard(state)[state.current.category].cells[state.current.row];
}

export function getPlayer(state: GameState, id: string): Player | undefined {
  return state.players.find((p) => p.id === id);
}

export function dailyDoubleBounds(state: GameState, playerId: string) {
  const score = getPlayer(state, playerId)?.score ?? 0;
  return { min: MIN_WAGER, max: Math.max(score, maxBoardValue(state.round)) };
}

export function finalBounds(state: GameState, playerId: string) {
  return { min: 0, max: Math.max(0, getPlayer(state, playerId)?.score ?? 0) };
}

/** The player currently offered a steal, if any. */
export function currentStealer(state: GameState): Player | undefined {
  return state.steal ? getPlayer(state, state.steal.queue[0]) : undefined;
}

export function playerName(state: GameState, id: string): string {
  return getPlayer(state, id)?.name ?? '';
}

/** First eligible player, in seat order, who has not yet wagered in Final Jeopardy. */
export function nextFinalWagerer(state: GameState): Player | undefined {
  return state.players.find((p) => state.final.eligible.includes(p.id) && !(p.id in state.final.wagers));
}

/** First eligible player, in seat order, who has not yet answered in Final Jeopardy. */
export function nextFinalAnswerer(state: GameState): Player | undefined {
  return state.players.find((p) => state.final.eligible.includes(p.id) && !(p.id in state.final.results));
}

/** Players from highest score to lowest. Equal scores share a rank. */
export function standings(state: GameState): { player: Player; rank: number }[] {
  const sorted = state.players.slice().sort((a, b) => b.score - a.score);
  const rows: { player: Player; rank: number }[] = [];
  sorted.forEach((player, i) => {
    const prev = rows[i - 1];
    rows.push({ player, rank: prev && prev.player.score === player.score ? prev.rank : i + 1 });
  });
  return rows;
}

/** Half of the largest allowed wager, rounded down, never below the minimum. */
export function halfWager(bounds: { min: number; max: number }): number {
  return Math.max(bounds.min, Math.floor(bounds.max / 2));
}

export function roundIsComplete(state: GameState): boolean {
  return currentBoard(state).every((c) => c.cells.every((cell) => cell.status !== 'open'));
}

// ---------- reducer ----------

function updateScore(state: GameState, playerId: string, delta: number): Player[] {
  return state.players.map((p) => (p.id === playerId ? { ...p, score: p.score + delta } : p));
}

function updateCell(state: GameState, category: number, row: number, cell: Cell): GameState['boards'] {
  const idx = state.round - 1;
  const board = state.boards[idx].map((c, ci) =>
    ci === category ? { ...c, cells: c.cells.map((x, ri) => (ri === row ? cell : x)) } : c,
  );
  const boards: GameState['boards'] = [state.boards[0], state.boards[1]];
  boards[idx] = board;
  return boards;
}

function grade(question: { answer: string; explanation?: string }, chosen: string | null, stake: number, playerId: string, passCosts: boolean): LastResult {
  const base = { playerId, chosen, answer: question.answer, explanation: question.explanation };
  if (chosen === null) {
    return { ...base, outcome: 'pass', delta: passCosts ? -stake : 0 };
  }
  return chosen === question.answer
    ? { ...base, outcome: 'correct', delta: stake }
    : { ...base, outcome: 'wrong', delta: -stake };
}

function nextPlayerId(state: GameState, from: string): string {
  const i = state.players.findIndex((p) => p.id === from);
  return state.players[(i + 1) % state.players.length].id;
}

/** Everyone except `from`, in seat order starting with the player after them. */
function orderAfter(state: GameState, from: string): string[] {
  const i = state.players.findIndex((p) => p.id === from);
  return state.players.map((_, k) => state.players[(i + 1 + k) % state.players.length].id).filter((id) => id !== from);
}

function afterFeedback(state: GameState): GameState {
  if (!roundIsComplete(state)) return { ...state, phase: 'board', current: null, lastResult: null, attempts: [] };
  if (state.round === 1) {
    // The player furthest behind chooses first in Double Jeopardy.
    const behind = state.players.reduce((low, p) => (p.score < low.score ? p : low));
    return { ...state, round: 2, activePlayerId: behind.id, phase: 'roundIntro', current: null, lastResult: null, attempts: [] };
  }
  // Final Jeopardy is only playable with a score above zero.
  const eligible = state.players.filter((p) => p.score > 0).map((p) => p.id);
  if (eligible.length === 0) return { ...state, phase: 'results', current: null, lastResult: null, attempts: [] };
  return {
    ...state,
    phase: 'finalCategory',
    current: null,
    lastResult: null,
    attempts: [],
    final: { ...state.final, eligible },
  };
}

/** Pure game reducer. Invalid actions return the same state object. */
export function applyAction(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'continue':
      return applyContinue(state);
    case 'pick':
      return applyPick(state, action);
    case 'wager':
      return applyWager(state, action);
    case 'answer':
      return applyAnswer(state, action);
  }
}

function applyContinue(state: GameState): GameState {
  switch (state.phase) {
    case 'roundIntro':
      return { ...state, phase: 'board' };
    case 'feedback':
      return afterFeedback(state);
    case 'finalCategory':
      return { ...state, phase: 'finalWager' };
    case 'finalFeedback':
      return { ...state, phase: 'results' };
    default:
      return state;
  }
}

function applyPick(state: GameState, a: Extract<Action, { type: 'pick' }>): GameState {
  if (state.phase !== 'board' || a.playerId !== state.activePlayerId) return state;
  const cell = currentBoard(state)[a.category]?.cells[a.row];
  if (!cell || cell.status !== 'open') return state;
  const current = { playerId: a.playerId, category: a.category, row: a.row, wager: null };
  if (cell.dailyDouble) return { ...state, phase: 'wager', current };
  return {
    ...state,
    phase: 'question',
    current,
    shownQuestionIds: [...state.shownQuestionIds, cell.question.id],
  };
}

function applyWager(state: GameState, a: Extract<Action, { type: 'wager' }>): GameState {
  if (!Number.isInteger(a.amount)) return state;

  if (state.phase === 'wager' && state.current && a.playerId === state.current.playerId) {
    const { min, max } = dailyDoubleBounds(state, a.playerId);
    if (a.amount < min || a.amount > max) return state;
    const cell = currentCell(state)!;
    return {
      ...state,
      phase: 'question',
      current: { ...state.current, wager: a.amount },
      shownQuestionIds: [...state.shownQuestionIds, cell.question.id],
    };
  }

  if (state.phase === 'finalWager') {
    if (!state.final.eligible.includes(a.playerId) || a.playerId in state.final.wagers) return state;
    const { min, max } = finalBounds(state, a.playerId);
    if (a.amount < min || a.amount > max) return state;
    const wagers = { ...state.final.wagers, [a.playerId]: a.amount };
    const allIn = state.final.eligible.every((id) => id in wagers);
    return {
      ...state,
      phase: allIn ? 'finalQuestion' : 'finalWager',
      final: { ...state.final, wagers },
      shownQuestionIds: allIn
        ? [...state.shownQuestionIds, state.final.question.id]
        : state.shownQuestionIds,
    };
  }
  return state;
}

function applyAnswer(state: GameState, a: Extract<Action, { type: 'answer' }>): GameState {
  if (state.phase === 'question' && state.current && a.playerId === state.current.playerId) {
    const cell = currentCell(state)!;
    if (a.choice !== null && !cell.choices.includes(a.choice)) return state;
    const isDD = cell.dailyDouble;
    const stake = isDD ? state.current.wager! : cell.value;
    // A regular pass is free; passing (or timing out) on a Daily Double forfeits the wager.
    const result = grade(cell.question, a.choice, stake, a.playerId, isDD);
    const players = updateScore(state, a.playerId, result.delta);

    // A wrong answer on a normal tile lets the other players try, in seat order.
    if (result.outcome === 'wrong' && state.stealsEnabled && !isDD && state.players.length > 1) {
      const queue = orderAfter(state, a.playerId);
      return {
        ...state,
        phase: 'steal',
        players,
        lastResult: result,
        attempts: [result],
        steal: { queue, eliminated: [a.choice!] },
      };
    }
    return {
      ...state,
      phase: 'feedback',
      players,
      boards: updateCell(state, state.current.category, state.current.row, {
        ...cell,
        status: result.outcome,
      }),
      lastResult: result,
      attempts: [result],
      // Under 'keep', a correct answer holds control; otherwise it passes to the next player.
      activePlayerId:
        state.turnRule === 'keep' && result.outcome === 'correct' ? a.playerId : nextPlayerId(state, a.playerId),
    };
  }

  if (state.phase === 'steal' && state.steal && state.current && a.playerId === state.steal.queue[0]) {
    const cell = currentCell(state)!;
    const { queue, eliminated } = state.steal;
    if (a.choice !== null && (!cell.choices.includes(a.choice) || eliminated.includes(a.choice))) return state;
    // Stealing risks the tile's value; passing is free.
    const result = grade(cell.question, a.choice, cell.value, a.playerId, false);
    const players = updateScore(state, a.playerId, result.delta);
    const attempts = [...state.attempts, result];
    const picker = state.current.playerId;

    if (result.outcome === 'correct') {
      return {
        ...state,
        phase: 'feedback',
        players,
        steal: null,
        boards: updateCell(state, state.current.category, state.current.row, { ...cell, status: 'correct' }),
        lastResult: result,
        attempts,
        activePlayerId: state.turnRule === 'keep' ? a.playerId : nextPlayerId(state, picker),
      };
    }
    const rest = queue.slice(1);
    if (rest.length > 0) {
      return {
        ...state,
        players,
        lastResult: result,
        attempts,
        steal: { queue: rest, eliminated: result.outcome === 'wrong' ? [...eliminated, a.choice!] : eliminated },
      };
    }
    // Nobody got it: reveal the answer and pass control on from whoever picked.
    return {
      ...state,
      phase: 'feedback',
      players,
      steal: null,
      boards: updateCell(state, state.current.category, state.current.row, { ...cell, status: 'wrong' }),
      lastResult: result,
      attempts,
      activePlayerId: nextPlayerId(state, picker),
    };
  }

  if (state.phase === 'finalQuestion') {
    const f = state.final;
    if (!f.eligible.includes(a.playerId) || a.playerId in f.results) return state;
    if (a.choice !== null && !f.choices.includes(a.choice)) return state;
    // Final has no free pass: the wager is at stake either way.
    const result = grade(f.question, a.choice, f.wagers[a.playerId], a.playerId, true);
    const results = { ...f.results, [a.playerId]: result };
    const allDone = f.eligible.every((id) => id in results);
    // Scores change only once everyone has answered, so nobody sees another player's result early.
    const players = allDone
      ? state.players.map((p) => (results[p.id] ? { ...p, score: p.score + results[p.id].delta } : p))
      : state.players;
    return {
      ...state,
      phase: allDone ? 'finalFeedback' : 'finalQuestion',
      players,
      final: { ...f, results },
      lastResult: allDone ? result : null,
    };
  }
  return state;
}
