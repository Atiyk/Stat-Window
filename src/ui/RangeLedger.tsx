import { widthShare, type ShareRound } from '../share/outcome';

/** Whose rounds these are: the player's own, or a friend's from a challenge link (read as "their window"). */
export type LedgerOwner = 'you' | 'friend';

/** Words for one round, for screen readers (the drawing is hidden from them). */
export function roundSummary(r: ShareRound, i: number, owner: LedgerOwner = 'you'): string {
  const pts = `${r.points} ${r.points === 1 ? 'point' : 'points'}`;
  const whose = owner === 'friend' ? 'their' : 'your';
  const what = r.kind === 'hit' ? (r.points > 0 ? `inside ${whose} window` : 'inside, but the window was too wide to score')
    : r.kind === 'near' ? `just outside ${whose} window`
    : r.kind === 'timeout' ? 'the shot clock ran out'
    : r.kind === 'miss' ? `outside ${whose} window`
    : 'no detail';
  return `Question ${i + 1}: ${what}, ${pts}.`;
}

/**
 * The scorecard's five rows, as on the share images: each window at its true share of the
 * scale (tighter means more confident), centred so its position gives nothing away, with
 * the ball inside when the answer landed in it.
 */
export function RangeLedger({ rounds, arrive = false, compact = false, owner = 'you' }: { rounds: readonly ShareRound[]; arrive?: boolean; compact?: boolean; owner?: LedgerOwner }) {
  return (
    <ol className="range-ledger" data-compact={compact || undefined} data-arrive={arrive || undefined} aria-label="Question by question">
      {rounds.map((r, i) => {
        const width = r.kind === 'timeout' || (r.tight === null && r.kind !== 'hit') ? null : widthShare(r.tight ?? r.points, r.scoring);
        return (
          <li key={i} className="range-row" data-kind={r.kind} data-zero={r.kind === 'hit' && r.points === 0 ? '' : undefined} style={arrive ? { animationDelay: `${i * 40}ms` } : undefined}>
            <span className="sr-only">{roundSummary(r, i, owner)}</span>
            <span className="range-q" aria-hidden="true">Q{i + 1}</span>
            <span className="range-track" aria-hidden="true">
              {r.kind === 'timeout' && <span className="range-clock">Shot clock</span>}
              {width !== null && (
                <span className="range-window" style={{ width: `${width * 100}%` }}>
                  {r.kind === 'hit' && <span className="range-ball" />}
                  {r.kind === 'near' && <span className="range-ball range-ball--near" />}
                </span>
              )}
            </span>
            <span className="range-points tabular" aria-hidden="true">{r.points}</span>
          </li>
        );
      })}
    </ol>
  );
}
