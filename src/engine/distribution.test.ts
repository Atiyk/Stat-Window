import { describe, expect, it } from 'vitest';
import { binCounts, binIndexOf, binWidthFor, distributionView } from './distribution';
import { emptyDistribution, midrankPercentile } from './percentile';

const dist = (entries: Record<number, number>) => {
  const c = emptyDistribution();
  for (const [s, n] of Object.entries(entries)) c[Number(s)] = n;
  return c;
};

describe('distribution bins', () => {
  it('uses wider bars on thinner days', () => {
    expect(binWidthFor(100)).toBe(50);
    expect(binWidthFor(299)).toBe(50);
    expect(binWidthFor(300)).toBe(25);
  });

  it('cover 0-500 exactly once, with a perfect 500 in the last bar', () => {
    for (const w of [25, 50]) {
      const bins = binCounts(dist({ 0: 1, 24: 1, 25: 1, 499: 1, 500: 1 }), w);
      expect(bins).toHaveLength(500 / w);
      expect(bins[0]!.from).toBe(0);
      expect(bins.at(-1)!.to).toBe(500);
      for (let i = 1; i < bins.length; i++) expect(bins[i]!.from).toBe(bins[i - 1]!.to + 1);
      expect(bins.reduce((a, b) => a + b.count, 0)).toBe(5);
      expect(bins.at(-1)!.count).toBe(2);
    }
    expect(binIndexOf(0, 25)).toBe(0);
    expect(binIndexOf(24, 25)).toBe(0);
    expect(binIndexOf(25, 25)).toBe(1);
    expect(binIndexOf(500, 25)).toBe(19);
    expect(binIndexOf(500, 50)).toBe(9);
  });
});

describe('distribution view', () => {
  const day = dist({ 100: 40, 200: 120, 264: 30, 300: 100, 450: 10 }); // n = 300

  it('places the marker at the exact score on the 0-500 axis and highlights its bar', () => {
    const v = distributionView(day, 264, 100)!;
    expect(v.n).toBe(300);
    expect(v.youAt).toBeCloseTo(264 / 500);
    expect(v.bins[v.youBin]).toMatchObject({ from: 250, to: 274, count: 30 });
    expect(v.peak).toBe(120);
  });

  it('computes the percentile from the same buckets the bars draw (midrank, ties at half)', () => {
    const v = distributionView(day, 264, 100)!;
    expect(v.percentile).toBe(midrankPercentile(day, 264)!.rounded);
    expect(v.percentile).toBe(Math.round((100 * (160 + 15)) / 300));
  });

  it('handles the minimum and maximum scores', () => {
    const edges = dist({ 0: 50, 250: 1, 500: 50 });
    expect(distributionView(edges, 0, 100)).toMatchObject({ youAt: 0, youBin: 0, percentile: 25 });
    expect(distributionView(edges, 500, 100)).toMatchObject({ youAt: 1, youBin: 9, percentile: 75 });
  });

  it('handles an all-tied day', () => {
    expect(distributionView(dist({ 300: 150 }), 300, 100)).toMatchObject({ percentile: 50, peak: 150 });
  });

  it('draws nothing below the sample gate, for malformed buckets, or for a score the buckets do not hold', () => {
    expect(distributionView(dist({ 200: 99 }), 200, 100)).toBeNull();
    expect(distributionView(null, 200, 100)).toBeNull();
    expect(distributionView([1, 2, 3], 200, 100)).toBeNull();
    expect(distributionView(dist({ 200: 150, 210: -1 }), 200, 100)).toBeNull();
    expect(distributionView(day, 265, 100)).toBeNull(); // not counted in these buckets (e.g. a stale cached read)
    expect(distributionView(day, 501, 100)).toBeNull();
    expect(distributionView(day, 26.5, 100)).toBeNull();
  });
});
