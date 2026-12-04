import { describe, expect, it } from 'vitest';
import { HOME_WARMUP, PROMO_PLAYED_BY, PROMO_QUESTIONS, PROMO_SLUG, PROMO_TOPICS, promoBySlug } from './promo';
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
    for (const text of [q.prompt, q.context, q.note, hook]) {
      expect(prints(text, rel!.example.question.answer), `${p.slug} prints ${p.related}'s answer in "${text}"`).toBe(false);
    }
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
