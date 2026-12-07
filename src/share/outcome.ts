/**
 * The spoiler-free shape of a finished game, shared by the results screen, the share
 * images (browser and server) and the challenge link.
 *
 * Each round is reduced to what a stranger may see:
 * - `points`: the round score (already public in every share since launch).
 * - `kind`: whether the answer landed inside the window, just outside it, well outside, or the clock ran out.
 * - `tight`: how tight the window was, as the 0-100 points it was worth (`potentialPoints`).
 *   For a hit this equals `points`; for a miss it is the confidence the player showed.
 *
 * Never the answer, the window's position, its bounds or the question. A window's
 * tightness says how sure the player was, not where the answer is: the same 20%-wide
 * window could have sat anywhere on a scale the recipient has never seen.
 */
import { potentialPoints, precisionFromPoints, type ScoringRule } from '../engine/scoring';
import type { RoundRecord } from '../engine/game';

export type RoundKind = 'hit' | 'near' | 'miss' | 'timeout' | 'unknown';

export type ShareRound = {
  readonly points: number;
  readonly kind: RoundKind;
  /** 0-100: what the window was worth. null when unknown (older links). */
  readonly tight: number | null;
  /** Kept on the in-memory model; a link can infer this from its existing day. */
  readonly scoring?: ScoringRule;
};

/** A miss within this share of the whole scale counts as "just outside". */
export const NEAR_MISS_SHARE = 0.05;

type ScaleLike = { readonly min: number; readonly max: number; readonly step: number };

/** Reduces a finished run to its shareable shape. `questions` supplies only the scale. */
export function shareRounds(results: readonly RoundRecord[], questions: readonly ScaleLike[], scoring: ScoringRule = 'quadratic'): ShareRound[] {
  const rounds = results.map((r, i): ShareRound => {
    const q = questions[i];
    if (r.timedOut) return { points: 0, kind: 'timeout', tight: 0 };
    let tight: number | null = r.hit ? r.points : null;
    if (!r.hit && q) {
      try {
        tight = potentialPoints(q, { lo: r.lo, hi: r.hi }, scoring);
      } catch {
        tight = null;
      }
    }
    if (r.hit) return { points: r.points, kind: 'hit', tight };
    const span = q ? q.max - q.min : 0;
    const near = span > 0 && r.missBy > 0 && r.missBy / span <= NEAR_MISS_SHARE;
    return { points: 0, kind: near ? 'near' : 'miss', tight };
  });
  return withScoring(rounds, scoring);
}

function withScoring(rounds: ShareRound[], scoring: ScoringRule): ShareRound[] {
  return scoring === 'quadratic' ? rounds : rounds.map((r) => ({ ...r, scoring }));
}

/*
 * Link encoding (`g`, five characters, one per round), alongside the existing `r` round scores:
 *   H        answer inside the window (its tightness is the round's points)
 *   0-9      outside the window; the digit is the window's tightness in tens (0 = 0-9 ... 9 = 90-100)
 *   a-j      just outside (a near miss), same tens as 0-9
 *   T        the shot clock ran out
 * Tightness of a miss is coarsened to tens so the link carries no more than the image shows.
 */
const GRADES = /^[HT0-9a-j]{5}$/;

export function encodeGrades(rounds: readonly ShareRound[]): string | null {
  if (rounds.length !== 5 || rounds.some((r) => r.kind === 'unknown')) return null;
  return rounds.map((r) => {
    if (r.kind === 'hit') return 'H';
    if (r.kind === 'timeout') return 'T';
    const tens = Math.max(0, Math.min(9, Math.floor((r.tight ?? 0) / 10)));
    return r.kind === 'near' ? String.fromCharCode(97 + tens) : String(tens);
  }).join('');
}

/**
 * Rebuilds the rounds from a link's `r` (five scores, already validated) and optional `g`.
 * A `g` that is malformed or contradicts the scores is dropped: the rounds fall back to scores only.
 */
export function decodeRounds(points: readonly number[], grades: string | null, scoring: ScoringRule = 'quadratic'): ShareRound[] {
  const fallback = (): ShareRound[] => withScoring(points.map((p) => (p > 0 ? { points: p, kind: 'hit', tight: p } : { points: 0, kind: 'unknown', tight: null })), scoring);
  if (points.length !== 5) return fallback();
  if (grades === null || !GRADES.test(grades)) return fallback();
  const out: ShareRound[] = [];
  for (let i = 0; i < 5; i++) {
    const c = grades[i]!;
    const p = points[i]!;
    if (c === 'H') {
      out.push({ points: p, kind: 'hit', tight: p });
      continue;
    }
    if (p !== 0) return fallback(); // only a hit can score
    if (c === 'T') out.push({ points: 0, kind: 'timeout', tight: 0 });
    else if (c >= 'a' && c <= 'j') out.push({ points: 0, kind: 'near', tight: (c.charCodeAt(0) - 97) * 10 + 5 });
    else out.push({ points: 0, kind: 'miss', tight: Number(c) * 10 + 5 });
  }
  return withScoring(out, scoring);
}

export const correctCount = (rounds: readonly ShareRound[]): number | null =>
  rounds.some((r) => r.kind === 'unknown') ? null : rounds.filter((r) => r.kind === 'hit').length;

/**
 * Approximate window width from its rounded reward. Half a step and rounding noise are immaterial at drawing scale.
 */
export function widthShare(tight: number, scoring?: ScoringRule): number {
  return Math.max(0.006, 1 - precisionFromPoints(tight, scoring));
}
