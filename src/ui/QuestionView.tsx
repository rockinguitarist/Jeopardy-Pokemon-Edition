import { useEffect } from 'react';
import type { LastResult, Question } from '../engine';
import { sounds } from './sound';
import { useCountdown } from './useCountdown';

interface Props {
  heading: string;
  /** Shown in the verdict when more than one person is playing. */
  playerName?: string;
  /** A line above the question, used to offer a steal. */
  notice?: string;
  /** Choices already answered wrongly: struck out and disabled, and shown as misses on the reveal. */
  crossedOut?: string[];
  /** One line per attempt, shown on the reveal when several people tried. */
  attemptLog?: string[];
  /** Replaces the verdict line, for when nobody got it. */
  verdictOverride?: string;
  question: Question;
  choices: string[];
  /** Set once the question has been answered. */
  result: LastResult | null;
  timerSeconds: number | null;
  onAnswer: (choice: string | null) => void;
  onContinue: () => void;
}

/** Media lives in public/media. BASE_URL is relative, so the built game works from any folder. */
const mediaUrl = (src: string) => `${import.meta.env.BASE_URL}media/${src}`;

/** Cries are named cries/<dex number>.ogg, and the matching sprite is sprites/<dex number>.png. */
const spriteFor = (src: string) => src.match(/^cries\/(\d+)\.ogg$/)?.[1];

export function QuestionView(p: Props) {
  const answering = p.result === null;
  const timed = answering && p.timerSeconds !== null;
  const left = useCountdown(p.timerSeconds ?? 0, timed, () => p.onAnswer(null));
  const media = p.question.media;
  const crossed = new Set(p.crossedOut ?? []);

  useEffect(() => {
    if (timed && left > 0 && left <= 5) sounds.tick();
  }, [left, timed]);

  // 1-4 pick an answer, P passes.
  useEffect(() => {
    if (!answering) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= p.choices.length) {
        if (!crossed.has(p.choices[n - 1])) p.onAnswer(p.choices[n - 1]);
      }
      else if (e.key === 'p' || e.key === 'P') p.onAnswer(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answering, p.choices, p.onAnswer]);

  const revealSprite = !answering && media?.type === 'audio' ? spriteFor(media.src) : undefined;

  return (
    <div className="screen question">
      <div className="q-heading">{p.heading}</div>
      {timed && (
        <div className="timer-wrap">
          <div className={`timer ${left <= 5 ? 'low' : ''}`}>{left}s</div>
          <div className="timer-bar">
            <span style={{ animationDuration: `${p.timerSeconds}s` }} />
          </div>
        </div>
      )}
      {p.notice && <p className="steal-banner">{p.notice}</p>}
      <p className="prompt">{p.question.prompt}</p>
      {media?.type === 'audio' && <audio controls autoPlay src={mediaUrl(media.src)} />}
      {media?.type === 'image' && (
        <img
          className={`media sprite ${media.silhouette && answering ? 'silhouette' : ''}`}
          src={mediaUrl(media.src)}
          alt={answering && media.silhouette ? 'Silhouette of a Pokémon' : ''}
        />
      )}
      {revealSprite && <img className="media sprite reveal" src={mediaUrl(`sprites/${revealSprite}.png`)} alt="" />}

      <div className="choices">
        {p.choices.map((c, i) => {
          let cls = 'choice';
          if (p.result) {
            if (c === p.result.answer) cls += ' right';
            else if (c === p.result.chosen || crossed.has(c)) cls += ' wrong';
          } else if (crossed.has(c)) {
            cls += ' eliminated';
          }
          return (
            <button
              key={c}
              className={cls}
              style={{ animationDelay: `${i * 60}ms` }}
              disabled={!answering || crossed.has(c)}
              onClick={() => p.onAnswer(c)}
            >
              <kbd>{i + 1}</kbd>
              {c}
            </button>
          );
        })}
      </div>

      {answering ? (
        <button className="small pass" onClick={() => p.onAnswer(null)}>
          Pass <kbd>P</kbd>
        </button>
      ) : (
        <div className="feedback">
          <p className={`verdict ${p.verdictOverride ? 'wrong' : p.result!.outcome}`}>
            {p.verdictOverride}
            {!p.verdictOverride && p.result!.outcome === 'correct' &&
              `${p.playerName ? `${p.playerName} is correct!` : 'Correct!'} +$${p.result!.delta.toLocaleString()}`}
            {!p.verdictOverride && p.result!.outcome === 'wrong' &&
              `${p.playerName ? `Sorry ${p.playerName}, that's wrong.` : "Sorry, that's wrong."} −$${Math.abs(p.result!.delta).toLocaleString()}`}
            {!p.verdictOverride && p.result!.outcome === 'pass' &&
              (p.result!.delta < 0
                ? `${p.playerName ? `${p.playerName} passed.` : 'Passed.'} −$${Math.abs(p.result!.delta).toLocaleString()}`
                : `${p.playerName ? `${p.playerName} passed.` : 'Passed.'} No penalty.`)}
          </p>
          {p.attemptLog && (
            <ul className="attempt-log">
              {p.attemptLog.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          )}
          <p>The answer was <strong>{p.result!.answer}</strong>.</p>
          {p.result!.explanation && <p className="muted">{p.result!.explanation}</p>}
          <button className="big" onClick={p.onContinue} autoFocus>
            Continue
          </button>
        </div>
      )}
    </div>
  );
}
