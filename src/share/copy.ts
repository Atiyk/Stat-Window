/**
 * Performance copy for a finished game: one headline and one closing line.
 *
 * Every line is chosen only from facts the share itself carries (round scores, whether
 * each answer landed inside the window, near misses, window tightness and answer time),
 * so the image a recipient sees, the server's link preview and the player's own screen
 * always agree. No percentiles, no claims about the player, no invented behaviour.
 *
 * The pick is deterministic: a hash of the day and the rounds chooses among the lines
 * that fit, so reopening the results or sharing twice never changes the words.
 */
import { MAX_TOTAL } from '../engine/summary';
import { correctCount, type ShareRound } from './outcome';

export type CopyInput = {
  readonly day: string;
  readonly rounds: readonly ShareRound[];
  /** Total answer time in ms, or null (untimed, legacy). */
  readonly timeMs: number | null;
  readonly untimed?: boolean;
};

export type ShareCopy = {
  /** Short, basketball-native line about this game. Never longer than HEADLINE_MAX characters. */
  readonly headline: string;
  /** The competitive close on the card and in the text. */
  readonly closer: string;
  /** Which rule chose the headline (tests and analytics-free debugging only). */
  readonly reason: string;
};

export const HEADLINE_MAX = 46;

/**
 * Fast enough to mention: five answers in 39 seconds or less (the clock allows 120). The
 * displayed time rounds up, so this keeps "under 40 seconds" true next to the shown clock.
 */
export const FAST_MS = 39_000;

/** FNV-1a, 32-bit. Stable across browsers and Node. */
export function seedOf(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

type Facts = {
  total: number;
  hits: number | null;
  near: number;
  misses: number;
  timeouts: number;
  bestHit: number;
  hitAverage: number;
  tightMisses: number;
  fast: boolean;
};

function facts(input: CopyInput): Facts {
  const { rounds } = input;
  const total = rounds.reduce((s, r) => s + r.points, 0);
  const hits = correctCount(rounds);
  const hitRounds = rounds.filter((r) => r.kind === 'hit');
  const known = hits !== null;
  return {
    total,
    hits,
    near: rounds.filter((r) => r.kind === 'near').length,
    misses: known ? rounds.filter((r) => r.kind !== 'hit').length : 0,
    timeouts: rounds.filter((r) => r.kind === 'timeout').length,
    bestHit: Math.max(0, ...hitRounds.map((r) => r.points)),
    hitAverage: hitRounds.length ? hitRounds.reduce((s, r) => s + r.points, 0) / hitRounds.length : 0,
    tightMisses: rounds.filter((r) => (r.kind === 'miss' || r.kind === 'near') && (r.tight ?? 0) >= 60).length,
    fast: !input.untimed && input.timeMs !== null && input.timeMs <= FAST_MS,
  };
}

type Rule = { reason: string; when: (f: Facts) => boolean; lines: (f: Facts) => readonly string[] };

const n = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** In priority order: the first rule that fits wins, then the seed picks one of its lines. */
export const RULES: readonly Rule[] = [
  { reason: 'perfect', when: (f) => f.total === MAX_TOTAL, lines: () => ['Five perfect windows. Frame it.', 'A perfect game. Every window tight.'] },
  {
    reason: 'elite-fast', when: (f) => f.total >= 400 && f.fast,
    lines: (f) => [`${f.total} in under 40 seconds.`, 'Quick release. All net.'],
  },
  {
    reason: 'elite', when: (f) => f.total >= 400,
    lines: () => ['A walking box score.', 'I know ball. This is the receipt.', 'Tight windows. All net.'],
  },
  {
    reason: 'all-correct-low', when: (f) => f.hits === 5 && f.total < 300,
    lines: (f) => [`5/5 correct and somehow only ${f.total}/500.`, 'Five for five. Windows the size of a gym.', 'Right every time. Played it too safe.'],
  },
  {
    reason: 'shot-clock', when: (f) => f.timeouts >= 3,
    lines: (f) => ['The shot clock won this one.', `${f.timeouts} shot-clock violations.`],
  },
  {
    reason: 'rimmed-out', when: (f) => f.total === 0 && f.near >= 2,
    lines: (f) => ['So close it hurts.', `Rimmed out ${n(f.near, 'time')}.`],
  },
  {
    reason: 'zero', when: (f) => f.total === 0,
    lines: () => ['This game humbled me.', 'Zero. Not a typo.', 'I might need to stop talking about basketball.'],
  },
  {
    reason: 'strong-fast', when: (f) => f.total >= 300 && f.fast,
    lines: () => ['Quick release, still cash.', 'Fast and right. Beat that.'],
  },
  {
    reason: 'confident-misses', when: (f) => f.tightMisses >= 2 && f.hits !== null && f.hits >= 1,
    lines: () => ['Confidence wasn’t the problem.', 'Lived by the tight window. Died by it too.'],
  },
  {
    reason: 'near-misses', when: (f) => f.near >= 2,
    lines: (f) => [`${f.near} near misses. Rimmed out.`, `Just outside, ${n(f.near, 'time')}.`],
  },
  {
    reason: 'strong', when: (f) => f.total >= 300,
    lines: () => ['I know ball.', 'That’s a bucket.', 'Cooking tonight.'],
  },
  {
    reason: 'high-risk', when: (f) => f.misses >= 2 && f.bestHit >= 70,
    lines: () => ['Swung big. Some went in.', 'Went for the tight ones. Paid for some.'],
  },
  {
    reason: 'too-safe', when: (f) => f.hits !== null && f.hits >= 4 && f.hitAverage < 45,
    lines: () => ['Played it too safe.', 'Right answers, wide windows.'],
  },
  {
    reason: 'solid', when: (f) => f.total >= 200,
    lines: () => ['Respectable. Not legendary.', 'A good game, not a great one.', 'I know a little ball.'],
  },
  {
    reason: 'some', when: (f) => f.total >= 100,
    lines: () => ['Some buckets, some bricks.', 'I know a little ball.', 'Rough shooting night.'],
  },
  {
    reason: 'low', when: () => true,
    lines: () => ['This game humbled me.', 'I might need to stop talking about basketball.', 'Rough shooting night.'],
  },
];

export function shareCopy(input: CopyInput): ShareCopy {
  const f = facts(input);
  const rule = RULES.find((r) => r.when(f))!;
  const lines = rule.lines(f);
  const key = `${input.day}|${input.rounds.map((r) => `${r.kind[0]}${r.points}`).join('.')}`;
  const headline = lines[seedOf(key) % lines.length]!;
  const closer = f.total > 0 && !input.untimed ? 'Beat my score.' : 'Your turn.';
  return { headline, closer, reason: rule.reason };
}
