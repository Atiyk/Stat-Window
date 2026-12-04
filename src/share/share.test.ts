import { describe, expect, it } from 'vitest';
import { linkMethodOf, parseChallenge, SHARE_LINK_METHODS } from '../engine/challenge';
import { RULES, HEADLINE_MAX, shareCopy } from './copy';
import { buildShareModel, previewTitle, resultTextOf, shareLink, statLine, xIntentUrl } from './model';
import { decodeRounds, encodeGrades, shareRounds, widthShare, type ShareRound } from './outcome';
import type { RoundRecord } from '../engine/game';

const h = (points: number): ShareRound => ({ points, kind: 'hit', tight: points });
const m = (tight: number): ShareRound => ({ points: 0, kind: 'miss', tight });
const n = (tight: number): ShareRound => ({ points: 0, kind: 'near', tight });
const t: ShareRound = { points: 0, kind: 'timeout', tight: 0 };
const model = (rounds: ShareRound[], timeMs: number | null = 60_000, day = '2026-12-02') =>
  buildShareModel({ day, label: 'No. 5', dateLabel: 'Dec 2', rounds, timeMs });
const ORIGIN = 'https://www.statwindow.app';

describe('share rounds', () => {
  const q = { min: 0, max: 100, step: 1, answer: 50 };
  const rec = (lo: number, hi: number, extra: Partial<RoundRecord> = {}): RoundRecord => {
    const hit = lo <= 50 && 50 <= hi;
    return { questionId: 'x', lo, hi, hit, points: hit ? 77 : 0, missBy: hit ? 0 : Math.min(Math.abs(lo - 50), Math.abs(hi - 50)), elapsedMs: 1, ...extra };
  };

  it('keeps only points, outcome and window tightness', () => {
    const [hit, near, miss, timeout] = shareRounds([rec(45, 55), rec(52, 60), rec(70, 80), rec(0, 100, { timedOut: true, hit: false, points: 0 })], [q, q, q, q]);
    expect(hit).toEqual({ points: 77, kind: 'hit', tight: 77 });
    expect(near).toMatchObject({ points: 0, kind: 'near' });
    expect(miss).toMatchObject({ points: 0, kind: 'miss' });
    expect(timeout).toEqual({ points: 0, kind: 'timeout', tight: 0 });
    expect(Object.keys(near!).sort()).toEqual(['kind', 'points', 'tight']);
  });

  it('round-trips through the link grades, coarsening miss tightness to tens', () => {
    const rounds = [h(84), h(0), n(72), t, m(31)];
    const g = encodeGrades(rounds)!;
    expect(g).toBe('HHhT3');
    expect(decodeRounds([84, 0, 0, 0, 0], g)).toEqual([h(84), h(0), { points: 0, kind: 'near', tight: 75 }, t, { points: 0, kind: 'miss', tight: 35 }]);
  });

  it('drops grades that are malformed or claim points for a miss', () => {
    for (const g of ['HHhT', 'HHhTx', 'ZZZZZ', '3HHHH']) {
      const out = decodeRounds([84, 0, 0, 0, 0], g);
      expect(out.some((r) => r.kind === 'near' || r.kind === 'miss')).toBe(false);
    }
  });

  it('draws tighter windows narrower', () => {
    expect(widthShare(100)).toBeLessThan(widthShare(50));
    expect(widthShare(0)).toBe(1);
  });
});

describe('performance copy', () => {
  const cases: Record<string, [ShareRound[], number | null]> = {
    perfect: [[h(100), h(100), h(100), h(100), h(100)], 60_000],
    'elite-fast': [[h(90), h(80), h(85), h(70), h(95)], 35_000],
    elite: [[h(90), h(80), h(85), h(70), h(95)], 80_000],
    'all-correct-low': [[h(48), h(61), h(0), h(72), h(38)], 70_000],
    'shot-clock': [[t, t, t, h(50), m(20)], 120_000],
    'rimmed-out': [[n(50), n(40), m(10), m(10), m(20)], 90_000],
    zero: [[m(50), m(40), m(10), m(10), m(20)], 90_000],
    'strong-fast': [[h(70), h(66), h(81), m(30), h(90)], 36_000],
    'confident-misses': [[h(40), m(70), m(65), h(60), h(30)], 80_000],
    'near-misses': [[h(40), n(30), n(20), h(60), h(30)], 80_000],
    strong: [[h(70), h(66), h(81), m(30), h(90)], 80_000],
    'high-risk': [[h(80), m(30), m(30), h(20), h(30)], 80_000],
    'too-safe': [[h(40), h(30), h(40), h(30), m(10)], 80_000],
    solid: [[h(60), h(40), m(30), h(60), h(50)], 80_000],
    some: [[h(60), m(40), m(30), h(60), m(10)], 80_000],
    low: [[h(20), m(40), m(30), h(30), m(10)], 80_000],
  };

  it('covers every rule with a real game shape', () => {
    expect(Object.keys(cases).sort()).toEqual(RULES.map((r) => r.reason).sort());
    for (const [reason, [rounds, time]] of Object.entries(cases)) {
      expect(shareCopy({ day: '2026-12-02', rounds, timeMs: time }).reason, reason).toBe(reason);
    }
  });

  it('keeps every line short and grounded in the numbers', () => {
    for (const rule of RULES) {
      for (const total of [0, 150, 219, 305, 450, 500]) {
        for (const line of rule.lines({ total, hits: 5, near: 2, misses: 2, timeouts: 0, bestHit: 80, hitAverage: 40, tightMisses: 2, fast: true })) {
          expect(line.length, line).toBeLessThanOrEqual(HEADLINE_MAX);
          expect(line).not.toMatch(/percent|top \d|smarter|genius|better than/i);
        }
      }
    }
    expect(shareCopy({ day: 'd', rounds: cases['all-correct-low']![0], timeMs: null }).headline).toMatch(/5\/5|Five for five|Right every time/);
  });

  it('is deterministic for a finished game and varies across days', () => {
    const rounds = cases.strong![0];
    const once = shareCopy({ day: '2026-12-02', rounds, timeMs: 80_000 });
    expect(shareCopy({ day: '2026-12-02', rounds, timeMs: 80_000 })).toEqual(once);
    const lines = new Set(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'].map((day) => shareCopy({ day, rounds, timeMs: 80_000 }).headline));
    expect(lines.size).toBeGreaterThan(1);
  });

  it('never claims speed for an untimed run and never asks to beat zero', () => {
    expect(shareCopy({ day: 'd', rounds: cases['strong-fast']![0], timeMs: 36_000, untimed: true }).reason).toBe('strong');
    expect(shareCopy({ day: 'd', rounds: cases.zero![0], timeMs: 1 }).closer).toBe('Your turn.');
  });

  it('only calls a game fast when the shown clock agrees (39.4 s shows 0:40)', () => {
    expect(shareCopy({ day: 'd', rounds: cases['elite-fast']![0], timeMs: 39_000 }).reason).toBe('elite-fast');
    expect(shareCopy({ day: 'd', rounds: cases['elite-fast']![0], timeMs: 39_400 }).reason).not.toBe('elite-fast');
  });
});

describe('share link, text and composer', () => {
  const rounds = [h(84), h(61), n(72), h(100), m(31)];
  const mdl = model(rounds, 58_213);

  it('links to /c with the existing challenge parameters plus grades, which the game parses as before', () => {
    const url = new URL(shareLink(ORIGIN, mdl));
    expect(url.pathname).toBe('/c');
    expect(url.search).toBe('?day=2026-12-02&vs=245&time=58213&v=2&r=84.61.0.100.0&g=HHhH3');
    const parsed = parseChallenge(url.search, '2026-12-02', ['2026-12-02']);
    expect(parsed).toEqual({ kind: 'day', day: '2026-12-02', vs: 245, vsTime: 58213, rounds: [84, 61, 0, 100, 0] });
  });

  it('includes zero scores so a 0 still has a visual', () => {
    const zero = model([m(30), m(30), n(10), t, m(0)]);
    expect(new URL(shareLink(ORIGIN, zero)).searchParams.get('r')).toBe('0.0.0.0.0');
  });

  it('gives the recipient the same headline from the link alone', () => {
    const url = new URL(shareLink(ORIGIN, mdl));
    const p = url.searchParams;
    const fromLink = model(decodeRounds(p.get('r')!.split('.').map(Number), p.get('g')), Number(p.get('time')));
    expect(fromLink.headline).toBe(mdl.headline);
    expect(statLine(fromLink)).toBe(statLine(mdl));
  });

  it('copies the competitive-minimalist result: number, total, marks, challenge, personalized link', () => {
    expect(resultTextOf(mdl)!.split('\n')).toEqual([
      'Stat Window #5 🏀',
      '',
      '245 PTS',
      mdl.signature,
      '',
      'Beat my score:',
      'https://www.statwindow.app/c?day=2026-12-02&vs=245&time=58213&v=2&r=84.61.0.100.0&g=HHhH3&m=copy',
    ]);
    expect(mdl.signature).toBe('🎯👌🧱🔥🧱');
  });

  it('tags each link with how it was shared, from one fixed set, without changing what it opens', () => {
    for (const method of SHARE_LINK_METHODS) {
      const url = new URL(shareLink(ORIGIN, mdl, method));
      expect(url.searchParams.get('m')).toBe(method);
      expect(linkMethodOf(url.search)).toBe(method);
      expect(parseChallenge(url.search, '2026-12-02', ['2026-12-02'])).toEqual(parseChallenge(new URL(shareLink(ORIGIN, mdl)).search, '2026-12-02', ['2026-12-02']));
    }
    expect(SHARE_LINK_METHODS).toEqual(['copy', 'share', 'x', 'link']);
    expect(new URL(shareLink(ORIGIN, mdl)).searchParams.has('m')).toBe(false);
    expect(resultTextOf(mdl, 'share')!.split('\n').at(-1)).toBe(shareLink(ORIGIN, mdl, 'share'));
  });

  it('reads only a known share method back from a link', () => {
    expect(linkMethodOf('?day=2026-12-02&m=x')).toBe('x');
    for (const q of ['?day=2026-12-02', '?m=COPY', '?m=email', '?m=copy&m=x', `?m=${'c'.repeat(50)}`]) expect(linkMethodOf(q), q).toBeNull();
  });

  it('names a practice replay of an earlier day as practice, links that same day, and shows no percentile', () => {
    const past = buildShareModel({ day: '2026-11-30', label: 'No. 3', dateLabel: 'Nov 30', rounds, timeMs: 58_213, practice: true, context: 'Challenge', top: 12 });
    const lines = resultTextOf(past)!.split('\n');
    expect(lines[0]).toBe('Stat Window #3 🏀');
    expect(lines[2]).toBe('245 PTS · Practice');
    expect(lines[5]).toBe('Beat my score:');
    expect(new URL(lines[6]!).searchParams.get('day')).toBe('2026-11-30');
  });

  it('copies untimed practice as the puzzle only: no score in the link, and no score to beat', () => {
    const untimed = buildShareModel({ day: '2026-11-30', label: 'Beta No. 3', dateLabel: 'Nov 30', rounds, timeMs: 1, untimed: true, practice: true });
    expect(resultTextOf(untimed)!.split('\n')).toEqual([
      'Stat Window Beta #3 🏀',
      '',
      '245 PTS · Untimed practice',
      untimed.signature,
      '',
      'Your turn:',
      'https://www.statwindow.app/c?day=2026-11-30&m=copy',
    ]);
  });

  it('prefills an X post under 280 characters with caption, score, challenge and link', () => {
    const url = shareLink(ORIGIN, mdl);
    const intent = new URL(xIntentUrl(mdl, url));
    expect(intent.origin + intent.pathname).toBe('https://x.com/intent/tweet');
    const text = intent.searchParams.get('text')!;
    expect(text).toContain('245/500');
    expect(text).toContain('Beat my score');
    expect(intent.searchParams.get('url')).toBe(url);
    expect(text.length + 1 + 23).toBeLessThanOrEqual(280);
  });

  it('titles the preview with the score to beat', () => {
    expect(previewTitle(mdl)).toBe('Beat my Stat Window score of 245/500');
    expect(previewTitle({ total: 0, untimed: false, label: 'No. 5' })).toBe('Play Stat Window No. 5');
  });

  it('shares untimed practice as the puzzle only, with no score to beat', () => {
    const untimed = buildShareModel({ day: '2026-12-02', label: 'No. 5', dateLabel: 'Dec 2', rounds, timeMs: 1, untimed: true });
    expect(shareLink(ORIGIN, untimed)).toBe('https://www.statwindow.app/c?day=2026-12-02');
    expect(untimed.closer).toBe('Your turn.');
  });
});
