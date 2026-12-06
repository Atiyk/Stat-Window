/**
 * Printed-figure leak gate: no upcoming daily answer may already be printed, in a clause about
 * the same player or team, in an earlier day's visible text, the in-app guide, a link-only promo
 * question or a public quiz page. See printed-leak.ts for the rules; reviewed coincidences are
 * waived in printed-leak-waivers.json with a reason.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { puzzleDay } from '../../src/engine/daily.ts';
import { clauses, dayExposures, exampleExposure, formatHit, numbersIn, scan, subjectKeys, type Exposure, type Target } from './printed-leak.ts';
import { realInputs } from './printed-leak-inputs.ts';

const WAIVERS = JSON.parse(readFileSync(join(import.meta.dirname, 'printed-leak-waivers.json'), 'utf8')) as Record<string, string>;

const target = (t: Partial<Target>): Target => ({ id: 'q', date: '2026-12-08', slot: 2, answer: 28, step: 1, percent: false, unit: 'points', prompt: '', subjects: ['Wilt Chamberlain'], ...t });
const exposure = (text: string, e: Partial<Exposure> = {}): Exposure => ({ src: 'x', date: '', subjects: [], texts: [text], ...e });

describe('printed-leak scanner', () => {
  it('flags the original 12-08 Q2 leak: the guide prints Wilt’s 28 free throws, and 28 of 100 is the 28% answer', () => {
    const t = target({ id: 'nba-wilt62-100-ft-share-v5', percent: true, prompt: "What share of Wilt Chamberlain's 100 points came from free throws?", subjects: ['Wilt Chamberlain', 'Golden State Warriors'] });
    const hits = scan([t], [exposure('Wilt Chamberlain made 28 free throws in his 100-point game. In the 2011 West finals, how many did Dirk Nowitzki make?', { src: 'teaching:reference' })]);
    // "28 free throws" is not a bare 28%: the hit is the derivation 28 of the prompt's 100.
    expect(hits.map((h) => h.why).join(' ')).toMatch(/percent 28 of the prompt's 100/);
    expect(scan([t], [exposure('Wilt made 28.', { src: 'teaching:reference' })])[0]!.why).toMatch(/direct/);
  });
  it('ignores an earlier exposure dated on or after the question’s day, and a clause about someone else', () => {
    const t = target({});
    expect(scan([t], [exposure('Wilt made 28.', { date: '2026-12-08' })])).toEqual([]);
    expect(scan([t], [exposure('Dirk Nowitzki made 28 free throws.')])).toEqual([]);
    expect(scan([t], [exposure('Wilt made 28.', { date: '2026-12-07' })])).toHaveLength(1);
  });
  it('matches a same-player question’s clause that omits the name, and game-score sums and margins', () => {
    const klay = target({ answer: 11, unit: 'three-pointers', subjects: ['Klay Thompson', 'Golden State Warriors'] });
    expect(scan([klay], [exposure('A series high, built on a playoff-record 11 threes.', { subjects: ['Klay Thompson'] })])).toHaveLength(1);
    // ... but not one about another player, nor a figure with a different stat noun.
    const curry = target({ id: 'curry', subjects: ['Stephen Curry'] });
    expect(scan([klay, curry], [exposure('Curry hit 11 threes.', { subjects: ['Klay Thompson'] })]).filter((h) => h.id === 'q')).toHaveLength(0);
    expect(scan([klay], [exposure('Klay played 11 minutes.')])).toHaveLength(0);
    const margin = target({ answer: 22, subjects: ['Boston Celtics'] });
    expect(scan([margin], [exposure('The Celtics won 131–109.')])[0]!.why).toMatch(/score margin/);
  });
  it('uses the prompt’s own figure as a percentage denominator (01-15 Curry: 54 of 105)', () => {
    const t = target({ answer: 51, percent: true, prompt: "What share of Golden State's 105 did Curry score?", subjects: ['Stephen Curry'] });
    expect(scan([t], [exposure('Curry scored 54 at the Garden.')])[0]!.why).toMatch(/percent 54 of the prompt's 105/);
  });
  it('reads numbers without season labels, game numbers, dates or years', () => {
    expect(numbersIn("In Game 5 of the 1993 Finals on June 2, the 2015–16 team scored 1,412 in '93 and 41.0.")).toEqual([1412, 41]);
    expect(numbersIn('the 1950s–60s Celtics on October 29, 2018, his 3rd title')).toEqual([]);
    expect(clauses('A · B. C')).toEqual(['A', 'B.', 'C']);
    expect(subjectKeys(['Wilt Chamberlain', 'Golden State Warriors'])).toEqual(['wilt chamberlain', 'wilt', 'chamberlain']);
    expect(subjectKeys(['Boston Celtics'])).toEqual(['boston celtics', 'celtics', 'boston']);
  });
  it('V7: a reveal story and its comparison bars are exposures, dated by the story’s own day', () => {
    type St = { kind: string; text: string; compare?: { label: string; value: number; answer?: boolean }[]; source: unknown };
    const q = (id: string, answer: number, subjects: string[], story?: St) => ({
      id, prompt: `Prompt for ${id}?`, answer, step: 1, unit: { singular: 'three', plural: 'threes' }, meta: { subjects }, ...(story ? { story } : {}),
    });
    const source = { name: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/X', quote: 'a verified supporting excerpt' };
    const klay = ['Klay Thompson', 'Golden State Warriors'];
    // Story text: Klay's 11 printed on 12-04 spoils a later Klay question answered 11.
    const byText = dayExposures([
      { date: '2026-12-04', questions: [q('a', 37, klay, { kind: 'record', text: 'Klay later hit 11 threes in a West finals game.', source })] },
      { date: '2027-01-07', questions: [q('b', 11, klay)] },
    ]);
    expect(scan(byText.targets, byText.exposures).map((h) => `${h.id}<-${h.src}:${h.why}`)).toEqual(['b<-story:2026-12-04#Q1:direct']);
    // Comparison bars: a bar naming the subject prints the later answer, even when the text does not.
    const bars = { kind: 'comparison', text: 'Only a handful of players have ever made this many in a game.', source,
      compare: [{ label: 'This game', value: 37, answer: true }, { label: "Klay '16 WCF", value: 11 }] };
    const byBar = dayExposures([
      { date: '2026-12-04', questions: [q('a', 37, ['Stephen Curry'], bars)] },
      { date: '2027-01-07', questions: [q('b', 11, klay)] },
    ]);
    expect(scan(byBar.targets, byBar.exposures).map((h) => h.id)).toEqual(['b']);
    // A bar about the same player as its own question needs no name to count.
    const unnamed = { ...bars, compare: [{ label: 'That night', value: 37, answer: true }, { label: 'His playoff high', value: 11 }] };
    const same = dayExposures([
      { date: '2026-12-04', questions: [q('a', 37, klay, unnamed)] },
      { date: '2027-01-07', questions: [q('b', 11, klay)] },
    ]);
    expect(scan(same.targets, same.exposures).map((h) => h.id)).toEqual(['b']);
    // Score arithmetic in a story is modelled like any other text.
    const margin = target({ id: 'm', answer: 22, date: '2027-01-07', subjects: ['Boston Celtics'] });
    const scored = dayExposures([{ date: '2026-12-04', questions: [q('a', 37, ['Boston Celtics'], { kind: 'context', text: 'The Celtics had won the opener 131–109.', source })] }]);
    expect(scan([margin], scored.exposures)[0]!.why).toMatch(/score margin/);
  });
  it('V7: a story also spoils a LATER question on its own day, never an earlier one', () => {
    const source = { name: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/X', quote: 'a verified supporting excerpt' };
    const q = (id: string, answer: number, story?: { kind: string; text: string; source: unknown }) => ({
      id, prompt: `Prompt for ${id}?`, answer, step: 1, unit: { singular: 'point', plural: 'points' }, meta: { subjects: ['Wilt Chamberlain'] }, ...(story ? { story } : {}),
    });
    const story = { kind: 'context', text: 'Wilt also scored 50 a night that season.', source };
    const early = dayExposures([{ date: '2026-12-10', questions: [q('one', 30, story), q('two', 31), q('three', 50)] }]);
    expect(scan(early.targets, early.exposures).map((h) => `${h.id}<-${h.src}`)).toEqual(['three<-story:2026-12-10#Q1']);
    const late = dayExposures([{ date: '2026-12-10', questions: [q('one', 50), q('two', 31), q('three', 30, story)] }]);
    expect(scan(late.targets, late.exposures)).toEqual([]);
  });
  it('V7: a promo or guide example’s story is always visible', () => {
    const source = { name: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/X', quote: 'a verified supporting excerpt' };
    const e = exampleExposure('promo:x', { id: 'x', question: { id: 'x', prompt: 'Prompt?', answer: 37, step: 1, unit: { singular: 'point', plural: 'points' }, meta: { subjects: ['Wilt Chamberlain'] },
      story: { kind: 'record', text: 'Wilt went on to score 28 at the line that night.', source } } as never });
    expect(scan([target({})], [e]).map((h) => h.src)).toEqual(['promo:x']);
  });
  it('honours a reviewed waiver', () => {
    expect(scan([target({ id: 'q' })], [exposure('Wilt made 28.', { src: 's' })], { 'q@s': 'reviewed' })).toEqual([]);
    // V7 (V6 F-04): wildcards are gone; each waiver names one source.
    expect(scan([target({ id: 'q' })], [exposure('Wilt made 28.', { src: 's' })], { 'q@*': 'reviewed' })).toHaveLength(1);
  });
});

describe('printed-leak relations (V7 fix: critic E-07)', () => {
  // The critic's crafted inputs: a later Hawks 2014-15 question answered 17 (January wins).
  const hawks = { player: null, franchise: 'ATL', season: '2014-15' };
  const jan = target({ id: 'nba-hawks15-january-wins', date: '2027-01-14', slot: 1, answer: 17, unit: 'wins', subjects: ['Atlanta Hawks'], rel: hawks });
  const story = (text: string, rel: Exposure['rel'], subjects: string[] = ['Atlanta Hawks']) => exposure(text, { src: 'story:2026-12-15#Q1', date: '2026-12-15', slot: 1, subjects, rel });
  it('a pronoun-only sentence on a same team-season question prints the answer', () => {
    expect(scan([jan], [story('They went 17–0 in January, unbeaten for a full calendar month.', hawks)]).map((h) => h.why)).toEqual(['direct']);
  });
  it('a city name or a different stat noun still counts', () => {
    expect(scan([jan], [exposure('Atlanta went 17–0 that January.')])).toHaveLength(1);
    expect(scan([jan], [exposure('The Hawks won 17 games in January.')])).toHaveLength(1);
    expect(scan([jan], [story('That winter the team won 17 games in a row.', hawks)])).toHaveLength(1);
  });
  it('ordinals are numbers: "drafted 27th overall" answers a 27th-pick question', () => {
    const rodman = { player: 'Dennis Rodman', franchise: 'DET', season: '1985-86' };
    const draft = target({ id: 'nba-rodman86-draft', date: '2027-01-12', answer: 27, unit: 'overall pick', subjects: ['Dennis Rodman'], rel: rodman });
    expect(scan([draft], [exposure('Rodman was drafted 27th overall.')])).toHaveLength(1);
    // Same player through facts.json, any season: no name needed.
    expect(scan([draft], [story('Detroit had drafted him 27th overall.', { player: 'Dennis Rodman', franchise: 'CHI', season: '1997-98' }, ['Dennis Rodman'])])).toHaveLength(1);
    const td = target({ id: 'nba-westbrook17-td', date: '2027-01-01', answer: 42, unit: 'triple-doubles', subjects: ['Russell Westbrook'], rel: { player: 'Russell Westbrook', franchise: 'OKC', season: '2016-17' } });
    expect(scan([td], [story('It was his 42nd of the season.', { player: 'Russell Westbrook', franchise: 'OKC', season: '2016-17' }, ['Russell Westbrook'])])).toHaveLength(1);
  });
  it('a record difference against a total printed earlier is an arithmetic leak (72-10 minus 39-2 home = 33 road)', () => {
    const bulls = { player: null, franchise: 'CHI', season: '1995-96' };
    const road = target({ id: 'nba-bulls96-road-wins', date: '2026-12-23', answer: 33, unit: 'wins', subjects: ['Chicago Bulls'], rel: bulls });
    const exps = [exposure('How many games did the 72–10 Bulls win at home?', { src: 'day:2026-12-22#Q1', date: '2026-12-22', subjects: ['Chicago Bulls'], rel: bulls }), story('They went 39–2 at the United Center.', bulls, ['Chicago Bulls'])];
    expect(scan([road], exps).map((h) => h.why).join(' ')).toMatch(/record difference 72–10 − 39–2/);
  });
  it('stays quiet on another team-season, another player, and an unrelated unnamed clause', () => {
    expect(scan([jan], [story('They went 17–0 in January.', { player: null, franchise: 'ATL', season: '2015-16' })])).toEqual([]);
    expect(scan([jan], [exposure('They went 17–0 in January.')])).toEqual([]);
    expect(scan([jan], [exposure('The Celtics won 17 games in January.')])).toEqual([]);
  });
});

describe('printed-leak gate on the real calendar', () => {
  const today = puzzleDay(new Date());
  const { targets, exposures } = realInputs();
  // Unpublished answers: later days, and today's live day (a player may not have played it yet).
  const future = targets.filter((t) => t.date >= today);
  it('no upcoming answer is printed before its day (waivers reviewed in printed-leak-waivers.json)', () => {
    const hits = scan(future, exposures, WAIVERS);
    expect(hits.map(formatHit)).toEqual([]);
  });
  it('an OPEN waiver (a real leak not yet fixed) expires the day before its question is played', () => {
    for (const [key, reason] of Object.entries(WAIVERS)) {
      const open = /^OPEN until (\d{4}-\d{2}-\d{2}):/.exec(reason);
      if (!open) continue;
      const t = targets.find((x) => x.id === key.split('@')[0]);
      if (t) expect(open[1]! < t.date, `${key}: deadline must be before ${t.date}`).toBe(true);
      expect(today < open[1]!, `${key} is past its deadline ${open[1]}: replace the question`).toBe(true);
    }
  });
  it('every waiver names a real question, says why, and is still needed', () => {
    const unwaived = scan(future, exposures);
    for (const [key, reason] of Object.entries(WAIVERS)) {
      expect(reason.trim().length, key).toBeGreaterThan(10);
      const [id] = key.split('@');
      // A waiver for a question already played is harmless; one for a future question must match a hit.
      if (future.some((t) => t.id === id)) expect(unwaived.some((h) => `${h.id}@${h.src}` === key), `stale waiver ${key}`).toBe(true);
    }
  });
  it('no waiver is a wildcard, and no waiver covers a reveal story (V7: a story that prints an answer is rewritten)', () => {
    for (const key of Object.keys(WAIVERS)) {
      expect(key, key).toMatch(/^[a-z0-9-]+@(day|story|teaching|promo|public):\S+$/);
      expect(key.split('@')[1], key).not.toMatch(/^story:|\*/);
    }
  });
});
