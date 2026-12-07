/** First official Monday with logarithmic rewards, at Eastern midnight. */
export const LOGARITHMIC_SCORING_DAY: string | null = '2026-12-14';

/** A changed cutover must be prospective, immutable once started, and start a full weekly contest. */
export function scoringScheduleIssue(base: string | null, head: string | null, today: string): string | null {
  if (base === head) return null;
  if (base !== null && base <= today) return `Scoring started on ${base} Eastern. Keep that cutover when rolling back other changes.`;
  if (head === null) return null;
  const date = new Date(`${head}T00:00:00Z`);
  if (date.getUTCDay() !== 1 || date.toISOString().slice(0, 10) !== head) return 'The scoring cutover must be a real Monday.';
  if (head <= today) return `Scoring cannot start on ${head}: it must be after ${today} Eastern.`;
  return null;
}

/** Vercel can deploy before CI completes. A started cutover must already be live in production. */
export function scoringDeploymentIssue(head: string | null, deployed: string | null | undefined, today: string): string | null {
  if (deployed === undefined && head !== null && head <= today) {
    return `Cannot confirm the scoring cutover on ${head} in production's /launch.json.`;
  }
  return scoringScheduleIssue(deployed ?? null, head, today);
}
