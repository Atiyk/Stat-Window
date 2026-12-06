import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PROMO_QUESTIONS } from '../../src/content/promo';
import { checkSubject, dayAfter, keyTokens as normalizeTokens, SPOILER_RULE, type CheckDay } from './spoiler-check';

const day = (date: string, questions: CheckDay['questions']): CheckDay => ({ date, questions });
const q = (prompt: string, subjects: string[] = [], context = '') => ({ prompt, context, meta: { subjects } });

const DAYS: CheckDay[] = [
  day('2026-12-04', [q('Kobe Bryant scored 81 in 2006. How many after halftime?', ['Kobe Bryant', 'Los Angeles Lakers'])]),
  day('2026-12-05', [q('How many threes did Kobe make in his record game?', ['Kobe Bryant'])]),
  day('2026-12-16', [q('Kobe Bryant scored 81 in a January 2006 game. How many in his final game?', ['Kobe Bryant', 'Los Angeles Lakers'])]),
  day('2027-01-11', [q('Kobe Bryant scored 81 in 2006. How many did Donovan Mitchell score?', ['Donovan Mitchell', 'Cleveland Cavaliers'])]),
  day('2027-01-17', [
    q('How many points did Luka Dončić score against Atlanta?', ['Luka Dončić', 'Dallas Mavericks'], 'Mavericks at Hawks · January 2024'),
    q('What percent of his shots did Kobe Bryant make in Game 7?', ['Kobe Bryant', 'Los Angeles Lakers']),
  ]),
  day('2027-01-20', [q('How many assists did John Stockton average in 1990?', ['John Stockton', 'Utah Jazz'])]),
];

describe('spoiler check (today and upcoming official days)', () => {
  it('flags a subject that upcoming days are about, with only a count, the last affected day and a fixed rule', () => {
    const r = checkSubject('Kobe 81', { days: DAYS, today: '2026-12-05', promos: [] });
    expect(r.clear).toBe(false);
    // 12-05 (today, still being played), 12-16, 01-11 (prompt names Kobe), 01-17 (one question about Kobe); not 12-04 (past).
    expect(r.upcoming).toBe(4);
    expect(r.lastAffected).toBe('2027-01-17');
    expect(r.until).toBe('2027-01-18');
    expect(r.rule).toBe(SPOILER_RULE.replace('<date>', '2027-01-18'));
    expect(r.rule).toBe("Don't state other figures from this game or player until 2027-01-18.");
  });

  it('never returns a prompt, context, id or answer', () => {
    const r = checkSubject('Kobe Bryant 81 points', { days: DAYS, today: '2026-12-05', promos: PROMO_QUESTIONS });
    const json = JSON.stringify(r);
    for (const d of DAYS) for (const x of d.questions) {
      expect(json).not.toContain(x.prompt);
      if (x.context) expect(json).not.toContain(x.context);
    }
    expect(Object.keys(r).sort()).toEqual(['clear', 'lastAffected', 'matched', 'related', 'rule', 'until', 'upcoming', 'weak']);
    // Matched tokens come from the operator's own text, never from a prompt or an answer.
    for (const t of r.matched) for (const w of t.token.split(' ')) expect(normalizeTokens('Kobe Bryant 81 points')).toContain(w);
  });

  it('matches teams, surnames, accents and numbers in prompts, and is case-insensitive', () => {
    const opts = { days: DAYS, today: '2026-12-05', promos: [] };
    expect(checkSubject('lakers', opts).upcoming).toBe(2);
    expect(checkSubject('Doncic 73', opts)).toMatchObject({ upcoming: 1, lastAffected: '2027-01-17' });
    expect(checkSubject('Mitchell', opts).upcoming).toBe(1);
    // A number alone is a weak match (V6 F-03): reported, not gated. With a name it counts.
    expect(checkSubject('the 81-point game', opts)).toMatchObject({ clear: true, upcoming: 0, weak: 2 });
    expect(checkSubject('Kobe 81', opts).matched).toEqual([{ token: 'kobe', kind: 'name', days: 4 }, { token: '81', kind: 'number', days: 2 }]);
    expect(checkSubject('Hawks', opts).upcoming).toBe(1);
  });

  it('is clear for a subject no upcoming day touches, and ignores generic basketball words', () => {
    const opts = { days: DAYS, today: '2026-12-05', promos: [] };
    const r = checkSubject('Steve Nash', opts);
    expect(r).toMatchObject({ clear: true, upcoming: 0, lastAffected: null, until: null, rule: null });
    expect(checkSubject('how many points did he score in the game', opts).clear).toBe(true);
    expect(checkSubject('   ', opts).clear).toBe(true);
  });

  it('uses the injected clock: today’s game still counts (people are playing it), and a day stops counting once it is past', () => {
    expect(checkSubject('Kobe', { days: DAYS, today: '2027-01-16', promos: [] })).toMatchObject({ upcoming: 1, lastAffected: '2027-01-17' });
    expect(checkSubject('Kobe', { days: DAYS, today: '2027-01-17', promos: [] })).toMatchObject({ upcoming: 1, lastAffected: '2027-01-17', until: '2027-01-18' });
    expect(checkSubject('Kobe', { days: DAYS, today: '2027-01-18', promos: [] }).clear).toBe(true);
  });

  it('counts a day once even when several of its questions match', () => {
    const two = [day('2027-02-01', [q('Kobe one', ['Kobe Bryant']), q('Kobe two', ['Kobe Bryant'])])];
    expect(checkSubject('Kobe', { days: two, today: '2027-01-01', promos: [] }).upcoming).toBe(1);
  });

  it('suggests up to three live promo slugs by subject and topic overlap, never a held one', () => {
    const r = checkSubject('Kobe 81 scoring records', { days: DAYS, today: '2026-12-05', promos: PROMO_QUESTIONS });
    expect(r.related.length).toBeGreaterThan(0);
    expect(r.related.length).toBeLessThanOrEqual(3);
    expect(r.related[0]!.slug).toBe('kobe-record-threes');
    for (const x of r.related) {
      expect(x.url).toBe(`https://www.statwindow.app/q/${x.slug}`);
      expect(Object.keys(x).sort()).toEqual(['hook', 'slug', 'url']);
    }
    // Dirk's free throws are held until 2026-12-09; a Dirk subject must not suggest it before then.
    const dirk = checkSubject('Dirk Nowitzki', { days: [], today: '2026-12-05', promos: PROMO_QUESTIONS });
    expect(dirk.related.map((x) => x.slug)).not.toContain('dirk-perfect-free-throws');
    const later = checkSubject('Dirk Nowitzki', { days: [], today: '2026-12-10', promos: PROMO_QUESTIONS });
    expect(later.related.map((x) => x.slug)).toContain('dirk-perfect-free-throws');
    expect(checkSubject('Steve Nash', { days: [], today: '2026-12-05', promos: PROMO_QUESTIONS }).related).toEqual([]);
  });

  it('weights full names and surnames over common first names (V6 F-03)', () => {
    const days = [
      day('2027-02-01', [q('How many rebounds did Larry Bird grab in 1986?', ['Larry Bird', 'Boston Celtics'])]),
      day('2027-02-02', [q('How many points did Larry Nance score in the dunk final?', ['Larry Nance'])]),
      day('2027-02-03', [q('How many threes did Steve Kerr make in 1996?', ['Steve Kerr', 'Chicago Bulls'])]),
      day('2027-02-04', [q('How many assists did Steve Nash average?', ['Steve Nash', 'Phoenix Suns'])]),
      day('2027-02-05', [q('How many points did LeBron James score in 2016?', ['LeBron James'])]),
    ];
    const opts = { days, today: '2027-01-31', promos: [] };
    // A common first name alone is weak: both Larrys are listed as weak, nothing is gated.
    expect(checkSubject('Larry Kenon had 11 steals', opts)).toMatchObject({ clear: true, upcoming: 0, weak: 2 });
    // The surname is what identifies the player.
    expect(checkSubject('Steve Kerr', opts)).toMatchObject({ upcoming: 1, lastAffected: '2027-02-03' });
    expect(checkSubject('Steve Kerr', opts).matched).toEqual([{ token: 'steve kerr', kind: 'full-name', days: 1 }]);
    expect(checkSubject('Kerr', opts).matched).toEqual([{ token: 'kerr', kind: 'surname', days: 1 }]);
    expect(checkSubject('Bird', opts)).toMatchObject({ upcoming: 1, lastAffected: '2027-02-01' });
    expect(checkSubject('Larry Bird', opts).matched).toEqual([{ token: 'larry bird', kind: 'full-name', days: 1 }]);
    // A distinctive first name still identifies the player; a surname that is also a first name is a surname here.
    expect(checkSubject('LeBron', opts).upcoming).toBe(1);
    expect(checkSubject('James', opts).matched).toEqual([{ token: 'james', kind: 'surname', days: 1 }]);
    // Two weak tokens on the same question add up to a match.
    expect(checkSubject('Larry 1986', opts)).toMatchObject({ upcoming: 1, lastAffected: '2027-02-01' });
  });

  it('cuts the V6 F-03 noise against the real calendar: Larry Kenon flags only his own day', () => {
    const dir = new URL('../../content/days/', import.meta.url);
    const days = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as CheckDay);
    const r = checkSubject('Larry Kenon had 11 steals', { days, today: '2026-12-26', promos: PROMO_QUESTIONS });
    expect(r).toMatchObject({ upcoming: 1, lastAffected: '2026-12-26' });
    expect(r.matched.map((m) => m.token)).toContain('larry kenon');
  });

  it('gives the next calendar day', () => {
    expect(dayAfter('2026-12-31')).toBe('2027-01-01');
    expect(dayAfter('2027-02-28')).toBe('2027-03-01');
  });

  it('flags the Kobe 81 reel against the real calendar', () => {
    const dir = new URL('../../content/days/', import.meta.url);
    const days = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as CheckDay);
    const r = checkSubject('Kobe 81', { days, today: '2026-12-05', promos: PROMO_QUESTIONS });
    expect(r.clear).toBe(false);
    expect(r.upcoming).toBeGreaterThanOrEqual(5);
    expect(r.lastAffected! >= '2027-01-24').toBe(true);
  });
});
