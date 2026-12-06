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

export type MatchKind = 'full-name' | 'surname' | 'name' | 'word' | 'first-name' | 'number';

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
  /**
   * Which of the operator's own tokens matched, how strongly and on how many of the flagged days,
   * so the operator can judge noise. Tokens are the input's, never a prompt's or an answer.
   */
  matched: { token: string; kind: MatchKind; days: number }[];
  /** Upcoming days touched only weakly (a common first name or a number alone): listed, not gated. */
  weak: number;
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

/**
 * First names shared by many players (V6 F-03: "Larry" matched every Larry Bird question). Alone they
 * are a weak match; with a surname, a number or another word on the same question they count. A
 * distinctive first name (Kobe, LeBron, Giannis) identifies its player and counts on its own.
 */
const COMMON_FIRST = new Set(`
  aaron al alex allen andre andrew anthony bill billy bob bobby brandon brian charles chris dan danny darius david
  dennis derrick eric frank gary george greg jack jalen james jason jeff jerry jim jimmy joe john jordan josh kevin
  karl kenny kyle larry marcus mark michael mike nick paul pat ray richard robert ron sam scott steve steven terry
  tim tom tony walt walter willie
`.split(/\s+/).filter(Boolean));

export const normalize = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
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

const WEIGHT: Record<MatchKind, number> = { 'full-name': 3, surname: 2, name: 2, word: 2, 'first-name': 1, number: 1 };
const RANK: readonly MatchKind[] = ['full-name', 'surname', 'name', 'word', 'first-name', 'number'];
/** A question matches when its tokens weigh at least this much: one name or word, or two weak tokens. */
const THRESHOLD = 2;

type Hit = { token: string; kind: MatchKind };

/** How the input's tokens match one question (its subjects, supports, prompt and context). */
function matchQuestion(text: string, tokens: readonly string[], q: CheckDay['questions'][number]): Hit[] {
  const input = new Set(words(text));
  const entities = [...(q.meta?.subjects ?? []), ...(q.meta?.supports ?? [])].map(words).filter((e) => e.length > 0);
  const hay = new Set(words([q.prompt, q.context ?? '', ...entities.map((e) => e.join(' '))].join(' ')));
  const hits: Hit[] = [];
  const absorbed = new Set<string>();
  // A full name (every word of a multi-word subject) is the strongest signal; its words are not counted again.
  for (const e of entities) {
    if (e.length > 1 && e.every((w) => input.has(w))) {
      hits.push({ token: e.join(' '), kind: 'full-name' });
      e.forEach((w) => absorbed.add(w));
    }
  }
  for (const t of tokens) {
    if (absorbed.has(t) || !hay.has(t)) continue;
    let kind: MatchKind | null = null;
    if (/^\d+$/.test(t)) kind = 'number';
    else {
      for (const e of entities) {
        const i = e.indexOf(t);
        if (i < 0) continue;
        const k: MatchKind = e.length > 1 && i === e.length - 1 ? 'surname' : e.length > 1 && i === 0 && COMMON_FIRST.has(t) ? 'first-name' : 'name';
        if (kind === null || WEIGHT[k] > WEIGHT[kind]) kind = k;
      }
      kind ??= COMMON_FIRST.has(t) ? 'first-name' : 'word';
    }
    hits.push({ token: t, kind });
  }
  return hits;
}

export function checkSubject(text: string, { days, today, promos }: CheckOptions): CheckResult {
  const tokens = keyTokens(text);
  const strong = new Map<string, Hit[]>();
  const weakDays = new Set<string>();
  if (tokens.length > 0) {
    for (const d of days) {
      if (d.date < today) continue;
      let dayHits: Hit[] | null = null;
      let touched = false;
      for (const q of d.questions) {
        const hits = matchQuestion(text, tokens, q);
        if (hits.length === 0) continue;
        touched = true;
        if (hits.reduce((n, h) => n + WEIGHT[h.kind], 0) >= THRESHOLD) dayHits = [...(dayHits ?? []), ...hits];
      }
      if (dayHits) strong.set(d.date, dayHits);
      else if (touched) weakDays.add(d.date);
    }
  }
  const affected = [...strong.keys()].sort();
  const matched = new Map<string, { kind: MatchKind; days: Set<string> }>();
  for (const [date, hits] of strong) {
    for (const h of hits) {
      const m = matched.get(h.token) ?? { kind: h.kind, days: new Set<string>() };
      if (RANK.indexOf(h.kind) < RANK.indexOf(m.kind)) m.kind = h.kind;
      m.days.add(date);
      matched.set(h.token, m);
    }
  }
  const lastAffected = affected.at(-1) ?? null;
  const until = lastAffected ? dayAfter(lastAffected) : null;
  return {
    clear: affected.length === 0,
    upcoming: affected.length,
    lastAffected,
    until,
    rule: until ? SPOILER_RULE.replace('<date>', until) : null,
    matched: [...matched].map(([token, m]) => ({ token, kind: m.kind, days: m.days.size }))
      .sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind) || b.days - a.days || a.token.localeCompare(b.token)),
    weak: weakDays.size,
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
