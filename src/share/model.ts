/**
 * One share model feeds every format: the on-screen scorecard, the portrait and Story
 * images, the server's Open Graph image, the share text and the X post. Build it once
 * per finished game; it holds nothing a recipient should not see.
 */
import { MAX_TOTAL, formatAnswerTime } from '../engine/summary';
import { scoringRuleForDay } from '../engine/scoring';
import { challengeUrl, SHARE_METHOD_PARAM, type ShareLinkMethod } from '../engine/challenge';
import { CANONICAL_ORIGIN } from '../lib/site';
import { shareCopy } from './copy';
import { correctCount, encodeGrades, type ShareRound } from './outcome';
import { archetypeOf, signature, type Archetype } from './performance';
import { parsePublicLabel, resultText } from './result-text';

export type ShareModel = {
  readonly day: string;
  /** "No. 18" or "Beta No. 18": the public label every share format has always used. */
  readonly label: string;
  /** "Dec 2". */
  readonly dateLabel: string;
  readonly total: number;
  readonly rounds: readonly ShareRound[];
  /** Answers that landed inside the window, or null when an older link did not say. */
  readonly correct: number | null;
  readonly timeMs: number | null;
  readonly untimed: boolean;
  /**
   * Not an official result: a practice replay, or a challenge run on a day that is not the
   * player's own daily. The copied text says "Practice" instead of a percentile.
   */
  readonly practice: boolean;
  /** "Practice", "Past daily"… shown small on the card; null for today's daily or a challenge of it. */
  readonly context: string | null;
  readonly headline: string;
  readonly closer: string;
  /** One tier emoji per question, in order (performance.ts): the same marks as the copied result. */
  readonly signature: string;
  /** The game's archetype from its total (performance.ts), or null for an impossible total. */
  readonly archetype: Archetype | null;
  /** "Top 18%" from today's published percentile, or null. Only the browser knows it; link previews never show it. */
  readonly top: number | null;
};

export function buildShareModel(input: {
  day: string;
  label: string;
  dateLabel: string;
  rounds: readonly ShareRound[];
  timeMs: number | null;
  untimed?: boolean;
  practice?: boolean;
  context?: string | null;
  top?: number | null;
}): ShareModel {
  const untimed = input.untimed ?? false;
  const timeMs = untimed ? null : input.timeMs;
  const copy = shareCopy({ day: input.day, rounds: input.rounds, timeMs, untimed });
  const total = input.rounds.reduce((s, r) => s + r.points, 0);
  return {
    day: input.day,
    label: input.label,
    dateLabel: input.dateLabel,
    total,
    rounds: input.rounds,
    correct: correctCount(input.rounds),
    timeMs,
    untimed,
    practice: untimed || (input.practice ?? false),
    context: input.context ?? null,
    headline: copy.headline,
    closer: copy.closer,
    signature: signature(input.rounds),
    archetype: archetypeOf(total, input.rounds.length, scoringRuleForDay(input.day)),
    top: input.top ?? null,
  };
}

/** "4/5 correct · 0:58" (either half drops out when unknown). */
export function statLine(m: ShareModel): string {
  return [
    m.correct !== null ? `${m.correct}/5 correct` : null,
    m.untimed ? 'Untimed practice' : m.timeMs !== null ? formatAnswerTime(m.timeMs) : null,
  ].filter(Boolean).join(' · ');
}

/**
 * The personalized challenge link. `/c` serves crawlers a preview of this exact score and
 * sends people straight into the same five questions. The parameters are the existing
 * challenge-link format (`day`, `vs`, `time`, `v=2`, `r`) plus `g`, the spoiler-free round grades,
 * and last, when given, `m`: how the link was shared (challenge.ts SHARE_LINK_METHODS).
 * Untimed practice shares the puzzle without a score to beat.
 */
export function shareLink(origin: string, m: ShareModel, method?: ShareLinkMethod): string {
  const scores = m.rounds.map((r) => r.points);
  const url = new URL(m.untimed ? challengeUrl(origin, m.day) : challengeUrl(origin, m.day, m.total, m.timeMs, scores));
  url.pathname = '/c';
  const grades = m.untimed ? null : encodeGrades(m.rounds);
  if (grades && url.searchParams.has('r')) url.searchParams.set('g', grades);
  if (method) url.searchParams.set(SHARE_METHOD_PARAM, method);
  return url.toString();
}

/**
 * The copied result for this game (result-text.ts): the one text Copy result (`copy`) and the
 * native Share sheet (`share`) send, ending on this game's challenge link on the production
 * origin. Null only if the public label is not one season.ts produces.
 */
export function resultTextOf(m: ShareModel, method: ShareLinkMethod = 'copy'): string | null {
  const no = parsePublicLabel(m.label);
  if (!no) return null;
  const note = m.untimed ? 'Untimed practice' : m.practice || m.context === 'Practice' ? 'Practice' : null;
  return resultText({ number: no.number, beta: no.beta, total: m.total, top: note ? null : m.top, rounds: m.rounds, note, url: shareLink(CANONICAL_ORIGIN, m, method) });
}

/** The X composer: caption, score and challenge; X adds the link (and fetches its card) from `url`. */
export function xIntentUrl(m: ShareModel, url: string): string {
  const text = `${m.headline} ${m.total}/${MAX_TOTAL} on Stat Window ${m.label}. ${m.total > 0 && !m.untimed ? 'Beat my score:' : 'Your turn:'}`;
  const u = new URL('https://x.com/intent/tweet');
  u.searchParams.set('text', text);
  u.searchParams.set('url', url);
  return u.toString();
}

/** Link-preview title and description (server metadata and the in-app recipient gate). */
export function previewTitle(m: Pick<ShareModel, 'total' | 'untimed' | 'label'>): string {
  return m.total > 0 && !m.untimed ? `Beat my Stat Window score of ${m.total}/${MAX_TOTAL}` : `Play Stat Window ${m.label}`;
}
export const PREVIEW_DESCRIPTION = 'Five NBA questions. Same challenge. Your turn.';
