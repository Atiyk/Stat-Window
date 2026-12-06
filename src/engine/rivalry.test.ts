import { describe, expect, it } from 'vitest';
import type { RoundRecord } from './game';
import {
  EMPTY_BOOK, forgetRival, headToHead, mintToken, ownRunsFrom, parseRematchToken, readBook, receiveClaim, recordLine,
  recordRematch, recordReply, replyKey, replyLine, rematchText, RIVALS_KEY, weekLine, withToken, writeBook,
  type RivalBook,
} from './rivalry';

const TODAY = '2026-12-05'; // a Saturday; its week starts Monday 2026-11-30
const T = 'ab12cd34';

function memory(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } };
}
const blocked = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };

const round = (points: number, elapsedMs = 10_000): RoundRecord =>
  ({ questionId: 'q', lo: 0, hi: 1, hit: points > 0, points, missBy: 0, elapsedMs } as RoundRecord);
const finished = (pts: number[], ms?: number) => ({ results: pts.map((p) => round(p, ms ?? 10_000)), advanced: 5 });

describe('parseRematchToken', () => {
  it('accepts exactly one 8-character lowercase letters-and-digits token', () => {
    expect(parseRematchToken(`?day=2026-12-01&vs=200&rv=${T}`)).toBe(T);
  });
  it.each([
    ['missing', '?day=2026-12-01&vs=200'],
    ['too short', '?rv=ab12cd3'],
    ['too long', '?rv=ab12cd345'],
    ['upper case', '?rv=AB12CD34'],
    ['symbols', '?rv=ab12cd3%21'],
    ['repeated', `?rv=${T}&rv=${T}`],
    ['empty', '?rv='],
  ])('ignores a %s token', (_, search) => {
    expect(parseRematchToken(search)).toBeNull();
  });
});

describe('mintToken', () => {
  it('makes 8 characters from [a-z0-9]', () => {
    for (let i = 0; i < 50; i++) expect(mintToken()).toMatch(/^[a-z0-9]{8}$/);
  });
  it('uses the random source it is given', () => {
    expect(mintToken((n) => new Uint8Array(n))).toBe('aaaaaaaa');
  });
});

describe('withToken', () => {
  it('adds rv without touching the other parameters', () => {
    const url = withToken('https://www.statwindow.app/c?day=2026-12-01&vs=200&m=copy', T);
    const u = new URL(url);
    expect(u.searchParams.get('rv')).toBe(T);
    expect(u.searchParams.get('vs')).toBe('200');
    expect(u.searchParams.get('m')).toBe('copy');
  });
});

describe('the local book', () => {
  it('round-trips through storage', () => {
    const s = memory();
    const book = receiveClaim(EMPTY_BOOK, T, '2026-12-01', { total: 200, ms: null }, TODAY);
    expect(writeBook(s, book)).toBe(true);
    expect(readBook(s)).toEqual(book);
    expect(Object.keys(s.data)).toEqual([RIVALS_KEY]);
  });
  it('is unavailable (null) when storage is blocked, and writing reports failure', () => {
    expect(readBook(blocked)).toBeNull();
    expect(readBook(null)).toBeNull();
    expect(writeBook(blocked, EMPTY_BOOK)).toBe(false);
  });
  it('starts empty from a corrupt or tampered value', () => {
    expect(readBook(memory({ [RIVALS_KEY]: '{not json' }))).toEqual(EMPTY_BOOK);
    expect(readBook(memory({ [RIVALS_KEY]: JSON.stringify({ rivals: { [T]: { claims: { '2026-12-01': { total: 9999 } } } } }) }))).toEqual(EMPTY_BOOK);
  });
});

describe('receiveClaim', () => {
  it('creates a record on first contact, noting that the sender already has my score for that day', () => {
    const book = receiveClaim(EMPTY_BOOK, T, '2026-12-01', { total: 286, ms: 61_000 }, TODAY);
    expect(book.rivals[T]).toMatchObject({ minted: false, since: '2026-12-01', claims: { '2026-12-01': { total: 286, ms: 61_000 } }, out: ['2026-12-01'] });
  });
  it('adds later days to the same record', () => {
    let book = receiveClaim(EMPTY_BOOK, T, '2026-12-01', { total: 286, ms: null }, TODAY);
    book = receiveClaim(book, T, '2026-12-02', { total: 300, ms: null }, TODAY);
    expect(Object.keys(book.rivals[T]!.claims)).toEqual(['2026-12-01', '2026-12-02']);
  });
  it('ignores a future day, a bad token, or an impossible score', () => {
    expect(receiveClaim(EMPTY_BOOK, T, '2026-12-06', { total: 200, ms: null }, TODAY)).toEqual(EMPTY_BOOK);
    expect(receiveClaim(EMPTY_BOOK, 'BAD', '2026-12-01', { total: 200, ms: null }, TODAY)).toEqual(EMPTY_BOOK);
    expect(receiveClaim(EMPTY_BOOK, T, '2026-12-01', { total: 501, ms: null }, TODAY)).toEqual(EMPTY_BOOK);
    expect(receiveClaim(EMPTY_BOOK, T, '2026-12-01', { total: 1.5, ms: null }, TODAY)).toEqual(EMPTY_BOOK);
  });
  it('re-opening the same link changes nothing', () => {
    const once = receiveClaim(EMPTY_BOOK, T, '2026-12-01', { total: 286, ms: null }, TODAY);
    expect(receiveClaim(once, T, '2026-12-01', { total: 286, ms: null }, TODAY)).toEqual(once);
  });
  it('group chats: two different scores for one day under one token mean more than one player, so no tally is kept', () => {
    let book = receiveClaim(EMPTY_BOOK, T, '2026-12-01', { total: 286, ms: null }, TODAY);
    book = receiveClaim(book, T, '2026-12-01', { total: 140, ms: null }, TODAY);
    expect(book.rivals[T]!.shared).toBe(true);
    expect(headToHead(book.rivals[T]!, {}, TODAY)).toBeNull();
  });
});

describe('recordReply and recordRematch', () => {
  it('a reply stores the friend’s claim under my new token and marks the day as sent', () => {
    const key = replyKey('2026-12-01', { total: 286, ms: 61_000 }, [48, 61, 0, 100, 77]);
    const book = recordReply(EMPTY_BOOK, { token: T, key, day: '2026-12-01', claim: { total: 286, ms: 61_000 } }, TODAY);
    expect(book.rivals[T]).toMatchObject({ minted: true, claims: { '2026-12-01': { total: 286, ms: 61_000 } }, out: ['2026-12-01'] });
    expect(book.replies[key]).toBe(T);
  });
  it('replying twice to the same link reuses the first token (no second record)', () => {
    const key = replyKey('2026-12-01', { total: 286, ms: null });
    const first = recordReply(EMPTY_BOOK, { token: T, key, day: '2026-12-01', claim: { total: 286, ms: null } }, TODAY);
    const again = recordReply(first, { token: 'zzzzzzzz', key, day: '2026-12-01', claim: { total: 286, ms: null } }, TODAY);
    expect(Object.keys(again.rivals)).toEqual([T]);
  });
  it('one link opened by many: each replier mints their own token, so the sender keeps separate records', () => {
    // Three friends answer the same group-chat link; the sender receives three different tokens.
    let book: RivalBook = EMPTY_BOOK;
    book = receiveClaim(book, 'aaaaaaa1', '2026-12-01', { total: 100, ms: null }, TODAY);
    book = receiveClaim(book, 'aaaaaaa2', '2026-12-01', { total: 200, ms: null }, TODAY);
    book = receiveClaim(book, 'aaaaaaa3', '2026-12-01', { total: 300, ms: null }, TODAY);
    expect(Object.keys(book.rivals)).toHaveLength(3);
    const own = { '2026-12-01': { total: 250, ms: null } };
    expect(headToHead(book.rivals.aaaaaaa1!, own, TODAY)!.you).toBe(1);
    expect(headToHead(book.rivals.aaaaaaa3!, own, TODAY)!.them).toBe(1);
  });
  it('a rematch send marks the day without inventing a claim', () => {
    let book = receiveClaim(EMPTY_BOOK, T, '2026-12-01', { total: 286, ms: null }, TODAY);
    book = recordRematch(book, T, '2026-12-02', TODAY);
    expect(book.rivals[T]!.out).toEqual(['2026-12-01', '2026-12-02']);
    expect(book.rivals[T]!.claims['2026-12-02']).toBeUndefined();
  });
});

describe('headToHead', () => {
  const book = [
    ['2026-11-27', 200], // last week (Friday)
    ['2026-11-30', 300], // Monday this week
    ['2026-12-02', 250],
    ['2026-12-03', 310],
    ['2026-12-04', 100], // I never finished this day: not counted, not a loss
  ].reduce((b, [day, total]) => receiveClaim(b, T, day as string, { total: total as number, ms: 60_000 }, TODAY), EMPTY_BOOK);
  const rival = book.rivals[T]!;
  const own = ownRunsFrom({
    '2026-11-27': finished([50, 50, 50, 50, 50]), // 250: win, last week
    '2026-11-30': finished([60, 60, 60, 60, 59]), // 299: loss
    '2026-12-02': finished([50, 50, 50, 50, 50], 11_000), // 250 tie, I took 55 s vs 60 s: win on time
    '2026-12-03': finished([62, 62, 62, 62, 62], 12_000), // 310 tie, 60 s each: a tie
    '2026-12-04': { results: [round(100)], advanced: 1 },
    '2026-12-05': finished([100, 100, 100, 100, 100]), // no claim today: nothing
  });

  it('counts only days with both my finished official game and their claim', () => {
    const h = headToHead(rival, own, TODAY)!;
    expect(h.days.map((d) => d.day)).toEqual(['2026-11-27', '2026-11-30', '2026-12-02', '2026-12-03']);
    expect([h.you, h.them, h.ties]).toEqual([2, 1, 1]);
  });
  it('uses the timing tie-break only when both times are known', () => {
    const h = headToHead(rival, own, TODAY)!;
    expect(h.days.find((d) => d.day === '2026-12-02')).toMatchObject({ result: 'won', byTime: true });
    expect(h.days.find((d) => d.day === '2026-12-03')).toMatchObject({ result: 'tie' });
  });
  it('splits out this week (Monday to Sunday, Eastern puzzle days)', () => {
    const h = headToHead(rival, own, TODAY)!;
    expect(h.week).toEqual({ you: 1, them: 1, ties: 1 });
    // On Monday the new week starts empty.
    expect(headToHead(rival, own, '2026-12-07')!.week).toEqual({ you: 0, them: 0, ties: 0 });
  });
  it('never counts a day after today', () => {
    expect(headToHead(rival, own, '2026-11-30')!.days.map((d) => d.day)).toEqual(['2026-11-27', '2026-11-30']);
  });
  it('ignores practice: only the runs record is passed in, and unfinished runs drop out', () => {
    expect(ownRunsFrom({ '2026-12-04': { results: [round(100)], advanced: 1 } })).toEqual({});
  });
});

describe('copy', () => {
  it('reply lines are short, factual and written to the friend', () => {
    expect(replyLine(310, null, 286, null)).toBe('I beat your 286 by 24.');
    expect(replyLine(262, null, 286, null)).toBe('Your 286 beat my 262.');
    expect(replyLine(312, null, 312, null)).toBe('Tied at 312.');
    expect(replyLine(312, 50_000, 312, 61_000)).toBe('Tied at 312. I was quicker.');
    expect(replyLine(312, 70_000, 312, 61_000)).toBe('Tied at 312. You were quicker.');
    expect(replyLine(1, null, 0, null)).toBe('I beat your 0 by 1.');
  });
  it('record lines name only counted days', () => {
    const h = { you: 3, them: 2, ties: 1, week: { you: 1, them: 0, ties: 0 }, days: [] };
    expect(recordLine(h)).toBe('You 3 · Them 2 · Tied 1');
    expect(recordLine({ ...h, ties: 0 })).toBe('You 3 · Them 2');
    expect(weekLine(h)).toBe('This week: you 1, them 0.');
    expect(weekLine({ ...h, week: { you: 0, them: 0, ties: 0 } })).toBeNull();
    expect(weekLine({ ...h, week: { you: 0, them: 0, ties: 2 } })).toBe('This week: you 0, them 0, 2 tied.');
  });
  it('rematchText keeps format E2 and swaps only the ask line and the link', () => {
    const base = ['Stat Window #8 🏀', '', '310 PTS', '🎯🏀🔥🧱🎯', '', 'Beat my score:', 'https://www.statwindow.app/c?day=2026-12-05&vs=310&m=copy'].join('\n');
    const url = withToken('https://www.statwindow.app/c?day=2026-12-05&vs=310&m=copy', T);
    expect(rematchText(base, 'I beat your 286 by 24.', url)).toBe(
      ['Stat Window #8 🏀', '', '310 PTS', '🎯🏀🔥🧱🎯', '', 'I beat your 286 by 24. See the race:', url].join('\n'),
    );
    expect(rematchText(base, null, url).split('\n').slice(-2)).toEqual(['Beat my score:', url]);
  });
});

describe('forgetRival', () => {
  it('removes the record and every reply key that points to it, and nothing else', () => {
    const rival = (token: string) => ({ token, minted: true, since: '2026-12-01', touched: '2026-12-01', claims: {}, out: [] });
    const book = { rivals: { aaaaaaaa: rival('aaaaaaaa'), bbbbbbbb: rival('bbbbbbbb') }, replies: { k1: 'aaaaaaaa', k2: 'bbbbbbbb', k3: 'aaaaaaaa' } };
    expect(forgetRival(book, 'aaaaaaaa')).toEqual({ rivals: { bbbbbbbb: rival('bbbbbbbb') }, replies: { k2: 'bbbbbbbb' } });
    expect(forgetRival(book, 'zzzzzzzz')).toBe(book);
  });
});
