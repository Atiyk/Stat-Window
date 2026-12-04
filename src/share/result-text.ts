/**
 * The copied result (format E, "competitive minimalist"; docs/RESULTS-V2.md):
 *
 *   Stat Window #5 🏀
 *
 *   312 PTS · Top 18%
 *   🎯🏀🔥🧱🎯
 *
 *   Beat my score:
 *   https://www.statwindow.app/c?day=2026-12-02&vs=312&…&m=copy
 *
 * Pure and deterministic: every daily-result surface (Copy result, the native Share sheet
 * and its clipboard fallback) calls this one function. Above the link the text carries only
 * the game number, the total, a published percentile and one tier mark per question. Never a
 * question, answer, window, player name or the archetype. The last line is the personalized
 * challenge link (model.ts shareLink), so a paste opens this game's day with this score to beat.
 */
import { signature } from './performance';
import type { ShareRound } from './outcome';

/**
 * Bumped when the copied layout changes, so analytics and tests can tell formats apart.
 * e1 ended on the bare host `statwindow.app`; e2 ends on the personalized `/c` link.
 */
export const RESULT_FORMAT_VERSION = 'e2';

export type ResultTextInput = {
  /** The official public number, e.g. 5, from season.ts publicNumber. */
  readonly number: number;
  /** True for a beta-season game shown after the formal launch ("Beta #12"), as season.ts labels it. */
  readonly beta?: boolean;
  readonly total: number;
  /** Whole-number "Top X%" (performance.ts topPercent), or null when no percentile is published. */
  readonly top: number | null;
  readonly rounds: readonly ShareRound[];
  /**
   * Practice replays are not the official daily: the score line says so ("312 PTS · Practice")
   * where a percentile would otherwise sit (practice never has one), so a friend never
   * mistakes a replay for a ranked score. Null or absent for the daily.
   */
  readonly note?: PracticeNote | null;
  /** The personalized challenge link (model.ts shareLink), always on the canonical origin. */
  readonly url: string;
};

export type PracticeNote = 'Practice' | 'Untimed practice';

export function resultText(input: ResultTextInput): string {
  const title = `Stat Window ${input.beta ? 'Beta ' : ''}#${input.number} 🏀`;
  const tag = input.note ? input.note : input.top !== null ? `Top ${input.top}%` : null;
  const score = tag ? `${input.total} PTS · ${tag}` : `${input.total} PTS`;
  // Untimed practice links carry no score, so there is nothing to beat: the same five, your turn.
  const ask = input.note === 'Untimed practice' ? 'Your turn:' : 'Beat my score:';
  return [title, '', score, signature(input.rounds), '', ask, input.url].join('\n');
}

/** Reads the number back out of the existing public label ("No. 5", "Beta No. 12"). */
export function parsePublicLabel(label: string): { number: number; beta: boolean } | null {
  const m = /^(Beta )?No\. (\d+)$/.exec(label.trim());
  if (!m) return null;
  return { number: Number(m[2]), beta: !!m[1] };
}
