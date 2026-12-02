/**
 * One share model feeds every format: the on-screen scorecard, the portrait and Story
 * images, the server's Open Graph image, the share text and the X post. Build it once
 * per finished game; it holds nothing a recipient should not see.
 */
import { MAX_TOTAL, formatAnswerTime } from '../engine/summary';
import { challengeUrl } from '../engine/challenge';
import { shareCopy } from './copy';
import { correctCount, encodeGrades, type ShareRound } from './outcome';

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
  /** "Practice", "Past daily"… shown small on the card; null for today's daily or a challenge of it. */
  readonly context: string | null;
  readonly headline: string;
  readonly closer: string;
};

export function buildShareModel(input: {
  day: string;
  label: string;
  dateLabel: string;
  rounds: readonly ShareRound[];
  timeMs: number | null;
  untimed?: boolean;
  context?: string | null;
}): ShareModel {
  const untimed = input.untimed ?? false;
  const timeMs = untimed ? null : input.timeMs;
  const copy = shareCopy({ day: input.day, rounds: input.rounds, timeMs, untimed });
  return {
    day: input.day,
    label: input.label,
    dateLabel: input.dateLabel,
    total: input.rounds.reduce((s, r) => s + r.points, 0),
    rounds: input.rounds,
    correct: correctCount(input.rounds),
    timeMs,
    untimed,
    context: input.context ?? null,
    headline: copy.headline,
    closer: copy.closer,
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
 * challenge-link format (`day`, `vs`, `time`, `v=2`, `r`) plus `g`, the spoiler-free round grades.
 * Untimed practice shares the puzzle without a score to beat.
 */
export function shareLink(origin: string, m: ShareModel): string {
  const scores = m.rounds.map((r) => r.points);
  const url = new URL(m.untimed ? challengeUrl(origin, m.day) : challengeUrl(origin, m.day, m.total, m.timeMs, scores));
  url.pathname = '/c';
  if (m.untimed) return url.toString();
  const grades = encodeGrades(m.rounds);
  if (grades && url.searchParams.has('r')) url.searchParams.set('g', grades);
  return url.toString();
}

/** One mark per round for text shares. Shape carries the story; nothing about the answer. */
export function roundEmoji(r: ShareRound): string {
  if (r.kind === 'hit') return r.points > 0 ? '🟦' : '⬜'; // taste-skill-ignore
  if (r.kind === 'near') return '🟧'; // taste-skill-ignore
  if (r.kind === 'unknown') return r.points > 0 ? '🟦' : '⬛'; // taste-skill-ignore
  return '⬛'; // taste-skill-ignore
}

/**
 * Compact text for chats, X and anywhere an image can't go:
 *   Stat Window No. 18 · 327/500
 *   🟦🟦⬜🟦🟧
 *   4/5 correct · 0:58
 *   I know a little ball. Beat my score.
 *   https://www.statwindow.app/c?…
 */
export function shareTextOf(m: ShareModel, url: string, extra: string | null = null): string {
  const stats = statLine(m);
  return [
    `Stat Window ${m.label} · ${m.total}/${MAX_TOTAL}`,
    m.rounds.map(roundEmoji).join(''),
    ...(stats ? [stats] : []),
    ...(extra ? [extra] : []),
    `${m.headline} ${m.closer}`,
    url,
  ].join('\n');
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
