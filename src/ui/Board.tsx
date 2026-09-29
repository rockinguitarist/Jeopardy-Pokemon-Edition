import { useEffect } from 'react';
import { currentBoard, playerName, type GameState } from '../engine';

interface Props {
  game: GameState;
  onPick: (category: number, row: number) => void;
  /** True the first time this round's board is shown, so the tiles flip in once. */
  animate: boolean;
  onAnimated: () => void;
}

export function Board({ game, onPick, animate, onAnimated }: Props) {
  const board = currentBoard(game);
  const rows = board[0].cells.length;

  useEffect(() => {
    if (animate) onAnimated();
  }, [animate, onAnimated]);

  const many = game.players.length > 1;
  return (
    <>
    {many && (
      <p className="turn-banner">
        <strong>{playerName(game, game.activePlayerId)}</strong>, pick a tile
      </p>
    )}
    <div className="board" style={{ gridTemplateColumns: `repeat(${board.length}, 1fr)` }}>
      {board.map((c, col) => (
        <div
          key={c.id}
          className={`cat-name ${animate ? 'drop-in' : ''}`}
          style={animate ? { animationDelay: `${col * 90}ms` } : undefined}
        >
          {c.name}
        </div>
      ))}
      {Array.from({ length: rows }, (_, row) =>
        board.map((c, col) => {
          const cell = c.cells[row];
          const open = cell.status === 'open';
          return (
            <button
              key={`${c.id}-${row}`}
              className={`cell ${animate ? 'flip-in' : ''}`}
              style={animate ? { animationDelay: `${300 + (col + row * board.length) * 35}ms` } : undefined}
              disabled={!open}
              onClick={() => onPick(col, row)}
              aria-label={`${c.name} for ${cell.value}`}
            >
              {open ? `$${cell.value}` : ''}
            </button>
          );
        }),
      )}
    </div>
    </>
  );
}
