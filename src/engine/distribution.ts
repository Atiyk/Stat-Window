/**
 * The results screen's daily distribution (docs/RESULTS-V2.md), drawn from the day's real
 * published buckets (`counts[s]` = eligible first plays that scored exactly `s`, 0..500;
 * percentile.ts). Pure, so the chart's geometry is unit-tested: no smoothing, no assumed
 * curve, no synthetic players. The API only publishes buckets from PERCENTILE_MIN_SAMPLE
 * games, so the chart never exists below that.
 */
import { MAX_TOTAL, isDistribution, midrankPercentile, sampleSize, type Distribution } from './percentile';

export type Bin = {
  /** Inclusive score range of the bar. The last bar includes MAX_TOTAL. */
  readonly from: number;
  readonly to: number;
  readonly count: number;
};

export type DistributionView = {
  readonly bins: readonly Bin[];
  readonly n: number;
  /** The tallest bar's count (the chart's y scale). */
  readonly peak: number;
  /** Index of the bar holding the player's score. */
  readonly youBin: number;
  /** The player's score as a share of the 0..500 axis, 0..1. */
  readonly youAt: number;
  /** Whole-number midrank percentile, computed from the same buckets the bars show. */
  readonly percentile: number;
};

/**
 * Bar width in points. A thinner day gets wider bars so each bar stands on more games:
 * 50-point bars (10 bars) under 300 games, 25-point bars (20 bars) from 300.
 */
export function binWidthFor(n: number): number {
  return n < 300 ? 50 : 25;
}

/** Groups 0..500 into equal bars; the last bar also holds a perfect 500, so no bar is a single score. */
export function binCounts(counts: Distribution, width: number): Bin[] {
  const bins: Bin[] = [];
  const nBins = Math.floor(MAX_TOTAL / width);
  for (let b = 0; b < nBins; b++) {
    const from = b * width;
    const to = b === nBins - 1 ? MAX_TOTAL : from + width - 1;
    let count = 0;
    for (let s = from; s <= to; s++) count += counts[s] ?? 0;
    bins.push({ from, to, count });
  }
  return bins;
}

export function binIndexOf(score: number, width: number): number {
  const nBins = Math.floor(MAX_TOTAL / width);
  return Math.min(nBins - 1, Math.floor(score / width));
}

/**
 * Everything the chart draws, or null when it should not be drawn (malformed buckets,
 * an empty or under-threshold day, a score outside 0..500, or a day the player's own
 * score is not part of: the server counts every eligible game, so a missing score means
 * the buckets are not the ones this game was counted in).
 */
export function distributionView(counts: Distribution | null | undefined, score: number, minSample: number): DistributionView | null {
  if (!counts || !isDistribution(counts)) return null;
  if (!Number.isInteger(score) || score < 0 || score > MAX_TOTAL) return null;
  const n = sampleSize(counts);
  if (n < Math.max(1, minSample)) return null;
  if ((counts[score] ?? 0) < 1) return null;
  const p = midrankPercentile(counts, score);
  if (!p) return null;
  const width = binWidthFor(n);
  const bins = binCounts(counts, width);
  return {
    bins,
    n,
    peak: Math.max(...bins.map((b) => b.count)),
    youBin: binIndexOf(score, width),
    youAt: score / MAX_TOTAL,
    percentile: p.rounded,
  };
}
