import { standings, type GameState } from '../engine';
import type { ScoreEntry } from '../scores';
import { Confetti } from './Confetti';

export interface Outcome {
  score: number;
  /** 1-based leaderboard position, or null if the score did not make the table. */
  rank: number | null;
  previousBest: number;
  scores: ScoreEntry[];
}

interface Props {
  game: GameState;
  /** Only set for single-player games, which have a personal high score table. */
  outcome: Outcome | null;
  onAgain: () => void;
  onQuit: () => void;
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString()}`;

export function Results(props: Props) {
  return props.game.players.length > 1 ? <GroupResults {...props} /> : <SoloResults {...props} />;
}

function GroupResults({ game, onAgain, onQuit }: Props) {
  const rows = standings(game);
  const winners = rows.filter((r) => r.rank === 1).map((r) => r.player.name);
  return (
    <div className="screen title">
      <Confetti />
      <h1>Game Over</h1>
      <p className="final-score">
        {winners.length === 1 ? (
          <>
            <strong>{winners[0]}</strong> wins!
          </>
        ) : (
          <>
            A tie between <strong>{winners.join(' and ')}</strong>
          </>
        )}
      </p>
      <table className="leaderboard">
        <caption>Final scores</caption>
        <tbody>
          {rows.map((r) => (
            <tr key={r.player.id} className={r.rank === 1 ? 'you' : ''}>
              <td>{r.rank}</td>
              <td>{r.player.name}</td>
              <td>{money(r.player.score)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="big" onClick={onAgain}>Play again</button>
      <button className="small" onClick={onQuit}>Title screen</button>
    </div>
  );
}

function SoloResults({ game, outcome, onAgain, onQuit }: Props) {
  const score = game.players[0].score;
  const skippedFinal = game.final.eligible.length === 0;
  const newBest = outcome?.rank === 1;
  return (
    <div className="screen title">
      {newBest && <Confetti />}
      <h1>Game Over</h1>
      <p className="final-score">
        Final score: <strong>{money(score)}</strong>
      </p>
      {skippedFinal && <p className="muted">You needed a score above $0 to play Final Jeopardy.</p>}
      {newBest ? (
        <p className="gold big-note">New high score!</p>
      ) : outcome?.rank ? (
        <p className="gold">You made the leaderboard at #{outcome.rank}. Best to beat: ${outcome.previousBest.toLocaleString()}</p>
      ) : (
        <p className="muted">High score to beat: ${(outcome?.previousBest ?? 0).toLocaleString()}</p>
      )}

      {outcome && outcome.scores.length > 0 && (
        <table className="leaderboard">
          <caption>High scores</caption>
          <tbody>
            {outcome.scores.map((s, i) => (
              <tr key={i} className={outcome.rank === i + 1 ? 'you' : ''}>
                <td>{i + 1}</td>
                <td>{money(s.score)}</td>
                <td className="muted">{fmtDate(s.date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <button className="big" onClick={onAgain}>Play again</button>
      <button className="small" onClick={onQuit}>Title screen</button>
    </div>
  );
}
