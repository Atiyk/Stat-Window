/**
 * Question challenges (docs/V7-SPRINT.md 4.2): `/q/<slug>?s=<0-100>&m=<copy|share|x|link>`.
 *
 * A player who finished a standalone question can send its link with their score. The score is a
 * claim the link carries, never verified: it is shown to the recipient for comparison only and
 * never stored as anyone's own result, so it cannot touch a daily record, a streak, a percentile
 * or a leaderboard. The parser is shared by the app and the share function (server/share.ts), so
 * both accept exactly the same links.
 */
import { SHARE_LINK_METHODS, SHARE_METHOD_PARAM, type ShareLinkMethod } from './challenge';

/** The claimed-score parameter of a question challenge link. */
export const CLAIM_PARAM = 's';

export type QuestionClaim = { readonly score: number; readonly method: ShareLinkMethod | null };

/** A whole number 0-100, written without leading zeros or signs. */
const SCORE = /^(?:0|[1-9]\d?|100)$/;

/**
 * The claimed score on a question link, or null when there is none or it is malformed (empty,
 * out of range, a leading zero, a decimal, a repeated `s`). A bad method is dropped, not fatal.
 */
export function parseQuestionClaim(search: string): QuestionClaim | null {
  if (search.length > 300) return null;
  let params: URLSearchParams;
  try { params = new URLSearchParams(search); } catch { return null; }
  const scores = params.getAll(CLAIM_PARAM);
  if (scores.length !== 1 || !SCORE.test(scores[0]!)) return null;
  const methods = params.getAll(SHARE_METHOD_PARAM);
  const method = methods.length === 1 && (SHARE_LINK_METHODS as readonly string[]).includes(methods[0]!) ? methods[0] as ShareLinkMethod : null;
  return { score: Number(scores[0]), method };
}

export const isClaimScore = (n: number): boolean => Number.isInteger(n) && n >= 0 && n <= 100;

/** The challenge link for one question and score, tagged with how it was shared. */
export function questionChallengeUrl(origin: string, slug: string, score: number, method: ShareLinkMethod): string {
  if (!isClaimScore(score)) throw new Error(`Not a question score: ${score}`);
  return `${origin}/q/${slug}?${CLAIM_PARAM}=${score}&${SHARE_METHOD_PARAM}=${method}`;
}

export type ClaimComparison = { readonly result: 'won' | 'lost' | 'tie'; readonly by: number };

/** The recipient's real score against the claim: who is ahead, and by how many points. */
export function claimComparison(mine: number, theirs: number): ClaimComparison {
  if (mine === theirs) return { result: 'tie', by: 0 };
  return mine > theirs ? { result: 'won', by: mine - theirs } : { result: 'lost', by: theirs - mine };
}
