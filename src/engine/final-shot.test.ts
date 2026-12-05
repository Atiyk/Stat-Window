import { describe, expect, it, vi } from 'vitest';
import type { Slate } from '../content/schema';
import { finalObjective, finalPayoff, finalRecap, priorOfficialGames, verifiedDailyRounds, verifiedPreviousBest, type FinalContext } from './final-shot';
import { ARCHETYPES, archetypeOf } from '../share/performance';
import { MAX_POINTS_PER_ROUND } from './scoring';
import { normalizeWindow, totalPoints } from './game';
import { scoreWindow } from './scoring';
import { BETA } from './season';

function slate(date: string): Slate {
  return {
    date,
    questions: Array.from({ length: 5 }, (_, index) => ({
      id: `${date}-${index}`,
      sport: 'NBA',
      prompt: 'How many points?',
      context: 'Test slate',
      answer: 73,
      unit: { singular: 'point', plural: 'points' },
      min: 0,
      max: 100,
      step: 1,
      note: 'Test answer',
      source: { name: 'Test source', quote: '73 points', url: 'https://example.com' },
      verified: { on: '2026-11-15', by: 'Test' },
    })),
  };
}

function run(day: Slate, width: number) {
  return {
    advanced: 5,
    results: day.questions.map((question) => {
      const window = normalizeWindow(question, { lo: 73 - Math.floor(width / 2), hi: 73 + Math.ceil(width / 2) });
      return { questionId: question.id, ...window, ...scoreWindow(question, window) };
    }),
  };
}

describe('verified personal best', () => {
  it('picks the highest valid prior score from completed official runs in the same season', async () => {
    const days = ['2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24'];
    const slates = Object.fromEntries(days.map((day) => [day, slate(day)]));
    const loadSlate = vi.fn(async (day: string) => slates[day] ?? null);
    const best = run(slates['2026-11-21']!, 35);
    const stale = run(slates['2026-11-22']!, 1);
    stale.results[0] = { ...stale.results[0]!, questionId: 'different-question' };
    const runs = {
      '2026-02-30': run(slate('2026-02-30'), 1),
      '2026-11-19': run(slates['2026-11-19']!, 1),
      '2026-11-20': run(slates['2026-11-20']!, 55),
      '2026-11-21': best,
      '2026-11-22': stale,
      '2026-11-23': { ...run(slates['2026-11-23']!, 1), advanced: 4 },
      '2026-11-24': run(slates['2026-11-24']!, 1),
    };

    await expect(verifiedPreviousBest(runs, '2026-11-24', { launchDay: '2026-11-20' }, loadSlate))
      .resolves.toBe(totalPoints(best.results));
    expect(loadSlate.mock.calls).toEqual([['2026-11-22'], ['2026-11-21']]);
  });

  it('rejects wrong stored scores and off-grid windows without mutating the run', async () => {
    const day = slate('2026-11-23');
    const bad = run(day, 1);
    bad.results[0] = { ...bad.results[0]!, points: 99 };
    bad.results[1] = { ...bad.results[1]!, lo: 72.4 };
    const original = structuredClone(bad);
    await expect(verifiedPreviousBest({ [day.date]: bad }, '2026-11-24', BETA, async () => day)).resolves.toBeNull();
    expect(bad).toEqual(original);
    expect(verifiedDailyRounds(day, bad.results.slice(1))).toBe(false);
  });

  it('recognizes correct timeouts and legacy full-window catches with zero points', () => {
    const day = slate('2026-11-15');
    const question = day.questions[0]!;
    const window = { lo: question.min, hi: question.max };
    const fullWindow = { questionId: question.id, ...window, ...scoreWindow(question, window) };
    const timeout = { ...fullWindow, hit: false, timedOut: true };
    expect(verifiedDailyRounds(day, [fullWindow])).toBe(true);
    expect(verifiedDailyRounds(day, [timeout])).toBe(true);
    expect(verifiedDailyRounds(day, [{ ...timeout, hi: question.max - 1 }])).toBe(false);
  });
});

describe('finalObjective (docs/V7-SPRINT.md 4.5)', () => {
  it('a first-ever game gets the next archetype, never invented history', () => {
    expect(finalObjective({ running: 0 })).toEqual({ target: 'tier', needed: 100, goal: 100, label: '100 points to reach Role Player.' });
    expect(finalObjective({ running: 99 })).toMatchObject({ target: 'tier', needed: 1, goal: 100, label: '1 point to reach Role Player.' });
    // Lower bounds are inclusive: 200 already is Starter, so the next step is All-Star at 275.
    expect(finalObjective({ running: 200 })).toMatchObject({ target: 'tier', needed: 75, goal: 275, label: '75 points to reach All-Star.' });
    expect(finalObjective({ running: 274 })).toMatchObject({ target: 'tier', needed: 1, goal: 275 });
    // A perfect four: Hall of Famer is still 25 away.
    expect(finalObjective({ running: 400 })).toMatchObject({ target: 'tier', needed: 25, goal: 425, label: '25 points to reach Hall of Famer.' });
  });

  it('every threshold is reachable from any four-question total, and only exact production thresholds are used', () => {
    for (let running = 0; running <= 400; running++) {
      const o = finalObjective({ running });
      expect(o && 'needed' in o && o.target === 'tier').toBe(true);
      if (!o || !('needed' in o)) continue;
      expect(o.needed).toBeGreaterThanOrEqual(1);
      expect(o.needed).toBeLessThanOrEqual(MAX_POINTS_PER_ROUND);
      expect(ARCHETYPES.map((a) => a.from)).toContain(o.goal);
      expect(archetypeOf(o.goal - 1)!.from).toBeLessThan(o.goal);
      expect(archetypeOf(o.goal)!.from).toBe(o.goal);
    }
  });

  it('nothing to aim at past the last threshold or for an impossible total', () => {
    expect(finalObjective({ running: 425 })).toBeNull();
    expect(finalObjective({ running: -1 })).toBeNull();
    expect(finalObjective({ running: 1.5 })).toBeNull();
    expect(finalObjective({ running: 501 })).toBeNull();
  });

  it('a verified best over several games beats the archetype, with an exact one-point win', () => {
    expect(finalObjective({ running: 250, best: 312, priorGames: 4 }))
      .toEqual({ target: 'best', needed: 63, goal: 313, label: '63 points for a new personal best.' });
    expect(finalObjective({ running: 312, best: 312, priorGames: 2 }))
      .toMatchObject({ target: 'best', needed: 1, goal: 313, label: '1 point for a new personal best.' });
  });

  it('one earlier game is "your last game", not a personal best (V6 F-13)', () => {
    expect(finalObjective({ running: 250, best: 300, priorGames: 1 }))
      .toMatchObject({ target: 'best', needed: 51, label: '51 points to beat your last game.' });
  });

  it('an unreachable best falls through to the archetype; a zero best is a real target', () => {
    expect(finalObjective({ running: 100, best: 300, priorGames: 3 })).toMatchObject({ target: 'tier', needed: 100, goal: 200 });
    expect(finalObjective({ running: 0, best: 0, priorGames: 3 })).toMatchObject({ target: 'best', needed: 1, goal: 1 });
  });

  it('a best already beaten is said once, and the archetype gives the final question something to play for', () => {
    expect(finalObjective({ running: 300, best: 280, priorGames: 5 })).toEqual({
      target: 'tier', needed: 50, goal: 350,
      label: 'A new personal best is already locked in. 50 points to reach MVP.',
      locked: 'best',
    });
    expect(finalObjective({ running: 300, best: 280, priorGames: 1 }))
      .toMatchObject({ label: 'Already past your last game. 50 points to reach MVP.', locked: 'best' });
  });

  it('a claimed friend total comes first: finishing ahead needs one more than it', () => {
    expect(finalObjective({ running: 200, friend: { total: 262, ms: null }, best: 230, priorGames: 3 }))
      .toEqual({ target: 'friend', needed: 63, goal: 263, label: '63 points to finish ahead of your friend.' });
    // Exactly level after four: one point is enough to finish ahead.
    expect(finalObjective({ running: 262, friend: { total: 262, ms: 60_000 } })).toMatchObject({ target: 'friend', needed: 1 });
  });

  it('an unreachable friend total falls through; one already passed is locked in', () => {
    expect(finalObjective({ running: 100, friend: { total: 400, ms: null } })).toMatchObject({ target: 'tier', goal: 200 });
    expect(finalObjective({ running: 300, friend: { total: 120, ms: null } }))
      .toMatchObject({ target: 'tier', goal: 350, locked: 'friend', label: 'Already ahead of your friend. 50 points to reach MVP.' });
  });

  it('a historical challenge (an earlier day, played as practice) still races the friend', () => {
    expect(finalObjective({ running: 200, friend: { total: 240, ms: null }, practice: true }))
      .toMatchObject({ target: 'friend', needed: 41, goal: 241 });
  });

  it('practice never offers a personal-best target, even if one is passed in', () => {
    expect(finalObjective({ running: 250, best: 260, priorGames: 3, practice: true })).toMatchObject({ target: 'tier' });
  });

  it('ignores a running total no four questions can produce', () => {
    expect(finalObjective({ running: 430, best: 420, priorGames: 3 })).toBeNull();
  });
});

describe('finalPayoff', () => {
  const at = (running: number, extra: Partial<FinalContext> = {}) => ({ running, ...extra });

  it('a new best, a match and a narrow miss', () => {
    const ctx = at(250, { best: 312, priorGames: 3 });
    const o = finalObjective(ctx);
    expect(finalPayoff(o, ctx, 330)).toEqual({ outcome: 'made', line: 'New personal best by 18.', recap: null });
    expect(finalPayoff(o, ctx, 312)).toEqual({ outcome: 'missed', line: 'Personal best matched.', recap: 'Personal best matched.' });
    expect(finalPayoff(o, ctx, 309)).toEqual({ outcome: 'missed', line: '4 points short of a new personal best.', recap: '4 points short of a new personal best.' });
  });

  it('with one earlier game the payoff names the last game', () => {
    const ctx = at(250, { best: 300, priorGames: 1 });
    const o = finalObjective(ctx);
    expect(finalPayoff(o, ctx, 301).line).toBe('1 point better than your last game.');
    expect(finalPayoff(o, ctx, 300).line).toBe('Level with your last game.');
    expect(finalPayoff(o, ctx, 290).line).toBe('10 points short of your last game.');
  });

  it('friend: won, lost, exact tie with and without known times', () => {
    const friend = { total: 262, ms: 70_000 };
    const ctx = at(200, { friend });
    const o = finalObjective(ctx);
    expect(finalPayoff(o, ctx, 263, 80_000)).toMatchObject({ outcome: 'made', line: 'That puts you 1 point ahead of your friend.', recap: null });
    expect(finalPayoff(o, ctx, 250, 60_000)).toMatchObject({ outcome: 'missed', line: 'Your friend stays 12 points ahead.' });
    expect(finalPayoff(o, ctx, 262, 60_000)).toMatchObject({ outcome: 'made', line: 'Level with your friend, and quicker: you take it on time.' });
    expect(finalPayoff(o, ctx, 262, 80_000)).toMatchObject({ outcome: 'missed', line: 'Level with your friend, who was quicker.' });
    expect(finalPayoff(o, ctx, 262, null)).toMatchObject({ outcome: 'missed', line: 'Level with your friend.' });
    const noTime = at(200, { friend: { total: 262, ms: null } });
    expect(finalPayoff(finalObjective(noTime), noTime, 262, 60_000)).toMatchObject({ line: 'Level with your friend.' });
  });

  it('archetype: reached, skipped past, and missed by a point', () => {
    const ctx = at(199);
    const o = finalObjective(ctx);
    expect(finalPayoff(o, ctx, 200)).toEqual({ outcome: 'made', line: 'You reached Starter.', recap: 'The final question took you to Starter.' });
    // Two thresholds in one shot: name where the game actually finished.
    expect(finalPayoff(o, ctx, 290)).toMatchObject({ outcome: 'made', line: 'You reached All-Star.' });
    expect(finalPayoff(finalObjective(at(274)), at(274), 274)).toEqual({ outcome: 'missed', line: '1 point short of All-Star.', recap: '1 point short of All-Star.' });
  });

  it('zero score: a first game with nothing banked still has a reachable step', () => {
    const ctx = at(0);
    expect(finalPayoff(finalObjective(ctx), ctx, 0)).toMatchObject({ outcome: 'missed', line: '100 points short of Role Player.' });
    expect(finalPayoff(finalObjective(ctx), ctx, 100)).toMatchObject({ outcome: 'made', line: 'You reached Role Player.' });
  });

  it('zero-point catches and timeouts score nothing, so the goal is missed by the full amount', () => {
    const ctx = at(240);
    expect(finalPayoff(finalObjective(ctx), ctx, 240)).toMatchObject({ outcome: 'missed', line: '35 points short of All-Star.' });
  });

  it('perfect game', () => {
    const fresh = at(400);
    expect(finalObjective(fresh)).toMatchObject({ target: 'tier', goal: 425 });
    expect(finalPayoff(finalObjective(fresh), fresh, 500)).toMatchObject({ outcome: 'made', line: 'You reached Hall of Famer.' });
    const record = at(400, { best: 480, priorGames: 6 });
    expect(finalObjective(record)).toMatchObject({ target: 'best', needed: 81, goal: 481 });
    expect(finalPayoff(finalObjective(record), record, 500)).toMatchObject({ outcome: 'made', line: 'New personal best by 20.' });
  });

  it('a best locked in before the final question leads the payoff', () => {
    const ctx = at(300, { best: 280, priorGames: 3 });
    const o = finalObjective(ctx);
    expect(finalPayoff(o, ctx, 360)).toEqual({ outcome: 'made', line: 'New personal best by 80. You reached MVP.', recap: 'The final question took you to MVP.' });
    expect(finalPayoff(o, ctx, 300)).toEqual({ outcome: 'missed', line: 'New personal best by 20. 50 points short of MVP.', recap: '50 points short of MVP.' });
  });

  it('no objective: the game is simply complete', () => {
    expect(finalPayoff(null, at(430), 500)).toEqual({ outcome: 'done', line: null, recap: null });
  });
});

describe('priorOfficialGames', () => {
  it('counts only completed official runs before the day, in the same season', () => {
    const full = run(slate('2026-11-21'), 1);
    const runs = {
      '2026-11-19': full, // beta: launch is 11-20
      '2026-11-20': full,
      '2026-11-21': full,
      '2026-11-22': { ...full, advanced: 4 },
      '2026-11-24': full, // the day itself
      'nonsense': full,
    };
    expect(priorOfficialGames(runs, '2026-11-24', { launchDay: '2026-11-20' })).toBe(2);
    expect(priorOfficialGames({}, '2026-11-24', BETA)).toBe(0);
  });
});

describe('finalRecap (results line)', () => {
  const game = (points: number[]) => points.map((p) => ({ points: p }));
  it('repeats only what results does not already say', () => {
    expect(finalRecap({ results: game([50, 50, 50, 49, 1]) })).toBe('The final question took you to Starter.');
    expect(finalRecap({ results: game([50, 50, 50, 49, 0]) })).toBe('1 point short of Starter.');
    expect(finalRecap({ results: game([60, 60, 60, 60, 60]), best: 280, priorGames: 3 })).toBeNull(); // new best: the verdict says it
    expect(finalRecap({ results: game([60, 60, 60, 60, 30]), best: 280, priorGames: 3 })).toBe('11 points short of a new personal best.');
    expect(finalRecap({ results: game([60, 60, 60, 60, 30]), friend: { total: 300, ms: null } })).toBeNull();
    expect(finalRecap({ results: game([60, 60, 60]) })).toBeNull();
  });
});
