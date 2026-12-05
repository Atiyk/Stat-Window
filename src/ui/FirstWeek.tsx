import { useId, useMemo, type ReactNode } from 'react';
import { finishedDays } from '../engine/history';
import { currentSeason, type SeasonConfig } from '../engine/season';
import type { SaveStore } from '../engine/storage';
import { buildWeek, firstWeekStart, firstWeekView } from '../engine/weekly';
import { useOfficialHistory } from './use-history';
import { WeekStrip } from './Weekly';
import './weekly.css';
import './first-week.css';

type Props = {
  store: SaveStore;
  today: string;
  config: SeasonConfig;
  /** What to show when the player is not in their first week (none yet, or past day seven). */
  fallback?: ReactNode;
  /** `hidden`: render nothing during the first week (the strip is shown elsewhere), `fallback` after it. */
  hidden?: boolean;
};

/**
 * A new player's first seven puzzle days, from their first official game this season, as one
 * strip: the days played (scores), missed and still to come, with their best and average. Only
 * verified official dailies count (practice is a separate store). From the eighth day the
 * calendar week (WeekGlance, Weekly Scoreboard) takes over and this renders `fallback`.
 */
export function FirstWeek({ store, today, config, fallback = null, hidden = false }: Props) {
  // A cheap first check on saved days, so a settled player never loads anything extra.
  const candidate = firstWeekStart(finishedDays(store.load().runs, currentSeason(today, config), config, today), today);
  if (!candidate) return <>{fallback}</>;
  return <FirstWeekStrip store={store} today={today} config={config} from={candidate} fallback={fallback} hidden={hidden} />;
}

function FirstWeekStrip({ store, today, config, from, fallback, hidden }: Props & { from: string }) {
  const titleId = useId();
  const season = currentSeason(today, config);
  const history = useOfficialHistory(store, today, config, from);
  const start = history ? firstWeekStart([...history.records.map((r) => r.day), ...history.unavailable], today) : null;
  const week = useMemo(() => (history && start ? buildWeek(start, today, season, config, history) : null), [history, start, today, season, config]);
  if (!history) return null;
  if (!week) return <>{fallback}</>;
  if (hidden) return null;
  const view = firstWeekView(week, today);
  return (
    <section className="first-week" aria-labelledby={titleId}>
      <div className="week-glance__head">
        <h2 id={titleId} className="week-glance__title">Your first week</h2>
        <p className="week-glance__sum">Day <span className="tabular">{view.dayOf}</span> of 7</p>
      </div>
      <WeekStrip week={week} />
      <p className="first-week__sum tabular">{view.summary}</p>
      {view.last && <p className="first-week__note">Tomorrow your record switches to calendar weeks, Monday to Sunday.</p>}
    </section>
  );
}
