import { useEffect, useId, useState, type ReactNode } from 'react';
import { isMixedSportDay } from '../content/cutover';
import type { PracticeTiming } from '../engine/game';
import type { SeasonConfig } from '../engine/season';
import type { SaveStore } from '../engine/storage';
import { HOME_WARMUP } from '../content/promo';
import { formatDay } from '../lib/format';
import { track, trackOnce } from '../lib/track';
import { PracticeTimingChoice } from './PracticeTimingChoice';
import { WarmUp } from './WarmUp';
import { WeekGlance } from './Weekly';
import { FirstWeek } from './FirstWeek';
import { hasFinishedOfficialRun, useOfficialHistory } from './use-history';
import { SiteLinks } from './SiteLinks';
import { RivalryHome } from './RivalryRecord';
import './home.css';


type Props = {
  /** Today's public game number from the season config (beta numbering before launch). */
  gameNumber: number;
  store: SaveStore;
  today: string;
  config: SeasonConfig;
  /** Start today's official five. The one dominant action. */
  onStart: () => void;
  /** Yesterday's verified score line, when there is one. */
  previous?: ReactNode;
  /** Consecutive finished dailies up to yesterday (this season, this browser). */
  streak?: number;
  /** Past puzzles available to practise, newest first. Empty on launch Day 1. */
  archive: readonly string[];
  onPractice: (day: string, timing?: PracticeTiming) => void;
  onScouting: () => void;
  onWeekly: () => void;
  /** Present only when Survival is genuinely open to this player; never forced on. */
  onSurvival?: (() => void) | null | undefined;
  /** The "How to play / question types" slot. Rendered as a quiet link when provided. */
  onHowToPlay?: (() => void) | undefined;
};

/**
 * The pregame home for an unstarted official daily. "Play today's game" is the one dominant
 * action, first on every screen size. A browser that has never finished an official daily gets
 * the offer in plain words and, below Play, one real NBA question to play untimed (it never
 * counts); its reveal leads to the same Play. A returning player gets a short, personal reason to
 * play today instead. Everything else is a quiet secondary row that appears only when it has
 * something real to show. (An unfinished daily resumes directly, and a finished one shows its
 * result, so neither passes through here.)
 */
export function Home({ gameNumber, store, today, config, onStart, previous, streak = 0, archive, onPractice, onScouting, onWeekly, onSurvival, onHowToPlay }: Props) {
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [timing, setTiming] = useState<PracticeTiming>('timed');
  const listId = useId();
  const hasHistory = hasFinishedOfficialRun(store, today, config);
  const who = hasHistory ? 'return' : 'new';
  const warmUpTitle = useId();
  // The eligible-exposure denominator: once per browser and puzzle day.
  useEffect(() => { trackOnce(`home:view:${today}`, today, { name: 'home', step: 'view', who }); }, [today, who]);
  const play = (from: 'home' | 'warmup') => {
    if (from === 'home') trackOnce(`home:play:${today}`, today, { name: 'home', step: 'play', who });
    // The warm-up sits below the fold on phones: the first question must open at the top.
    else window.scrollTo({ top: 0, behavior: 'instant' });
    onStart();
  };

  const togglePractice = () => {
    if (!practiceOpen) track({ name: 'practice_discover', step: 'expand' });
    setPracticeOpen(!practiceOpen);
  };
  const days = showAll ? archive : archive.slice(0, 5);

  return (
    <article className="ready-card home" data-new={!hasHistory || undefined}>
      <div className="home-hero">
        <p className="home-eyebrow">
          {hasHistory ? <>Game {gameNumber}<span aria-hidden="true"> · </span>{formatDay(today)}</> : <>Daily NBA trivia<span aria-hidden="true"> · </span>Game {gameNumber}</>}
        </p>
        <h1>{hasHistory ? 'Today’s five is ready.' : 'Five NBA questions. 500 points on the line.'}</h1>
        <p className="home-lede">
          {hasHistory
            ? 'Five new NBA questions, 24 seconds each.'
            : 'Guess a range for each answer. If the answer is inside, the tighter your range, the more you score.'}
        </p>
        {hasHistory && <ReturnGoal previous={previous} streak={streak} store={store} today={today} config={config} />}
        <div className="home-actions">
          <button type="button" className="btn btn-primary home-play" onClick={() => play('home')}>Play today’s game</button>
        </div>
        {!hasHistory && <p className="home-terms">Free<span aria-hidden="true"> · </span>No account<span aria-hidden="true"> · </span>24 seconds a question<span aria-hidden="true"> · </span>New game every day</p>}
      </div>
      {hasHistory && <RivalryHome runs={store.load().runs} today={today} />}
      {!hasHistory && (
        <section className="home-warmup" aria-labelledby={warmUpTitle}>
          <WarmUp example={HOME_WARMUP} where="home" today={today} headingId={warmUpTitle}
            playLabel="Play today’s game" onPlay={() => play('warmup')} />
        </section>
      )}
      {/* A new player's first seven days get one strip from their first game; then the calendar week.
          The scoreboard is linked once, from the row in More ways to play (shown whenever this week has a game). */}
      <FirstWeek store={store} today={today} config={config}
        fallback={<WeekGlance store={store} today={today} config={config} onOpen={onWeekly} link={false} />} />

      <nav className="home-more" aria-label="More ways to play">
        {archive.length > 0 ? (
          <div className="home-more__item">
            <button type="button" className="home-more__row" aria-expanded={practiceOpen} aria-controls={listId} onClick={togglePractice}>
              <span>Practice</span><small>Replay past games at your own pace.</small>
            </button>
            <div id={listId} className="home-practice" hidden={!practiceOpen}>
              <PracticeTimingChoice timing={timing} onChange={setTiming} />
              <ul className="archive-list">
                {days.map((day) => (
                  <li key={day}>
                    <button type="button" className="btn btn-quiet btn-small" onClick={() => { track({ name: 'practice_discover', step: 'start' }); onPractice(day, timing); }}>
                      {formatDay(day)}
                      {isMixedSportDay(day) && <span className="archive-tag"> · mixed sports</span>}
                    </button>
                  </li>
                ))}
              </ul>
              {archive.length > 5 && (
                <button type="button" className="btn-link" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show recent games' : 'View all past games'}</button>
              )}
            </div>
          </div>
        ) : (
          <p className="home-more__empty"><span>Practice</span><small>Opens tomorrow.</small></p>
        )}
        {hasHistory && (
          <button type="button" className="home-more__row" onClick={() => { track({ name: 'scouting_open', source: 'home' }); onScouting(); }}>
            <span>Scouting Report</span><small>How you estimate, from your own games.</small>
          </button>
        )}
        {hasHistory && (
          <button type="button" className="home-more__row" onClick={() => { track({ name: 'weekly_open', source: 'home' }); onWeekly(); }}>
            <span>Weekly Scoreboard</span><small>Daily scores and weekly totals.</small>
          </button>
        )}
        {onSurvival && (
          <button type="button" className="home-more__row" onClick={onSurvival}>
            <span>Survival</span><small>20 rounds, one life.</small>
          </button>
        )}
        {onHowToPlay && (
          <button type="button" className="home-more__row" onClick={onHowToPlay}>
            <span>How to play</span><small>Rules and worked examples.</small>
          </button>
        )}
      </nav>
      <SiteLinks />
    </article>
  );
}

/**
 * A returning player's reason to play today, from their own saved, verified days only:
 * yesterday's score to beat and the streak today would extend. A player who missed yesterday
 * gets their last verified game and best instead. Nothing is shown when none exists (no invented goals).
 */
function ReturnGoal({ previous, streak, store, today, config }: { previous: ReactNode; streak: number; store: SaveStore; today: string; config: SeasonConfig }) {
  return (
    <div className="home-goal">
      {streak >= 1 ? (
        <>
          {previous}
          <p className="home-streak">
            <span className="tabular">{streak}</span> {streak === 1 ? 'day' : 'days'} in a row. Play today to make it <span className="tabular">{streak + 1}</span>.
          </p>
        </>
      ) : <LastGame store={store} today={today} config={config} />}
    </div>
  );
}

/** "Last game Dec 4: 301 · Your best: 400", from verified records only; the best is left out when the last game is the best. */
function LastGame({ store, today, config }: { store: SaveStore; today: string; config: SeasonConfig }) {
  const history = useOfficialHistory(store, today, config);
  const records = history?.records.filter((r) => r.day < today) ?? [];
  const last = records.at(-1);
  if (!last) return null;
  const best = Math.max(...records.map((r) => r.total));
  return (
    <p className="ready-previous">
      Last game {formatDay(last.day)}: <strong className="tabular">{last.total}</strong>
      {best > last.total && <><span aria-hidden="true"> · </span>Your best: <strong className="tabular">{best}</strong></>}
    </p>
  );
}
