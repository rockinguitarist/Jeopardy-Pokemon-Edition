import type { TurnRule } from '../engine';
import { MAX_PLAYERS, type Settings } from '../storage';

interface Props {
  playableCount: number;
  totalCount: number;
  highScore: number;
  settings: Settings;
  onSettings: (s: Settings) => void;
  onResetHistory: () => void;
  onStart: () => void;
}

export function TitleScreen(p: Props) {
  // A game needs 3 playable categories: 1 per round plus 1 for Final Jeopardy.
  const canStart = p.playableCount >= 3;
  const { settings } = p;
  const many = settings.playerCount > 1;

  function setName(index: number, name: string) {
    const playerNames = settings.playerNames.slice();
    playerNames[index] = name;
    p.onSettings({ ...settings, playerNames });
  }

  return (
    <div className="screen title">
      <h1>Jeopardy!</h1>
      <h2>Pokémon Edition</h2>
      <p className="muted">
        {p.playableCount} of {p.totalCount} categories ready
        {!many && <> · High score: ${p.highScore.toLocaleString()}</>}
      </p>

      <div className="players-setup">
        <h3>Players</h3>
        <div className="segmented" role="group" aria-label="Number of players">
          {Array.from({ length: MAX_PLAYERS }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              className={n === settings.playerCount ? 'on' : ''}
              aria-pressed={n === settings.playerCount}
              onClick={() => p.onSettings({ ...settings, playerCount: n })}
            >
              {n}
            </button>
          ))}
        </div>
        {many && (
          <>
            <div className="names">
              {settings.playerNames.slice(0, settings.playerCount).map((name, i) => (
                <input
                  key={i}
                  value={name}
                  maxLength={16}
                  aria-label={`Name of player ${i + 1}`}
                  placeholder={`Player ${i + 1}`}
                  onChange={(e) => setName(i, e.target.value)}
                />
              ))}
            </div>
            <label className="rule">
              After a correct answer{' '}
              <select
                value={settings.turnRule}
                onChange={(e) => p.onSettings({ ...settings, turnRule: e.target.value as TurnRule })}
              >
                <option value="keep">the same player picks again</option>
                <option value="rotate">the next player picks</option>
              </select>
            </label>
            <label className="rule">
              <input
                type="checkbox"
                checked={settings.steals}
                onChange={(e) => p.onSettings({ ...settings, steals: e.target.checked })}
              />{' '}
              Steals: after a wrong answer, the others can try
            </label>
            <p className="muted small-note">
              Players share one screen and take turns.{' '}
              {settings.steals
                ? 'A wrong answer is offered to the other players in turn. A wrong steal costs the same. Passing is free.'
                : 'After a miss or a pass, the next player picks.'}
            </p>
          </>
        )}
      </div>

      <button className="big" disabled={!canStart} onClick={p.onStart}>
        Start Game
      </button>

      <div className="settings">
        <h3>Settings</h3>
        <label>
          <input
            type="checkbox"
            checked={settings.soundEnabled}
            onChange={(e) => p.onSettings({ ...settings, soundEnabled: e.target.checked })}
          />{' '}
          Sound effects
        </label>
        <label>
          <input
            type="checkbox"
            checked={settings.timerEnabled}
            onChange={(e) => p.onSettings({ ...settings, timerEnabled: e.target.checked })}
          />{' '}
          Answer timer
        </label>
        {settings.timerEnabled && (
          <label>
            Seconds per question{' '}
            <input
              type="number"
              min={5}
              max={120}
              value={settings.timerSeconds}
              onChange={(e) =>
                p.onSettings({ ...settings, timerSeconds: Math.max(5, Number(e.target.value) || 20) })
              }
            />
          </label>
        )}
        <label>
          Games of history to avoid repeats{' '}
          <input
            type="number"
            min={0}
            max={50}
            value={settings.historyGames}
            onChange={(e) =>
              p.onSettings({ ...settings, historyGames: Math.max(0, Number(e.target.value) || 0) })
            }
          />
        </label>
        <button
          className="small"
          onClick={() => {
            if (confirm('Forget which questions you have already seen?')) p.onResetHistory();
          }}
        >
          Reset question history
        </button>
      </div>
    </div>
  );
}
