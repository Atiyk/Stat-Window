import { describe, expect, it } from 'vitest';
import { emptyDistribution } from '../engine/percentile';
import type { Comparison } from '../lib/scores';
import { newerComparison } from './use-comparison';

const counts = (entries: Record<number, number>) => {
  const c = emptyDistribution();
  for (const [s, k] of Object.entries(entries)) c[Number(s)] = k;
  return c;
};
const ready = (n: number, c?: ReturnType<typeof counts>): Comparison => ({ kind: 'ready', percentile: 60, n, score: 300, asOf: '2026-12-03T05:00:00Z', ...(c ? { counts: c } : {}) });

describe('Refresh keeps the newer comparison', () => {
  it('ignores a cached answer with fewer games than the screen shows', () => {
    const now = ready(214, counts({ 300: 1, 100: 213 }));
    expect(newerComparison(now, ready(200, counts({ 300: 1, 100: 199 })))).toBe(now);
  });
  it('ignores buckets that do not yet hold this player’s score', () => {
    const now = ready(214, counts({ 300: 1, 100: 213 }));
    expect(newerComparison(now, ready(214, counts({ 100: 214 })))).toBe(now);
  });
  it('ignores an unavailable answer, and takes a genuinely newer one', () => {
    const now = ready(214, counts({ 300: 1, 100: 213 }));
    expect(newerComparison(now, { kind: 'unavailable' })).toBe(now);
    const later = ready(230, counts({ 300: 2, 100: 228 }));
    expect(newerComparison(now, later)).toBe(later);
    const gathering: Comparison = { kind: 'gathering', n: 80, threshold: 100, score: 300, asOf: '2026-12-03T05:00:00Z' };
    expect(newerComparison(gathering, ready(120, counts({ 300: 1, 100: 119 })))).toEqual(ready(120, counts({ 300: 1, 100: 119 })));
  });
});
