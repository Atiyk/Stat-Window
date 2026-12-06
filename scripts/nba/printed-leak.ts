/**
 * Printed-figure leak scan: is an upcoming daily answer already printed somewhere a
 * player can read it before that day?
 *
 * Exposures are the player-visible text of every day file (prompt, context, note, fun
 * facts, chart title, labels and values, the revealed answer, and the V7 reveal story with its
 * comparison bars), dated by that day (a story also counts against later slots that day),
 * plus always-visible text: the in-app guide and link-only promo questions
 * (src/content/teaching.ts, promo.ts) and the public quiz pages (public/*.html).
 *
 * A question leaks when, in one clause that names one of its subjects (a player's
 * surname or full name; a team's name only when the question has no player), an
 * exposure dated strictly before its day prints:
 *   direct      the answer itself, as a number;
 *   score       a game score a–b whose sum or margin is the answer;
 *   percent     (percentage questions) x of a y printed in the same clause, or of a y
 *               printed in the question's own prompt, rounds to the answer.
 * An exposure that belongs to a question about the same player is matched clause by
 * clause even when that clause does not repeat the name ("built on 11 threes").
 *
 * V7 fix (critic E-07): exposures and targets carry their facts.json relation (player, franchise,
 * season). Text belonging to a question about the same player, or the same franchise in the same
 * season, is matched in every clause whatever its wording ("They went 17–0", "Miami won 27
 * straight", "drafted him 27th"): any figure equal to the answer counts, whatever noun follows it,
 * and so does a record that, subtracted from a total record printed earlier for the same
 * relation (or in the question's own prompt), leaves the answer (72–10 minus "39–2 at home" = 33).
 * Everywhere, ordinals count as numbers, a team is also named by its city ("Atlanta"), and a game
 * figure ("17 games") counts against a wins or losses answer.
 *
 * Reviewed coincidences go in printed-leak-waivers.json as "<question id>@<source>", one entry per
 * source (V7: no "@*" wildcards, so a new exposure such as a story is never waived unseen).
 * Not covered: arithmetic over three or more numbers (e.g. 169 + 147 − 100).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type Exposure = {
  /** e.g. "day:2026-11-17#Q3", "teaching:reference", "promo:dirk-perfect-free-throws", "public:nba-trivia.html#slug" */
  src: string;
  /** The puzzle day this text is first visible; '' means always visible. */
  date: string;
  /** Subjects of the question this text belongs to, if any. */
  subjects: string[];
  texts: string[];
  /** Chart bars ("Kobe '06 81"): always matched by name, never through the question's subjects. */
  labels?: string[];
  /**
   * V7: the slot (1-5) of a reveal story on its own day. A story is read after its own answer but
   * before the rest of that day's questions, so it also counts against later slots of `date`.
   */
  slot?: number;
  /** facts.json relation of the question this text belongs to (V7 fix). */
  rel?: Rel;
};

/** A question's facts.json relation: who and which team-season it is about. */
export type Rel = { player: string | null; franchise: string | null; season: string | null };
/** Same player, or same franchise in the same season. */
export const related = (a?: Rel, b?: Rel): boolean =>
  !!a && !!b && ((!!a.player && a.player === b.player) || (!!a.franchise && !!a.season && a.franchise === b.franchise && a.season === b.season));

export type Target = {
  id: string;
  date: string;
  slot: number;
  answer: number;
  step: number;
  percent: boolean;
  /** The question's unit, e.g. "points per game". */
  unit: string;
  prompt: string;
  subjects: string[];
  rel?: Rel;
};

export type Hit = { id: string; date: string; slot: number; answer: number; src: string; why: string; clause: string };

type QuestionLike = {
  id: string;
  prompt: string;
  context?: string;
  note?: string;
  answer: number;
  step: number;
  unit: { singular: string; plural: string };
  funFacts?: { text: string }[];
  chart?: { title: string; points: { label: string; value: number | null }[] };
  meta?: { subjects?: string[] };
  story?: { text: string; compare?: { label: string; value: number }[] | undefined } | undefined;
};
type DayLike = { date: string; questions: QuestionLike[] };

/** Player-visible text of one question, including its revealed answer. */
export function questionTexts(q: QuestionLike): string[] {
  const out = [q.prompt, q.context ?? '', q.note ?? '', `${q.prompt} Answer: ${q.answer}.`];
  for (const f of q.funFacts ?? []) out.push(f.text);
  if (q.chart) out.push(q.chart.title);
  return out.filter((t) => t.trim());
}

/**
 * V7: the reveal story's visible text, and each comparison bar as a "label value" line. Bars are
 * text, not labels: a bar on a question about the same player counts without naming him.
 */
export const storyTexts = (q: QuestionLike): string[] =>
  q.story ? [q.story.text, ...(q.story.compare ?? []).map((c) => `${c.label} ${c.value}`)] : [];

/** Chart bars as "label value" lines (the hidden bar has no value). */
export const chartLabels = (q: QuestionLike): string[] => (q.chart?.points ?? []).filter((p) => p.value !== null).map((p) => `${p.label} ${p.value}`);

const isPercent = (q: Pick<QuestionLike, 'unit'>) => /percent|%/.test(`${q.unit.singular} ${q.unit.plural}`);

export function dayExposures(days: DayLike[], relOf: (id: string) => Rel | undefined = () => undefined): { exposures: Exposure[]; targets: Target[] } {
  const exposures: Exposure[] = [];
  const targets: Target[] = [];
  for (const d of days)
    d.questions.forEach((q, i) => {
      const subjects = q.meta?.subjects ?? [];
      const rel = relOf(q.id);
      const r = rel ? { rel } : {};
      exposures.push({ src: `day:${d.date}#Q${i + 1}`, date: d.date, subjects, texts: questionTexts(q), labels: chartLabels(q), ...r });
      if (q.story) exposures.push({ src: `story:${d.date}#Q${i + 1}`, date: d.date, slot: i + 1, subjects, texts: storyTexts(q), ...r });
      targets.push({ id: q.id, date: d.date, slot: i + 1, answer: q.answer, step: q.step, percent: isPercent(q), unit: q.unit.plural, prompt: q.prompt, subjects, ...r });
    });
  return { exposures, targets };
}

/**
 * Reveal text only (note, fun facts, story and its bars), as exposures dated by their day: what a
 * player reads after answering. Survival holds a reserve fact whose answer this prints (critic E-12).
 */
export function revealExposures(days: DayLike[], relOf: (id: string) => Rel | undefined = () => undefined): Exposure[] {
  return days.flatMap((d) =>
    d.questions.map((q, i): Exposure => {
      const rel = relOf(q.id);
      return { src: `reveal:${d.date}#Q${i + 1}`, date: d.date, subjects: q.meta?.subjects ?? [], texts: [q.note ?? '', ...(q.funFacts ?? []).map((f) => f.text), ...storyTexts(q)].filter((t) => t.trim()), ...(rel ? { rel } : {}) };
    }),
  );
}

const decode = (s: string) =>
  s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
/** Visible text; block ends and table rows become clause breaks, links are dropped. */
const strip = (h: string) =>
  decode(
    h
      .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, ' ')
      .replace(/<\/(p|li|h\d|tr|caption|summary|div|section|header|footer|td|th)>/g, '. ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Quiz items and the remaining body text of the public HTML pages. */
export function htmlExposures(dir: string): Exposure[] {
  const out: Exposure[] = [];
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.html')).sort()) {
    const html = readFileSync(join(dir, name), 'utf8');
    const item = /<li id="([^"]+)" class="quiz-q"[\s\S]*?<\/li>/g;
    for (const m of html.matchAll(item)) out.push({ src: `public:${name}#${m[1]}`, date: '', subjects: [], texts: [strip(m[0])] });
    out.push({ src: `public:${name}`, date: '', subjects: [], texts: [strip(html.replace(item, ' '))] });
  }
  return out;
}

type ExampleLike = { id: string; question: QuestionLike; why?: string };
export function exampleExposure(src: string, e: ExampleLike, extra: string[] = [], rel?: Rel): Exposure {
  return { ...(rel ? { rel } : {}), src, date: '', subjects: e.question.meta?.subjects ?? [], texts: [...questionTexts(e.question), ...storyTexts(e.question), e.why ?? '', ...extra].filter(Boolean), labels: chartLabels(e.question) };
}

/** Clauses: sentences, and the parts of a "label · label" context line. */
export function clauses(text: string): string[] {
  return text.split(/(?<=[.;!?])\s+|\s·\s|\s\|\s/).map((c) => c.trim()).filter(Boolean);
}

const MONTH = '(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan\\.|Feb\\.|Dec\\.|Nov\\.)';
/** Season labels, decades, game numbers, ordinals, dates and '93-style years: never a figure. */
const MASK_PARTS = [`\\b\\d+[–-]\\d+(?:\\s+[\\w-]+)?\\s+run\\b`, `\\b\\d{4}s?[–-]\\d{2,4}s?\\b`, `\\b(?:Game|Games|No\\.|Q|game|games)\\s+\\d+\\b`, `\\b${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?\\b`, `['’]\\d{2}\\b`];
const MASK = new RegExp([...MASK_PARTS, `\\b\\d+(?:st|nd|rd|th)\\b`].join('|'), 'g');
/** The leak scan reads ordinals ("27th overall", "his 42nd") as numbers (V7 fix). */
const MASK_KEEP_ORDINALS = new RegExp(MASK_PARTS.join('|'), 'g');

/**
 * Numbers printed in a clause. Season labels (1961–62), game numbers (Game 5), ordinals and
 * dates are dropped, and so are four-digit years.
 */
export function numbersIn(clause: string): number[] {
  return figuresIn(clause).map((f) => f.n);
}

const NOUNS: [RegExp, string][] = [
  [/^(points?|pts)\b/, 'point'], [/^(rebounds?|boards)\b/, 'rebound'], [/^assists?\b/, 'assist'],
  [/^(threes?|three-pointers?|3-pointers?)\b/, 'three'], [/^(free throws?|free-throw)/, 'free throw'],
  [/^(wins?|victories)\b/, 'win'], [/^loss(es)?\b/, 'loss'], [/^games?\b/, 'game'], [/^minutes?\b/, 'minute'],
  [/^seconds?\b/, 'second'], [/^steals?\b/, 'steal'], [/^blocks?\b/, 'block'], [/^seasons?\b/, 'season'],
  [/^(years?|-year-old)\b/, 'year'], [/^turnovers?\b/, 'turnover'], [/^(feet|foot|-foot)\b/, 'foot'],
  [/^(%|percent)/, 'percent'], [/^titles?\b/, 'title'], [/^triple-doubles?\b/, 'triple-double'], [/^fans\b/, 'fan'],
];
/** The stat noun printed right after a number ("28 free throws" -> "free throw"), if any. */
export function nounAfter(rest: string): string | null {
  const t = rest.replace(/^-/, '').replace(/^\s*(?:(?:straight|consecutive|total|more|fewer|of his|of their|career|playoff|regular-season|single-game|first-half|second-half|fourth-quarter|NBA-record|record)\s+)*/i, '').toLowerCase();
  for (const [re, noun] of NOUNS) if (re.test(t)) return noun;
  return null;
}
/** Numbers in a clause with the stat noun that follows each (see numbersIn for what is dropped). */
export function figuresIn(clause: string, { ordinals = false } = {}): { n: number; noun: string | null }[] {
  const masked = clause.replace(ordinals ? MASK_KEEP_ORDINALS : MASK, (m) => ' '.repeat(m.length));
  const out: { n: number; noun: string | null }[] = [];
  for (const m of masked.matchAll(/(?<![\w.,])\d{1,3}(?:,\d{3})+(?:\.\d+)?|(?<![\w.,])\d+(?:\.\d+)?/g)) {
    const n = Number(m[0].replace(/,/g, ''));
    if (Number.isInteger(n) && n >= 1900 && n <= 2030) continue;
    const after = masked.slice(m.index! + m[0].length).replace(/^(?:st|nd|rd|th)\b/, '');
    out.push({ n, noun: nounAfter(after) });
  }
  return out;
}
const unitNouns = (unit: string) => {
  const set = new Set(NOUNS.filter(([re]) => unit.toLowerCase().split(/\s+/).some((w, i, ws) => re.test(ws.slice(i).join(' ')))).map(([, n]) => n));
  // "won 17 games" prints a 17-win answer (V7 fix).
  if (set.has('win') || set.has('loss')) set.add('game');
  return set;
};

/** Win–loss records "a–b" in a clause (season labels dropped); at most a full season plus playoffs. */
export function recordsIn(clause: string): [number, number][] {
  return [...clause.replace(/\b\d{4}[–-]\d{2,4}\b/g, ' ').matchAll(/(?<![\w.])(\d{1,3})[–-](\d{1,3})(?!\w|\.\d)/g)]
    .map((m): [number, number] => [Number(m[1]), Number(m[2])])
    .filter(([w, l]) => w + l <= 110);
}

/** Game scores "a–b" (en dash or hyphen) in a clause. */
export function scoresIn(clause: string): [number, number][] {
  return [...clause.replace(/\b\d{4}[–-]\d{2,4}\b/g, ' ').matchAll(/(?<![\w.])(\d{2,3})[–-](\d{2,3})(?!\w|\.\d)/g)].map((m) => [Number(m[1]), Number(m[2])]);
}

const TEAM_WORDS = /\b(Hawks|Celtics|Nets|Hornets|Bulls|Cavaliers|Mavericks|Nuggets|Pistons|Warriors|Rockets|Pacers|Clippers|Lakers|Grizzlies|Heat|Bucks|Timberwolves|Pelicans|Knicks|Thunder|Magic|76ers|Suns|Trail Blazers|Kings|Spurs|Raptors|Jazz|Wizards|SuperSonics|Sonics|Royals|Bullets)$/;

/** First names that stand alone for a player in our copy ("Wilt's 100", "Kobe's 81"). */
const MONONYMS = new Set(['wilt', 'kobe', 'lebron', 'shaq', 'steph', 'kareem', 'giannis', 'luka', 'klay', 'hakeem', 'dirk', 'kawhi', 'draymond', 'jokić', 'oscar']);

/** Lower-case keys a clause must contain to be about one of these subjects. */
export function subjectKeys(subjects: string[]): string[] {
  const players = subjects.filter((s) => !TEAM_WORDS.test(s));
  const keys = new Set<string>();
  if (players.length) {
    for (const p of players) {
      keys.add(p.toLowerCase());
      const first = p.split(/\s+/)[0]!.toLowerCase();
      if (MONONYMS.has(first)) keys.add(first);
      const last = p.split(/\s+/).at(-1)!;
      if (last.length >= 4) keys.add(last.toLowerCase());
    }
  } else {
    for (const t of subjects) {
      keys.add(t.toLowerCase());
      const nick = TEAM_WORDS.exec(t)![1]!;
      keys.add(nick.toLowerCase());
      // The city or region alone names the team too ("Atlanta went 17–0").
      const city = t.slice(0, t.length - nick.length).trim();
      if (city) keys.add(city.toLowerCase());
    }
  }
  return [...keys];
}

const nameRes = new Map<string, RegExp>();
const nameRe = (k: string) => {
  let re = nameRes.get(k);
  if (!re) nameRes.set(k, (re = new RegExp(`(^|[^a-z])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z])`)));
  return re;
};
const names = (clause: string, keys: string[]) => {
  const c = clause.toLowerCase();
  return keys.some((k) => nameRe(k).test(c));
};
const players = (subjects: string[]) => new Set(subjects.filter((s) => !TEAM_WORDS.test(s)));

/** Smallest answer that counts as a "direct" print; 1–3 appear in nearly every clause. */
export const MIN_DIRECT = 4;

export function scan(targets: Target[], exposures: Exposure[], waivers: Record<string, string> = {}): Hit[] {
  const hits: Hit[] = [];
  // Clauses and their win–loss records, split once per exposure.
  const split = new Map(exposures.map((e) => [e, e.texts.flatMap(clauses).map((c) => ({ c, records: recordsIn(c) }))]));
  const everyone = [...new Set(targets.flatMap((t) => [...players(t.subjects)]))];
  for (const t of targets) {
    const keys = subjectKeys(t.subjects);
    const mine = players(t.subjects);
    const others = subjectKeys(everyone.filter((p) => !mine.has(p))).filter((k) => !keys.includes(k));
    const units = unitNouns(t.unit);
    const near = (x: number) => Math.abs(x - t.answer) < Math.max(t.step, 1e-9) / 2;
    const promptNums = t.percent ? numbersIn(t.prompt) : [];
    const visible = (e: Exposure) => !(e.date && (e.date > t.date || (e.date === t.date && !(e.slot !== undefined && e.slot < t.slot))));
    // Total records printed for this relation before the day, or in the question's own prompt.
    // Total records (a season or more) printed before the day for this relation or naming this
    // subject ("a year after going 72–10"), or in the question's own prompt.
    const totals = [
      ...recordsIn(t.prompt),
      ...exposures.filter((e) => visible(e)).flatMap((e) => split.get(e)!.filter((x) => x.records.length && (related(e.rel, t.rel) || names(x.c, keys))).flatMap((x) => x.records)),
    ].filter(([W, L]) => W + L >= 40);
    // A record's figures ("16–19") count only against a wins, losses or games answer.
    const recordUnit = units.size === 0 || units.has('game');
    for (const e of exposures) {
      // Visible only from its day on; a story also before the later questions of its own day.
      if (!visible(e)) continue;
      if (waivers[`${t.id}@${e.src}`]) continue;
      // Text of a question about the same player counts even when a clause omits the name,
      // unless the clause is about another player.
      const samePlayer = [...players(e.subjects)].some((p) => mine.has(p));
      // V7 fix: text of a question with the same facts.json player or team-season counts in every clause.
      const linkedText = related(e.rel, t.rel);
      const check = (c: string, byName: boolean) => {
        // Chart bars name other players and teams: they are always matched by name.
        const linked = linkedText && byName;
        if (!linked && !names(c, keys) && !(byName && samePlayer && !names(c, others))) return;
        const figures = figuresIn(c, { ordinals: true });
        const nums = figures.map((f) => f.n);
        const why: string[] = [];
        // "28 free throws" does not print a 28-point answer; a bare 28 or "28 points" does. On linked
        // text any noun counts ("17 games" in a story about the same team-season).
        const records = recordsIn(c);
        const inRecord = new Set(recordUnit ? [] : records.flat());
        if (t.answer >= MIN_DIRECT && figures.some((f) => f.n === t.answer && !inRecord.has(f.n) && (linked || !f.noun || units.has(f.noun)))) why.push('direct');
        if (linked && recordUnit && t.answer >= MIN_DIRECT)
          for (const [w, l] of records.filter(([w, l]) => w + l >= 10))
            for (const [W, L] of totals)
              if (W + L > w + l && W >= w && L >= l && (W - w === t.answer || L - l === t.answer)) why.push(`record difference ${W}–${L} − ${w}–${l}`);
        for (const [a, b] of scoresIn(c)) {
          if (a + b === t.answer && t.answer >= 10) why.push(`score sum ${a}–${b}`);
          if (Math.abs(a - b) === t.answer && t.answer >= 5) why.push(`score margin ${a}–${b}`);
        }
        if (t.percent) {
          const pct = (x: number, y: number) => y > 0 && x < y && near((100 * x) / y);
          for (const x of nums) {
            for (const y of nums) if (x !== y && pct(x, y)) why.push(`percent ${x}/${y}`);
            for (const y of promptNums) if (pct(x, y)) why.push(`percent ${x} of the prompt's ${y}`);
          }
        }
        if (why.length) hits.push({ id: t.id, date: t.date, slot: t.slot, answer: t.answer, src: e.src, why: [...new Set(why)].join(', '), clause: c.slice(0, 200) });
      };
      for (const { c } of split.get(e)!) check(c, true);
      for (const label of e.labels ?? []) check(label, false);
    }
  }
  return hits;
}

export const formatHit = (h: Hit) => `${h.date} Q${h.slot} ${h.id} (answer ${h.answer}) <- ${h.src}: ${h.why} :: "${h.clause}"`;
