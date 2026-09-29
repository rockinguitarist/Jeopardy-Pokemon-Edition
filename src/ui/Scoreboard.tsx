import { useEffect, useRef, useState } from 'react';
import type { GameState } from '../engine';
import { AnimatedNumber } from './AnimatedNumber';

const LABELS: Record<GameState['phase'], string> = {
  roundIntro: '',
  board: '',
  wager: 'Daily Double!',
  question: '',
  steal: 'Steal!',
  feedback: '',
  finalCategory: 'Final Jeopardy',
  finalWager: 'Final Jeopardy',
  finalQuestion: 'Final Jeopardy',
  finalFeedback: 'Final Jeopardy',
  results: '',
};

/** A score that flashes green or red when it changes. */
function Score({ value }: { value: number }) {
  const previous = useRef(value);
  const [flash, setFlash] = useState('');
  useEffect(() => {
    if (value === previous.current) return;
    setFlash(value > previous.current ? 'up' : 'down');
    previous.current = value;
    const id = setTimeout(() => setFlash(''), 900);
    return () => clearTimeout(id);
  }, [value]);
  return (
    <strong className={`score ${value < 0 ? 'neg' : ''} ${flash}`}>
      <AnimatedNumber value={value} />
    </strong>
  );
}

interface Props {
  game: GameState;
  soundEnabled: boolean;
  onToggleSound: () => void;
}

export function Scoreboard({ game, soundEnabled, onToggleSound }: Props) {
  // Whose turn it is only matters while the board is in play.
  const showTurn = game.players.length > 1 && !game.phase.startsWith('final');
  // During a steal the spotlight moves to whoever is being offered the question.
  const activeId = game.phase === 'steal' ? game.steal?.queue[0] : game.activePlayerId;
  const round = LABELS[game.phase] || (game.round === 1 ? 'Jeopardy' : 'Double Jeopardy');
  return (
    <header className="scoreboard">
      <span className="round">{round}</span>
      <div className="players">
        {game.players.map((pl) => (
          <span key={pl.id} className={`player ${showTurn && pl.id === activeId ? 'active' : ''}`}>
            {pl.name}: <Score value={pl.score} />
          </span>
        ))}
        <button
          className="icon"
          onClick={onToggleSound}
          aria-label={soundEnabled ? 'Mute sound' : 'Turn sound on'}
          title={soundEnabled ? 'Mute sound' : 'Turn sound on'}
        >
          {soundEnabled ? '🔊' : '🔇'}
        </button>
      </div>
    </header>
  );
}
