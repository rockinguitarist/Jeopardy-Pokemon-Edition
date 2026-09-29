import { useState } from 'react';
import { currentBoard, dailyDoubleBounds, halfWager, playerName, type GameState } from '../engine';

export function WagerScreen({ game, onWager }: { game: GameState; onWager: (amount: number) => void }) {
  const { min, max } = dailyDoubleBounds(game, game.current!.playerId);
  const [amount, setAmount] = useState(min);
  const valid = Number.isInteger(amount) && amount >= min && amount <= max;
  const category = currentBoard(game)[game.current!.category].name;

  return (
    <div className="screen">
      <h1 className="dd-title">Daily Double!</h1>
      <p>
        {game.players.length > 1 && <><strong>{playerName(game, game.current!.playerId)}</strong>, </>}
        the category is <strong>{category}</strong>
      </p>
      <WagerInput amount={amount} min={min} max={max} onChange={setAmount} />
      <button className="big" disabled={!valid} onClick={() => onWager(amount)}>
        Lock in wager
      </button>
    </div>
  );
}

export function WagerInput(p: {
  amount: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="wager">
      <p className="muted">
        Wager ${p.min.toLocaleString()} to ${p.max.toLocaleString()}
      </p>
      <input
        type="number"
        min={p.min}
        max={p.max}
        value={Number.isNaN(p.amount) ? '' : p.amount}
        onChange={(e) => p.onChange(e.target.value === '' ? NaN : Number(e.target.value))}
      />
      <div className="quick">
        <button className="small" onClick={() => p.onChange(p.min)}>Min</button>
        <button className="small" onClick={() => p.onChange(halfWager(p))}>Half</button>
        <button className="small" onClick={() => p.onChange(p.max)}>Max</button>
      </div>
    </div>
  );
}
