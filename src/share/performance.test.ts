import { describe, expect, it } from 'vitest';
import { MAX_POINTS_PER_ROUND, potentialPoints, scoreWindow } from '../engine/scoring';
import { MAX_TOTAL } from '../engine/summary';
import { shareRounds, type ShareRound } from './outcome';
import { ARCHETYPES, TIERS, UNKNOWN_MARK, archetypeOf, archetypeRange, catchTier, questionTier, signature, signatureLabel, topPercent, shownTop, TOP_SHOWN_UP_TO } from './performance';
import type { RoundRecord } from '../engine/game';

const h = (points: number, tight = points): ShareRound => ({ points, kind: 'hit', tight });
const miss = (tight: number): ShareRound => ({ points: 0, kind: 'miss', tight });
const near = (tight: number): ShareRound => ({ points: 0, kind: 'near', tight });
const timeout: ShareRound = { points: 0, kind: 'timeout', tight: 0 };
const id = (r: ShareRound) => questionTier(r)?.id ?? null;

describe('question tiers', () => {
  it('always calls a miss, a near miss or a shot-clock violation a Brick, however tight the window', () => {
    for (const tight of [0, 39, 40, 75, 90, 100]) {
      expect(id(miss(tight))).toBe('brick');
      expect(id(near(tight))).toBe('brick');
    }
    expect(id(timeout)).toBe('brick');
  });

  it('grades a catch by its precision, with every boundary explicit (inclusive lower bounds)', () => {
    const cases: [number, string][] = [
      [0, 'bucket'], [1, 'bucket'], [39, 'bucket'],
      [40, 'good-look'], [74, 'good-look'],
      [75, 'sniper'], [89, 'sniper'],
      [90, 'on-fire'], [99, 'on-fire'], [100, 'on-fire'],
    ];
    for (const [p, tier] of cases) expect(id(h(p)), `${p} points`).toBe(tier);
  });

  it('covers 0-100 exactly once with no gaps or overlaps', () => {
    for (let p = 0; p <= 100; p++) expect(TIERS.filter((t) => t.min !== null && p >= t.min && p <= t.max!)).toHaveLength(1);
  });

  it('never lowers the tier as a catch gets more precise (monotonic)', () => {
    const rank = (p: number) => TIERS.findIndex((t) => t.id === catchTier(p)!.id);
    for (let p = 1; p <= 100; p++) expect(rank(p)).toBeGreaterThanOrEqual(rank(p - 1));
  });

  it('a wide catch can never match a precise one, on any scale', () => {
    // Real scales from 5 to 400 steps: the full-ish window and the one-step window land in different tiers.
    for (const steps of [5, 10, 50, 100, 400]) {
      const q = { min: 0, max: steps, step: 1, answer: Math.floor(steps / 2) };
      const tight = scoreWindow(q, { lo: q.answer, hi: q.answer + 1 });
      const wide = scoreWindow(q, { lo: 0, hi: steps - 1 });
      expect(tight.hit && wide.hit).toBe(true);
      expect(catchTier(tight.points)!.id).toBe('on-fire');
      expect(catchTier(wide.points)!.id).toBe('bucket');
    }
  });

  it('works the same for decimal scales (seconds, metres) as for whole numbers', () => {
    const q = { min: 9, max: 11, step: 0.01, answer: 9.58 };
    const [r] = shareRounds([{ questionId: 'x', lo: 9.55, hi: 9.6, ...scoreWindow(q, { lo: 9.55, hi: 9.6 }) }], [q]);
    expect(id(r!)).toBe('on-fire');
  });

  it('reads precision, not reward: a zero-point catch is a Bucket, and the tier is driven by the window alone', () => {
    expect(id(h(0))).toBe('bucket');
    // Same window, same tier, whatever else is recorded about the round (time taken is not part of scoring).
    const q = { min: 0, max: 100, step: 1, answer: 50 };
    const base: RoundRecord = { questionId: 'x', lo: 45, hi: 55, ...scoreWindow(q, { lo: 45, hi: 55 }) };
    const [fast, slow] = shareRounds([{ ...base, elapsedMs: 900 }, { ...base, elapsedMs: 23_900 }], [q, q]);
    expect(id(fast!)).toBe(id(slow!));
    expect(questionTier(fast!)).toEqual(questionTier(slow!));
    expect(base.points).toBe(potentialPoints(q, base));
  });

  it('is deterministic for identical input', () => {
    const r = h(83);
    expect(questionTier(r)).toBe(questionTier({ ...r }));
  });

  it('never guesses an unknown round: a 0 from an old link has no tier, a scoring one must have been a catch', () => {
    expect(questionTier({ points: 0, kind: 'unknown', tight: null })).toBeNull();
    expect(id({ points: 62, kind: 'unknown', tight: null })).toBe('good-look');
  });

  it('rejects impossible precision values instead of classifying them', () => {
    for (const bad of [-1, 101, 50.5, Number.NaN]) expect(catchTier(bad)).toBeNull();
  });
});

describe('signature', () => {
  it('is one mark per question, in order', () => {
    expect(signature([h(84), h(20), h(96), miss(80), h(55)])).toBe('🎯🏀🔥🧱👌');
    expect(signatureLabel([h(84), timeout])).toBe('Question 1 Sniper, Question 2 Brick');
  });

  it('keeps the true count for a game with fewer or more questions (never padded or truncated)', () => {
    expect(Array.from(signature([h(84), miss(1), h(41)]).matchAll(/\p{Extended_Pictographic}/gu))).toHaveLength(3);
    expect(Array.from(signature(Array(7).fill(h(95))).matchAll(/\p{Extended_Pictographic}/gu))).toHaveLength(7);
    expect(signature([])).toBe('');
  });

  it('marks an unknown round honestly instead of inventing a tier', () => {
    expect(signature([h(90), { points: 0, kind: 'unknown', tight: null }])).toBe(`🔥${UNKNOWN_MARK}`);
  });
});

describe('archetypes', () => {
  it('follow fixed score bounds that cover 0-500 exactly once', () => {
    expect(ARCHETYPES[0]!.from).toBe(0);
    for (let s = 0; s <= MAX_TOTAL; s++) expect(archetypeOf(s)).not.toBeNull();
    const at = (s: number) => archetypeOf(s)!.id;
    expect([0, 99].map(at)).toEqual(['benchwarmer', 'benchwarmer']);
    expect([100, 199].map(at)).toEqual(['role-player', 'role-player']);
    expect([200, 274].map(at)).toEqual(['starter', 'starter']);
    expect([275, 349].map(at)).toEqual(['all-star', 'all-star']);
    expect([350, 424].map(at)).toEqual(['mvp', 'mvp']);
    expect([425, 500].map(at)).toEqual(['hall-of-famer', 'hall-of-famer']);
  });

  it('never fall as the total rises, and the same total always earns the same title', () => {
    const rank = (s: number) => ARCHETYPES.indexOf(archetypeOf(s)!);
    for (let s = 1; s <= MAX_TOTAL; s++) expect(rank(s)).toBeGreaterThanOrEqual(rank(s - 1));
    expect(archetypeOf(312)).toBe(archetypeOf(312));
  });

  it('scale a game with another number of questions instead of padding it, and reject impossible totals', () => {
    expect(archetypeOf(170, 2)!.id).toBe('hall-of-famer'); // 85 a question
    expect(archetypeOf(120, 3)!.id).toBe('starter'); // 40 a question
    for (const [t, q] of [[-1, 5], [501, 5], [12.5, 5], [301, 3], [10, 0]] as const) expect(archetypeOf(t, q)).toBeNull();
  });

  it('describe their ranges for the legend', () => {
    expect(ARCHETYPES.map((archetype) => archetypeRange(archetype))).toEqual(['0–99', '100–199', '200–274', '275–349', '350–424', '425–500']);
  });

  it('use the same per-question maximum as the scorer', () => {
    expect(MAX_TOTAL).toBe(5 * MAX_POINTS_PER_ROUND);
  });
});

describe('top percent', () => {
  it('mirrors the rounded midrank percentile the app shows, and never says Top 0%', () => {
    expect(topPercent(82)).toBe(18);
    expect(topPercent(50)).toBe(50);
    expect(topPercent(0)).toBe(100);
    expect(topPercent(100)).toBe(1);
    expect(topPercent(99)).toBe(1);
  });

  it('is null when there is no published percentile', () => {
    for (const v of [null, undefined, -1, 101, 81.5, Number.NaN]) expect(topPercent(v)).toBeNull();
  });

  it('is said out loud only in the top half (Top 50% is the widest)', () => {
    expect(shownTop(82)).toBe(18);
    expect(shownTop(50)).toBe(50);
    expect(shownTop(49)).toBeNull();
    expect(shownTop(0)).toBeNull();
    expect(shownTop(100)).toBe(1);
    expect(shownTop(null)).toBeNull();
    expect(TOP_SHOWN_UP_TO).toBe(50);
  });
});

describe('one meaning per emoji', () => {
  it('no archetype reuses a question-tier emoji, so the identity line never reads as a mark', () => {
    const tierMarks = new Set(TIERS.map((t) => t.emoji));
    for (const a of ARCHETYPES) expect(tierMarks.has(a.emoji)).toBe(false);
    expect(new Set(ARCHETYPES.map((a) => a.emoji)).size).toBe(ARCHETYPES.length);
  });
});
