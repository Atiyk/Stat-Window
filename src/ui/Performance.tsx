import type { ShareRound } from '../share/outcome';
import type { ScoringRule } from '../engine/scoring';
import { archetypeRange, archetypesFor, questionTier, signatureLabel, tiersFor, UNKNOWN_MARK } from '../share/performance';

/**
 * The performance signature: one tier mark per question, the exact sequence the copied
 * result carries. With motion allowed the marks land in question order (CSS only, under
 * half a second, never blocking a tap); with reduced motion they are simply there.
 */
export function SignatureRow({ rounds, arrive = false }: { rounds: readonly ShareRound[]; arrive?: boolean }) {
  return (
    <p className="signature" data-arrive={arrive || undefined} role="img" aria-label={`Your marks: ${signatureLabel(rounds)}`}>
      {rounds.map((r, i) => {
        const t = questionTier(r);
        return (
          <span key={i} className="signature__mark" data-tier={t?.id} style={arrive ? { animationDelay: `${120 + i * 70}ms` } : undefined} aria-hidden="true">
            {t?.emoji ?? UNKNOWN_MARK}
          </span>
        );
      })}
    </p>
  );
}

/** A compact, closed-by-default key to the question marks and the game titles. */
export function PerformanceLegend({ scoring }: { scoring?: ScoringRule }) {
  return (
    <details className="perf-legend">
      <summary>What the marks mean</summary>
      <div className="perf-legend__body">
        <table className="perf-legend__table">
          <caption>Each question</caption>
          <tbody>
            {[...tiersFor(scoring)].reverse().map((t) => (
              <tr key={t.id}>
                <th scope="row"><span aria-hidden="true">{t.emoji}</span> {t.name}</th>
                <td>{t.meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="perf-legend__table">
          <caption>Your game, by total</caption>
          <tbody>
            {[...archetypesFor(scoring)].reverse().map((a) => (
              <tr key={a.id}>
                <th scope="row"><span aria-hidden="true">{a.emoji}</span> {a.name}</th>
                <td className="tabular">{archetypeRange(a, scoring)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="perf-legend__note">A question’s mark is about how tight your window was when it caught the answer. Your title depends only on your total, so the same game always earns the same one.</p>
      </div>
    </details>
  );
}
