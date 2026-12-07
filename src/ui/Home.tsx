import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { inventoryDays } from '../content/inventory';
import { homeIntroFor } from '../content/promo';
import type { Question } from '../content/schema';
import { dailyTheme } from '../content/themes';
import { archiveEntries, localStore, readArchiveSaves } from '../engine/archive';
import { scoringRuleForDay } from '../engine/scoring';
import type { SeasonConfig } from '../engine/season';
import type { SaveStore } from '../engine/storage';
import { formatDay } from '../lib/format';
import { track, trackOnce } from '../lib/track';
import { WarmUp } from './WarmUp';
import { WeekGlance } from './Weekly';
import { FirstWeek } from './FirstWeek';
import { hasFinishedOfficialRun, useOfficialHistory } from './use-history';
import { SiteLinks } from './SiteLinks';
import { RivalryHome } from './rivalry-lazy';
import './home.css';


type Props = {
  /** Today's public game number from the season config (beta numbering before launch). */
  gameNumber: number;
  store: SaveStore;
  today: string;
  config: SeasonConfig;
  questions: readonly Question[];
  introSeen: boolean;
  onIntroComplete: () => void;
  onIntroVisible: (visible: boolean) => void;
  /** Start today's official five. */
  onStart: () => void;
  /** Yesterday's verified score line, when there is one. */
  previous?: ReactNode;
  /** Consecutive finished dailies up to yesterday (this season, this browser). */
  streak?: number;
  /** Past puzzles available to practise, newest first. Empty on launch Day 1. */
  archive: readonly string[];
  /** Opens Past games (/?archive). */
  onArchive: () => void;
  onScouting: () => void;
  onWeekly: () => void;
  /** Present only when Survival is genuinely open to this player; never forced on. */
  onSurvival?: (() => void) | null | undefined;
  /** The "How to play / question types" slot. Rendered as a quiet link when provided. */
  onHowToPlay?: (() => void) | undefined;
};

/**
 * First use opens directly on the untimed question. On a later visit the same space leads
 * straight to the five. Unfinished official games and completed results bypass this view.
 */
export function Home({ gameNumber, store, today, config, questions, introSeen, onIntroComplete, onIntroVisible, onStart, previous, streak = 0, archive, onArchive, onScouting, onWeekly, onSurvival, onHowToPlay }: Props) {
  const hasHistory = hasFinishedOfficialRun(store, today, config);
  const who = hasHistory ? 'return' : 'new';
  // Keep this reveal on screen when its completion marks the intro seen for future visits.
  const [showIntroOnEntry] = useState(!introSeen);
  const intro = showIntroOnEntry && !hasHistory ? homeIntroFor(questions, today) : null;
  const theme = dailyTheme(today);
  const game = `Game ${gameNumber}${theme ? ` · ${theme}` : ''}`;
  useLayoutEffect(() => {
    if (!intro) return;
    onIntroVisible(true);
    return () => onIntroVisible(false);
  }, [intro, onIntroVisible]);
  // The eligible-exposure denominator: once per browser and puzzle day.
  useEffect(() => {
    trackOnce(`home:view:${today}`, today, { name: 'home', step: 'view', who });
    if (intro) trackOnce(`warmup:home:open:${intro.id}:${today}`, today, { name: 'warmup', where: 'home', step: 'open' });
  }, [today, who, intro]);
  const play = (from: 'home' | 'warmup') => {
    if (from === 'home') trackOnce(`home:play:${today}`, today, { name: 'home', step: 'play', who });
    window.scrollTo({ top: 0, behavior: 'instant' });
    onStart();
  };

  // The V6 discovery series continues: "expand" is now choosing Past games on the home.
  const openArchive = () => {
    track({ name: 'practice_discover', step: 'expand' });
    onArchive();
  };
  const unplayed = useMemo(() => (hasHistory
    ? archiveEntries(inventoryDays, today, config, readArchiveSaves(localStore())).filter((e) => !e.played).length
    : null), [hasHistory, today, config]);
  const pastLine = unplayed === null || unplayed === 0 ? 'Replay earlier games at your own pace.'
    : `${unplayed} you haven’t played yet.`;

  return (
    <div className={intro ? 'home home--intro' : 'ready-card home'}>
      {intro ? (
        <WarmUp example={intro} where="home" today={today} todayGame={game}
          playLabel="Play today’s game" onPlay={() => play('warmup')} onSkip={() => play('home')}
          onComplete={onIntroComplete} />
      ) : (
        <div className="home-hero">
          <p className="home-eyebrow">
            Game {gameNumber}<span aria-hidden="true"> · </span>{formatDay(today)}
          </p>
          <h1>{theme ?? 'Today’s five is ready.'}</h1>
          <p className="home-lede">Five new NBA questions, 24 seconds each.</p>
          {hasHistory && <ReturnGoal previous={previous} streak={streak} store={store} today={today} config={config} />}
          <div className="home-actions">
            <button type="button" className="btn btn-primary home-play" onClick={() => play('home')}>Play today’s game</button>
          </div>
        </div>
      )}
      {hasHistory && <RivalryHome runs={store.load().runs} today={today} />}
      <div className="home-secondary">
        {/* A new player's first seven days get one strip from their first game; then the calendar week.
            The scoreboard is linked once, from the row in More ways to play (shown whenever this week has a game). */}
        <FirstWeek store={store} today={today} config={config}
          fallback={<WeekGlance store={store} today={today} config={config} onOpen={onWeekly} link={false} />} />

        <nav className="home-more" aria-label="More ways to play">
          {archive.length > 0 ? (
            <button type="button" className="home-more__row" onClick={openArchive}>
              <span>Past games</span><small>{pastLine}</small>
            </button>
          ) : (
            <p className="home-more__empty"><span>Past games</span><small>Opens tomorrow.</small></p>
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
      </div>
    </div>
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
  const comparable = records.filter((r) => scoringRuleForDay(r.day) === scoringRuleForDay(last.day));
  const best = Math.max(...comparable.map((r) => r.total));
  return (
    <p className="ready-previous">
      Last game {formatDay(last.day)}: <strong className="tabular">{last.total}</strong>
      {best > last.total && <><span aria-hidden="true"> · </span>Your best: <strong className="tabular">{best}</strong></>}
    </p>
  );
}
