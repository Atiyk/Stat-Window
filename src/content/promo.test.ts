import { describe, expect, it } from 'vitest';
import { HOME_WARMUP, PROMO_HELD, PROMO_PLAYED_BY, PROMO_QUESTIONS, PROMO_SLUG, PROMO_TOPICS, promoBySlug, promoHeld } from './promo';
import { QuestionSchema } from './schema';
import { TEACHING_PLAYED_BY } from './teaching';

/** The first seven links were published before the metadata existed: their slugs and order stay. */
const FIRST_SEVEN = [
  'warriors-2016-wins',
  'kobe-record-threes',
  'biggest-blowout',
  'lebron-kyrie-game-5',
  'magic-rookie-finals',
  'dirk-perfect-free-throws',
  'celtics-2024-wins',
];

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

/** Does the text print this number on its own (not inside 2016, 16.7 or 1,077-style figures)? */
function prints(text: string, n: number): boolean {
  const plain = text.replace(/(\d),(\d{3})/g, '$1$2');
  const forms = [String(n), n.toFixed(1)];
  for (const f of forms) {
    const at = new RegExp(`(?<![\\d.])${f.replace('.', '\\.')}(?![\\d]|\\.\\d)`);
    if (at.test(plain)) return true;
  }
  const word = Number.isInteger(n) ? WORDS[n] : undefined;
  return word !== undefined && new RegExp(`\\b${word}\\b`, 'i').test(text);
}

/** V7: a promo's reveal story and its comparison bars are printed text too. */
const storyText = (q: { story?: { text: string; compare?: { label: string; value: number }[] | undefined; source: { quote: string } } | undefined }): string[] =>
  q.story ? [q.story.text, q.story.source.quote, ...(q.story.compare ?? []).map((c) => `${c.label} ${c.value}`)] : [];

describe('standalone question links', () => {
  it('resolves published slugs case-insensitively and rejects anything else', () => {
    expect(promoBySlug('warriors-2016-wins')?.example).toBe(HOME_WARMUP);
    expect(promoBySlug(' Biggest-Blowout ')?.slug).toBe('biggest-blowout');
    for (const bad of [null, undefined, '', 'nope', '../etc', 'a--b', '-x', 'x'.repeat(61), 'kobe record threes']) expect(promoBySlug(bad)).toBeNull();
  });
  it('every question is schema-valid and its id is a teaching id, not a published one', () => {
    for (const p of PROMO_QUESTIONS) {
      expect(() => QuestionSchema.parse(p.example.question), p.slug).not.toThrow();
      expect(p.example.id.startsWith('teach-')).toBe(true);
    }
  });
  it('every question resolves by its own slug and every example id is unique', () => {
    for (const p of PROMO_QUESTIONS) expect(promoBySlug(p.slug), p.slug).toBe(p);
    const ids = PROMO_QUESTIONS.map((p) => p.example.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('promo inventory', () => {
  it('keeps the first seven published slugs first, in order (the first is the home warm-up)', () => {
    expect(PROMO_QUESTIONS.slice(0, FIRST_SEVEN.length).map((p) => p.slug)).toEqual(FIRST_SEVEN);
    expect(PROMO_QUESTIONS[0]!.example).toBe(HOME_WARMUP);
  });

  it('holds between 25 and 40 questions with unique, well-formed, answer-free slugs', () => {
    expect(PROMO_QUESTIONS.length).toBeGreaterThanOrEqual(25);
    expect(PROMO_QUESTIONS.length).toBeLessThanOrEqual(40);
    const slugs = PROMO_QUESTIONS.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const p of PROMO_QUESTIONS) {
      expect(p.slug, p.slug).toMatch(PROMO_SLUG);
      expect(p.slug.length, p.slug).toBeLessThanOrEqual(60);
      expect(p.slug.split('-'), p.slug).not.toContain(String(p.example.question.answer));
    }
  });

  it('the promo cutoff is a finished official day no earlier than the guide’s', () => {
    expect(PROMO_PLAYED_BY).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(PROMO_PLAYED_BY >= TEACHING_PLAYED_BY).toBe(true);
    // The sprint brief caps promo figures at dailies played through 2026-12-03.
    expect(PROMO_PLAYED_BY <= '2026-12-03').toBe(true);
  });

  it('exports a fixed topic vocabulary without duplicates', () => {
    expect(PROMO_TOPICS.length).toBeGreaterThan(5);
    expect(new Set(PROMO_TOPICS).size).toBe(PROMO_TOPICS.length);
    for (const t of PROMO_TOPICS) expect(t).toMatch(/^[a-z]+$/);
  });

  it.each(PROMO_QUESTIONS.map((p) => [p.slug, p] as const))('%s carries complete, spoiler-free metadata', (_slug, p) => {
    const q = p.example.question;
    // Hook: short, plain, never the answer.
    expect(p.hook, 'hook').toBeTypeOf('string');
    const hook = p.hook!;
    expect(hook.trim()).toBe(hook);
    expect(hook.length, hook).toBeGreaterThan(20);
    expect(hook.length, hook).toBeLessThanOrEqual(90);
    expect(prints(hook, q.answer), `hook prints the answer ${q.answer}`).toBe(false);
    expect(hook, 'no em dashes or hype punctuation').not.toMatch(/[—!]/);

    // Topics from the fixed vocabulary, no repeats; era tags agree with the question's era.
    const topics = p.topics ?? [];
    expect(topics.length, 'topics').toBeGreaterThan(0);
    expect(new Set(topics).size).toBe(topics.length);
    for (const t of topics) expect(PROMO_TOPICS, t).toContain(t);
    const era = q.meta!.era;
    if (topics.includes('modern')) expect(['2010s', '2020s'], `modern on ${era}`).toContain(era);
    if (topics.includes('classic')) expect(['1950s', '1960s', '1970s', '1980s'], `classic on ${era}`).toContain(era);

    // Players and teams together are exactly the question's subjects, as written there.
    const players = p.players ?? [];
    const teams = p.teams ?? [];
    expect(teams.length, 'teams').toBeGreaterThan(0);
    expect([...players, ...teams].sort()).toEqual([...q.meta!.subjects].sort());

    // Related: another live slug whose answer this question does not print.
    expect(p.related, 'related').toBeTypeOf('string');
    expect(p.related).not.toBe(p.slug);
    const rel = promoBySlug(p.related);
    expect(rel, `related ${p.related} is live`).not.toBeNull();
    for (const text of [q.prompt, q.context, q.note, hook, ...storyText(q)]) {
      expect(prints(text, rel!.example.question.answer), `${p.slug} prints ${p.related}'s answer in "${text}"`).toBe(false);
    }
  });

  it('a story (text, source quote and bars) is part of what a promo prints (V7)', () => {
    const source = { name: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/X', quote: 'a quote with 64 in it' };
    const t = storyText({ story: { text: 'Only two teams won more.', compare: [{ label: 'Bulls', value: 72 }], source } });
    expect(prints(t.join(' '), 72)).toBe(true);
    expect(prints(t.join(' '), 64)).toBe(true);
    expect(storyText({})).toEqual([]);
  });
  it('the answer-in-text check catches standalone figures but not years or decimals', () => {
    expect(prints('He scored 41 in Game 5.', 41)).toBe(true);
    expect(prints('1,077 threes', 1077)).toBe(true);
    expect(prints('Eight straight titles', 8)).toBe(true);
    expect(prints('38.0 points a game', 38)).toBe(true);
    expect(prints('The 2016 Finals', 16)).toBe(false);
    expect(prints('16.7 rebounds', 16)).toBe(false);
    expect(prints('Down 3–1', 31)).toBe(false);
  });
});

/**
 * Critic finding H-01/H-02 (Growth V2): a promo's printed figures must not give away an
 * upcoming official answer about the same subject. Day files after the promo cutoff are
 * the not-yet-played slates; the Survival reserve is covered by PROMO_EXCLUDED_FACTS.
 */
describe('upcoming answers', () => {
  const days = Object.entries(import.meta.glob<{ date: string; questions: { id: string; answer: number; meta?: { subjects?: string[] } }[] }>('../../content/days/*.json', { eager: true, import: 'default' }))
    .map(([, d]) => d)
    .filter((d) => d.date > PROMO_PLAYED_BY);
  const text = (p: (typeof PROMO_QUESTIONS)[number]) => {
    const q = p.example.question;
    return [q.prompt, q.context ?? '', q.note ?? '', p.example.why ?? '', q.source.quote ?? '', p.hook ?? '', ...storyText(q)].join(' \n ');
  };
  const clashes = PROMO_QUESTIONS.flatMap((p) => {
    const subjects = new Set(p.example.question.meta?.subjects ?? []);
    // Reference questions print other players' figures in the prompt: count those subjects too.
    for (const s of p.example.question.meta?.supports ?? []) subjects.add(s);
    return days.flatMap((d) => d.questions
      .filter((q) => (q.meta?.subjects ?? []).some((s) => subjects.has(s) || text(p).includes(s)))
      .filter((q) => prints(text(p), q.answer))
      .map((q) => ({ slug: p.slug, day: d.date, id: q.id, answer: q.answer })));
  });

  /**
   * Same number, different fact: reviewed by hand on 2026-12-05 (Growth V2 critic fixes). A new
   * clash fails until someone checks it and either holds the promo or adds it here with a reason.
   * IDs keep each review limited to its specific question when an upcoming slate moves.
   */
  const COINCIDENCES: Readonly<Record<string, string>> = {
    'warriors-2016-wins@nba-curry18-g2-threes': '73–9 record vs Curry threes in a 2018 game',
    'warriors-2016-wins@nba-curry22-allstar-sixteen-threes': 'season label 2015–16 vs Curry All-Star threes',
    'warriors-2016-team-threes@nba-curry22-allstar-sixteen-threes': 'season label 2015–16 vs Curry All-Star threes',
    'dirk-perfect-free-throws@nba-wilt67-ppg-v5': 'Dirk 24 of 24 vs Wilt 1966–67 scoring',
    'celtics-2024-wins@nba-celtics07-losing-streak': '64–18 record vs 2007 Celtics losing streak',
    'celtics-2024-wins@nba-celtics08-finals-g4-comeback-24': '2023–24 season label vs 2008 Finals comeback',
    'celtics-2024-wins@nba-bird85-hawks-sixty': 'chart range 60 to 65 wins vs Bird’s 60 points',
    'elgin-baylor-scoring-record@nba-lakers01-shaq-kobe-fifteen-playoff-wins': 'date November 15 vs Lakers playoff wins',
    'elgin-baylor-scoring-record@nba-shaq00-birthday-clippers-sixtyone': 'season label 1960–61 vs Shaq’s 61 points',
    'celtics-title-streak@nba-bird85-opener-steals': 'eight titles vs Bird’s steals in a 1985 opener',
    'ray-allen-2010-finals-threes@nba-bird85-opener-steals': 'Allen’s eight threes vs Bird’s steals',
    'jazz-record-comeback@nba-jokic-murray23-finals-g3-20-assists': '20 seconds left vs Jokić assists',
    'lakers-blazers-2000-game-7@nba-kobe06-second-half-55': '71–55 score vs Kobe’s second half in 2006',
    'lakers-blazers-2000-game-7@nba-lillard23-seventy-one': '71–55 score vs Lillard’s 71 points',
    'lillard-thunder-buzzer-beater@nba-westbrook17-50-nuggets-winner': 'Lillard’s 50 in 2019 vs Westbrook’s 50 in 2017',
    'lillard-thunder-buzzer-beater@nba-blazers78-start': 'Lillard’s 50 vs the 1977–78 Blazers’ start',
    'wade-2006-free-throws@nba-luka20-clippers-buzzer-43': 'Wade’s 43 vs Luka’s 43 in 2020',
    'celtics-2008-clincher@nba-celtics08-playoff-games': '26 points apiece vs 26 playoff games',
    'jokic-murray-finals-game-3@nba-jokic23-playoff-triple-doubles': '10 assists vs Jokić’s playoff triple-double count',
    'wade-2006-free-throws@nba-dirk-dallas-21-seasons': 'Wade’s 21 free throws vs Dirk’s 21 seasons in Dallas',
    'luka-knicks-triple-double@nba-dirk-dallas-21-seasons': 'Luka’s 21 rebounds vs Dirk’s 21 seasons in Dallas',
  };

  it('every promo that prints an upcoming answer is held from promotion until after that day', () => {
    for (const c of clashes.filter((x) => !COINCIDENCES[`${x.slug}@${x.id}`])) {
      const until = PROMO_HELD[c.slug];
      expect(until, `${c.slug} prints ${c.answer}, the ${c.day} answer (${c.id})`).toBeDefined();
      expect(until! > c.day, `${c.slug} hold must outlast ${c.day}`).toBe(true);
    }
  });
  it('the two V2 clashes are fixed at the source: 12-08 Q2 and 12-28 Q1 were replaced (V6)', () => {
    const found = clashes.map((c) => `${c.slug}@${c.day}`);
    expect(found).not.toContain('dirk-perfect-free-throws@2026-12-08');
    expect(found).not.toContain('lebron-kyrie-game-5@2026-12-28');
  });
  it('a held promo is not promotable until its date, and nothing relates to it meanwhile', () => {
    expect(promoHeld('dirk-perfect-free-throws', '2026-12-05')).toBe(true);
    expect(promoHeld('dirk-perfect-free-throws', PROMO_HELD['dirk-perfect-free-throws']!)).toBe(false);
    expect(promoHeld('biggest-blowout', '2026-12-05')).toBe(false);
    for (const p of PROMO_QUESTIONS) if (p.related) expect(PROMO_HELD[p.related], `${p.slug} → ${p.related}`).toBeUndefined();
  });
});
