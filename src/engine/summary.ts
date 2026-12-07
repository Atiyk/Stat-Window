import { addDays, puzzleNumber } from './daily';
import type { RoundRecord } from './game';
import { scoringRuleForDay } from './scoring';
import type { SavedRun } from './storage';

export const MAX_TOTAL = 500;

/** Legacy scores have no elapsed time; never pretend they do. */
export function answerTimeMs(results: readonly RoundRecord[]): number | null {
  if (results.length !== 5 || results.some((r) => r.elapsedMs === undefined)) return null;
  return results.reduce((sum, r) => sum + (r.elapsedMs ?? 0), 0);
}

export function formatAnswerTime(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** The invitation under a shared score, the same in the text and on the card image. */
export const inviteLine = (total: number, untimed = false): string =>
  total > 0 && !untimed ? `Think you know ball? Beat ${total}.` : 'Same five questions. Your turn.';

export type StreakMilestone = 3 | 7 | 30;

export function streakMilestone(days: number): StreakMilestone | null {
  return days === 3 || days === 7 || days === 30 ? days : null;
}

export type OfficialHighlight = { lastBest: number | null; milestone: StreakMilestone | null };

/** Earlier question order breaks ties between equally high-scoring windows. */
export function postgameHighlight(results: readonly RoundRecord[], official?: OfficialHighlight): string {
  const total = results.reduce((sum, round) => sum + round.points, 0);
  if (official && official.lastBest !== null && total > official.lastBest) {
    const gain = total - official.lastBest;
    return `New personal best by ${gain} ${gain === 1 ? 'point' : 'points'}.`;
  }
  if (official?.milestone) return `${official.milestone} days in a row.`;

  const perfect = results.filter((round) => round.hit && round.points === 100).length;
  if (perfect > 1) return `${perfect} perfect windows.`;

  let bestWindow = -1;
  let hits = 0;
  results.forEach((round, index) => {
    if (!round.hit) return;
    hits++;
    if (bestWindow < 0 || round.points > results[bestWindow]!.points) bestWindow = index;
  });
  if (bestWindow >= 0 && results[bestWindow]!.points > 0) {
    if (perfect === 1) return `Perfect window on question ${bestWindow + 1}.`;
    const best = results[bestWindow]!.points;
    return `Your best window was Q${bestWindow + 1} (${best} ${best === 1 ? 'point' : 'points'}).`;
  }
  if (hits === 0) return 'No points scored this game.';
  return `${hits} of ${results.length} windows caught the answer without scoring.`;
}

export type PlayerStats = {
  played: number;
  /** Number of completed games included in the score summaries, when scoped to a comparable day. */
  scoredGames?: number;
  average: number;
  best: number;
  streak: number;
  longest: number;
  /** Completed days per 100-point band: 0–99, 100–199, 200–299, 300–399, 400–500. */
  distribution: readonly number[];
};

const isComplete = (r: SavedRun | undefined) => (r?.results.length ?? 0) >= 5;

export function playerStats(runs: Readonly<Record<string, SavedRun>>, today: string, comparableDay?: string): PlayerStats {
  const done = Object.entries(runs).filter(([, r]) => isComplete(r)).sort(([a], [b]) => a.localeCompare(b));
  const scoring = comparableDay === undefined ? null : scoringRuleForDay(comparableDay);
  const totals = done.filter(([day]) => scoring === null || scoringRuleForDay(day) === scoring)
    .map(([, r]) => r.results.reduce((s, x) => s + x.points, 0));
  let longest = 0;
  let run = 0;
  let prev: string | undefined;
  for (const [day] of done) {
    run = prev && addDays(prev, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = day;
  }
  let streak = 0;
  let cursor = isComplete(runs[today]) ? today : addDays(today, -1);
  while (isComplete(runs[cursor])) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return {
    played: done.length,
    ...(comparableDay === undefined ? {} : { scoredGames: totals.length }),
    average: totals.length ? Math.round(totals.reduce((a, b) => a + b, 0) / totals.length) : 0,
    best: totals.length ? Math.max(...totals) : 0,
    streak,
    longest,
    distribution: [0, 1, 2, 3, 4].map((band) => totals.filter((t) => Math.min(4, Math.floor(t / 100)) === band).length),
  };
}

/**
 * Days from the latest finished run before `day` to `day` (1 = finished yesterday), or null when
 * this record has none. Used for the coarse return-start bucket; never sent as a raw number.
 */
export function daysSinceLastFinish(runs: Readonly<Record<string, SavedRun>>, day: string): number | null {
  let last: string | null = null;
  for (const [d, r] of Object.entries(runs)) {
    if (d < day && isComplete(r) && (last === null || d > last)) last = d;
  }
  return last === null ? null : puzzleNumber(day) - puzzleNumber(last);
}


/** The few question fields a tip needs. */
type TipQuestion = { min: number; max: number; step: number; unit: { singular: string; plural: string } };

/** A miss within this share of the question's whole scale reads as "just outside" (as in scouting.ts). */
const NEAR_SHARE = 0.05;

/**
 * One practical note on how this game's windows could have scored more, from this game's own
 * windows only: time-outs, near misses, catches too wide to score, or all-catches with room to
 * tighten. Null when nothing specific applies or the game was already strong (400+). Never a
 * judgement of the player's basketball knowledge.
 */
export function gameTip(questions: readonly TipQuestion[], results: readonly RoundRecord[]): string | null {
  const total = results.reduce((s, r) => s + r.points, 0);
  if (results.length < 5 || total >= 400) return null;
  const n = (k: number) => ['No', 'One', 'Two', 'Three', 'Four', 'Five'][k] ?? String(k);
  const timeouts = results.filter((r) => r.timedOut).length;
  if (timeouts >= 2) return `${n(timeouts)} questions ran out of time. Set a rough window early and lock it before the clock gets close.`;
  const near = results.map((r, i) => ({ r, q: questions[i]!, i }))
    .filter(({ r, q }) => q && !r.hit && !r.timedOut && r.missBy > 0 && r.missBy <= (q.max - q.min) * NEAR_SHARE);
  if (near.length === 1) {
    const { r, q, i } = near[0]!;
    const by = Number(r.missBy.toFixed(6));
    return `Q${i + 1} missed by just ${by} ${by === 1 ? q.unit.singular : q.unit.plural}. A slightly wider window would have caught it.`;
  }
  if (near.length > 1) return `${n(near.length)} answers landed just outside your windows. A little more width would have caught them.`;
  const zero = results.filter((r) => r.hit && r.points === 0).length;
  if (zero >= 2) return `${n(zero)} windows caught the answer but were too wide to score. Pull the brackets in further.`;
  const hits = results.filter((r) => r.hit).length;
  if (hits === 5) return 'You caught all five. Tighter windows would have scored more.';
  const misses = results.filter((r) => !r.hit && !r.timedOut).length;
  if (misses >= 3) return `${n(misses)} answers fell outside your windows. When a stat is unfamiliar, start wider.`;
  return null;
}
