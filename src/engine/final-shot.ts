import type { Slate } from '../content/schema';
import { normalizeWindow, ROUNDS, totalPoints, type RoundRecord } from './game';
import { MAX_POINTS_PER_ROUND, scoreWindow, scoringRuleForDay, type ScoringRule } from './scoring';
import { EPOCH_DAY } from './daily';
import { isIsoDay, seasonOf, type SeasonConfig } from './season';
import type { SavedRun } from './storage';
import { raceOutcome } from './friend-race';
import { archetypeOf, archetypesFor } from '../share/performance';

/** Match saved windows against the slate, using exactly the game's scoring rules. */
export function verifiedDailyRounds(slate: Slate, results: readonly RoundRecord[]): boolean {
  const scoring = scoringRuleForDay(slate.date);
  return results.length <= ROUNDS && results.every((saved, i) => {
    const question = slate.questions[i];
    if (!question || saved.questionId !== question.id) return false;
    const { min, max, step } = question;
    if (!Number.isFinite(saved.lo) || !Number.isFinite(saved.hi)) return false;
    if (saved.timedOut) {
      return saved.lo === min && saved.hi === max && !saved.hit && saved.points === 0 && saved.missBy === 0;
    }

    const window = normalizeWindow(question, saved);
    // Allow representation noise in legacy decimal saves, within a tiny fraction of one step.
    const onGrid = Math.abs(window.lo - saved.lo) <= step * 1e-9 && Math.abs(window.hi - saved.hi) <= step * 1e-9;
    if (!onGrid) return false;
    const scored = scoreWindow(question, window, scoring);
    return saved.hit === scored.hit && saved.points === scored.points && saved.missBy === scored.missBy;
  });
}

/** Completed official runs before `day` in its own season: the same pool the verified best is drawn from. */
function priorRuns(runs: Readonly<Record<string, SavedRun>>, day: string, season: SeasonConfig) {
  return Object.entries(runs)
    .filter(([date, run]) => isIsoDay(date) && date >= EPOCH_DAY && date < day
      && scoringRuleForDay(date) === scoringRuleForDay(day)
      && seasonOf(date, season) === seasonOf(day, season)
      && run.advanced === ROUNDS && run.results.length === ROUNDS);
}

/**
 * How many earlier official games this season, for wording only: with a single one, beating it is
 * "your last game", not a personal best (the same rule as the results screen, V6 F-13).
 */
export function priorOfficialGames(runs: Readonly<Record<string, SavedRun>>, day: string, season: SeasonConfig): number {
  return priorRuns(runs, day, season).length;
}

/** Only completed official runs before this day in its own season are eligible.
 * Try the highest saved totals first so a normal visit loads at most one historic slate.
 * If that chunk is temporarily unavailable, callers omit the goal for this visit.
 */
export async function verifiedPreviousBest(
  runs: Readonly<Record<string, SavedRun>>,
  day: string,
  season: SeasonConfig,
  loadSlate: (day: string) => Promise<Slate | null>,
): Promise<number | null> {
  const candidates = priorRuns(runs, day, season)
    .map(([date, run]) => ({ date, run, total: totalPoints(run.results) }))
    .sort((a, b) => b.total - a.total);

  for (const { date, run, total } of candidates) {
    const slate = await loadSlate(date);
    if (slate?.date === date && verifiedDailyRounds(slate, run.results)) return total;
  }
  return null;
}

/* ------------------------------------------------------------------------------------------ */
/*  V7 final-question objective (docs/V7-SPRINT.md 4.5)                                         */
/* ------------------------------------------------------------------------------------------ */

export type FinalTarget = 'friend' | 'best' | 'tier';

export type FinalContext = {
  /** Points banked over the first four questions. */
  running: number;
  /** A friend's claimed total from a challenge link (unverified), and their answer time when the link carried it. */
  friend?: { total: number; ms: number | null } | null | undefined;
  /** This browser's verified previous official best this season (verifiedPreviousBest). */
  best?: number | null | undefined;
  /** Earlier official games this season (priorOfficialGames); 1 means the best is simply the last game. */
  priorGames?: number | undefined;
  /** Practice keeps no personal record, so it never aims at one. */
  practice?: boolean | undefined;
  scoring?: ScoringRule;
};

export type FinalObjective =
  | {
    target: FinalTarget;
    /** Points the final question must score, 1..100. */
    needed: number;
    /** The total that reaches the objective (inclusive). */
    goal: number;
    label: string;
    /** A higher-priority goal already secured before the final question. */
    locked?: 'friend' | 'best';
  }
  | { target: FinalTarget; already: true; label: string };

const pts = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;
const isLastGame = (ctx: FinalContext) => ctx.priorGames === 1;
const usableBest = (ctx: FinalContext) => !ctx.practice && typeof ctx.best === 'number' && Number.isInteger(ctx.best) && ctx.best >= 0 ? ctx.best : null;
const usableFriend = (ctx: FinalContext) => ctx.friend && Number.isInteger(ctx.friend.total) && ctx.friend.total >= 0 ? ctx.friend : null;

const LOCKED_LABEL = {
  friend: () => 'Already ahead of your friend.',
  best: (ctx: FinalContext) => isLastGame(ctx) ? 'Already past your last game.' : 'A new personal best is already locked in.',
};

/**
 * The one thing worth playing for on the final question, in priority order: finishing ahead of a
 * friend's claimed total, a verified personal best (or "your last game" after only one), then the
 * next game archetype. Only targets the final question can actually reach (1-100 points) are
 * offered. A goal already secured is said once, in front of the next live one. Strict improvements
 * only: a tie is not a win, and the friend tie-break by time is never promised up front.
 */
export function finalObjective(ctx: FinalContext): FinalObjective | null {
  const { running } = ctx;
  if (!Number.isInteger(running) || running < 0 || running > (ROUNDS - 1) * MAX_POINTS_PER_ROUND) return null;
  let locked: 'friend' | 'best' | undefined;
  const reach = (goal: number) => goal - running;

  const friend = usableFriend(ctx);
  if (friend) {
    const needed = reach(friend.total + 1);
    if (needed <= 0) locked = 'friend';
    else if (needed <= MAX_POINTS_PER_ROUND) {
      return { target: 'friend', needed, goal: friend.total + 1, label: `${pts(needed)} to finish ahead of your friend.` };
    }
  }

  const best = usableBest(ctx);
  if (best !== null) {
    const needed = reach(best + 1);
    if (needed <= 0) locked ??= 'best';
    else if (needed <= MAX_POINTS_PER_ROUND) {
      const label = isLastGame(ctx) ? `${pts(needed)} to beat your last game.` : `${pts(needed)} for a new personal best.`;
      return withLock({ target: 'best', needed, goal: best + 1, label }, locked, ctx);
    }
  }

  const next = archetypesFor(ctx.scoring).find((a) => a.from > running);
  if (next && reach(next.from) <= MAX_POINTS_PER_ROUND) {
    const needed = reach(next.from);
    return withLock({ target: 'tier', needed, goal: next.from, label: `${pts(needed)} to reach ${next.name}.` }, locked, ctx);
  }
  if (locked) return { target: locked, already: true, label: LOCKED_LABEL[locked](ctx) };
  return null;
}

function withLock(o: Extract<FinalObjective, { needed: number }>, locked: 'friend' | 'best' | undefined, ctx: FinalContext): FinalObjective {
  return locked ? { ...o, label: `${LOCKED_LABEL[locked](ctx)} ${o.label}`, locked } : o;
}

export type FinalPayoff = {
  outcome: 'made' | 'missed' | 'done';
  /** One line for the final reveal, from real outcomes; null when there was nothing to aim at. */
  line: string | null;
  /** The results screen's line, or null when results already says it (friend outcome, new best). */
  recap: string | null;
};

function bestLine(ctx: FinalContext, best: number, total: number): string {
  const last = isLastGame(ctx);
  if (total > best) return last ? `${pts(total - best)} better than your last game.` : `New personal best by ${total - best}.`;
  if (total === best) return last ? 'Level with your last game.' : 'Personal best matched.';
  return last ? `${pts(best - total)} short of your last game.` : `${pts(best + 1 - total)} short of a new personal best.`;
}

/**
 * What the final question did to the objective. `total` is the final five-question total,
 * `ms` the player's total answer time (for the friend tie-break, only when both times are known).
 */
export function finalPayoff(objective: FinalObjective | null, ctx: FinalContext, total: number, ms: number | null = null): FinalPayoff {
  if (!objective) return { outcome: 'done', line: null, recap: null };
  if ('already' in objective) return { outcome: 'made', line: null, recap: null };
  const lead = objective.locked === 'best' && usableBest(ctx) !== null ? `${bestLine(ctx, usableBest(ctx)!, total)} ` : '';
  const made = total >= objective.goal;
  switch (objective.target) {
    case 'friend': {
      const friend = usableFriend(ctx)!;
      const race = raceOutcome(total, friend.total, ms, friend.ms);
      const line = race.result === 'won' && !race.byTime ? `That puts you ${pts(race.margin)} ahead of your friend.`
        : race.result === 'lost' && !race.byTime ? `Your friend stays ${pts(race.margin)} ahead.`
        : race.result === 'won' ? 'Level with your friend, and quicker: you take it on time.'
        : race.result === 'lost' ? 'Level with your friend, who was quicker.'
        : 'Level with your friend.';
      // The results screen already leads with the friend comparison.
      return { outcome: race.result === 'won' ? 'made' : 'missed', line, recap: null };
    }
    case 'best': {
      const line = bestLine(ctx, usableBest(ctx)!, total);
      // A new best is already the results verdict; a miss or a match is news only here.
      return { outcome: made ? 'made' : 'missed', line, recap: made ? null : line };
    }
    case 'tier': {
      const reached = archetypeOf(total, ROUNDS, ctx.scoring);
      if (made && reached) {
        return { outcome: 'made', line: `${lead}You reached ${reached.name}.`, recap: `The final question took you to ${reached.name}.` };
      }
      const name = archetypesFor(ctx.scoring).find((a) => a.from === objective.goal)!.name;
      const short = `${pts(objective.goal - total)} short of ${name}.`;
      return { outcome: 'missed', line: `${lead}${short}`, recap: short };
    }
  }
}

/**
 * The results screen's one line about the final question, from the finished game alone, so it
 * matches what the final reveal said. Null when the results screen already says it (a friend
 * outcome, a new best) or when there was nothing to aim at.
 */
export function finalRecap(game: Omit<FinalContext, 'running'> & { results: readonly { points: number }[]; ms?: number | null }): string | null {
  if (game.results.length !== ROUNDS) return null;
  const { results, ms = null, ...rest } = game;
  const sum = (rs: readonly { points: number }[]) => rs.reduce((a, r) => a + r.points, 0);
  const ctx: FinalContext = { ...rest, running: sum(results.slice(0, ROUNDS - 1)) };
  return finalPayoff(finalObjective(ctx), ctx, sum(results), ms).recap;
}
