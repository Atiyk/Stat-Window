/**
 * Social Content Studio spoiler gate (`npm run -s social -- check "<subject or text>"`).
 *
 * A post, caption or reel about a subject can give away an upcoming official answer: a "Kobe 81"
 * reel sits on top of several later dailies built on, or compared with, that game. This module
 * matches the subject or text against the subjects, prompts and context lines of the official
 * days from today (Eastern) on and returns only a count, the last affected day and a fixed rule.
 * It never returns a prompt, context, id or answer, so its output is safe to show a content agent.
 * It also suggests up to three live question links on the same subject or topic.
 */
import { promoHeld, type PromoQuestion } from '../../src/content/promo.ts';
import { CANONICAL_ORIGIN } from '../../src/lib/site.ts';

export type CheckDay = {
  readonly date: string;
  readonly questions: readonly { readonly prompt: string; readonly context?: string; readonly meta?: { readonly subjects?: readonly string[]; readonly supports?: readonly string[] } }[];
};

export const SPOILER_RULE = "Don't state other figures from this game or player until <date>.";

export type CheckResult = {
  /** True when no upcoming official day matches. */
  clear: boolean;
  /** Upcoming official days with at least one matching question. */
  upcoming: number;
  /** The last of those days (YYYY-MM-DD), or null. */
  lastAffected: string | null;
  /** The first day the rule no longer applies: the day after lastAffected. */
  until: string | null;
  rule: string | null;
  /** Up to three live question links on the same subject or topic (never held ones). */
  related: { slug: string; url: string; hook: string | null }[];
};

/** Words too generic to identify a game or player. Months are here too: prompts carry dates. */
const STOP = new Set(`
  about after against also average averaged before best between board boards career could did does during each ever every
  final finals first from game games half halftime have into last made make many more most much night only over percent
  player players playoff playoffs point points quarter quarters rebound rebounds record records score scored scoring season
  seasons second shot shots some than that their them then there they third this three threes total team teams what when
  where which while with would year years assist assists steal steals block blocks win wins won lost loss losses
  january february march april june july august september october november december nba basketball
`.split(/\s+/).filter(Boolean));

export const normalize = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/['’]s\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const words = (s: string): string[] => normalize(s).split(' ').filter(Boolean);

/** The identifying tokens of the input: numbers of two or more digits, and non-generic words of four or more letters. */
export function keyTokens(text: string): string[] {
  return [...new Set(words(text).filter((w) => (/^\d+$/.test(w) ? w.length >= 2 : w.length >= 4 && !STOP.has(w))))];
}

export function dayAfter(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export type CheckOptions = { days: readonly CheckDay[]; today: string; promos: readonly PromoQuestion[] };

export function checkSubject(text: string, { days, today, promos }: CheckOptions): CheckResult {
  const tokens = keyTokens(text);
  const hit = (haystack: string) => {
    const set = new Set(words(haystack));
    return tokens.some((t) => set.has(t));
  };
  const affected = tokens.length === 0 ? [] : days
    .filter((d) => d.date >= today)
    .filter((d) => d.questions.some((q) => hit([q.prompt, q.context ?? '', ...(q.meta?.subjects ?? []), ...(q.meta?.supports ?? [])].join(' '))))
    .map((d) => d.date)
    .sort();
  const lastAffected = affected.at(-1) ?? null;
  const until = lastAffected ? dayAfter(lastAffected) : null;
  return {
    clear: affected.length === 0,
    upcoming: new Set(affected).size,
    lastAffected,
    until,
    rule: until ? SPOILER_RULE.replace('<date>', until) : null,
    related: relatedPromos(text, promos, today),
  };
}

/** Live (not held) promos ranked by subject overlap (3 per player, team or subject) and topic overlap (1 each). */
export function relatedPromos(text: string, promos: readonly PromoQuestion[], today: string, max = 3): CheckResult['related'] {
  const tokens = keyTokens(text);
  const all = new Set(words(text));
  const scored = promos
    .filter((p) => !promoHeld(p.slug, today))
    .map((p, i) => {
      const entities = [...new Set([...(p.players ?? []), ...(p.teams ?? []), ...(p.example.question.meta?.subjects ?? [])])];
      const subject = entities.filter((e) => words(e).some((w) => tokens.includes(w))).length;
      const topic = (p.topics ?? []).filter((t) => all.has(t) || all.has(t.replace(/s$/, ''))).length;
      return { p, i, score: subject * 3 + topic };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i);
  return scored.slice(0, max).map(({ p }) => ({ slug: p.slug, url: `${CANONICAL_ORIGIN}/q/${p.slug}`, hook: p.hook ?? null }));
}
