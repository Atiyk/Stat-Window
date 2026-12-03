import { useCallback, useState } from 'react';
import type { TeachingExample } from '../content/teaching';
import type { RoundScore } from '../engine/scoring';
import { trackOnce } from '../lib/track';
import { TeachingPlay } from './TeachingPlay';
import './warm-up.css';

/**
 * One untimed question before the official five: the home page's warm-up and the standalone
 * question links (`/q/<slug>`). It is TeachingPlay (real Readout, Ruler, scoring and reveal) with
 * no store: nothing here touches a daily, practice or Survival save, a streak, a best or a
 * percentile, and no shot clock is mounted. After the reveal it offers exactly one way on:
 * `playLabel`, which opens today's official game.
 */
export function WarmUp({ example, where, today, playLabel, onPlay, onSkip, headingId }: {
  example: TeachingExample;
  where: 'home' | 'link';
  today: string;
  /** "Play today's game", or "See today's result" once today's five is done. */
  playLabel: string;
  onPlay: () => void;
  /** Question links only: leave without answering, to today's home (its Play is the start). */
  onSkip?: (() => void) | undefined;
  headingId?: string;
}) {
  const once = useCallback((step: 'start' | 'complete' | 'play' | 'skip') => {
    trackOnce(`warmup:${where}:${step}:${example.id}:${today}`, today, { name: 'warmup', where, step });
  }, [where, today, example.id]);
  const [last, setLast] = useState<RoundScore | null>(null);
  const onProgress = useCallback((step: 'move' | 'lock' | 'resolved', score: RoundScore | null) => {
    if (step === 'move') once('start');
    if (step === 'resolved') { setLast(score); once('complete'); }
  }, [once]);
  const play = () => { once('play'); onPlay(); };
  // A question link is someone else's post: a visitor who came for the game, not this question,
  // must not have to answer it first. The home page already has its own Play above the warm-up.
  const skip = () => { once('skip'); (onSkip ?? onPlay)(); };

  return (
    <TeachingPlay
      example={example}
      className={`warm-up warm-up--${where}`}
      label={where === 'home' ? 'Warm-up question' : 'One-question warm-up'}
      titleAs={where === 'home' ? 'h2' : 'h1'}
      titleId={headingId}
      focusTitle={where === 'link'}
      coach
      onProgress={onProgress}
      status={(
        <p className="context warm-up__status">
          {where === 'home' ? (
            <><span className="warm-up__kind">Warm-up</span><span aria-hidden="true"> · </span>No timer · Doesn’t count</>
          ) : (
            // A cold arrival from a post may not know the site: say what it is, then the terms.
            <><span className="warm-up__kind">Stat Window</span><span aria-hidden="true"> · </span>One NBA question · No timer</>
          )}
        </p>
      )}
      afterStory={<p className="warm-up__next">{nextLine(last)}</p>}
      actions={({ phase, moved, lock, replay }) => (
        phase === 'ready' ? (
          <>
            <button type="button" className="btn btn-primary" disabled={!moved} onClick={lock}>
              {moved ? 'Lock it in' : 'Drag a bracket first'}
            </button>
            {where === 'link' && (
              <button type="button" className="btn btn-quiet warm-up__skip" onClick={skip}>Skip to today’s game</button>
            )}
          </>
        ) : phase === 'resolved' ? (
          <>
            <p className="warm-up__today">Today’s game: five new NBA questions, 24 seconds each.</p>
            <button type="button" className="btn btn-primary" onClick={play}>{playLabel}</button>
            <button type="button" className="btn btn-quiet warm-up__again" onClick={replay}>Try another window</button>
          </>
        ) : (
          <button type="button" className="btn btn-primary" disabled>Revealing…</button>
        )
      )}
    />
  );
}

/** One plain line from the real outcome; no claims about the player beyond this one window. */
export function nextLine(score: RoundScore | null): string {
  if (!score) return '';
  if (!score.hit) return 'That one got away.';
  if (score.points === 0) return 'You caught it. Tighter windows score.';
  return score.points >= 50 ? 'Good read.' : 'On the board.';
}
