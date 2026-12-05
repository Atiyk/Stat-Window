import { describe, expect, it } from 'vitest';
import {
  archiveEntries,
  archiveStatus,
  COLLECTION_MIN,
  filterEntries,
  nextUnplayed,
  questionCollections,
  rowAction,
  slateLabel,
  type ArchiveSaves,
} from './archive';
import { testRun, testSlate } from './test-fixtures';
import { emptySave, type SaveData, type SavedRun } from './storage';
import type { PromoQuestion } from '../content/promo';

const S1 = { launchDay: '2026-11-28' };
const TODAY = '2026-12-05';
// Inventory as the build sees it: beta days, season days, today and future days.
const DAYS = ['2026-11-20', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
type Run = SaveData['runs'][string];
const done = (day: string): Run => { const r: SavedRun = testRun(testSlate(day)); return { ...r, results: [...r.results] }; };
const partial = (day: string): Run => ({ results: done(day).results.slice(0, 2), advanced: 2 });
const save = (patch: Partial<SaveData>): SaveData => ({ ...emptySave(), ...patch });
const saves = (daily: Partial<SaveData> = {}, untimed: Partial<SaveData> = {}): ArchiveSaves => ({ daily: save(daily), untimed: save(untimed) });

describe('archive entries', () => {
  it('lists only playable past days, newest first, with season game numbers', () => {
    const entries = archiveEntries(DAYS, TODAY, S1, saves());
    expect(entries.map((e) => e.day)).toEqual(['2026-12-04', '2026-12-03', '2026-12-02', '2026-12-01', '2026-11-30', '2026-11-29', '2026-11-28']);
    expect(entries[0]!.game).toBe('Game 7');
    expect(entries.at(-1)!.game).toBe('Game 1');
  });

  it('keeps beta days (and beta numbering) while the game is still in beta', () => {
    const entries = archiveEntries(['2026-11-15', '2026-11-16', '2026-11-17'], '2026-11-17', { launchDay: null }, saves());
    expect(entries.map((e) => [e.day, e.game])).toEqual([['2026-11-16', 'Game 2'], ['2026-11-15', 'Game 1']]);
  });

  it('separates official, timed practice and untimed practice records', () => {
    const s = saves(
      { runs: { '2026-12-04': done('2026-12-04'), '2026-12-03': partial('2026-12-03') }, practice: { '2026-12-02': done('2026-12-02'), '2026-12-01': partial('2026-12-01') } },
      { practice: { '2026-12-04': done('2026-12-04'), '2026-11-30': partial('2026-11-30') } },
    );
    const byDay = Object.fromEntries(archiveEntries(DAYS, TODAY, S1, s).map((e) => [e.day, e]));
    expect(byDay['2026-12-04']!.record).toMatchObject({ official: { state: 'done', total: 325 }, untimed: { state: 'done', total: 325 }, timed: null });
    expect(byDay['2026-12-04']!.played).toBe(true);
    // A daily started on its own day but never finished is not "played".
    expect(byDay['2026-12-03']!.record.official).toEqual({ state: 'partial', locked: 2 });
    expect(byDay['2026-12-03']!.played).toBe(false);
    expect(byDay['2026-12-02']!.played).toBe(true);
    expect(byDay['2026-12-01']!.record.timed).toEqual({ state: 'partial', locked: 2 });
    expect(byDay['2026-11-30']!.record.untimed).toEqual({ state: 'partial', locked: 2 });
    expect(byDay['2026-11-29']!.played).toBe(false);
  });

  it('treats an unstarted saved record (an opened Start gate) as unplayed', () => {
    const s = saves({ practice: { '2026-12-04': { results: [], advanced: 0 } } });
    expect(archiveEntries(DAYS, TODAY, S1, s)[0]!.record.timed).toBeNull();
  });
});

describe('filters and actions', () => {
  const s = saves({ runs: { '2026-12-04': done('2026-12-04') } }, { practice: { '2026-12-03': partial('2026-12-03') } });
  const entries = archiveEntries(DAYS, TODAY, S1, s);

  it('filters played and unplayed (in progress counts as unplayed)', () => {
    expect(filterEntries(entries, 'all')).toHaveLength(7);
    expect(filterEntries(entries, 'played').map((e) => e.day)).toEqual(['2026-12-04']);
    expect(filterEntries(entries, 'unplayed').map((e) => e.day)).toContain('2026-12-03');
    expect(filterEntries(entries, 'unplayed')).toHaveLength(6);
  });

  it('chooses play, resume or result for the selected timing, never the official record', () => {
    const official = entries.find((e) => e.day === '2026-12-04')!;
    // The official daily is finished, but practice is a separate record: it can still be played.
    expect(rowAction(official, 'timed')).toBe('play');
    const untimedHalf = entries.find((e) => e.day === '2026-12-03')!;
    expect(rowAction(untimedHalf, 'untimed')).toBe('resume');
    expect(rowAction(untimedHalf, 'timed')).toBe('play');
    const finishedPractice = archiveEntries(DAYS, TODAY, S1, saves({ practice: { '2026-12-02': done('2026-12-02') } })).find((e) => e.day === '2026-12-02')!;
    expect(rowAction(finishedPractice, 'timed')).toBe('result');
    expect(rowAction(finishedPractice, 'untimed')).toBe('play');
  });

  it('describes each record plainly', () => {
    const s2 = saves(
      { runs: { '2026-12-04': done('2026-12-04'), '2026-12-03': partial('2026-12-03') }, practice: { '2026-12-04': partial('2026-12-04') } },
      { practice: { '2026-12-02': done('2026-12-02') } },
    );
    const e = Object.fromEntries(archiveEntries(DAYS, TODAY, S1, s2).map((x) => [x.day, x]));
    expect(archiveStatus(e['2026-12-04']!.record)).toBe('Your daily: 325 · Practice in progress');
    expect(archiveStatus(e['2026-12-03']!.record)).toBe('Daily not finished');
    expect(archiveStatus(e['2026-12-02']!.record)).toBe('Untimed practice: 325');
    expect(archiveStatus(e['2026-12-01']!.record)).toBe('Not played');
  });

  it('suggests a game in progress first, then the newest unplayed, else nothing', () => {
    expect(nextUnplayed(entries)?.day).toBe('2026-12-03');
    const none = archiveEntries(DAYS, TODAY, S1, saves());
    expect(nextUnplayed(none)?.day).toBe('2026-12-04');
    expect(nextUnplayed(none, '2026-12-04')?.day).toBe('2026-12-03');
    const all = Object.fromEntries(DAYS.map((d) => [d, done(d)]));
    expect(nextUnplayed(archiveEntries(DAYS, TODAY, S1, saves({ runs: all })))).toBeNull();
  });
});

describe('labels', () => {
  it('names a game by its subjects, most specific first, without repeats', () => {
    const slate = testSlate('2026-12-04', [
      { subjects: ['Tim Duncan', 'San Antonio Spurs'] },
      { subjects: ['Hakeem Olajuwon', 'Houston Rockets'] },
      { subjects: ['Tim Duncan'] },
      { subjects: ['Denver Nuggets'] },
      { subjects: ['Klay Thompson', 'Golden State Warriors'] },
    ]);
    expect(slateLabel(slate)).toBe('Tim Duncan, Hakeem Olajuwon, Denver Nuggets and more');
  });

  it('falls back to the theme title, then nothing', () => {
    const themed = { ...testSlate('2026-11-20'), theme: { title: 'Finals Week', subtitle: 'Five from June', recap: 'A recap of at least ten.' } };
    expect(slateLabel(themed)).toBe('Finals Week');
    expect(slateLabel(testSlate('2026-11-20'))).toBeNull();
  });
});

describe('question collections', () => {
  const promo = (slug: string, topics: string[]): PromoQuestion => ({ slug, topics, hook: `Hook for ${slug}?`, example: {} as PromoQuestion['example'] });
  const list = [
    promo('a', ['finals']), promo('b', ['finals']), promo('c', ['finals', 'shooting']), promo('d', ['finals']),
    promo('e', ['shooting']), promo('f', ['shooting']), promo('held', ['shooting']),
    promo('g', ['rivalries']), { slug: 'nohook', topics: ['finals'], example: {} as PromoQuestion['example'] },
  ];
  const held = (slug: string) => slug === 'held';

  it('offers a collection only with enough live single questions, each as its own link', () => {
    const c = questionCollections(list, held);
    expect(COLLECTION_MIN).toBe(4);
    expect(c.map((x) => x.id)).toEqual(['finals']);
    expect(c[0]!.items.map((i) => i.href)).toEqual(['/q/a', '/q/b', '/q/c', '/q/d']);
    expect(c[0]!.items[0]!.text).toBe('Hook for a?');
  });

  it('counts the real promo inventory honestly', async () => {
    const { PROMO_QUESTIONS, promoHeld } = await import('../content/promo');
    const c = questionCollections(PROMO_QUESTIONS, (s) => promoHeld(s, TODAY));
    for (const col of c) {
      expect(col.items.length).toBeGreaterThanOrEqual(COLLECTION_MIN);
      expect(col.items.every((i) => !promoHeld(i.href.slice(3), TODAY))).toBe(true);
    }
    expect(c.length).toBeLessThanOrEqual(4);
  });
});
