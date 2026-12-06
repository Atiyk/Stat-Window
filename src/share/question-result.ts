/**
 * The words of a standalone question challenge (`/q/<slug>?s=…`, docs/V7-SPRINT.md 4.2): the text a
 * player shares after a question's reveal, the X composer, and what the recipient reads before and
 * after their own try. Pure and deterministic, shared by the app, the share function's preview
 * metadata (server/share.ts) and the question card (question-card.ts).
 *
 * Spoiler-safe: the text carries the question as asked (the same prompt the link opens on), the
 * score out of 100 and its tier. Never the answer, the window, its bounds or the miss direction.
 */
import type { Question } from '../content/schema';
import { catchTier, tierById, type Tier } from './performance';
import { claimComparison } from '../engine/question-challenge';

export type QuestionOutcome = { readonly hit: boolean; readonly points: number };

/** The tier for one question's own result: a miss is a Brick, a catch is graded by its points. */
export function questionResultTier(r: QuestionOutcome): Tier {
  return r.hit ? catchTier(r.points) ?? tierById('bucket') : tierById('brick');
}

/**
 * The tier a claimed score can honestly carry. Above 0 only a catch can score, so the tier follows.
 * A 0 is either a Brick or a catch too wide to score, so it gets none rather than a guess.
 */
export function claimTier(score: number): Tier | null {
  return score > 0 ? catchTier(score) : null;
}

/** "86/100 · 🎯 Sniper". */
export const scoreLine = (r: QuestionOutcome): string => {
  const t = questionResultTier(r);
  return `${r.points}/100 · ${t.emoji} ${t.name}`;
};

/** The competitive close, from the result itself. */
export function questionHook(r: QuestionOutcome): string {
  if (!r.hit) return 'Can you catch it?';
  if (r.points === 0) return 'Think you can get tighter?';
  if (r.points === 100) return 'Can you match it?';
  return 'Think you can get closer?';
}

/**
 *   Stat Window 🏀
 *   How many games did the 2015–16 Warriors win?
 *   86/100 · 🎯 Sniper
 *   Think you can get closer?
 *   https://www.statwindow.app/q/warriors-2016-wins?s=86&m=copy
 */
export function questionResultText(input: QuestionOutcome & { prompt: string; url: string; vs?: number | null }): string {
  return ['Stat Window 🏀', input.prompt, scoreLine(input), closer(input), input.url].join('\n');
}

/**
 * A recipient who played a friend's claim sends the result back, in the voice of a `/c` reply
 * (rivalry.ts replyLine): "I beat your 47 by 15." Their link still carries only their own score.
 */
export function questionReplyLine(mine: number, theirs: number): string {
  const c = claimComparison(mine, theirs);
  if (c.result === 'tie') return `Tied at ${theirs}.`;
  return c.result === 'won' ? `I beat your ${theirs} by ${c.by}.` : `Your ${theirs} beat my ${mine}.`;
}

const closer = (input: QuestionOutcome & { vs?: number | null }): string =>
  input.vs == null ? questionHook(input) : questionReplyLine(input.points, input.vs);

/** X counts a link as 23 characters; this keeps the post well inside 280 with the question in it. */
const X_TEXT_MAX = 240;

/** The X composer: question (when it fits), score, tier and hook; X adds the link from `url`. */
export function xQuestionIntent(input: QuestionOutcome & { prompt: string; url: string; vs?: number | null }): string {
  const line = `${scoreLine(input)} on Stat Window. ${closer(input)}`;
  const withPrompt = `${input.prompt}\n${line}`;
  const u = new URL('https://x.com/intent/tweet');
  u.searchParams.set('text', withPrompt.length <= X_TEXT_MAX ? withPrompt : line);
  u.searchParams.set('url', input.url);
  return u.toString();
}

/** What the recipient reads on arrival, and the preview title the link unfurls with. */
export function claimInvite(score: number): string {
  if (score === 0) return 'They scored 0/100. Can you do better?';
  if (score === 100) return 'Can you match 100/100?';
  return `Can you beat ${score}/100?`;
}

/** The recipient's real difference, once their own answer has landed. */
export function comparisonLine(mine: number, theirs: number): string {
  const c = claimComparison(mine, theirs);
  if (c.result === 'tie') return `Tied at ${theirs}.`;
  return c.result === 'won' ? `You beat their ${theirs} by ${c.by}.` : `They win by ${c.by}: ${theirs} to your ${mine}.`;
}

/** Claims come from the link: say so wherever one is shown. */
export const CLAIM_NOTE = 'Their score came with the link. Stat Window doesn’t check it.';

/**
 * A missing-point prompt opens by describing its chart ("Each bar is…"). The card draws no chart,
 * so a leading sentence about bars or the chart is left out; the question itself stays verbatim.
 */
export function questionPrompt(q: Pick<Question, 'prompt' | 'chart'>): string {
  if (!q.chart) return q.prompt;
  const sentences = q.prompt.match(/[^.?!]+[.?!]+(?:\s+|$)/g);
  if (!sentences || sentences.length < 2) return q.prompt;
  let i = 0;
  while (i < sentences.length - 1 && /\b(bars?|chart)\b/i.test(sentences[i]!)) i++;
  return sentences.slice(i).join('').trim();
}
