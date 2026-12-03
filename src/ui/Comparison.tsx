import { forwardRef } from 'react';
import { ordinal, PERCENTILE_MIN_SAMPLE, PERCENTILE_PROGRESS_FROM } from '../engine/percentile';
import { distributionView, type DistributionView } from '../engine/distribution';
import { shownTop } from '../share/performance';
import type { ComparisonApi } from './use-comparison';

const time = (iso: string) => {
  try {
    return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
};

/**
 * Today's percentile, right under the score. Says only what the data supports: no number
 * until enough eligible games exist, never "beat X%", and the sample size is always shown.
 * The slot keeps a fixed minimum height while the answer loads, so nothing below it jumps.
 */
type Props = { comparison: ComparisonApi; isToday: boolean; onPrivacy?: (() => void) | undefined };

export const ComparisonLine = forwardRef<HTMLDivElement, Props>(function ComparisonLine(
  { comparison: c, isToday, onPrivacy },
  ref,
) {
  const s = c.state;
  // Switched off or not eligible: nothing at all, not an empty gap.
  if (s.kind === 'none' || s.kind === 'disabled' || s.kind === 'ineligible') return null;
  const quiet = s.kind === 'consent' || (s.kind === 'gathering' && s.n < PERCENTILE_PROGRESS_FROM);
  // Final one-line states: no space reserved for a chart that will not come.
  const settled = s.kind === 'unavailable' || s.kind === 'off';
  return (
    <div className="percentile-slot" ref={ref} tabIndex={-1} aria-live="polite" data-empty={quiet || undefined} data-settled={settled || undefined}>
      {line(c, isToday, onPrivacy)}
    </div>
  );
});

function line(c: ComparisonApi, isToday: boolean, onPrivacy: (() => void) | undefined) {
  const s = c.state;
  const puzzle = isToday ? 'today’s' : 'this puzzle’s';
  switch (s.kind) {
    case 'none':
    case 'disabled':
    case 'ineligible':
      return null;
    case 'loading':
      return <p className="percentile percentile-quiet">Checking {puzzle} games…</p>;
    case 'ready': {
      const view = distributionView(s.counts, s.score, PERCENTILE_MIN_SAMPLE);
      const percentile = view ? view.percentile : s.percentile;
      const top = shownTop(percentile);
      // Midrank rounds to 0 or 100 at the extremes; neither reads as a real placing, so words say 1st to 99th.
      const placing = ordinal(Math.min(99, Math.max(1, percentile)));
      const scope = isToday ? 'today' : 'for this puzzle';
      const detail = (
        <span className="percentile-detail">
          {' '}· {top !== null ? '' : 'among '}{s.n.toLocaleString('en-US')} eligible {s.n === 1 ? 'game' : 'games'}, as of {time(s.asOf)}.{' '}
          <button type="button" className="btn-link" onClick={c.refresh}>
            Refresh
          </button>
        </span>
      );
      return (
        <>
          <p className="percentile">
            <b>{top !== null ? `Top ${top}% ${scope}` : `${placing} percentile ${scope}`}</b>
            {detail}
          </p>
          {view && <DistributionChart view={view} score={s.score} isToday={isToday} />}
        </>
      );
    }
    case 'gathering':
      // Too few games to say anything useful: no visible line (screen readers still hear the score was counted).
      if (s.n < PERCENTILE_PROGRESS_FROM) return <p className="sr-only">Your score is in {puzzle} tally.</p>;
      return (
        <p className="percentile percentile-quiet">
          Percentiles unlock at {s.threshold.toLocaleString('en-US')} games{isToday ? ' today' : ''}: {s.n.toLocaleString('en-US')} so far.{' '}
          <button type="button" className="btn-link" onClick={c.refresh}>
            Refresh
          </button>
        </p>
      );
    case 'unavailable':
      return <p className="percentile percentile-quiet">Percentile isn’t available right now.</p>;
    case 'off':
      return (
        <p className="percentile percentile-quiet">
          You’re not in {puzzle} comparison.{' '}
          {onPrivacy && (
            <button type="button" className="btn-link" onClick={onPrivacy}>
              Change
            </button>
          )}
        </p>
      );
    case 'consent':
      return null;
  }
}

const AXIS = [0, 100, 200, 300, 400, 500];

/**
 * How everyone's total landed today, from the day's real buckets (engine/distribution.ts):
 * plain bars, no smoothing, the player's bar in brand navy and a marker at their exact score.
 * Shown only when the API published the buckets (100+ games); the text line above always
 * carries the same facts for screen readers and for anyone who skips the chart.
 */
export function DistributionChart({ view, score, isToday }: { view: DistributionView; score: number; isToday: boolean }) {
  const you = view.bins[view.youBin]!;
  const games = view.n.toLocaleString('en-US');
  const label = `Score distribution of ${games} completed games ${isToday ? 'today' : 'for this puzzle'}, in bars of ${view.bins[0]!.to - view.bins[0]!.from + 1} points from 0 to 500. `
    + `Your ${score} is in the ${you.from} to ${you.to} bar, which holds ${you.count.toLocaleString('en-US')} ${you.count === 1 ? 'game' : 'games'}. The tallest bar holds ${view.peak.toLocaleString('en-US')}.`;
  // Keep the "You" tag inside the chart at both ends.
  const tagAlign = view.youAt < 0.08 ? 'start' : view.youAt > 0.92 ? 'end' : 'center';
  return (
    <figure className="dist-chart" role="img" aria-label={label}>
      <div className="dist-chart__plot" aria-hidden="true">
        {view.bins.map((b, i) => (
          <span
            key={b.from}
            className="dist-chart__bar"
            data-you={i === view.youBin || undefined}
            style={{ height: b.count === 0 ? '0' : `max(2px, ${(b.count / view.peak) * 100}%)` }}
          />
        ))}
        <span className="dist-chart__you" data-align={tagAlign} style={{ left: `${view.youAt * 100}%` }}>
          <span className="dist-chart__tag">You</span>
        </span>
      </div>
      <div className="dist-chart__axis tabular" aria-hidden="true">
        {AXIS.map((v) => <span key={v} data-edge={v === 0 ? 'start' : v === 500 ? 'end' : undefined} style={{ left: `${(v / 500) * 100}%` }}>{v}</span>)}
      </div>
    </figure>
  );
}

/**
 * The yes/no, placed under the share buttons so it never pushes them down. Both answers
 * look and weigh the same; nothing is sent until "Count my score".
 */
export function ConsentChoice({ comparison: c, isToday, onPrivacy }: Props) {
  if (c.state.kind !== 'consent') return null;
  return (
    <div className="consent" role="group" aria-labelledby="consent-q">
      <p id="consent-q" className="consent-q">
        See how {isToday ? 'today’s' : 'this'} score compares?
      </p>
      <p className="consent-detail">
        We’d add your total and each question’s points to the puzzle’s tallies, kept with a random code from this browser for 7 days,
        then only as unlinked counts. Your five windows are checked by the server and not kept.{' '}
        {onPrivacy && (
          <button type="button" className="btn-link" onClick={onPrivacy}>
            Details
          </button>
        )}
      </p>
      <div className="consent-actions">
        <button type="button" className="btn btn-quiet btn-small" onClick={c.join}>
          Count my score
        </button>
        <button type="button" className="btn btn-quiet btn-small" onClick={c.decline}>
          No thanks
        </button>
      </div>
    </div>
  );
}
