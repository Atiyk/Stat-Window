import { CORE_INTRO, FORMAT_GUIDE, type TeachingExample } from './teaching';
import type { Question } from './schema';

/**
 * Standalone question links (`/q/<slug>`): one untimed question a post, video or creator can
 * point at, played with the same TeachingPlay, Ruler and scoring as the home warm-up, then a
 * single way into today's official five. docs/GROWTH-ACTIVATION-SPRINT.md has the workflow.
 *
 * Every question here is a teaching example, so it inherits the teaching rules and their test
 * (scripts/nba/teaching.test.ts): each figure comes from a verified fact already played as a
 * public daily on or before its cutoff (TEACHING_PLAYED_BY for the guide's examples,
 * {@link PROMO_PLAYED_BY} for the link-only ones below), never from a fact scheduled later or held
 * in the Survival reserve. A link can therefore never expose an unpublished or upcoming answer.
 * Link-only questions copy the played daily verbatim: prompt, context, range, source and reveal.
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

/**
 * The last official daily a link-only question may come from. It must be a day that has already
 * ended in Eastern time (checked against the clock by scripts/nba/teaching.test.ts), so a link can
 * never show today's or a later answer.
 */
export const PROMO_PLAYED_BY = '2026-12-03';

/**
 * The fixed editorial tags a promo question may carry (`PromoQuestion.topics`). `classic` is for
 * seasons before 1990 and `modern` for the 2010s on; the test holds both to the question's era.
 */
export const PROMO_TOPICS = [
  'finals',
  'playoffs',
  'records',
  'scoring',
  'shooting',
  'passing',
  'rebounding',
  'defense',
  'teams',
  'comebacks',
  'rivalries',
  'mvp',
  'rookies',
  'oddities',
  'classic',
  'modern',
] as const;
export type PromoTopic = (typeof PROMO_TOPICS)[number];

const WIKI = 'Wikipedia contributors (CC BY-SA 4.0)';
const VERIFIED = { on: '2026-12-03', by: 'Stat Window promo inventory, from verified facts' } as const;
const VERIFIED_V2 = { on: '2026-12-04', by: 'Stat Window promo inventory, from verified facts' } as const;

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
    // V7 reveal story, quote copied from the fetched page (2026-12-06).
    story: {kind: "significance", text: "LeBron James was later named the unanimous Finals MVP.", source: {name: WIKI, url: "https://en.wikipedia.org/wiki/2016_NBA_Finals", quote: "LeBron James was named the unanimous Finals MVP"}},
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
    // V7 reveal story, quote copied from the fetched page (2026-12-06).
    story: {kind: "context", text: "He was only 20 years old, and had left college after two seasons.", source: {name: WIKI, url: "https://en.wikipedia.org/wiki/1980_NBA_Finals", quote: "he was an NBA rookie—and, indeed, one who had left college after only two years, and was only 20 years old."}},
    meta: { format: 'recall', family: 'points-game', era: '1980s', subjects: ['Magic Johnson', 'Los Angeles Lakers'], supports: [] },
  },
};


/**
 * A link-only example from a played daily, in that daily's own words. The reveal doubles as the
 * worked explanation, as in the three examples above.
 */
function promoExample(e: {
  id: `teach-promo-${string}`;
  basis: TeachingExample['basis'];
  question: Omit<Question, 'id' | 'sport' | 'verified'>;
}): TeachingExample {
  return { id: e.id, basis: e.basis, why: e.question.note, question: { id: e.id, sport: 'NBA', ...e.question, verified: VERIFIED_V2 } };
}

/*
 * Link-only examples added for Growth V2, each copied from a daily played on or before
 * PROMO_PLAYED_BY (date in the comment on each list entry below). None is in the Survival reserve.
 * Left out on purpose although played: Wilt's 100 (its 169–147 reveal works out a future answer
 * and a reserve one) and Kawhi's 2019 playoff points (its reveal, "roughly 30 a game", all but
 * gives away a future scoring-average question). PROMO_EXCLUDED_FACTS records them for the test.
 */
export const PROMO_EXCLUDED_FACTS: readonly string[] = ['nba-wilt-100', 'nba-kawhi19-playoff-points-732'];

const WILT_AVERAGE = promoExample({
  id: 'teach-promo-wilt-1962-scoring-average',
  basis: { fact: 'nba-wilt62-ppg' },
  question: {
    prompt: "What was Wilt Chamberlain's scoring average over the 1961–62 regular season?",
    context: 'Philadelphia Warriors · 1961–62 · 80 games',
    answer: 50.4,
    unit: { singular: 'point per game', plural: 'points per game' },
    min: 38,
    max: 70,
    step: 0.1,
    note: '50.4 points per game, a single-season record.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/Wilt_Chamberlain%27s_100-point_game', quote: 'Chamberlain averaged a single-season record 50.4 points per game' },
    // V7 reveal story, quote copied from the fetched page (2026-12-06).
    story: {kind: "context", text: "In his first NBA season he had been named both Rookie of the Year and MVP.", source: {name: WIKI, url: "https://en.wikipedia.org/wiki/Wilt_Chamberlain", quote: "he was named both Rookie of the Year and MVP that season."}},
    meta: { format: 'recall', family: 'scoring-average', era: '1960s', subjects: ['Wilt Chamberlain', 'Philadelphia Warriors'], supports: [] },
  },
});

const WILT_CROWD = promoExample({
  id: 'teach-promo-wilt-big-night-crowd',
  basis: { fact: 'nba-wilt-100-crowd' },
  question: {
    prompt: "How many paying spectators watched Wilt Chamberlain's 100-point game?",
    context: 'Philadelphia vs New York · March 2, 1962',
    answer: 4124,
    unit: { singular: 'spectator', plural: 'spectators' },
    min: 2000,
    max: 17000,
    step: 100,
    note: 'Only 4,124 paid to get in.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/Wilt_Chamberlain%27s_100-point_game', quote: 'only 4,124 spectators paid to see the game' },
    // V7 reveal story, quote copied from the fetched page (2026-12-06).
    story: {kind: "context", text: "The game was played at Hershey Sports Arena, an old, drafty gym built for ice hockey.", source: {name: WIKI, url: "https://en.wikipedia.org/wiki/Wilt_Chamberlain%27s_100-point_game", quote: "The game was played at Hershey Sports Arena, an old, drafty gym originally built for ice hockey."}},
    meta: { format: 'recall', family: 'attendance', era: '1960s', subjects: ['Wilt Chamberlain', 'Philadelphia Warriors', 'New York Knicks'], supports: [] },
  },
});

const BAYLOR_RECORD = promoExample({
  id: 'teach-promo-elgin-baylor-scoring-record',
  basis: { fact: 'nba-baylor60-71' },
  question: {
    prompt: 'Elgin Baylor set the NBA single-game scoring record on November 15, 1960. How many points did he score?',
    context: 'Los Angeles Lakers · 1960–61',
    answer: 71,
    unit: { singular: 'point', plural: 'points' },
    min: 45,
    max: 110,
    step: 1,
    note: '71, a record until Wilt passed it the next season.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/Elgin_Baylor', quote: 'On November 15 of the 1960–61 season, Baylor set an NBA scoring record when he scored 71 points in a victory' },
    // V7 reveal story, quote copied from the fetched page (2026-12-06).
    story: {kind: "significance", text: "He is often listed as the greatest NBA player never to win a championship.", source: {name: WIKI, url: "https://en.wikipedia.org/wiki/Elgin_Baylor", quote: "He is often listed as the greatest NBA player never to win a championship"}},
    meta: { format: 'recall', family: 'points-game', era: '1960s', subjects: ['Elgin Baylor', 'Los Angeles Lakers'], supports: [] },
  },
});

const CELTICS_STREAK = promoExample({
  id: 'teach-promo-celtics-title-streak',
  basis: { fact: 'nba-celtics-eight-straight' },
  question: {
    prompt: 'Starting in 1959, how many NBA titles in a row did Boston win?',
    context: 'Boston Celtics · from 1958–59',
    answer: 8,
    unit: { singular: 'title', plural: 'titles' },
    min: 2,
    max: 16,
    step: 1,
    note: 'Eight straight.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/1993_NBA_Finals', quote: 'Boston Celtics won eight in a row from 1959 to 1966.' },
    // V7 reveal story, quote copied from the fetched page (2026-12-06).
    story: {kind: "relationship", text: "No team won even three straight titles again until Chicago completed its first three-peat in 1993.", source: {name: WIKI, url: "https://en.wikipedia.org/wiki/1993_NBA_Finals", quote: "No team had won a third consecutive NBA title since the Boston Celtics won eight in a row from 1959 to 1966."}},
    meta: { format: 'recall', family: 'titles', era: '1960s', subjects: ['Boston Celtics'], supports: [] },
  },
});

const WEST_1969 = promoExample({
  id: 'teach-promo-jerry-west-1969-finals',
  basis: { fact: 'nba-west69-g1' },
  question: {
    prompt: 'In Game 1 of the 1969 Finals, how many points did Jerry West score against Boston?',
    context: '1969 NBA Finals · Game 1 · vs Celtics',
    answer: 53,
    unit: { singular: 'point', plural: 'points' },
    min: 35,
    max: 85,
    step: 1,
    note: '53, in a Lakers win.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/1969_NBA_Finals', quote: 'He used this freedom to score 53 points on opposing guards' },
    // V7 reveal story, quote copied from the fetched page (2026-12-06).
    story: {kind: "record", text: "West was named Finals MVP, still the only time it has gone to a player on the losing team.", source: {name: WIKI, url: "https://en.wikipedia.org/wiki/1969_NBA_Finals", quote: "it remains the only time in NBA Finals history that the MVP was awarded to a player on the losing team."}},
    meta: { format: 'recall', family: 'points-game', era: '1960s', subjects: ['Jerry West', 'Los Angeles Lakers', 'Boston Celtics'], supports: [] },
  },
});

const MAGIC_ASSISTS = promoExample({
  id: 'teach-promo-magic-finals-assists-record',
  basis: { fact: 'nba-magic84-assists' },
  question: {
    prompt: 'Magic Johnson set the NBA Finals record for assists in a game in 1984. How many did he dish out?',
    context: '1984 NBA Finals · Game 3 · vs Boston',
    answer: 21,
    unit: { singular: 'assist', plural: 'assists' },
    min: 12,
    max: 38,
    step: 1,
    note: '21 assists in Game 3.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/1984_NBA_Finals', quote: 'Magic Johnson dished out 21 assists, an NBA Finals record.' },
    meta: { format: 'recall', family: 'assists-game', era: '1980s', subjects: ['Magic Johnson', 'Los Angeles Lakers', 'Boston Celtics'], supports: [] },
  },
});

const STOCKTON_ASSISTS = promoExample({
  id: 'teach-promo-stockton-assists-record',
  basis: { fact: 'nba-stockton90-apg' },
  question: {
    prompt: 'In 1989–90 John Stockton set the NBA record for assists per game in a season. What was it?',
    context: 'Utah Jazz · 1989–90',
    answer: 14.5,
    unit: { singular: 'assist per game', plural: 'assists per game' },
    min: 9,
    max: 22,
    step: 0.1,
    note: '14.5 a game.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/John_Stockton', quote: 'As of 2019, Stockton also held the record for assists-per-game average over one season (14.5 in 1990).' },
    meta: { format: 'recall', family: 'assists-average', era: '1980s', subjects: ['John Stockton', 'Utah Jazz'], supports: [] },
  },
});

const STOCKTON_MISSED = promoExample({
  id: 'teach-promo-stockton-games-missed',
  basis: { fact: 'nba-stockton-missed' },
  question: {
    prompt: 'Over 19 seasons, how many games did John Stockton miss?',
    context: 'Utah Jazz · 1984–2003',
    answer: 22,
    unit: { singular: 'game', plural: 'games' },
    min: 0,
    max: 120,
    step: 1,
    note: "22 in 19 seasons; he retired as the NBA's career leader in both assists and steals.",
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/John_Stockton', quote: 'missing only 22 games in his 19-season career and playing every game of 17 seasons' },
    meta: { format: 'recall', family: 'games-missed', era: '2000s', subjects: ['John Stockton', 'Utah Jazz'], supports: [] },
  },
});

const JAZZ_COMEBACK = promoExample({
  id: 'teach-promo-jazz-record-comeback',
  basis: { fact: 'nba-jazz96-comeback' },
  question: {
    prompt: 'Utah set the record for the largest comeback in NBA history against Denver in 1996. How many points did the Jazz trail by?',
    context: 'Jazz vs Nuggets · November 27, 1996',
    answer: 36,
    unit: { singular: 'point', plural: 'points' },
    min: 10,
    max: 52,
    step: 1,
    note: '36, down 70–34 late in the first half.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/List_of_NBA_regular_season_records', quote: 'Utah trailed 70–34 with 20 seconds left in the 1st half, but outscored Denver 73–33', derivation: '70 − 34 = 36' },
    meta: { format: 'recall', family: 'comeback', era: '1990s', subjects: ['Utah Jazz', 'Denver Nuggets'], supports: [] },
  },
});

const ANDERSON_FREE_THROWS = promoExample({
  id: 'teach-promo-nick-anderson-free-throws',
  basis: { fact: 'nba-anderson95-ft' },
  question: {
    prompt: 'Late in Game 1 of the 1995 Finals, Nick Anderson missed how many free throws in a row?',
    context: '1995 NBA Finals · Game 1 · vs Houston',
    answer: 4,
    unit: { singular: 'free throw', plural: 'free throws' },
    min: 0,
    max: 8,
    step: 1,
    note: 'Four, and Houston won in overtime.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/1995_NBA_Finals', quote: 'Nick Anderson missed four consecutive free throws in the closing seconds of the game' },
    meta: { format: 'recall', family: 'free-throws', era: '1990s', subjects: ['Nick Anderson', 'Orlando Magic', 'Houston Rockets'], supports: [] },
  },
});

const LAKERS_BLAZERS_G7 = promoExample({
  id: 'teach-promo-lakers-blazers-2000-game-7',
  basis: { fact: 'nba-lakers00-portland-g7-comeback' },
  question: {
    prompt: "In Game 7 of the 2000 West finals, how many points did Kobe and Shaq's Lakers trail Portland by before their comeback?",
    context: 'Lakers vs Trail Blazers · 2000 West finals',
    answer: 16,
    unit: { singular: 'point', plural: 'points' },
    min: 2,
    max: 52,
    step: 1,
    note: "Portland led 71–55 with a Finals trip at stake; Kobe's alley-oop to Shaq capped the Lakers' rally.",
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/2000_NBA_playoffs', quote: "In Game 7, the Lakers overcame a 16-point deficit (71–55) and sealed the victory with Kobe Bryant delivering an alley-oop to Shaquille O'Neal." },
    meta: { format: 'recall', family: 'comeback', era: '1990s', subjects: ['Kobe Bryant', "Shaquille O'Neal", 'Los Angeles Lakers', 'Portland Trail Blazers'], supports: [] },
  },
});

const SHAQ_2000_FINALS = promoExample({
  id: 'teach-promo-shaq-2000-finals',
  basis: { fact: 'nba-shaq00-finals-ppg', references: ['nba-brown24-finals-ppg'] },
  question: {
    prompt: 'Jaylen Brown averaged 20.8 points in his Finals MVP series. What did Shaq average in his 2000 Finals MVP series?',
    context: '2000 NBA Finals · six games vs Indiana',
    answer: 38,
    unit: { singular: 'point per game', plural: 'points per game' },
    min: 26,
    max: 54,
    step: 0.1,
    note: 'Shaq averaged 38.0 points and 16.7 boards against Indiana. It was the first of his three straight Finals MVPs.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/2000_NBA_Finals', quote: 'putting up 38.0 points, 16.7 rebounds, and 2.7 blocks per game' },
    meta: { format: 'reference', family: 'scoring-average', era: 'cross-era', subjects: ["Shaquille O'Neal", 'Los Angeles Lakers'], supports: ['nba-brown24-finals-ppg'] },
  },
});

const IVERSON_GAME_1 = promoExample({
  id: 'teach-promo-iverson-2001-finals-game-1',
  basis: { fact: 'nba-iverson01-g1' },
  question: {
    prompt: 'Allen Iverson handed the 2001 Lakers their only playoff loss in Finals Game 1. How many points did he score?',
    context: '2001 NBA Finals · Game 1 · at Los Angeles',
    answer: 48,
    unit: { singular: 'point', plural: 'points' },
    min: 32,
    max: 72,
    step: 1,
    note: '48, with five steals.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/2000%E2%80%9301_Los_Angeles_Lakers_season', quote: 'Iverson scored 48 points along with 5 steals' },
    meta: { format: 'recall', family: 'points-game', era: '2000s', subjects: ['Allen Iverson', 'Philadelphia 76ers', 'Los Angeles Lakers'], supports: [] },
  },
});

const WADE_FREE_THROWS = promoExample({
  id: 'teach-promo-wade-2006-free-throws',
  basis: { fact: 'nba-wade06-g5-ft-scoring-share' },
  question: {
    prompt: "In Wade's controversial 2006 Finals Game 5, about what percent of his scoring came at the free-throw line?",
    context: 'Dwyane Wade · Heat vs Mavericks · 2006 Finals',
    answer: 49,
    unit: { singular: 'percent', plural: 'percent' },
    min: 10,
    max: 65,
    step: 1,
    note: '49%: Wade made 21 free throws while scoring 43, almost half his points.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/2006_NBA_Finals', quote: 'Wade finished the game with 43 points while setting an NBA Finals record for most made free throws in a game with 21.', derivation: '21 / 43 × 100 = 48.837%, rounded to 49%.' },
    meta: { format: 'recall', family: 'shooting-pct', era: '2000s', subjects: ['Dwyane Wade', 'Miami Heat', 'Dallas Mavericks'], supports: [] },
  },
});

const CELTICS_2008_WINS = promoExample({
  id: 'teach-promo-celtics-2008-wins',
  basis: { fact: 'nba-celtics08-wins' },
  question: {
    prompt: 'After adding Kevin Garnett and Ray Allen, how many games did the 2007–08 Celtics win?',
    context: 'Boston Celtics · 2007–08 · 82 games',
    answer: 66,
    unit: { singular: 'win', plural: 'wins' },
    min: 24,
    max: 82,
    step: 1,
    note: '66–16.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/2007%E2%80%9308_Boston_Celtics_season', quote: 'the trade enabled the Celtics to finish the season with a record of 66–16' },
    meta: { format: 'recall', family: 'wins-season', era: '2000s', subjects: ['Kevin Garnett', 'Ray Allen', 'Boston Celtics'], supports: [] },
  },
});

const CELTICS_2008_CLINCHER = promoExample({
  id: 'teach-promo-celtics-2008-clincher',
  basis: { fact: 'nba-celtics08-allen-kg-g6-combined' },
  question: {
    prompt: "In Boston's 2008 title-clinching rout of Kobe's Lakers, how many points did Ray Allen and Kevin Garnett score together?",
    context: 'Allen + Garnett · Celtics vs Lakers · 2008 Finals',
    answer: 52,
    unit: { singular: 'point', plural: 'points' },
    min: 20,
    max: 110,
    step: 1,
    note: 'Exactly 26 apiece in the title-clinching rout of the Lakers.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/2008_NBA_Finals', quote: 'Pts: Allen, Garnett 26 each', derivation: 'Ray Allen 26 + Kevin Garnett 26 = 52 combined points.' },
    meta: { format: 'recall', family: 'points-combined', era: '2000s', subjects: ['Ray Allen', 'Kevin Garnett', 'Boston Celtics', 'Los Angeles Lakers'], supports: [] },
  },
});

const LAKERS_CELTICS_G7 = promoExample({
  id: 'teach-promo-lakers-celtics-2010-game-7',
  basis: { fact: 'nba-kobe10-celtics-g7-combined' },
  question: {
    prompt: "In Kobe's bruising 2010 Finals Game 7 against Boston, how many points did both teams score combined?",
    context: 'Lakers vs. Celtics · 2010 Finals · deciding Game 7',
    answer: 162,
    unit: { singular: 'point', plural: 'points' },
    min: 80,
    max: 200,
    step: 1,
    note: '162 combined. Los Angeles prevailed 83–79 in a defensive battle.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/2010_NBA_Finals', quote: 'Boston Celtics 79, Los Angeles Lakers 83', derivation: '2010 Finals Game 7: Boston 79 + Los Angeles 83 = 162 combined points.' },
    meta: { format: 'recall', family: 'points-combined', era: '2000s', subjects: ['Kobe Bryant', 'Los Angeles Lakers', 'Boston Celtics'], supports: [] },
  },
});

const RAY_ALLEN_THREES = promoExample({
  id: 'teach-promo-ray-allen-2010-finals-threes',
  basis: { fact: 'nba-allen10-g2-threes', references: ['nba-battier13-g7-threes'] },
  question: {
    prompt: 'Shane Battier hit 6 threes in Game 7 of the 2013 Finals. How many did Ray Allen make in Game 2 of the 2010 Finals?',
    context: '2010 NBA Finals · Game 2 · at Los Angeles',
    answer: 8,
    unit: { singular: 'three-pointer', plural: 'three-pointers' },
    min: 0,
    max: 12,
    step: 1,
    note: 'Eight, on 11 attempts, a Finals record at the time.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/2010_NBA_Finals', quote: 'Allen hit eight of 11 three-pointers, breaking a Finals record' },
    meta: { format: 'reference', family: 'threes-game', era: 'cross-era', subjects: ['Ray Allen', 'Boston Celtics'], supports: ['nba-battier13-g7-threes'] },
  },
});

const WARRIORS_TEAM_THREES = promoExample({
  id: 'teach-promo-warriors-2016-team-threes',
  basis: { fact: 'nba-gsw16-threes', references: ['nba-splash16-duo-threes-678'] },
  question: {
    prompt: 'Curry and Thompson made 678 threes in 2015–16. How many did the whole Warriors team make?',
    context: 'Golden State Warriors · 2015–16 regular season',
    answer: 1077,
    unit: { singular: 'three-pointer', plural: 'three-pointers' },
    min: 750,
    max: 1300,
    step: 10,
    note: '1,077, the first team past 1,000.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/2016_NBA_Finals', quote: 'They also became the first team to make over 1,000 three-pointers in the regular-season with 1,077,' },
    meta: { format: 'reference', family: 'threes-season', era: '2010s', subjects: ['Stephen Curry', 'Klay Thompson', 'Golden State Warriors'], supports: ['nba-splash16-duo-threes-678'] },
  },
});

const KORVER_THREES = promoExample({
  id: 'teach-promo-korver-2015-three-point-percentage',
  basis: { fact: 'nba-korver15-three-pct', references: ['nba-middleton19-playoff-three-pct'] },
  question: {
    prompt: 'Khris Middleton made 43.5% of his threes in the 2019 playoffs. What did Kyle Korver shoot from three over the 2014–15 regular season?',
    context: 'Atlanta Hawks · regular season · one decimal place',
    answer: 49.2,
    unit: { singular: 'percent', plural: 'percent' },
    min: 28,
    max: 65,
    step: 0.1,
    note: '49.2% for a Hawks side that sent four starters, Korver included, to the 2015 All-Star Game.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/2014%E2%80%9315_Atlanta_Hawks_season', quote: 'Kyle Korver | 75 | 75 | 32.2 | .487 | .492 | .900 | 4.1 | 2.6', derivation: 'Wikipedia lists .492 three-point percentage; multiply by 100 to express it as 49.2 percent.' },
    meta: { format: 'reference', family: 'shooting-pct', era: '2010s', subjects: ['Kyle Korver', 'Atlanta Hawks'], supports: ['nba-middleton19-playoff-three-pct'] },
  },
});

const LILLARD_WINNER = promoExample({
  id: 'teach-promo-lillard-thunder-buzzer-beater',
  basis: { fact: 'nba-lillard19-okc-winner-distance' },
  question: {
    prompt: "How far, in feet, was Damian Lillard's famous 2019 playoff series-winning buzzer-beater over Paul George?",
    context: 'Lillard · Blazers vs Thunder · 2019 playoffs',
    answer: 37,
    unit: { singular: 'foot', plural: 'feet' },
    min: 15,
    max: 85,
    step: 1,
    note: 'It broke a 115–115 tie at the buzzer and finished off Oklahoma City in five games.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/2019_NBA_playoffs', quote: 'Damian Lillard scored 50 points in Game 5 and finished off the series by hitting a 37-foot three at the buzzer to break a 115–115 tie' },
    meta: { format: 'recall', family: 'distance', era: '2010s', subjects: ['Damian Lillard', 'Portland Trail Blazers', 'Oklahoma City Thunder'], supports: [] },
  },
});

const GIANNIS_BLOCKS = promoExample({
  id: 'teach-promo-giannis-2021-clincher-blocks',
  basis: { fact: 'nba-giannis21-finals-g6-blocks' },
  question: {
    prompt: "In Milwaukee's 2021 title clincher, how many shots did Giannis block?",
    context: 'Milwaukee Bucks · 2021 Finals Game 6',
    answer: 5,
    unit: { singular: 'block', plural: 'blocks' },
    min: 0,
    max: 12,
    step: 1,
    note: "Five blocks helped deliver Milwaukee's first title in half a century.",
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/2021_NBA_Finals', quote: '14 rebounds and five blocks' },
    meta: { format: 'recall', family: 'blocks-game', era: '2020s', subjects: ['Giannis Antetokounmpo', 'Milwaukee Bucks'], supports: [] },
  },
});

const LUKA_REBOUNDS = promoExample({
  id: 'teach-promo-luka-knicks-triple-double',
  basis: { fact: 'nba-luka22-knicks-triple-rebounds' },
  question: {
    prompt: "In Luka's historic 60-point triple-double against the Knicks, how many rebounds did he pull down?",
    context: 'Dallas Mavericks · December 2022',
    answer: 21,
    unit: { singular: 'rebound', plural: 'rebounds' },
    min: 0,
    max: 32,
    step: 1,
    note: '21, alongside 60 points and 10 assists: the first 60-point, 20-rebound triple-double in NBA history.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/Luka_Don%C4%8Di%C4%87', quote: 'points (60) and rebounds (21)' },
    meta: { format: 'recall', family: 'rebounds-game', era: '2020s', subjects: ['Luka Dončić', 'Dallas Mavericks', 'New York Knicks'], supports: [] },
  },
});

const BUTLER_GAME_4 = promoExample({
  id: 'teach-promo-jimmy-butler-bucks-game-4',
  basis: { fact: 'nba-butler23-56-bucks-upset' },
  question: {
    prompt: 'As eighth-seeded Miami stunned Milwaukee in the 2023 playoffs, how many points did Jimmy Butler score in Game 4?',
    context: 'Jimmy Butler · Heat vs. Bucks · April 2023',
    answer: 56,
    unit: { singular: 'point', plural: 'points' },
    min: 15,
    max: 80,
    step: 1,
    note: '56. Butler scored 21 in the fourth quarter as Miami pushed the top seed toward elimination.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/2023_NBA_playoffs', quote: 'Jimmy Butler scored a career-high 56 points, which included 21 in the fourth quarter' },
    meta: { format: 'recall', family: 'points-game', era: '2020s', subjects: ['Jimmy Butler', 'Miami Heat', 'Milwaukee Bucks'], supports: [] },
  },
});

const JOKIC_REBOUNDS = promoExample({
  id: 'teach-promo-jokic-murray-finals-game-3',
  basis: { fact: 'nba-jokic23-finals-g3-rebounds' },
  question: {
    prompt: 'When Jokić and Murray made triple-double history in the 2023 Finals, how many rebounds did Jokić grab?',
    context: 'Denver Nuggets · Finals Game 3 vs Miami',
    answer: 21,
    unit: { singular: 'rebound', plural: 'rebounds' },
    min: 8,
    max: 38,
    step: 1,
    note: '21 rebounds in a 32-point triple-double as Denver took back the series lead.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/2023_NBA_Finals', quote: '32 points, 21 rebounds, and 10 assists' },
    meta: { format: 'recall', family: 'rebounds-game', era: '2020s', subjects: ['Nikola Jokić', 'Jamal Murray', 'Denver Nuggets'], supports: [] },
  },
});

const GIANNIS_CUP = promoExample({
  id: 'teach-promo-giannis-nba-cup-final',
  basis: { fact: 'nba-giannis24-cup-final-rebounds-v5' },
  question: {
    prompt: 'Giannis posted a triple-double to beat Oklahoma City in the 2024 NBA Cup final. How many rebounds did he grab?',
    context: 'Milwaukee Bucks · 2024 NBA Cup final · vs Thunder',
    answer: 19,
    unit: { singular: 'rebound', plural: 'rebounds' },
    min: 4,
    max: 30,
    step: 1,
    note: '19 rebounds, with 26 points and 10 assists, as Milwaukee won the Cup.',
    source: { name: WIKI, url: 'https://en.wikipedia.org/wiki/2024_NBA_Cup', quote: 'Giannis Antetokounmpo recorded a triple-double while leading the Bucks in points (26), rebounds (19), and assists (10).' },
    meta: { format: 'recall', family: 'rebounds-game', era: '2020s', subjects: ['Giannis Antetokounmpo', 'Milwaukee Bucks', 'Oklahoma City Thunder'], supports: [] },
  },
});

/** Examples that exist only for links (the guide's three and the walkthrough are listed below too). */
export const PROMO_ONLY_EXAMPLES: readonly TeachingExample[] = [
  GRIZZLIES_MARGIN,
  LEBRON_KYRIE_G5,
  MAGIC_ROOKIE_G6,
  WILT_AVERAGE,
  WILT_CROWD,
  BAYLOR_RECORD,
  CELTICS_STREAK,
  WEST_1969,
  MAGIC_ASSISTS,
  STOCKTON_ASSISTS,
  STOCKTON_MISSED,
  JAZZ_COMEBACK,
  ANDERSON_FREE_THROWS,
  LAKERS_BLAZERS_G7,
  SHAQ_2000_FINALS,
  IVERSON_GAME_1,
  WADE_FREE_THROWS,
  CELTICS_2008_WINS,
  CELTICS_2008_CLINCHER,
  LAKERS_CELTICS_G7,
  RAY_ALLEN_THREES,
  WARRIORS_TEAM_THREES,
  KORVER_THREES,
  LILLARD_WINNER,
  GIANNIS_BLOCKS,
  LUKA_REBOUNDS,
  BUTLER_GAME_4,
  JOKIC_REBOUNDS,
  GIANNIS_CUP,
];

type Entry = PromoQuestion & { readonly topics: readonly PromoTopic[] };

/**
 * The published links. The first entry is the home page's warm-up. Order is display order only;
 * a slug, once published, stays. The first seven predate the metadata and keep their order.
 * The date after each later entry is the official daily its question was played on.
 */
export const PROMO_QUESTIONS: readonly Entry[] = [
  {
    slug: 'warriors-2016-wins',
    example: CORE_INTRO,
    hook: 'The 2015–16 Warriors set the record for regular-season wins. How many did they get?',
    topics: ['teams', 'records', 'modern'],
    players: [],
    teams: ['Golden State Warriors'],
    related: 'warriors-2016-team-threes',
  },
  {
    slug: 'kobe-record-threes',
    example: FORMAT_GUIDE.recall.example,
    hook: 'Kobe against Seattle in January 2003. How many threes did he make?',
    topics: ['records', 'shooting'],
    players: ['Kobe Bryant'],
    teams: ['Los Angeles Lakers'],
    related: 'ray-allen-2010-finals-threes',
  },
  {
    slug: 'biggest-blowout',
    example: GRIZZLIES_MARGIN,
    hook: 'Memphis beat Oklahoma City by a record margin in December 2021. How many points?',
    topics: ['records', 'teams', 'modern'],
    players: [],
    teams: ['Memphis Grizzlies', 'Oklahoma City Thunder'],
    related: 'jazz-record-comeback',
  },
  {
    slug: 'lebron-kyrie-game-5',
    example: LEBRON_KYRIE_G5,
    hook: 'Cleveland trailed 3–1 in the 2016 Finals. What did LeBron and Kyrie score in Game 5?',
    topics: ['finals', 'scoring', 'comebacks', 'modern'],
    players: ['LeBron James', 'Kyrie Irving'],
    teams: ['Cleveland Cavaliers'],
    related: 'warriors-2016-wins',
  },
  {
    slug: 'magic-rookie-finals',
    example: MAGIC_ROOKIE_G6,
    hook: 'Kareem missed Game 6 of the 1980 Finals. How many points did rookie Magic score?',
    topics: ['finals', 'rookies', 'scoring', 'mvp', 'classic'],
    players: ['Magic Johnson'],
    teams: ['Los Angeles Lakers'],
    related: 'magic-finals-assists-record',
  },
  {
    slug: 'dirk-perfect-free-throws',
    example: FORMAT_GUIDE.reference.example,
    hook: 'Dirk didn’t miss a free throw in Game 1 of the 2011 West finals. How many did he make?',
    topics: ['playoffs', 'records', 'shooting'],
    players: ['Dirk Nowitzki'],
    teams: ['Dallas Mavericks'],
    related: 'wade-2006-free-throws',
  },
  {
    slug: 'celtics-2024-wins',
    example: FORMAT_GUIDE['missing-point'].example,
    hook: 'The 2023–24 Celtics had the best record in the league. How many games did they win?',
    topics: ['teams'],
    players: [],
    teams: ['Boston Celtics'],
    related: 'celtics-2008-wins',
  },
  // 2026-11-17
  {
    slug: 'wilt-1962-scoring-average',
    example: WILT_AVERAGE,
    hook: 'Nobody has topped Wilt’s 1961–62 scoring season. What did he average?',
    topics: ['records', 'scoring', 'classic'],
    players: ['Wilt Chamberlain'],
    teams: ['Philadelphia Warriors'],
    related: 'wilt-big-night-crowd',
  },
  // 2026-11-17
  {
    slug: 'wilt-big-night-crowd',
    example: WILT_CROWD,
    hook: 'Wilt’s most famous game had a small crowd. How many people paid to get in?',
    topics: ['oddities', 'classic'],
    players: ['Wilt Chamberlain'],
    teams: ['Philadelphia Warriors', 'New York Knicks'],
    related: 'wilt-1962-scoring-average',
  },
  // 2026-11-22
  {
    slug: 'elgin-baylor-scoring-record',
    example: BAYLOR_RECORD,
    hook: 'Before Wilt’s big nights, Elgin Baylor held the single-game scoring record. What was it?',
    topics: ['records', 'scoring', 'classic'],
    players: ['Elgin Baylor'],
    teams: ['Los Angeles Lakers'],
    related: 'wilt-1962-scoring-average',
  },
  // 2026-11-22
  {
    slug: 'celtics-title-streak',
    example: CELTICS_STREAK,
    hook: 'Boston’s dynasty kept winning titles from 1959 on. How many in a row?',
    topics: ['finals', 'teams', 'records', 'classic'],
    players: [],
    teams: ['Boston Celtics'],
    related: 'jerry-west-1969-finals',
  },
  // 2026-11-22
  {
    slug: 'jerry-west-1969-finals',
    example: WEST_1969,
    hook: 'Jerry West against the Celtics in Game 1 of the 1969 Finals. How many did he score?',
    topics: ['finals', 'scoring', 'rivalries', 'classic'],
    players: ['Jerry West'],
    teams: ['Los Angeles Lakers', 'Boston Celtics'],
    related: 'celtics-title-streak',
  },

  // 2026-11-20
  {
    slug: 'magic-finals-assists-record',
    example: MAGIC_ASSISTS,
    hook: 'Magic against Bird’s Celtics in the 1984 Finals. How many assists in his record game?',
    topics: ['finals', 'records', 'passing', 'rivalries', 'classic'],
    players: ['Magic Johnson'],
    teams: ['Los Angeles Lakers', 'Boston Celtics'],
    related: 'magic-rookie-finals',
  },
  // 2026-11-27
  {
    slug: 'stockton-assists-record',
    example: STOCKTON_ASSISTS,
    hook: 'John Stockton set the assists-per-game record in 1989–90. What did he average?',
    topics: ['records', 'passing', 'classic'],
    players: ['John Stockton'],
    teams: ['Utah Jazz'],
    related: 'stockton-games-missed',
  },
  // 2026-12-02
  {
    slug: 'stockton-games-missed',
    example: STOCKTON_MISSED,
    hook: 'John Stockton played 19 seasons for Utah. How many games did he miss?',
    topics: ['records', 'oddities'],
    players: ['John Stockton'],
    teams: ['Utah Jazz'],
    related: 'stockton-assists-record',
  },
  // 2026-11-21
  {
    slug: 'jazz-record-comeback',
    example: JAZZ_COMEBACK,
    hook: 'Utah came back to beat Denver in 1996, a league record. How far down were the Jazz?',
    topics: ['comebacks', 'records', 'teams'],
    players: [],
    teams: ['Utah Jazz', 'Denver Nuggets'],
    related: 'biggest-blowout',
  },
  // 2026-11-19
  {
    slug: 'nick-anderson-free-throws',
    example: ANDERSON_FREE_THROWS,
    hook: 'Game 1 of the 1995 Finals came down to Nick Anderson at the free-throw line.',
    topics: ['finals', 'shooting'],
    players: ['Nick Anderson'],
    teams: ['Orlando Magic', 'Houston Rockets'],
    related: 'shaq-2000-finals',
  },
  // 2026-11-30
  {
    slug: 'lakers-blazers-2000-game-7',
    example: LAKERS_BLAZERS_G7,
    hook: 'Game 7 of the 2000 West finals, and Portland had the Lakers in trouble. How far down?',
    topics: ['playoffs', 'comebacks', 'rivalries'],
    players: ['Kobe Bryant', "Shaquille O'Neal"],
    teams: ['Los Angeles Lakers', 'Portland Trail Blazers'],
    related: 'shaq-2000-finals',
  },
  // 2026-11-28
  {
    slug: 'shaq-2000-finals',
    example: SHAQ_2000_FINALS,
    hook: 'Shaq against Indiana in the 2000 Finals. What did he average?',
    topics: ['finals', 'scoring', 'mvp'],
    players: ["Shaquille O'Neal"],
    teams: ['Los Angeles Lakers'],
    related: 'lakers-blazers-2000-game-7',
  },
  // 2026-11-26
  {
    slug: 'iverson-2001-finals-game-1',
    example: IVERSON_GAME_1,
    hook: 'The 2001 Lakers lost one playoff game, to Allen Iverson. How many did he score?',
    topics: ['finals', 'scoring'],
    players: ['Allen Iverson'],
    teams: ['Philadelphia 76ers', 'Los Angeles Lakers'],
    related: 'shaq-2000-finals',
  },
  // 2026-11-28
  {
    slug: 'wade-2006-free-throws',
    example: WADE_FREE_THROWS,
    hook: 'Wade in Game 5 of the 2006 Finals. How much of his scoring came at the line?',
    topics: ['finals', 'shooting'],
    players: ['Dwyane Wade'],
    teams: ['Miami Heat', 'Dallas Mavericks'],
    related: 'nick-anderson-free-throws',
  },
  // 2026-11-26
  {
    slug: 'celtics-2008-wins',
    example: CELTICS_2008_WINS,
    hook: 'Boston traded for Kevin Garnett and Ray Allen in 2007. How many games did it win?',
    topics: ['teams'],
    players: ['Kevin Garnett', 'Ray Allen'],
    teams: ['Boston Celtics'],
    related: 'celtics-2008-clincher',
  },
  // 2026-12-03
  {
    slug: 'celtics-2008-clincher',
    example: CELTICS_2008_CLINCHER,
    hook: 'Boston closed out the Lakers in the 2008 Finals. What did Ray Allen and KG score together?',
    topics: ['finals', 'scoring', 'rivalries'],
    players: ['Ray Allen', 'Kevin Garnett'],
    teams: ['Boston Celtics', 'Los Angeles Lakers'],
    related: 'lakers-celtics-2010-game-7',
  },
  // 2026-11-27
  {
    slug: 'lakers-celtics-2010-game-7',
    example: LAKERS_CELTICS_G7,
    hook: 'Lakers and Celtics, Game 7 of the 2010 Finals. How many points did both teams score?',
    topics: ['finals', 'rivalries', 'scoring'],
    players: ['Kobe Bryant'],
    teams: ['Los Angeles Lakers', 'Boston Celtics'],
    related: 'ray-allen-2010-finals-threes',
  },
  // 2026-11-30
  {
    slug: 'ray-allen-2010-finals-threes',
    example: RAY_ALLEN_THREES,
    hook: 'Ray Allen got hot in Game 2 of the 2010 Finals. How many threes did he make?',
    topics: ['finals', 'shooting', 'records'],
    players: ['Ray Allen'],
    teams: ['Boston Celtics'],
    related: 'celtics-2008-clincher',
  },
  // 2026-11-29
  {
    slug: 'warriors-2016-team-threes',
    example: WARRIORS_TEAM_THREES,
    hook: 'The 2015–16 Warriors shot threes like no team before them. How many did they make?',
    topics: ['shooting', 'records', 'teams', 'modern'],
    players: ['Stephen Curry', 'Klay Thompson'],
    teams: ['Golden State Warriors'],
    related: 'warriors-2016-wins',
  },
  // 2026-11-30
  {
    slug: 'korver-2015-three-point-percentage',
    example: KORVER_THREES,
    hook: 'Kyle Korver with the 2014–15 Hawks. What percentage of his threes went in?',
    topics: ['shooting', 'modern'],
    players: ['Kyle Korver'],
    teams: ['Atlanta Hawks'],
    related: 'warriors-2016-team-threes',
  },
  // 2026-12-01
  {
    slug: 'lillard-thunder-buzzer-beater',
    example: LILLARD_WINNER,
    hook: 'Damian Lillard ended the 2019 series with OKC at the buzzer. How far out was the shot?',
    topics: ['playoffs', 'shooting', 'modern'],
    players: ['Damian Lillard'],
    teams: ['Portland Trail Blazers', 'Oklahoma City Thunder'],
    related: 'jimmy-butler-bucks-game-4',
  },
  // 2026-11-28
  {
    slug: 'giannis-2021-clincher-blocks',
    example: GIANNIS_BLOCKS,
    hook: 'Milwaukee won the 2021 title in Game 6. How many shots did Giannis block that night?',
    topics: ['finals', 'defense', 'mvp', 'modern'],
    players: ['Giannis Antetokounmpo'],
    teams: ['Milwaukee Bucks'],
    related: 'giannis-nba-cup-final',
  },
  // 2026-12-01
  {
    slug: 'luka-knicks-triple-double',
    example: LUKA_REBOUNDS,
    hook: 'Luka dropped a 60-point triple-double on the Knicks. How many rebounds did he have?',
    topics: ['records', 'rebounding', 'modern'],
    players: ['Luka Dončić'],
    teams: ['Dallas Mavericks', 'New York Knicks'],
    related: 'giannis-nba-cup-final',
  },
  // 2026-11-26
  {
    slug: 'jimmy-butler-bucks-game-4',
    example: BUTLER_GAME_4,
    hook: 'Eighth-seeded Miami against top-seeded Milwaukee in 2023. What did Butler score in Game 4?',
    topics: ['playoffs', 'scoring', 'modern'],
    players: ['Jimmy Butler'],
    teams: ['Miami Heat', 'Milwaukee Bucks'],
    related: 'giannis-2021-clincher-blocks',
  },
  // 2026-12-03
  {
    slug: 'jokic-murray-finals-game-3',
    example: JOKIC_REBOUNDS,
    hook: 'Jokić and Murray both had triple-doubles in Game 3 of the 2023 Finals. Jokić’s rebounds?',
    topics: ['finals', 'rebounding', 'mvp', 'modern'],
    players: ['Nikola Jokić', 'Jamal Murray'],
    teams: ['Denver Nuggets'],
    related: 'jimmy-butler-bucks-game-4',
  },
  // 2026-11-29
  {
    slug: 'giannis-nba-cup-final',
    example: GIANNIS_CUP,
    hook: 'Giannis had a triple-double to win the 2024 NBA Cup final. How many rebounds?',
    topics: ['rebounding', 'modern'],
    players: ['Giannis Antetokounmpo'],
    teams: ['Milwaukee Bucks', 'Oklahoma City Thunder'],
    related: 'giannis-2021-clincher-blocks',
  },
];

/**
 * Live links held from promotion (Studio export, preview card, search pages) until the date
 * shown, because a figure they print is an upcoming official answer about the same subject.
 * The links keep working (slugs are permanent; both were public before this hold), but nothing
 * new points people at them. promo.test.ts finds every such clash and requires a hold here.
 * Better: replace the clashing future question through the Question Factory, then drop the hold.
 * - dirk-perfect-free-throws: its prompt prints Wilt's 28 free throws; 2026-12-08 Q2 answer is 28.
 * - lebron-kyrie-game-5: its reveal prints 41 each; 2026-12-28 Q1 answer is 41.
 */
export const PROMO_HELD: Readonly<Record<string, string>> = {
  'dirk-perfect-free-throws': '2026-12-09',
  'lebron-kyrie-game-5': '2026-12-29',
};

/** True while a slug is held from promotion on this Eastern puzzle day (YYYY-MM-DD). */
export function promoHeld(slug: string, today: string): boolean {
  const until = Object.prototype.hasOwnProperty.call(PROMO_HELD, slug) ? PROMO_HELD[slug] : undefined;
  return until !== undefined && today < until;
}

/** The first-play home's preferred question. */
export const HOME_WARMUP: TeachingExample = PROMO_QUESTIONS[0]!.example;

/** The beta reused the Warriors prompt on its first day. Keep the demo outside today's five. */
export function homeIntroFor(questions: readonly Question[], today: string): TeachingExample | null {
  for (const slug of ['warriors-2016-wins', 'kobe-record-threes']) {
    const p = promoBySlug(slug);
    if (!p || promoHeld(slug, today)) continue;
    const demo = p.example.question;
    if (!questions.some((q) => q.id === demo.id || q.prompt === demo.prompt)) return p.example;
  }
  return null;
}

/** The only slug shape a question link may carry (lowercase words and hyphens, at most 60 characters). */
export const PROMO_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+){0,7}$/;

/** The promo question for a slug, or null for anything malformed, unknown or retired. */
export function promoBySlug(raw: string | null | undefined): PromoQuestion | null {
  if (typeof raw !== 'string' || raw.length > 60) return null;
  const slug = raw.trim().toLowerCase();
  if (!PROMO_SLUG.test(slug)) return null;
  return PROMO_QUESTIONS.find((p) => p.slug === slug) ?? null;
}
