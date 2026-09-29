import {
  currentBoard,
  currentCell,
  currentStealer,
  playerName,
  type Action,
  type GameState,
  type LastResult,
} from '../engine';
import type { Settings } from '../storage';
import { QuestionView } from './QuestionView';

interface Props {
  game: GameState;
  settings: Settings;
  act: (a: Action) => void;
}

const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString()}`;

export function QuestionScreen({ game, settings, act }: Props) {
  const cell = currentCell(game)!;
  const cur = game.current!;
  const category = currentBoard(game)[cur.category].name;
  const stake = cell.dailyDouble ? cur.wager! : cell.value;
  const many = game.players.length > 1;
  const stealer = game.phase === 'steal' ? currentStealer(game) : undefined;
  // The player who is answering right now: the stealer during a steal, otherwise whoever picked.
  const responder = stealer?.id ?? cur.playerId;
  const who = playerName(game, responder);
  const label = (r: LastResult) => {
    const name = playerName(game, r.playerId);
    if (r.outcome === 'pass') return `${name} passed`;
    return `${name} ${r.outcome === 'correct' ? 'got it' : 'missed'} (${r.delta > 0 ? '+' : ''}${money(r.delta)})`;
  };
  const heading =
    `${many ? `${who} · ` : ''}${category} · ${money(stake)}` +
    `${cell.dailyDouble ? ' · Daily Double' : ''}${stealer ? ' · Steal' : ''}`;

  // With steals, several people may have tried; say so instead of judging only the last attempt.
  const settled = game.phase === 'feedback';
  // After the reveal, name whoever answered last (after a steal that is not the picker).
  const shownName = settled && game.lastResult ? playerName(game, game.lastResult.playerId) : who;
  const crossedOut = stealer
    ? game.steal?.eliminated
    : settled
      ? game.attempts.flatMap((a) => (a.outcome === 'wrong' && a.chosen ? [a.chosen] : []))
      : undefined;
  const nobody = settled && game.attempts.length > 1 && game.lastResult?.outcome !== 'correct';

  return (
    <QuestionView
      // Remount per question and per stealer so the countdown restarts.
      key={`${cell.question.id}-${responder}`}
      heading={heading}
      playerName={many ? shownName : undefined}
      notice={
        stealer
          ? `${playerName(game, game.attempts[0].playerId)} missed. ${stealer.name}, do you want to steal it for ${money(cell.value)}?`
          : undefined
      }
      crossedOut={crossedOut}
      attemptLog={settled && game.attempts.length > 1 ? game.attempts.map(label) : undefined}
      verdictOverride={nobody ? 'Nobody got it.' : undefined}
      question={cell.question}
      choices={cell.choices}
      result={settled ? game.lastResult : null}
      timerSeconds={settings.timerEnabled ? settings.timerSeconds : null}
      onAnswer={(choice) => act({ type: 'answer', playerId: responder, choice })}
      onContinue={() => act({ type: 'continue' })}
    />
  );
}
