import type { Question } from '../content/schema';
import type { RoundRecord } from '../engine/game';
import type { ScoringRule } from '../engine/scoring';
import { shareRounds } from '../share/outcome';
import { questionTier, UNKNOWN_MARK } from '../share/performance';

/** Position of `v` on a question's own scale, 0..100 (%). */
const at = (q: Pick<Question, 'min' | 'max'>, v: number) => Math.min(100, Math.max(0, ((v - q.min) / (q.max - q.min)) * 100));

/** One row in words, for screen readers (the drawing is hidden from them). */
export function windowLogRow(q: Pick<Question, 'min' | 'max'>, r: RoundRecord, i: number, tierName: string | null): string {
  const pts = `${r.points} ${r.points === 1 ? 'point' : 'points'}`;
  const tier = tierName ? `${tierName}. ` : '';
  if (r.timedOut) return `Question ${i + 1}: ${tier}The shot clock ran out. ${pts}.`;
  const share = Math.round(((r.hi - r.lo) / (q.max - q.min)) * 100);
  const where = r.hit ? (r.points > 0 ? 'The answer was inside your window' : 'The answer was inside, but the window was too wide to score') : 'The answer was outside your window';
  return `Question ${i + 1}: ${tier}${where}, which covered ${share < 1 ? 'under 1' : share}% of the scale. ${pts}.`;
}

/**
 * The Window Log: every question in play order, drawn on its OWN scale (min to max), with the
 * player's window where they actually put it, the answer as a copper pin, the question's tier
 * and the points it earned. Only on the player's own results screen, after every reveal; the
 * share text and images never carry a position or a number from it.
 */
export function WindowLog({ questions, results, scoring, arrive = false }: { questions: readonly Question[]; results: readonly RoundRecord[]; scoring?: ScoringRule; arrive?: boolean }) {
  const rounds = shareRounds(results, questions, scoring);
  return (
    <section className="window-log" aria-labelledby="window-log-title">
      <h2 id="window-log-title" className="window-log__title">Window Log</h2>
      <ol className="window-log__rows" data-arrive={arrive || undefined}>
        {results.map((r, i) => {
          const q = questions[i];
          if (!q) return null;
          const tier = questionTier(rounds[i]!);
          const kind = r.timedOut ? 'timeout' : !r.hit ? 'miss' : r.points > 0 ? 'hit' : 'zero';
          const left = at(q, r.lo);
          const width = Math.max(0, at(q, r.hi) - left);
          const pin = at(q, q.answer);
          return (
            <li key={q.id} className="wl-row" data-kind={kind} data-tier={tier?.id} style={arrive ? { animationDelay: `${i * 50}ms` } : undefined}>
              <span className="sr-only">{windowLogRow(q, r, i, tier?.name ?? null)}</span>
              <span className="wl-q tabular" aria-hidden="true">Q{i + 1}</span>
              <span className="wl-track" aria-hidden="true">
                <span className="wl-axis" />
                {r.timedOut
                  ? <span className="wl-clock" data-side={pin < 50 ? 'end' : 'start'}>Shot clock</span>
                  : <span className="wl-window" style={{ left: `${left + width / 2}%`, width: `${width}%` }} />}
                <span className="wl-answer" style={{ left: `${pin}%` }} />
              </span>
              <span className="wl-tier" aria-hidden="true" title={tier?.name}>{tier?.emoji ?? UNKNOWN_MARK}</span>
              <span className="wl-points tabular" aria-hidden="true">{r.points}</span>
            </li>
          );
        })}
      </ol>
      <p className="window-log__key" aria-hidden="true">
        <span className="wl-key-item"><span className="wl-key wl-key--window" /> Scored</span>
        <span className="wl-key-item"><span className="wl-key wl-key--zero" /> Too wide to score</span>
        <span className="wl-key-item"><span className="wl-key wl-key--miss" /> Missed</span>
        <span className="wl-key-item"><span className="wl-key wl-key--answer" /> The answer</span>
        <span className="wl-key-note">Each row is that question’s own scale.</span>
      </p>
    </section>
  );
}
