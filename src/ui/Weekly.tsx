import { useEffect, useMemo, useRef, useState } from 'react';
import { buildWeek, dayWords, monthDay, reviewableWeeks, weekdayLong, weekdayShort, weeklyCard, weekRange, weeklyShareText, WEEK_MAX, type DayState, type Week, type WeeklyCardModel } from '../engine/weekly';
import { currentSeason, type SeasonConfig } from '../engine/season';
import type { SaveStore } from '../engine/storage';
import { track, type ShareMethod } from '../lib/track';
import { CANONICAL_URL } from '../lib/site';
import { weeklyInvite } from '../share/community';
import { useOfficialHistory } from './use-history';
import { CopyInvite } from './CopyInvite';
import { weeklyCardBlob, type CardFormat } from './share-card';
import './results-polish.css';
import './weekly.css';
import { dataUrlOf } from './data-url';

const SHORT_STATE: Record<Exclude<DayState['kind'], 'completed'>, string> = {
  unplayed: '–',
  open: '•',
  future: '',
  'before-season': 'n/a',
  unavailable: '?',
};

/** A compact Monday-to-Sunday strip. Each day is one list item with a text equivalent. */
export function WeekStrip({ week }: { week: Week }) {
  return (
    <ol className="week-strip" aria-label={`Daily scores, ${weekRange(week)}`}>
      {week.days.map((d) => (
        <li key={d.day} className="week-strip__day" data-state={d.kind}>
          <span className="sr-only">{weekdayLong(d.day)} {monthDay(d.day)}: {dayWords(d)}</span>
          <span className="week-strip__bar" aria-hidden="true">
            {d.kind === 'completed' && <span style={{ height: `${Math.max(4, (d.points / 500) * 100)}%` }} />}
          </span>
          <span className="week-strip__value tabular" aria-hidden="true">{d.kind === 'completed' ? d.points : SHORT_STATE[d.kind]}</span>
          <span className="week-strip__name" aria-hidden="true">{weekdayShort(d.day).slice(0, 1)}</span>
        </li>
      ))}
    </ol>
  );
}

/** The home and results glance: this week so far, with a way into the full scoreboard. Hidden until there is a genuine eligible game. */
export function WeekGlance({ store, today, config, onOpen, className, link = true }: {
  store: SaveStore;
  today: string;
  config: SeasonConfig;
  onOpen: () => void;
  className?: string;
  /** False where the page already links to the scoreboard (results). */
  link?: boolean;
}) {
  const season = currentSeason(today, config);
  const monday = reviewableWeeks(today, season, config)[0]!;
  const history = useOfficialHistory(store, today, config, monday);
  const week = useMemo(() => (history ? buildWeek(monday, today, season, config, history) : null), [history, monday, today, season, config]);
  if (!week || week.completed === 0) return null;
  const games = `${week.completed} of ${week.seasonDays} ${week.seasonDays === 1 ? 'game' : 'games'}`;
  return (
    <section className={`week-glance ${className ?? ''}`} aria-labelledby="week-glance-title">
      <div className="week-glance__head">
        <h2 id="week-glance-title" className="week-glance__title">This week</h2>
        <p className="week-glance__sum"><span className="tabular">{week.total.toLocaleString('en-US')}</span> points · {games}</p>
      </div>
      <WeekStrip week={week} />
      {link && <button type="button" className="btn-link week-glance__open" onClick={onOpen}>Weekly Scoreboard</button>}
    </section>
  );
}

export function Weekly({ store, today, config, onBack }: { store: SaveStore; today: string; config: SeasonConfig; onBack: () => void }) {
  const season = currentSeason(today, config);
  const starts = useMemo(() => reviewableWeeks(today, season, config), [today, season, config]);
  // The chosen week by its Monday, not its position: a new week at Monday midnight shifts every position.
  const [chosen, setChosen] = useState<string | null>(null);
  const history = useOfficialHistory(store, today, config, starts.at(-1));
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { headingRef.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0, behavior: 'instant' }); }, []);
  const found = chosen === null ? -1 : starts.indexOf(chosen);
  const index = found === -1 ? 0 : found;
  const start = starts[index]!;
  const week = useMemo(() => (history ? buildWeek(start, today, season, config, history) : null), [history, start, today, season, config]);
  const older = index < starts.length - 1;
  const newer = index > 0;
  const go = (to: number) => setChosen(starts[to]!);

  return (
    <article className="weekly" aria-labelledby="weekly-title">
      <button type="button" className="btn-link subpage-back" onClick={onBack}>← Today’s puzzle</button>
      <header className="weekly__head">
        <h1 id="weekly-title" ref={headingRef} tabIndex={-1} className="weekly__title">
          {week ? weekRange(week) : 'Your week'}
        </h1>
        <p className="weekly__sub">
          Weekly Scoreboard · {index === 0 ? 'this week' : index === 1 ? 'last week' : `${index} weeks ago`}, Monday to Sunday (Eastern)
        </p>
        {starts.length > 1 && (
          <nav className="week-nav" aria-label="Choose a week">
            <button type="button" className="week-nav__btn" aria-disabled={!older} onClick={() => older && go(index + 1)}>
              <span aria-hidden="true">‹ </span>Previous week
            </button>
            <button type="button" className="week-nav__btn" aria-disabled={!newer} onClick={() => newer && go(index - 1)}>
              Next week<span aria-hidden="true"> ›</span>
            </button>
          </nav>
        )}
      </header>
      {!week || !history ? <p className="loading" aria-live="polite">Loading your week…</p> : (
        <WeekBody
          key={week.start}
          week={week}
          current={index === 0}
          unavailable={history.unavailable.filter((d) => d >= week.start && d <= week.end).length}
        />
      )}
    </article>
  );
}

/** The seven days as a game log: a column per day, its shape and word saying what happened. */
function WeekRecord({ week }: { week: Week }) {
  const card = weeklyCard(week, '');
  return (
    <ol className="week-record" aria-label="Day by day">
      {card.days.map((d, i) => {
        const day = week.days[i]!;
        return (
          <li key={day.day} className="week-day" data-state={day.kind} data-mark={d.mark}>
            <span className="sr-only">{weekdayLong(day.day)} {monthDay(day.day)}: {dayWords(day)}</span>
            <span className="week-day__box" aria-hidden="true">
              {d.mark === 'score' && <span className="week-day__bar" style={{ height: `${Math.max(6, d.fill * 100)}%` }} />}
              {d.note && <span className="week-day__note">{d.note}</span>}
            </span>
            <span className="week-day__value tabular" aria-hidden="true">{d.value || ' '}</span>
            <span className="week-day__name" aria-hidden="true">{d.weekday}</span>
            <span className="week-day__date" aria-hidden="true">{d.date.replace(/^\w+ /, '')}</span>
          </li>
        );
      })}
    </ol>
  );
}

function WeekBody({ week, unavailable, current }: { week: Week; unavailable: number; current: boolean }) {
  const maxLabel = week.seasonDays === 7 ? `of ${WEEK_MAX.toLocaleString('en-US')}` : `of ${week.maxPossible.toLocaleString('en-US')} possible`;
  const games = `${week.completed} of ${week.seasonDays}`;
  return (
    <>
      <section className="week-summary" aria-label="Week summary">
        <p className="week-summary__total">
          <span className="sr-only">Total </span>
          <span className="week-summary__points tabular">{week.total.toLocaleString('en-US')}</span>
          <span className="week-summary__of"> {maxLabel}</span>
        </p>
        <dl className="weekly__stats">
          <div><dt>Games</dt><dd className="tabular">{games}</dd></div>
          <div><dt>Average</dt><dd className="tabular">{week.average ?? '–'}</dd></div>
          <div><dt>Best day</dt><dd className="tabular">{week.best ? `${weekdayShort(week.best.day)} ${week.best.points}` : '–'}</dd></div>
        </dl>
      </section>
      <WeekRecord week={week} />
      {week.completed === 0 && <p className="weekly__note">No completed daily games {week.status === 'current' ? 'this week yet' : 'that week'}.</p>}
      {unavailable > 0 && <p className="weekly__note">{unavailable} saved {unavailable === 1 ? 'game' : 'games'} couldn’t be verified.</p>}
      {current && (
        <details className="results-fold weekly__competition">
          <summary>Play with friends</summary>
          <div className="results-fold__body">
            <p className="competition-invite__note">Play each day. Post your scorecard after Sunday’s game and compare scores from the same dates.</p>
            <CopyInvite label="Copy weekly invite" text={weeklyInvite().text} />
          </div>
        </details>
      )}
      {week.completed > 0 && <WeekShare week={week} />}
    </>
  );
}

type Prepared = { model: WeeklyCardModel; format: CardFormat; preview: string | null; url: string | null; file: File | null };

/** Share the week as text, or as an image: preview, download, or the native share sheet. */
function WeekShare({ week }: { week: Week }) {
  const [fallback, setFallback] = useState<{ text: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [sharing, setSharing] = useState<'text' | 'image' | null>(null);
  const [format, setFormat] = useState<CardFormat>('square');
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const busy = useRef(false);
  const model = useMemo(() => weeklyCard(week, CANONICAL_URL), [week]);
  const filename = `stat-window-week-${week.start}${format === 'portrait' ? '-portrait' : ''}.png`;
  const nativeShare = typeof navigator !== 'undefined' && !!navigator.share && matchMedia('(pointer: coarse)').matches;
  const canShareFile = nativeShare && typeof navigator.canShare === 'function';
  const report = (method: ShareMethod) => track({ name: 'weekly_share', method });

  useEffect(() => {
    const box = boxRef.current;
    if (!fallback || !box) return;
    box.focus({ preventScroll: true });
    box.select();
    box.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, [fallback]);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Draw the image ahead of any tap, so the share sheet keeps the user gesture (Safari).
  useEffect(() => {
    let live = true;
    void weeklyCardBlob(model, format).then(async (blob) => {
      if (!live) return;
      // The deployed image policy allows data URLs. Keep blob URLs for downloads.
      const preview = blob ? await dataUrlOf(blob).catch(() => null) : null;
      if (!live) return;
      let file: File | null = null;
      if (blob && canShareFile) {
        try {
          const png = new File([blob], filename, { type: 'image/png' });
          if (navigator.canShare({ files: [png] })) file = png;
        } catch {
          // Download stays available when files can't be shared.
        }
      }
      setPrepared({ model, format, preview, url: blob ? URL.createObjectURL(blob) : null, file });
    });
    return () => { live = false; };
  }, [model, format, filename, canShareFile]);
  // Release the download URL when the prepared image is replaced or the page closes.
  useEffect(() => {
    const u = prepared?.url;
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [prepared]);
  const image = prepared?.model === model && prepared.format === format ? prepared : null;

  const shareText = async (file: File | null = null) => {
    if (busy.current) return;
    busy.current = true;
    setSharing(file ? 'image' : 'text');
    setToast(null);
    const text = weeklyShareText(week, CANONICAL_URL);
    setFallback(null);
    try {
      if (nativeShare) {
        try {
          await navigator.share(file ? { text, files: [file] } : { text });
          report(file ? 'native-image' : 'native');
          return;
        } catch (e) {
          if (e instanceof DOMException && e.name === 'AbortError') {
            report('cancelled');
            return;
          }
        }
      }
      if (!navigator.clipboard?.writeText) throw new Error('No clipboard');
      await navigator.clipboard.writeText(text);
      setToast(file ? 'Text copied. Save the image separately.' : 'Copied');
      report('clipboard');
    } catch {
      setFallback({ text });
      setToast(file ? 'Copy the selected text and save the image separately.' : 'Copy the selected text');
      report('failed');
    } finally {
      busy.current = false;
      setSharing(null);
    }
  };

  const save = () => {
    if (busy.current || !image?.url) return;
    const link = document.createElement('a');
    link.href = image.url;
    link.download = filename;
    document.body.append(link);
    try {
      link.click();
      setToast('Download started');
      report('image-saved');
    } catch {
      setToast('Couldn’t save the image. Try again.');
    } finally {
      link.remove();
    }
  };

  return (
    <section className="weekly__share" aria-labelledby="weekly-share-title">
      <h2 id="weekly-share-title" className="weekly__h">Share your week</h2>
      <div className="weekly__share-actions">
        <button type="button" className="btn btn-primary" aria-busy={sharing === 'text'} aria-disabled={sharing !== null} onClick={() => void shareText()}>Share this week</button>
      </div>
      {fallback && <textarea ref={boxRef} className="share-fallback" readOnly rows={9} value={fallback.text} aria-label="Your weekly scorecard to copy" onFocus={(e) => e.currentTarget.select()} />}
      <div className="weekly-image">
        <fieldset className="card-formats" disabled={sharing !== null}>
          <legend>Image</legend>
          {(['square', 'portrait'] as const).map((option) => (
            <label key={option}>
              <input type="radio" name="weekly-format" checked={format === option} onChange={() => setFormat(option)} />
              {option === 'square' ? 'Square' : 'Portrait'}
            </label>
          ))}
        </fieldset>
        <div className="weekly-image__preview" data-format={format} data-drawing={!image || undefined}>
          {image?.preview ? <img src={image.preview} alt={`Weekly scorecard image: ${weeklyShareText(week, CANONICAL_URL).split('\n').slice(1, -2).join(', ')}`} />
            : image ? <p className="weekly__note">{image.url ? 'Preview unavailable. You can still save the image.' : 'Couldn’t make the image. You can still share the text.'}</p>
            : <p className="weekly__note" aria-live="polite">Drawing your scorecard…</p>}
        </div>
        <div className="weekly__share-actions">
          <button type="button" className="btn btn-quiet btn-small" aria-disabled={!image?.url || sharing !== null} onClick={save}>Save image</button>
          {canShareFile && image?.file && (
            <button type="button" className="btn btn-quiet btn-small" aria-busy={sharing === 'image'} aria-disabled={sharing !== null} onClick={() => void shareText(image.file)}>Share image</button>
          )}
        </div>
      </div>
      <div className="toast" role="status" aria-live="polite" data-visible={toast !== null}>{toast}</div>
    </section>
  );
}
