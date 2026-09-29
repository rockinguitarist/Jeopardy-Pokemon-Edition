import { useCallback, useEffect, useRef, useState } from 'react';
import { allCategories } from '../data';
import {
  applyAction,
  createGame,
  isCategoryComplete,
  recordGame,
  type Action,
  type GameState,
} from '../engine';
import { addScore, bestScore } from '../scores';
import {
  DEFAULT_PROFILE,
  loadHistory,
  loadScores,
  loadSettings,
  resetHistory,
  saveHistory,
  saveScores,
  saveSettings,
  type Settings,
} from '../storage';
import { Board } from './Board';
import { FinalScreens } from './FinalScreens';
import { QuestionScreen } from './QuestionScreen';
import { Results, type Outcome } from './Results';
import { RoundIntro } from './RoundIntro';
import { Scoreboard } from './Scoreboard';
import { setSoundEnabled, sounds } from './sound';
import { TitleScreen } from './TitleScreen';
import { WagerScreen } from './WagerScreen';

export function App() {
  const [game, setGame] = useState<GameState | null>(null);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // Rounds whose board has already flipped in, so returning from a question does not replay it.
  const animatedRounds = useRef(new Set<number>());

  const playable = allCategories.filter(isCategoryComplete);

  useEffect(() => setSoundEnabled(settings.soundEnabled), [settings.soundEnabled]);

  function updateSettings(next: Settings) {
    setSettings(next);
    saveSettings(next);
  }

  function start() {
    const history = loadHistory(DEFAULT_PROFILE);
    animatedRounds.current.clear();
    setOutcome(null);
    // Empty names fall back to "Player N".
    const players = settings.playerNames
      .slice(0, settings.playerCount)
      .map((name, i) => ({ id: `p${i + 1}`, name: name.trim() || `Player ${i + 1}` }));
    setGame(createGame(playable, { players, history, turnRule: settings.turnRule, steals: settings.steals }));
    sounds.roundStart();
  }

  function act(action: Action) {
    if (!game) return;
    const next = applyAction(game, action);
    if (next === game) return;
    // Every attempt at a tile gets its own sound, including each steal.
    if (next.attempts.length > game.attempts.length) sounds[next.attempts[next.attempts.length - 1].outcome]();
    if (next.phase !== game.phase) playFor(next);
    if (next.phase === 'results' && game.phase !== 'results') finishGame(next);
    setGame(next);
  }

  function playFor(next: GameState) {
    switch (next.phase) {
      case 'finalFeedback':
        // With several players the result is revealed on screen, so a single chime would be misleading.
        if (next.players.length === 1 && next.lastResult) sounds[next.lastResult.outcome]();
        break;
      case 'wager':
        sounds.dailyDouble();
        break;
      case 'roundIntro':
        sounds.roundStart();
        break;
    }
  }

  function finishGame(final: GameState) {
    const history = loadHistory(DEFAULT_PROFILE);
    saveHistory(DEFAULT_PROFILE, recordGame(history, final.shownQuestionIds, settings.historyGames));
    // Group games have no personal high score table; they just crown a winner.
    if (final.players.length > 1) {
      setOutcome(null);
      sounds.win();
      return;
    }
    const score = final.players[0].score;
    const before = loadScores(DEFAULT_PROFILE);
    const { list, rank } = addScore(before, { score, date: new Date().toISOString() });
    saveScores(DEFAULT_PROFILE, list);
    setOutcome({ score, rank, previousBest: bestScore(before), scores: list });
    if (rank === 1) sounds.win();
  }

  const markAnimated = useCallback(() => {
    if (game) animatedRounds.current.add(game.round);
  }, [game]);

  if (!game) {
    return (
      <TitleScreen
        playableCount={playable.length}
        totalCount={allCategories.length}
        highScore={bestScore(loadScores(DEFAULT_PROFILE))}
        settings={settings}
        onSettings={updateSettings}
        onResetHistory={() => resetHistory(DEFAULT_PROFILE)}
        onStart={start}
      />
    );
  }

  let screen;
  switch (game.phase) {
    case 'roundIntro':
      screen = <RoundIntro game={game} onContinue={() => act({ type: 'continue' })} />;
      break;
    case 'board':
      screen = (
        <Board
          game={game}
          animate={!animatedRounds.current.has(game.round)}
          onAnimated={markAnimated}
          onPick={(category, row) => act({ type: 'pick', playerId: game.activePlayerId, category, row })}
        />
      );
      break;
    case 'wager':
      screen = (
        <WagerScreen
          game={game}
          onWager={(amount) => act({ type: 'wager', playerId: game.current!.playerId, amount })}
        />
      );
      break;
    case 'question':
    case 'steal':
    case 'feedback':
      screen = <QuestionScreen game={game} settings={settings} act={act} />;
      break;
    case 'finalCategory':
    case 'finalWager':
    case 'finalQuestion':
    case 'finalFeedback':
      screen = <FinalScreens game={game} settings={settings} act={act} />;
      break;
    case 'results':
      screen = <Results game={game} outcome={outcome} onAgain={start} onQuit={() => setGame(null)} />;
      break;
  }

  return (
    <div className="app">
      {game.phase !== 'results' && (
        <Scoreboard
          game={game}
          soundEnabled={settings.soundEnabled}
          onToggleSound={() => updateSettings({ ...settings, soundEnabled: !settings.soundEnabled })}
        />
      )}
      {screen}
    </div>
  );
}
