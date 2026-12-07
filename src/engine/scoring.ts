/**
 * Stat Window scoring. Spec: docs/SCORING.md.
 *
 * A window [lo, hi] is a hit when lo <= answer <= hi (both edges inclusive).
 * Width is measured in steps. The tightest legal window is one step wide.
 *   fraction = (rangeSteps - widthSteps) / (rangeSteps - 1)
 *   points   = the slate's precision reward, on a hit
 *   points   = 0                          on a miss
 * Everything is computed on integer step counts so decimal questions
 * (9.58 seconds, 8.90 metres) never suffer floating-point drift.
 */
import { LOGARITHMIC_SCORING_DAY } from './scoring-config.ts';

export { LOGARITHMIC_SCORING_DAY } from './scoring-config.ts';

export type Scale = {
  readonly min: number;
  readonly max: number;
  readonly step: number;
};

export type Scored = Scale & { readonly answer: number };

export type Window = { readonly lo: number; readonly hi: number };

export type RoundScore = {
  readonly hit: boolean;
  readonly points: number;
  /** Distance from the nearest window edge to the answer, 0 on a hit. */
  readonly missBy: number;
};

export const MAX_POINTS_PER_ROUND = 100;
export const LOGARITHMIC_STRENGTH = 2;

export type ScoringRule = 'quadratic' | 'logarithmic';

/** The canonical slate date decides the rule, independent of play date or mode. */
export function scoringRuleForDay(day: string): ScoringRule {
  return LOGARITHMIC_SCORING_DAY !== null && day >= LOGARITHMIC_SCORING_DAY ? 'logarithmic' : 'quadratic';
}

/** Number of decimals implied by a step (0.01 -> 2). */
export function stepDecimals(step: number): number {
  const s = String(step);
  const dot = s.indexOf('.');
  return dot === -1 ? 0 : s.length - dot - 1;
}

/** Converts a value to integer steps above `min`. */
export function toSteps(scale: Scale, value: number): number {
  return Math.round((value - scale.min) / scale.step);
}

/** Converts integer steps above `min` back to a clean value. */
export function fromSteps(scale: Scale, steps: number): number {
  const d = stepDecimals(scale.step);
  return Number((scale.min + steps * scale.step).toFixed(d));
}

export function rangeSteps(scale: Scale): number {
  return toSteps(scale, scale.max);
}

export function assertLegalWindow(scale: Scale, w: Window): void {
  if (!Number.isFinite(w.lo) || !Number.isFinite(w.hi)) throw new RangeError('Window bounds must be finite');
  const lo = toSteps(scale, w.lo);
  const hi = toSteps(scale, w.hi);
  if (lo < 0 || hi > rangeSteps(scale)) throw new RangeError('Window is outside the scale');
  if (hi - lo < 1) throw new RangeError('Window must be at least one step wide');
}

export function isHit(q: Scored, w: Window): boolean {
  // Compare on a fine integer grid so 9.58 vs 9.58 is exact.
  const f = 10 ** stepDecimals(q.step);
  const a = Math.round(q.answer * f);
  return Math.round(w.lo * f) <= a && a <= Math.round(w.hi * f);
}

export function potentialPoints(scale: Scale, w: Window, scoring: ScoringRule = 'quadratic'): number {
  assertLegalWindow(scale, w);
  const range = rangeSteps(scale);
  const width = toSteps(scale, w.hi) - toSteps(scale, w.lo);
  // If a synthetic one-step scale has no way to narrow, it is also the full scale.
  if (range === 1) return 0;
  const fraction = (range - width) / (range - 1);
  if (scoring === 'quadratic') return Math.round(MAX_POINTS_PER_ROUND * fraction * fraction);
  if (width === 1) return MAX_POINTS_PER_ROUND;
  // Wider windows cannot pose as perfect on a fine-grained scale. Full scale still rounds to 0.
  const reward = Math.log1p(LOGARITHMIC_STRENGTH * fraction) / Math.log1p(LOGARITHMIC_STRENGTH);
  return Math.min(MAX_POINTS_PER_ROUND - 1, Math.round(MAX_POINTS_PER_ROUND * reward));
}

/** Precision corresponding to a rounded reward, for spoiler-free diagrams and tier marks. */
export function precisionFromPoints(points: number, scoring: ScoringRule = 'quadratic'): number {
  const share = Math.max(0, Math.min(MAX_POINTS_PER_ROUND, points)) / MAX_POINTS_PER_ROUND;
  return scoring === 'quadratic' ? Math.sqrt(share) : Math.expm1(share * Math.log1p(LOGARITHMIC_STRENGTH)) / LOGARITHMIC_STRENGTH;
}

export function scoreWindow(q: Scored, w: Window, scoring: ScoringRule = 'quadratic'): RoundScore {
  const points = potentialPoints(q, w, scoring);
  if (isHit(q, w)) return { hit: true, points, missBy: 0 };
  const d = stepDecimals(q.step);
  const gap = q.answer < w.lo ? w.lo - q.answer : q.answer - w.hi;
  return { hit: false, points: 0, missBy: Number(gap.toFixed(d)) };
}
