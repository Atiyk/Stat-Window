import { CORE_INTRO, FORMAT_GUIDE, type TeachingExample } from './teaching';

/**
 * Standalone question links (`/q/<slug>`): one untimed question a post, video or creator can
 * point at, played with the same TeachingPlay, Ruler and scoring as the home warm-up, then a
 * single way into today's official five. docs/GROWTH-ACTIVATION-SPRINT.md has the workflow.
 *
 * Every question here is a teaching example, so it inherits the teaching rules and their test
 * (scripts/nba/teaching.test.ts): each figure comes from a verified fact already played as a
 * public beta daily on or before TEACHING_PLAYED_BY, never from a fact scheduled later or held in
 * the Survival reserve. A link can therefore never expose an unpublished or upcoming answer.
 * Nothing here is saved, scored officially or counted toward streaks, stats or percentiles.
 *
 * Slugs are public and permanent: never put an answer in one, and never reuse a retired slug
 * for a different question (old posts keep pointing at it).
 */
export type PromoQuestion = {
  readonly slug: string;
  readonly example: TeachingExample;
  /**
   * Publishing metadata for the Social Content Studio (scripts/social). Optional so older
   * entries stay valid; never contains the answer. `hook` is a short spoiler-free line for a
   * caption or preview (at most 90 characters). `topics` are fixed editorial tags (e.g.
   * 'finals', 'records', 'mvp', 'rivalries', 'teams', 'playoffs'); `players` and `teams` are
   * names as written in the question's meta.subjects. `related` names another live slug to send
   * viewers to when a post or video already reveals this question's answer.
   */
  readonly hook?: string;
  readonly topics?: readonly string[];
  readonly players?: readonly string[];
  readonly teams?: readonly string[];
  readonly related?: string;
};

const WIKI = 'Wikipedia contributors (CC BY-SA 4.0)';
const VERIFIED = { on: '2026-12-03', by: 'Stat Window promo inventory, from verified facts' } as const;

/** Beta dailies re-used verbatim from data/nba/facts.json (prompt, range, source and reveal). */
const GRIZZLIES_MARGIN: TeachingExample = {
  id: 'teach-promo-grizzlies-margin',
  basis: { fact: 'nba-grizzlies21-margin' },
  why: '73, winning 152–79.',
  question: {
    id: 'teach-promo-grizzlies-margin',
    sport: 'NBA',
    prompt: 'Memphis beat Oklahoma City on December 2, 2021 by the largest margin in NBA history. How many points?',
    context: 'Grizzlies vs Thunder · 2021–22',
    answer: 73,
    unit: { singular: 'point', plural: 'points' },
    min: 25,
    max: 100,
    step: 1,
    note: '73, winning 152–79.',
    source: {
      name: WIKI,
      url: 'https://en.wikipedia.org/wiki/List_of_NBA_regular_season_records',
      quote: '152–79 on December 2, 2021',
      derivation: '152 − 79 = 73',
    },
    verified: VERIFIED,
    meta: { format: 'recall', family: 'margin', era: '2020s', subjects: ['Memphis Grizzlies', 'Oklahoma City Thunder'], supports: [] },
  },
};

const LEBRON_KYRIE_G5: TeachingExample = {
  id: 'teach-promo-lebron-kyrie-game-5',
  basis: { fact: 'nba-lebron-kyrie16-g5-combined-82' },
  why: '82 combined. They became the first Finals teammates to each reach 40.',
  question: {
    id: 'teach-promo-lebron-kyrie-game-5',
    sport: 'NBA',
    prompt: 'Down 3–1 in the 2016 Finals, how many points did LeBron and Kyrie combine for in Game 5?',
    context: 'LeBron James + Kyrie Irving · Cleveland · Finals 2016',
    answer: 82,
    unit: { singular: 'point', plural: 'points' },
    min: 30,
    max: 110,
    step: 1,
    note: '82 combined. They became the first Finals teammates to each reach 40.',
    source: {
      name: WIKI,
      url: 'https://en.wikipedia.org/wiki/2016_NBA_Finals',
      quote: 'James and Irving each scored 41 points to become the first teammates in Finals history to score 40 or more in the same game.',
      derivation: 'LeBron 41 + Kyrie 41 = 82 points combined, both figures in the cited sentence.',
    },
    verified: VERIFIED,
    meta: { format: 'recall', family: 'points-combined', era: '2010s', subjects: ['LeBron James', 'Kyrie Irving', 'Cleveland Cavaliers'], supports: [] },
  },
};

const MAGIC_ROOKIE_G6: TeachingExample = {
  id: 'teach-promo-magic-rookie-game-6',
  basis: { fact: 'nba-magic80-g6-points' },
  why: '42, and he made all 14 of his free throws.',
  question: {
    id: 'teach-promo-magic-rookie-game-6',
    sport: 'NBA',
    prompt: 'As a rookie in the title-clinching Game 6 of the 1980 Finals, how many points did Magic Johnson score?',
    context: '1980 NBA Finals · Game 6 · Lakers vs 76ers',
    answer: 42,
    unit: { singular: 'point', plural: 'points' },
    min: 0,
    max: 50,
    step: 1,
    note: '42, and he made all 14 of his free throws.',
    source: {
      name: WIKI,
      url: 'https://en.wikipedia.org/wiki/1980_NBA_Finals',
      quote: 'Magic Johnson scored 42 points, including all 14 of his free-throw attempts.',
    },
    verified: VERIFIED,
    meta: { format: 'recall', family: 'points-game', era: '1980s', subjects: ['Magic Johnson', 'Los Angeles Lakers'], supports: [] },
  },
};

/** Examples that exist only for links (the guide's three and the walkthrough are listed below too). */
export const PROMO_ONLY_EXAMPLES: readonly TeachingExample[] = [GRIZZLIES_MARGIN, LEBRON_KYRIE_G5, MAGIC_ROOKIE_G6];

/**
 * The published links. The first entry is the home page's warm-up. Order is display order only;
 * a slug, once published, stays.
 */
export const PROMO_QUESTIONS: readonly PromoQuestion[] = [
  { slug: 'warriors-2016-wins', example: CORE_INTRO },
  { slug: 'kobe-record-threes', example: FORMAT_GUIDE.recall.example },
  { slug: 'biggest-blowout', example: GRIZZLIES_MARGIN },
  { slug: 'lebron-kyrie-game-5', example: LEBRON_KYRIE_G5 },
  { slug: 'magic-rookie-finals', example: MAGIC_ROOKIE_G6 },
  { slug: 'dirk-perfect-free-throws', example: FORMAT_GUIDE.reference.example },
  { slug: 'celtics-2024-wins', example: FORMAT_GUIDE['missing-point'].example },
];

/** The home page's warm-up question. */
export const HOME_WARMUP: TeachingExample = PROMO_QUESTIONS[0]!.example;

/** The only slug shape a question link may carry (lowercase words and hyphens, at most 60 characters). */
export const PROMO_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+){0,7}$/;

/** The promo question for a slug, or null for anything malformed, unknown or retired. */
export function promoBySlug(raw: string | null | undefined): PromoQuestion | null {
  if (typeof raw !== 'string' || raw.length > 60) return null;
  const slug = raw.trim().toLowerCase();
  if (!PROMO_SLUG.test(slug)) return null;
  return PROMO_QUESTIONS.find((p) => p.slug === slug) ?? null;
}
