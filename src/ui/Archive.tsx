import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { isMixedSportDay } from '../content/cutover';
import { inventoryDays, loadSlate } from '../content/inventory';
import { PROMO_QUESTIONS, promoHeld } from '../content/promo';
import { dailyTheme } from '../content/themes';
import {
  archiveEntries,
  archiveStatus,
  filterEntries,
  questionCollections,
  readArchiveSaves,
  rowAction,
  slateLabel,
  type ArchiveFilter,
} from '../engine/archive';
import type { PracticeTiming } from '../engine/game';
import type { SeasonConfig } from '../engine/season';
import { formatDay } from '../lib/format';
import { trackOnce } from '../lib/track';
import { archiveStarted, localStore, type ArchiveSource } from './ArchiveNext';
import { PracticeTimingChoice } from './PracticeTimingChoice';
import './archive.css';

/** Un-themed rows use the subjects from their own slate, loaded only when visible. */
export const ARCHIVE_PAGE = 10;

const FILTERS: readonly { id: ArchiveFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unplayed', label: 'Unplayed' },
  { id: 'played', label: 'Played' },
];
const ACTION = { play: 'Play', resume: 'Resume', result: 'See result' } as const;
const EMPTY: Record<ArchiveFilter, string> = {
  all: 'Past games appear here from tomorrow.',
  unplayed: 'You’ve played every past game.',
  played: 'Nothing finished yet. Games you finish show up here.',
};

/**
 * Every earlier game of the season, newest first, with what this browser has done with each.
 * Everything starts as practice: the official daily record is never touched from here.
 */
export function Archive({ today, config, source, onBack, onPlay }: {
  today: string;
  config: SeasonConfig;
  source: ArchiveSource;
  onBack: () => void;
  onPlay: (day: string, timing: PracticeTiming) => void;
}) {
  const entries = useMemo(() => archiveEntries(inventoryDays, today, config, readArchiveSaves(localStore())), [today, config]);
  const [timing, setTiming] = useState<PracticeTiming>('timed');
  const [filter, setFilter] = useState<ArchiveFilter>('all');
  const [shown, setShown] = useState(ARCHIVE_PAGE);
  const [labels, setLabels] = useState<Record<string, string | null>>({});
  const headingRef = useRef<HTMLHeadingElement>(null);
  const listId = useId();
  const collections = useMemo(() => questionCollections(PROMO_QUESTIONS, (slug) => promoHeld(slug, today)), [today]);

  useEffect(() => { headingRef.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0, behavior: 'instant' }); }, []);
  useEffect(() => { trackOnce(`archive:open:${today}`, today, { name: 'archive', step: 'open', source }); }, [today, source]);

  const visible = filterEntries(entries, filter).slice(0, shown);
  const total = filterEntries(entries, filter).length;
  const wanted = visible.map((e) => e.day).filter((d) => !dailyTheme(d) && !(d in labels)).join(',');
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void Promise.all(wanted.split(',').map(async (day) => {
      try {
        const slate = await loadSlate(day);
        return [day, slate ? slateLabel(slate) : null] as const;
      } catch {
        return [day, null] as const;
      }
    })).then((found) => { if (live) setLabels((l) => ({ ...l, ...Object.fromEntries(found) })); });
    return () => { live = false; };
  }, [wanted]);

  const counts: Record<ArchiveFilter, number> = {
    all: entries.length,
    unplayed: entries.filter((e) => !e.played).length,
    played: entries.filter((e) => e.played).length,
  };

  return (
    <article className="archive-view" aria-labelledby="archive-view-title">
      <button type="button" className="btn-link subpage-back" onClick={onBack}>← Today’s game</button>
      <header className="archive-view__head">
        <h1 id="archive-view-title" ref={headingRef} tabIndex={-1} className="archive-view__title">Past games</h1>
        <p className="archive-view__sub">Replay any earlier game as practice. Practice never changes your daily scores or streak.</p>
      </header>

      {entries.length > 0 && (
        <div className="archive-view__controls">
          <div className="archive-filter" role="group" aria-label="Show">
            {FILTERS.map((f) => (
              <button key={f.id} type="button" className="archive-filter__btn" aria-pressed={filter === f.id}
                onClick={() => { setFilter(f.id); setShown(ARCHIVE_PAGE); }}>
                {f.label} <span className="tabular">{counts[f.id]}</span>
              </button>
            ))}
          </div>
          <PracticeTimingChoice timing={timing} onChange={setTiming} />
        </div>
      )}

      {visible.length === 0 ? (
        <p className="archive-view__empty">{EMPTY[entries.length === 0 ? 'all' : filter]}</p>
      ) : (
        <ul className="archive-rows" id={listId} aria-label={`${FILTERS.find((f) => f.id === filter)!.label} past games`}>
          {visible.map((e) => {
            const action = rowAction(e, timing);
            const label = dailyTheme(e.day) ?? labels[e.day];
            return (
              <li key={e.day}>
                <button type="button" className="archive-row" data-played={e.played || undefined}
                  onClick={() => {
                    if (action !== 'result') archiveStarted(e.day, timing, source, today);
                    onPlay(e.day, timing);
                  }}>
                  <span className="archive-row__name">
                    <strong>{e.game}</strong><span aria-hidden="true"> · </span><span className="sr-only">, </span>{formatDay(e.day)}
                  </span>
                  <span className="archive-row__label">
                    <span className="sr-only">, </span>
                    {label ?? (label === null ? '' : ' ')}
                    {isMixedSportDay(e.day) ? `${label ? ' · ' : ''}Mixed sports` : ''}
                  </span>
                  <span className="archive-row__status"><span className="sr-only">, </span>{archiveStatus(e.record)}</span>
                  <span className="archive-row__action"><span className="sr-only">. </span>{ACTION[action]}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {total > visible.length && (
        <button type="button" className="btn btn-quiet archive-view__more" aria-controls={listId} onClick={() => setShown((n) => n + ARCHIVE_PAGE)}>
          Show older games
        </button>
      )}

      {collections.length > 0 && (
        <section className="archive-collections" aria-labelledby="archive-collections-title">
          <h2 id="archive-collections-title" className="archive-view__h">Single questions</h2>
          <p className="archive-view__sub">One question at a time, untimed, from past games.</p>
          {collections.map((c) => (
            <details key={c.id} className="archive-collection">
              <summary>
                <span>{c.title}</span> <small className="tabular">{c.items.length} questions</small>
              </summary>
              <ol>
                {c.items.map((item) => <li key={item.href}><a href={item.href}>{item.text}</a></li>)}
              </ol>
            </details>
          ))}
        </section>
      )}
    </article>
  );
}
