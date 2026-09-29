import { currentBoard, playerName, type GameState } from '../engine';

export function RoundIntro({ game, onContinue }: { game: GameState; onContinue: () => void }) {
  const board = currentBoard(game);
  const many = game.players.length > 1;
  const first = playerName(game, game.activePlayerId);
  return (
    <div className="screen">
      <h1>{game.round === 1 ? 'Jeopardy!' : 'Double Jeopardy!'}</h1>
      <p className="muted">
        {game.round === 1 ? 'Here are your categories' : 'Values are doubled. Two Daily Doubles are hiding.'}
      </p>
      <ul className="reveal">
        {board.map((c) => (
          <li key={c.id}>{c.name}</li>
        ))}
      </ul>
      {many && (
        <p>
          <strong>{first}</strong> {game.round === 1 ? 'picks first.' : 'has the lowest score and picks first.'}
        </p>
      )}
      <button className="big" onClick={onContinue} autoFocus>
        Let's play
      </button>
    </div>
  );
}
