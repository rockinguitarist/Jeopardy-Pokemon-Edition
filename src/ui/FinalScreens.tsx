import { useState } from 'react';
import {
  finalBounds,
  halfWager,
  nextFinalAnswerer,
  nextFinalWagerer,
  playerName,
  type Action,
  type GameState,
  type Player,
} from '../engine';
import type { Settings } from '../storage';
import { QuestionView } from './QuestionView';
import { WagerInput } from './WagerScreen';

interface Props {
  game: GameState;
  settings: Settings;
  act: (a: Action) => void;
}

const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString()}`;

export function FinalScreens({ game, settings, act }: Props) {
  const f = game.final;
  const many = game.players.length > 1;
  // Which player has been handed the keyboard. Each step needs a fresh "ready", so nobody peeks.
  const [readyFor, setReadyFor] = useState<string | null>(null);

  if (game.phase === 'finalCategory') {
    return (
      <div className="screen">
        <h1 className="gold">Final Jeopardy!</h1>
        <p className="muted">The category is</p>
        <p className="final-cat">{f.category.name}</p>
        {many && (
          <p className="muted">
            Only players with a score above $0 play. Each takes a turn at the keyboard, in secret.
          </p>
        )}
        <button className="big" onClick={() => act({ type: 'continue' })} autoFocus>
          Make my wager
        </button>
      </div>
    );
  }

  if (game.phase === 'finalWager') {
    const who = nextFinalWagerer(game);
    if (!who) return null;
    const step = `wager-${who.id}`;
    if (many && readyFor !== step) {
      return <Gate name={who.name} action="make a wager" onReady={() => setReadyFor(step)} />;
    }
    return (
      <FinalWager
        key={who.id}
        game={game}
        player={who}
        onWager={(amount) => act({ type: 'wager', playerId: who.id, amount })}
      />
    );
  }

  if (game.phase === 'finalQuestion') {
    const who = nextFinalAnswerer(game);
    if (!who) return null;
    const step = `answer-${who.id}`;
    if (many && readyFor !== step) {
      return <Gate name={who.name} action="answer" onReady={() => setReadyFor(step)} />;
    }
    return (
      <QuestionView
        key={who.id}
        heading={`Final Jeopardy · ${f.category.name}${many ? ` · ${who.name}` : ''} · Wager ${money(f.wagers[who.id] ?? 0)}`}
        question={f.question}
        choices={f.choices}
        result={null}
        timerSeconds={settings.timerEnabled ? settings.timerSeconds : null}
        onAnswer={(choice) => act({ type: 'answer', playerId: who.id, choice })}
        onContinue={() => undefined}
      />
    );
  }

  // finalFeedback: alone, show the usual answer screen; with others, reveal everyone at once.
  if (!many) {
    const me = game.players[0].id;
    return (
      <QuestionView
        heading={`Final Jeopardy · ${f.category.name} · Wager ${money(f.wagers[me] ?? 0)}`}
        question={f.question}
        choices={f.choices}
        result={f.results[me] ?? null}
        timerSeconds={null}
        onAnswer={() => undefined}
        onContinue={() => act({ type: 'continue' })}
      />
    );
  }
  return <FinalReveal game={game} onContinue={() => act({ type: 'continue' })} />;
}

/** A "pass the keyboard" screen shown between players so nobody sees another player's step. */
function Gate({ name, action, onReady }: { name: string; action: string; onReady: () => void }) {
  return (
    <div className="screen">
      <h1 className="gold">Final Jeopardy!</h1>
      <p className="gate-name">{name}</p>
      <p className="muted">Everyone else, look away. It's {name}'s turn to {action}.</p>
      <button className="big" onClick={onReady} autoFocus>
        I'm {name}. Ready
      </button>
    </div>
  );
}

function FinalWager({ game, player, onWager }: { game: GameState; player: Player; onWager: (n: number) => void }) {
  const { min, max } = finalBounds(game, player.id);
  const [amount, setAmount] = useState(halfWager({ min, max }));
  const valid = Number.isInteger(amount) && amount >= min && amount <= max;
  const many = game.players.length > 1;
  return (
    <div className="screen">
      <h1 className="gold">Final Jeopardy!</h1>
      <p>
        {many && <><strong>{player.name}</strong>, you have {money(player.score)}. </>}
        The category is <strong>{game.final.category.name}</strong>
      </p>
      <WagerInput amount={amount} min={min} max={max} onChange={setAmount} />
      <button className="big" disabled={!valid} onClick={() => onWager(amount)}>
        Lock in wager
      </button>
    </div>
  );
}

function FinalReveal({ game, onContinue }: { game: GameState; onContinue: () => void }) {
  const f = game.final;
  const sitting = game.players.filter((p) => !f.eligible.includes(p.id));
  return (
    <div className="screen">
      <h1 className="gold">Final Jeopardy!</h1>
      <p className="muted">{f.category.name}</p>
      <p className="prompt">{f.question.prompt}</p>
      <p>
        The answer was <strong>{f.question.answer}</strong>.
      </p>
      {f.question.explanation && <p className="muted">{f.question.explanation}</p>}
      <table className="reveal-table">
        <thead>
          <tr>
            <th>Player</th>
            <th>Wager</th>
            <th>Answer</th>
            <th>Result</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          {game.players
            .filter((p) => f.eligible.includes(p.id))
            .map((p) => {
              const r = f.results[p.id];
              return (
                <tr key={p.id} className={r.outcome}>
                  <td>{p.name}</td>
                  <td>{money(f.wagers[p.id])}</td>
                  <td>{r.chosen ?? 'Passed'}</td>
                  <td>{r.outcome === 'correct' ? `+${money(r.delta)}` : money(r.delta)}</td>
                  <td>{money(p.score)}</td>
                </tr>
              );
            })}
        </tbody>
      </table>
      {sitting.length > 0 && (
        <p className="muted">
          {sitting.map((p) => playerName(game, p.id)).join(', ')} sat this one out with a score of $0 or less.
        </p>
      )}
      <button className="big" onClick={onContinue} autoFocus>
        See results
      </button>
    </div>
  );
}
