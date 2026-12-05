import { useEffect, useMemo, useState } from 'react';
import { inventoryDays, loadSlate } from '../content/inventory';
import { archiveEntries, nextUnplayed, readArchiveSaves, slateLabel, type ArchiveEntry } from '../engine/archive';
import type { PracticeTiming } from '../engine/game';
import type { SeasonConfig } from '../engine/season';
import type { RunKind, StorageLike } from '../engine/storage';
import { formatDay } from '../lib/format';
import { track, trackOnce } from '../lib/track';
import './archive-next.css';

export type ArchiveSource = 'home' | 'results' | 'link';

/** The game the archive started in this tab, so its finish can be counted once (contract 4.1). */
const MARK = 'stat-window:archive-run:v1';

function session(): Storage | null {
  try { return window.sessionStorage; } catch { return null; }
}

export function localStore(): StorageLike | null {
  try { return window.localStorage; } catch { return null; }
}

/** A past game started from the archive or the results continuation (never a "See result"). */
export function archiveStarted(day: string, timing: PracticeTiming, source: ArchiveSource, today: string): void {
  try { session()?.setItem(MARK, JSON.stringify({ day, timing, source })); } catch { /* storage blocked */ }
  trackOnce(`archive:start:${today}`, today, { name: 'archive', step: 'start', source });
  // The V6 discovery series: a practice game started after choosing past games on the home.
  if (source === 'home') track({ name: 'practice_discover', step: 'start' });
}

/** Called when a practice result is on screen: counts it once if the archive started that game. */
export function archiveFinished(day: string, timing: PracticeTiming, today: string): void {
  const s = session();
  type Mark = { day?: unknown; timing?: unknown; source?: unknown } | null;
  let mark: Mark;
  try { mark = JSON.parse(s?.getItem(MARK) ?? 'null') as Mark; } catch { mark = null; }
  if (!mark || mark.day !== day || mark.timing !== timing) return;
  const source = mark.source === 'home' || mark.source === 'results' || mark.source === 'link' ? mark.source : 'link';
  try { s?.removeItem(MARK); } catch { /* storage blocked */ }
  trackOnce(`archive:complete:${today}`, today, { name: 'archive', step: 'complete', source });
}

/** Timing to continue a suggested game in: one already under way keeps its own. */
function timingFor(entry: ArchiveEntry, fallback: PracticeTiming): PracticeTiming {
  if (entry.record.timed?.state === 'partial') return 'timed';
  if (entry.record.untimed?.state === 'partial') return 'untimed';
  return fallback;
}

/**
 * Results' one continuation line: after today's official game (or a practice game), the single
 * most useful past game from this browser's own records, or nothing. Never on a friend's challenge.
 */
export function ArchiveNext({ today, config, day, kind, timing, viaLink, onPlay, onArchive }: {
  today: string;
  config: SeasonConfig;
  day: string;
  kind: RunKind;
  timing: PracticeTiming;
  viaLink: boolean;
  onPlay: (day: string, timing: PracticeTiming) => void;
  onArchive: () => void;
}) {
  const officialToday = kind === 'runs' && day === today && !viaLink;
  const practice = kind === 'practice' && !viaLink;
  useEffect(() => { if (practice) archiveFinished(day, timing, today); }, [practice, day, timing, today]);
  const next = useMemo(() => {
    if (!officialToday && !practice) return null;
    const entries = archiveEntries(inventoryDays, today, config, readArchiveSaves(localStore()));
    return entries.length ? { pick: nextUnplayed(entries, day) } : null;
  }, [officialToday, practice, today, config, day]);
  const [label, setLabel] = useState<{ day: string; text: string | null } | null>(null);
  const pickDay = next?.pick?.day;
  useEffect(() => {
    if (!pickDay) return;
    let live = true;
    void loadSlate(pickDay).then((s) => { if (live) setLabel({ day: pickDay, text: s ? slateLabel(s) : null }); }).catch(() => undefined);
    return () => { live = false; };
  }, [pickDay]);

  if (!next) return null;
  const pick = next.pick;
  if (!pick) {
    return (
      <p className="archive-next">
        You’ve played every past game.{' '}
        <button type="button" className="btn-link" onClick={onArchive}>Single questions from past games</button>
      </p>
    );
  }
  const go = timingFor(pick, practice ? timing : 'timed');
  const underway = (go === 'timed' ? pick.record.timed : pick.record.untimed)?.state === 'partial';
  const about = label?.day === pick.day && label.text ? `: ${label.text}` : '';
  return (
    <p className="archive-next">
      <span className="archive-next__what">
        {underway ? 'Still unfinished: ' : 'You haven’t played '}<strong>{pick.game}</strong> ({formatDay(pick.day)}){about}.
      </span>{' '}
      <button type="button" className="btn-link" onClick={() => { archiveStarted(pick.day, go, 'results', today); onPlay(pick.day, go); }}>
        {underway ? `Resume ${pick.game}` : `Play ${pick.game}`}
      </button>
      <span aria-hidden="true"> · </span>
      <button type="button" className="btn-link" onClick={onArchive}>All past games</button>
    </p>
  );
}
