import { describe, expect, it } from 'vitest';
import { answerTimeMs, daysSinceLastFinish, formatAnswerTime, gameTip, playerStats, postgameHighlight, streakMilestone } from './summary';
import type { RoundRecord } from './game';
import type { SavedRun } from './storage';

const run = (points: number[]) => ({
  results: points.map((p, i) => ({ questionId: `q${i}`, lo: 0, hi: 1, hit: p > 0, points: p, missBy: p > 0 ? 0 : 3 })),
  advanced: points.length,
});

describe('postgameHighlight', () => {
  it('picks one real achievement and breaks equal-window ties by question order', () => {
    const results = run([12, 100, 100, 0, 40]).results;
    expect(postgameHighlight(results, { lastBest: 251, milestone: 3 })).toBe('New personal best by 1 point.');
    expect(postgameHighlight(results, { lastBest: 252, milestone: 3 })).toBe('3 days in a row.');
    expect(postgameHighlight(results, { lastBest: 252, milestone: null })).toBe('2 perfect windows.');
    expect(postgameHighlight(run([0, 85, 0, 85, 73]).results)).toBe('Your best window was Q2 (85 points).');
  });
  it('says “1 point”, not “1 points”, for a one-point best window', () => {
    expect(postgameHighlight(run([0, 1, 0, 0, 0]).results)).toBe('Your best window was Q2 (1 point).');
  });
  it('handles zero-point hits separately from misses', () => {
    const results = run([0, 0, 0, 0, 0]).results;
    expect(postgameHighlight(results)).toBe('No points scored this game.');
    expect(postgameHighlight([{ ...results[0]!, hit: true, missBy: 0 }, ...results.slice(1)])).toBe('1 of 5 windows caught the answer without scoring.');
  });
});

it('recognizes only exact streak milestones', () => {
  expect([2, 3, 4, 7, 8, 29, 30, 31].map(streakMilestone)).toEqual([null, 3, null, 7, null, null, 30, null]);
});

describe('playerStats', () => {
  it('counts only completed daily runs', () => {
    const s = playerStats({ '2026-11-15': run([10, 10, 10, 10, 10]), '2026-11-16': run([10]) }, '2026-11-16');
    expect(s.played).toBe(1);
    expect(s.best).toBe(50);
    expect(s.average).toBe(50);
  });
  it('keeps a streak alive through today if yesterday was completed', () => {
    const runs = {
      '2026-11-15': run([1, 1, 1, 1, 1]),
      '2026-11-16': run([1, 1, 1, 1, 1]),
    };
    expect(playerStats(runs, '2026-11-17').streak).toBe(2);
    expect(playerStats(runs, '2026-11-18').streak).toBe(0);
  });
  it('tracks the longest streak', () => {
    const runs = {
      '2026-11-15': run([1, 1, 1, 1, 1]),
      '2026-11-16': run([1, 1, 1, 1, 1]),
      '2026-11-17': run([1, 1, 1, 1, 1]),
      '2026-11-19': run([1, 1, 1, 1, 1]),
    };
    const s = playerStats(runs, '2026-11-19');
    expect(s.streak).toBe(1);
    expect(s.longest).toBe(3);
  });
  it('buckets completed days by total, 100 points per bucket, with 500 in the top bucket', () => {
    const runs = {
      '2026-11-15': run([0, 0, 0, 0, 0]),
      '2026-11-16': run([20, 20, 20, 20, 19]),
      '2026-11-17': run([20, 20, 20, 20, 20]),
      '2026-11-18': run([100, 100, 100, 100, 100]),
      '2026-11-19': run([90, 90, 90, 90, 90]),
      '2026-11-20': run([10]),
    };
    expect(playerStats(runs, '2026-11-20').distribution).toEqual([2, 1, 0, 0, 2]);
  });
});


describe('answer time display', () => {
  it('keeps legacy scores untimed and sums only all five timed answers', () => {
    const results = run([5, 10, 20, 30, 40]).results;
    expect(answerTimeMs(results)).toBeNull();
    expect(answerTimeMs(results.map((r, i) => ({ ...r, elapsedMs: i * 1000 + 1000 })))).toBe(15000);
    expect(formatAnswerTime(61720)).toBe('1:02');
  });
});

describe('gameTip', () => {
  const q = { min: 0, max: 100, step: 1, unit: { singular: 'point', plural: 'points' } };
  const qs = [q, q, q, q, q];
  const r = (o: Partial<RoundRecord>): RoundRecord => ({ questionId: 'x', lo: 10, hi: 20, hit: true, points: 40, missBy: 0, timedOut: false, ...o } as RoundRecord);
  it('names a single near miss with its distance and unit', () => {
    expect(gameTip(qs, [r({ hit: false, points: 0, missBy: 3 }), r({}), r({}), r({}), r({})]))
      .toBe('Q1 missed by just 3 points. A slightly wider window would have caught it.');
  });
  it('prefers time-outs, then near misses, then too-wide catches', () => {
    const t = r({ hit: false, points: 0, timedOut: true });
    expect(gameTip(qs, [t, t, r({ hit: false, points: 0, missBy: 2 }), r({}), r({})])).toMatch(/^Two questions ran out of time/);
    const z = r({ points: 0 });
    expect(gameTip(qs, [z, z, r({}), r({}), r({ hit: false, points: 0, missBy: 30 })])).toMatch(/^Two windows caught the answer but were too wide/);
  });
  it('says all five were caught when every window hit', () => {
    expect(gameTip(qs, [r({}), r({}), r({}), r({}), r({})])).toBe('You caught all five. Tighter windows would have scored more.');
  });
  it('suggests width after several clear misses, and stays quiet after a strong or unfinished game', () => {
    const m = r({ hit: false, points: 0, missBy: 40 });
    expect(gameTip(qs, [m, m, m, r({}), r({})])).toBe('Three answers fell outside your windows. When a stat is unfamiliar, start wider.');
    expect(gameTip(qs, [r({ points: 90 }), r({ points: 90 }), r({ points: 90 }), r({ points: 90 }), r({ points: 90 })])).toBeNull();
    expect(gameTip(qs, [m, m, m])).toBeNull();
  });
});

describe('daysSinceLastFinish', () => {
  const done = { results: Array.from({ length: 5 }, () => ({})), advanced: 5 } as unknown as SavedRun;
  const half = { results: [{}], advanced: 1 } as unknown as SavedRun;
  it('counts days from the latest finished run before the day, or null for none', () => {
    expect(daysSinceLastFinish({}, '2026-12-03')).toBeNull();
    expect(daysSinceLastFinish({ '2026-12-02': done, '2026-11-29': done }, '2026-12-03')).toBe(1);
    expect(daysSinceLastFinish({ '2026-12-02': half, '2026-11-29': done }, '2026-12-03')).toBe(4);
    expect(daysSinceLastFinish({ '2026-12-03': done }, '2026-12-03')).toBeNull();
  });
});
