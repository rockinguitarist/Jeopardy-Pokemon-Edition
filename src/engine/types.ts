export type Difficulty = 1 | 2 | 3 | 4 | 5;
export type Round = 1 | 2;

/** 'keep': a correct answer keeps control of the board (like the show). 'rotate': control always passes on. */
export type TurnRule = 'keep' | 'rotate';

export interface Media {
  type: 'audio' | 'image';
  src: string;
  /** Draw the image as a black silhouette until the question is answered. */
  silhouette?: boolean;
}

export interface Question {
  id: string;
  difficulty: Difficulty;
  prompt: string;
  choices: string[];
  answer: string;
  explanation?: string;
  media?: Media | null;
}

export interface Category {
  id: string;
  name: string;
  finalEligible: boolean;
  questions: Question[];
}

/** Question IDs shown in each recent game, most recent game first. */
export type History = string[][];

export type Rng = () => number;

export type CellStatus = 'open' | 'correct' | 'wrong' | 'pass';

export interface Cell {
  question: Question;
  /** Choices already shuffled for display. */
  choices: string[];
  value: number;
  dailyDouble: boolean;
  status: CellStatus;
}

export interface BoardCategory {
  id: string;
  name: string;
  /** One cell per difficulty, index 0 = difficulty 1. */
  cells: Cell[];
}

export interface Player {
  id: string;
  name: string;
  score: number;
}

export type Phase =
  | 'roundIntro'
  | 'board'
  | 'wager'
  | 'question'
  | 'steal'
  | 'feedback'
  | 'finalCategory'
  | 'finalWager'
  | 'finalQuestion'
  | 'finalFeedback'
  | 'results';

export interface Current {
  playerId: string;
  category: number;
  row: number;
  /** Set for Daily Doubles once the player has wagered. */
  wager: number | null;
}

export interface LastResult {
  playerId: string;
  outcome: 'correct' | 'wrong' | 'pass';
  delta: number;
  chosen: string | null;
  answer: string;
  explanation?: string;
}

/** After a wrong answer, the other players get a chance to steal, one at a time. */
export interface Steal {
  /** Players still to be offered the question, in seat order. */
  queue: string[];
  /** Choices already answered wrongly, which are crossed out for stealers. */
  eliminated: string[];
}

export interface FinalState {
  category: { id: string; name: string };
  question: Question;
  choices: string[];
  /** Players with a score above zero when Final Jeopardy began. */
  eligible: string[];
  wagers: Record<string, number>;
  results: Record<string, LastResult>;
}

export interface GameState {
  players: Player[];
  activePlayerId: string;
  turnRule: TurnRule;
  /** Whether a wrong answer lets the other players steal. */
  stealsEnabled: boolean;
  round: Round;
  /** boards[0] is Jeopardy, boards[1] is Double Jeopardy. */
  boards: [BoardCategory[], BoardCategory[]];
  phase: Phase;
  current: Current | null;
  lastResult: LastResult | null;
  /** Set while other players are being offered a stolen question. */
  steal: Steal | null;
  /** Everyone's attempt at the current tile, in order. */
  attempts: LastResult[];
  final: FinalState;
  /** Every question ID revealed this game, for the repeat-avoidance history. */
  shownQuestionIds: string[];
}

export type Action =
  | { type: 'continue' }
  | { type: 'pick'; playerId: string; category: number; row: number }
  | { type: 'wager'; playerId: string; amount: number }
  | { type: 'answer'; playerId: string; choice: string | null };
