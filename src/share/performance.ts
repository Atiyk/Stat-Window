/**
 * Stat Window's performance language (docs/RESULTS-V2.md): one tier per question and one
 * archetype per game. Every surface that shows a tier or an archetype (the round reveal,
 * the results screen, the Window Log, the copied result, the share card, the weekly text)
 * reads it from here, so the thresholds live in exactly one place.
 *
 * Question tiers classify ANSWER QUALITY, not the round's reward:
 * - a window that missed the answer, or a shot-clock violation, is always a Brick;
 * - a catch is graded by window precision. Each scoring rule has corresponding point bounds
 *   so the words describe roughly the same window width (docs/SCORING.md).
 * - a round we know too little about (an older challenge link that only carried a 0)
 *   gets no tier at all rather than a guess.
 */
import type { ShareRound } from './outcome';
import type { ScoringRule } from '../engine/scoring';

export type TierId = 'brick' | 'bucket' | 'good-look' | 'sniper' | 'on-fire';

export type Tier = {
  readonly id: TierId;
  readonly emoji: string;
  readonly name: string;
  /** Plain words for the legend and screen readers. */
  readonly meaning: string;
  /** Inclusive precision range for a catch (points 0-100); null for Brick. */
  readonly min: number | null;
  readonly max: number | null;
};

/**
 * Lowest tier first. Catch thresholds are on the window's precision (points, 0-100).
 * Widths are the share of the scale a centred window covers at that boundary
 * (`1 - sqrt(points / 100)`): 40 ≈ 37%, 75 ≈ 13%, 90 ≈ 5%.
 */
export const TIERS: readonly Tier[] = [
  { id: 'brick', emoji: '🧱', name: 'Brick', meaning: 'Missed the answer or ran out of time', min: null, max: null },
  { id: 'bucket', emoji: '🏀', name: 'Bucket', meaning: 'Caught it with a wide window (0–39 points)', min: 0, max: 39 },
  { id: 'good-look', emoji: '👌', name: 'Good Look', meaning: 'Caught it with a solid window (40–74 points)', min: 40, max: 74 },
  { id: 'sniper', emoji: '🎯', name: 'Sniper', meaning: 'Caught it with a tight window (75–89 points)', min: 75, max: 89 },
  { id: 'on-fire', emoji: '🔥', name: 'On Fire', meaning: 'Caught it with a near-perfect window (90–100 points)', min: 90, max: 100 },
];

const LOGARITHMIC_TIERS: readonly Tier[] = [
  TIERS[0]!,
  { ...TIERS[1]!, meaning: 'Caught it with a wide window (0–73 points)', min: 0, max: 73 },
  { ...TIERS[2]!, meaning: 'Caught it with a solid window (74–90 points)', min: 74, max: 90 },
  { ...TIERS[3]!, meaning: 'Caught it with a tight window (91–96 points)', min: 91, max: 96 },
  { ...TIERS[4]!, meaning: 'Caught it with a near-perfect window (97–100 points)', min: 97, max: 100 },
];

export const tiersFor = (scoring?: ScoringRule): readonly Tier[] => scoring === 'logarithmic' ? LOGARITHMIC_TIERS : TIERS;

const BY_ID = new Map(TIERS.map((t) => [t.id, t]));
export const tierById = (id: TierId): Tier => BY_ID.get(id)!;

/** The tier for a catch worth `precision` points (an integer 0-100), or null when that is not a valid value. */
export function catchTier(precision: number, scoring?: ScoringRule): Tier | null {
  if (!Number.isInteger(precision) || precision < 0 || precision > 100) return null;
  return tiersFor(scoring).find((t) => t.min !== null && t.max !== null && precision >= t.min && precision <= t.max) ?? null;
}

/**
 * One question's tier. Deterministic: the same round always gets the same tier.
 * Returns null only when the round's outcome is unknown; it is never guessed.
 */
export function questionTier(r: ShareRound): Tier | null {
  if (r.kind === 'miss' || r.kind === 'near' || r.kind === 'timeout') return tierById('brick');
  if (r.kind === 'hit') return catchTier(r.tight ?? r.points, r.scoring);
  // 'unknown': an old link with points only. A scoring round must have been a catch; a 0 could be either.
  return r.points > 0 ? catchTier(r.points, r.scoring) : null;
}

/** Shown in place of a tier we can't know, so the sequence keeps one mark per question without inventing one. */
export const UNKNOWN_MARK = '▫️';

/** The question-by-question emoji sequence, in play order, one mark per completed question. */
export function signature(rounds: readonly ShareRound[]): string {
  return rounds.map((r) => questionTier(r)?.emoji ?? UNKNOWN_MARK).join('');
}

/** "Question 1 Sniper, question 2 Brick, …" for screen readers. */
export function signatureLabel(rounds: readonly ShareRound[]): string {
  return rounds.map((r, i) => `Question ${i + 1} ${questionTier(r)?.name ?? 'unknown'}`).join(', ');
}

/* ------------------------------------------------------------------------------------------ */

export type ArchetypeId = 'benchwarmer' | 'role-player' | 'starter' | 'all-star' | 'mvp' | 'hall-of-famer';

export type Archetype = {
  readonly id: ArchetypeId;
  readonly emoji: string;
  readonly name: string;
  /** Inclusive lower bound on a five-question game's total (0-500). */
  readonly from: number;
};

/**
 * Overall game identity from the final score alone, so an identical game always earns the
 * same title, whenever it was played (never a live percentile, which moves during the day).
 * Bounds are on the five-question total; read as an average per question they line up with
 * the question tiers: Starter averages a Good Look (40+), MVP averages 70+ (a strong Good Look,
 * close to Sniper), Hall of Famer averages 85+ (a Sniper on every question).
 */
export const ARCHETYPES: readonly Archetype[] = [
  { id: 'benchwarmer', emoji: '🪑', name: 'Benchwarmer', from: 0 },
  { id: 'role-player', emoji: '👟', name: 'Role Player', from: 100 },
  { id: 'starter', emoji: '⭐', name: 'Starter', from: 200 },
  { id: 'all-star', emoji: '🌟', name: 'All-Star', from: 275 },
  { id: 'mvp', emoji: '🏆', name: 'MVP', from: 350 },
  { id: 'hall-of-famer', emoji: '🐐', name: 'Hall of Famer', from: 425 },
];

const LOGARITHMIC_ARCHETYPES = [0, 150, 250, 325, 400, 475].map((from, i) => ({ ...ARCHETYPES[i]!, from }));

export const archetypesFor = (scoring?: ScoringRule): readonly Archetype[] =>
  scoring === 'logarithmic' ? LOGARITHMIC_ARCHETYPES : ARCHETYPES;

/** Points available per question (scoring.ts MAX_POINTS_PER_ROUND; a test keeps them equal). */
const PER_QUESTION = 100;
const STANDARD_QUESTIONS = 5;

/**
 * The archetype for a game's total. A game with another number of questions is scaled to
 * the five-question bounds (never padded or truncated). Returns null for an impossible total.
 */
export function archetypeOf(total: number, questions = STANDARD_QUESTIONS, scoring?: ScoringRule): Archetype | null {
  if (!Number.isInteger(questions) || questions < 1) return null;
  if (!Number.isInteger(total) || total < 0 || total > questions * PER_QUESTION) return null;
  const scaled = (total * STANDARD_QUESTIONS) / questions;
  const archetypes = archetypesFor(scoring);
  let found: Archetype = archetypes[0]!;
  for (const a of archetypes) if (scaled >= a.from) found = a;
  return found;
}

/** The inclusive upper bound of an archetype, for the legend ("200–274"). */
export function archetypeRange(a: Archetype, scoring?: ScoringRule): string {
  const archetypes = archetypesFor(scoring);
  const i = archetypes.findIndex(({ id }) => id === a.id);
  const next = archetypes[i + 1];
  return `${a.from}–${next ? next.from - 1 : STANDARD_QUESTIONS * PER_QUESTION}`;
}

/* ------------------------------------------------------------------------------------------ */

/**
 * "Top X%" from the whole-number midrank percentile the app already shows
 * ("81st percentile today" → Top 19%). Using the same rounded value keeps the two
 * phrasings consistent everywhere. Never "Top 0%": the floor is 1.
 * Returns null for anything that is not a published percentile.
 */
export function topPercent(percentile: number | null | undefined): number | null {
  if (typeof percentile !== 'number' || !Number.isInteger(percentile) || percentile < 0 || percentile > 100) return null;
  return Math.max(1, 100 - percentile);
}

/**
 * The widest "Top X%" the app says out loud. Past the middle the phrase stops meaning
 * anything ("Top 100%" for the lowest score is true but reads as a joke at the player's
 * expense), so the bottom half gets its plain percentile on screen and no percentile in
 * the copied text or on the card. docs/RESULTS-V2.md, "Percentile wording".
 */
export const TOP_SHOWN_UP_TO = 50;

/** topPercent, but only in the top half (TOP_SHOWN_UP_TO); null otherwise. */
export function shownTop(percentile: number | null | undefined): number | null {
  const top = topPercent(percentile);
  return top !== null && top <= TOP_SHOWN_UP_TO ? top : null;
}
