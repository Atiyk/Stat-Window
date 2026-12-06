import * as z from 'zod/mini';
import { addDays } from '../engine/daily.ts';
import { stepDecimals } from '../engine/scoring.ts';
import { QuestionChartSchema, QuestionMetaSchema, slateFormatIssues, VARIETY_FROM } from './formats.ts';

const isoDay = z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD'));

const NUMBER_WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen',
  'nineteen', 'twenty',
];

/** Every way a source might print the answer: 2632, 2,632, 8.90, "seven". */
export function answerSpellings(answer: number, step: number): string[] {
  const fixed = answer.toFixed(stepDecimals(step));
  const grouped = Number(answer).toLocaleString('en-US', {
    minimumFractionDigits: stepDecimals(step),
    maximumFractionDigits: stepDecimals(step),
  });
  const words = Number.isInteger(answer) && answer <= 20 ? [NUMBER_WORDS[answer] ?? ''] : [];
  return [...new Set([fixed, grouped, ...words].filter(Boolean))];
}

const text = (min: number, max = 2000) => z.string().check(z.minLength(min), z.maxLength(max));

/** Optional until the full source-checked editorial backlog is complete. */
export const FunFactSchema = z.object({
  text: text(20, 220),
  source: z.object({
    name: text(2, 100),
    url: z.url({ protocol: /^https$/ }),
    /** Source evidence checked during editing; not reproduced verbatim in-game. */
    quote: text(10, 160),
  }),
});

/**
 * V7 (docs/V7-SPRINT.md 4.4): one memorable, sourced line shown after the answer, chosen from a
 * small set of reveal patterns. `compare` draws honest zero-based bars in the answer's own unit;
 * exactly one bar is the answer itself. Optional: questions without it keep note + fun fact.
 */
export const STORY_KINDS = ['significance', 'comparison', 'record', 'context', 'relationship'] as const;
export const StorySchema = z.object({
  kind: z.enum(STORY_KINDS),
  text: text(20, 180),
  compare: z.optional(
    z.array(z.object({ label: text(2, 40), value: z.number().check(z.gte(0)), answer: z.optional(z.literal(true)) }))
      .check(z.minLength(2), z.maxLength(3)),
  ),
  source: z.object({
    name: text(2, 100),
    url: z.url({ protocol: /^https$/ }),
    quote: text(10, 160),
  }),
});
export type Story = z.infer<typeof StorySchema>;

export const QuestionSchema = z
  .object({
    id: z.string().check(z.regex(/^[a-z0-9-]+$/, 'Lowercase id with dashes')),
    sport: text(2),
    prompt: text(10, 140),
    context: text(3, 80),
    answer: z.number(),
    unit: z.object({ singular: text(1), plural: text(1) }),
    min: z.number(),
    max: z.number(),
    step: z.number().check(z.positive()),
    note: text(3, 140),
    /** Three evidence-backed post-reveal variants; only one shown per browser. */
    funFacts: z.optional(z.array(FunFactSchema).check(z.length(3))),
    source: z.object({
      name: text(2),
      url: z.url({ protocol: /^https$/ }),
      quote: text(3, 160),
      /** When the page states the figure another way (11 h 5 min), show the arithmetic. */
      derivation: z.optional(z.string()),
    }),
    verified: z.object({ on: isoDay, by: text(2) }),
    /** NBA days climb easy → medium → hard → hard → expert. Older days have no label. */
    difficulty: z.optional(z.enum(['easy', 'medium', 'hard', 'expert'])),
    /** V5: verified observations shown before the lock; the one null value is this answer. */
    chart: z.optional(QuestionChartSchema),
    /** V5: format and classification. Absent on earlier days, which are plain recall. */
    meta: z.optional(QuestionMetaSchema),
    /** V7: the reveal's one storytelling line (docs/V7-SPRINT.md 4.4). */
    story: z.optional(StorySchema),
  })
  .check(
    z.superRefine((q, ctx) => {
      if (q.funFacts && new Set(q.funFacts.map((f) => f.text.trim().toLowerCase())).size !== 3) {
        ctx.issues.push({ code: 'custom', input: q, message: `${q.id}: fun facts must be distinct` });
      }
      if (!(q.min < q.answer && q.answer < q.max)) {
        ctx.issues.push({ code: 'custom', input: q, message: `${q.id}: answer must sit strictly inside min and max` });
      }
      const steps = (q.max - q.min) / q.step;
      if (Math.abs(steps - Math.round(steps)) > 1e-9 || Math.round(steps) < 5) {
        ctx.issues.push({ code: 'custom', input: q, message: `${q.id}: range must be a whole number of steps (at least 5)` });
      }
      if (Math.round(steps) > 400) {
        ctx.issues.push({ code: 'custom', input: q, message: `${q.id}: more than 400 steps is too fine to drag; raise the step` });
      }
      const hasFigure = answerSpellings(q.answer, q.step).some((s) =>
        q.source.quote.toLowerCase().includes(s.toLowerCase()),
      );
      if (q.chart) {
        const hidden = q.chart.points.filter((p) => p.value === null).length;
        if (hidden !== 1) ctx.issues.push({ code: 'custom', input: q, message: `${q.id}: a chart hides exactly one observation (found ${hidden})` });
        if (q.meta?.format !== 'missing-point') ctx.issues.push({ code: 'custom', input: q, message: `${q.id}: only missing-point questions carry a chart` });
      } else if (q.meta?.format === 'missing-point') {
        ctx.issues.push({ code: 'custom', input: q, message: `${q.id}: a missing-point question needs its chart` });
      }
      if (q.story?.compare) {
        const answers = q.story.compare.filter((c) => c.answer === true);
        if (answers.length !== 1 || answers[0]!.value !== q.answer) {
          ctx.issues.push({ code: 'custom', input: q, message: `${q.id}: a story comparison marks exactly one bar as the answer, with the answer's value` });
        }
      }
      if (!hasFigure && !q.source.derivation) {
        ctx.issues.push({ code: 'custom', input: q, message: `${q.id}: source quote must contain the answer, or give a derivation` });
      }
    }),
  );

export const ThemeSchema = z.object({
  title: text(2, 40),
  subtitle: text(2, 60),
  recap: text(10, 220),
});

export const SlateSchema = z.object({
  date: isoDay,
  /** Themed days (from the NBA cutover on) carry a title, a subtitle and a post-game recap. */
  theme: z.optional(ThemeSchema),
  questions: z.array(QuestionSchema).check(z.length(5)),
});

export type Question = z.infer<typeof QuestionSchema>;
export type Slate = z.infer<typeof SlateSchema>;
export type Theme = z.infer<typeof ThemeSchema>;
export type Difficulty = NonNullable<Question['difficulty']>;

export function parseSlate(input: unknown): Slate {
  return SlateSchema.parse(input);
}

export type InventoryReport = {
  readonly errors: string[];
  readonly warnings: string[];
  readonly firstDay: string | undefined;
  readonly lastDay: string | undefined;
};

export const RUNWAY_DAYS = 7;

/** Cross-slate checks: unique ids, consecutive days, enough runway ahead of `today`. */
export function checkInventory(slates: readonly Slate[], today: string): InventoryReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const sorted = [...slates].sort((a, b) => a.date.localeCompare(b.date));
  const seen = new Map<string, string>();
  sorted.forEach((s, i) => {
    for (const q of s.questions) {
      const prev = seen.get(q.id);
      if (prev) errors.push(`Duplicate question id ${q.id} on ${prev} and ${s.date}`);
      seen.set(q.id, s.date);
    }
    // V5.1 daily variety: from VARIETY_FROM every slate proves its format mix with metadata.
    if (s.date >= VARIETY_FROM)
      for (const issue of slateFormatIssues(s.questions.map((q) => q.meta?.format))) errors.push(`${s.date}: ${issue}`);
    const next = sorted[i + 1];
    if (next && addDays(s.date, 1) !== next.date) errors.push(`Gap between ${s.date} and ${next.date}`);
    if (next && next.date === s.date) errors.push(`Two slates for ${s.date}`);
  });
  const ahead = sorted.filter((s) => s.date >= today).length;
  if (ahead < RUNWAY_DAYS) {
    warnings.push(`Only ${ahead} day${ahead === 1 ? '' : 's'} of puzzles left from ${today}; publish more`);
  }
  const upcoming = sorted.filter((s) => s.date > today).flatMap((s) => s.questions);
  if (upcoming.length >= 10) {
    const pos = upcoming.map((q) => (q.answer - q.min) / (q.max - q.min));
    const mean = pos.reduce((x, y) => x + y, 0) / pos.length;
    const banded = pos.filter((p) => Math.abs(p - mean) <= 0.15).length / pos.length;
    if (mean < 0.35 || mean > 0.65 || banded > 0.8) {
      warnings.push(
        `Upcoming answers cluster on the ruler (average ${Math.round(mean * 100)}% along, ${Math.round(banded * 100)}% within 15 points of it); vary min/max so placement gives nothing away`,
      );
    }
  }
  return { errors, warnings, firstDay: sorted[0]?.date, lastDay: sorted.at(-1)?.date };
}

/**
 * Published-content lock. Saved scores and share links depend on each question's
 * id, answer, scale and order, so once a day has been published these must never
 * change. content/published.lock.json records them; text (prompt, note, source)
 * may still be corrected without touching the lock.
 */
export type ContentLock = Record<string, string[]>;

export function scoringFingerprint(slate: Slate): string[] {
  return slate.questions.map((q) => `${q.id}|${q.answer}|${q.min}|${q.max}|${q.step}`);
}

/** Errors when a day on or before `today` differs from the lock (or is missing from it); warns for later days. */
export function checkLock(slates: readonly Slate[], lock: ContentLock, today: string): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const present = new Set(slates.map((s) => s.date));
  for (const day of Object.keys(lock)) {
    if (day <= today && !present.has(day)) errors.push(`${day} is published but its file is missing; restore content/days/${day}.json`);
  }
  for (const s of slates) {
    const want = lock[s.date];
    const have = scoringFingerprint(s);
    const same = want !== undefined && want.length === have.length && want.every((v, i) => v === have[i]);
    if (same) continue;
    if (s.date <= today) {
      errors.push(
        want === undefined
          ? `${s.date} is published but not in content/published.lock.json; run npm run content:lock`
          : `${s.date} is published: question ids, answers, scales and order are locked (${have.find((v, i) => v !== want[i]) ?? 'length'} differs)`,
      );
    } else {
      warnings.push(`${s.date} changed since it was locked; run npm run content:lock after checking it`);
    }
  }
  return { errors, warnings };
}

/**
 * The lock as it should be after publishing `slates`: every day's fingerprint,
 * except that a day on or before `today` keeps its old fingerprint and is listed
 * in `refused` when the file no longer matches it. Days deleted from content/days
 * stay in the lock, so checkLock can report a published day whose file is gone.
 */
export function nextLock(slates: readonly Slate[], lock: ContentLock, today: string): { lock: ContentLock; refused: string[] } {
  const next: ContentLock = {};
  const refused: string[] = [];
  for (const [day, fp] of Object.entries(lock)) if (day <= today) next[day] = fp;
  for (const s of [...slates].sort((a, b) => a.date.localeCompare(b.date))) {
    const fp = scoringFingerprint(s);
    const old = lock[s.date];
    if (old && s.date <= today && JSON.stringify(old) !== JSON.stringify(fp)) refused.push(s.date);
    else next[s.date] = fp;
  }
  const sorted = Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)));
  return { lock: sorted, refused };
}

export function runwayDays(slates: readonly Slate[], today: string): number {
  return slates.filter((s) => s.date >= today).length;
}
