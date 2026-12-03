/**
 * The copied result (format E, "competitive minimalist"; docs/RESULTS-V2.md):
 *
 *   Stat Window #5 🏀
 *
 *   312 PTS · Top 18%
 *   🎯🏀🔥🧱🎯
 *
 *   Beat my score:
 *   statwindow.app
 *
 * Pure and deterministic: every daily-result surface (Copy result, the native Share sheet
 * and its clipboard fallback) calls this one function. The text carries only the game
 * number, the total, a published percentile and one tier mark per question. Never a
 * question, answer, window, player name, per-question score or the archetype.
 */
import { signature } from './performance';
import type { ShareRound } from './outcome';

/** The official production address, as people type it (never a preview or development host). */
export const RESULT_HOST = 'statwindow.app';
/** Bumped when the copied layout changes, so analytics and tests can tell formats apart. */
export const RESULT_FORMAT_VERSION = 'e1';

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
};

export type PracticeNote = 'Practice' | 'Untimed practice';

export function resultText(input: ResultTextInput): string {
  const title = `Stat Window ${input.beta ? 'Beta ' : ''}#${input.number} 🏀`;
  const tag = input.note ? input.note : input.top !== null ? `Top ${input.top}%` : null;
  const score = tag ? `${input.total} PTS · ${tag}` : `${input.total} PTS`;
  return [title, '', score, signature(input.rounds), '', 'Beat my score:', RESULT_HOST].join('\n');
}

/** Reads the number back out of the existing public label ("No. 5", "Beta No. 12"). */
export function parsePublicLabel(label: string): { number: number; beta: boolean } | null {
  const m = /^(Beta )?No\. (\d+)$/.exec(label.trim());
  if (!m) return null;
  return { number: Number(m[2]), beta: !!m[1] };
}
