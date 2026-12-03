import { describe, expect, it } from 'vitest';
import { allEvents, capacity, diffInterval, parseCounts, readout, sum } from './analytics-readout.ts';

describe('analytics readout', () => {
  const sample = [
    'Page,Visitors',
    '/,120',
    '/e/start/daily,40',
    '"/e/first-touch/daily","38"',
    '/e/lock/daily/r1/hit\t20',
    '/e/lock/daily/r1/miss 16',
    '/e/lock/daily/r2/hit,30',
    '/e/complete/daily/200-299,25',
    '/e/complete/daily/300-399,5',
    '/e/share/daily/clipboard,6',
    '/e/share/daily/failed,2',
    '/e/visit/new,1,000',
  ].join('\n');
  it('parses CSV, tab and space separated counts and ignores non-event paths', () => {
    const c = parseCounts(sample);
    expect(c.get('/')).toBeUndefined();
    expect(sum(c, '/e/lock/daily/r1')).toBe(36);
    expect(c.get('/e/visit/new')).toBe(1000);
  });
  it('computes the funnel from the documented equations', () => {
    const rows = readout(parseCounts(sample));
    const get = (m: string) => rows.find((r) => r.metric === m)!;
    expect(get('daily: first touch per start').rate).toBe('95.0%');
    expect(get('daily: round 1 locked per start').rate).toBe('90.0%');
    expect(get('daily: finished all five per round 1 lock').rate).toBe('83.3%');
    expect(get('daily: recorded share attempts per finished game').numerator).toBe(8);
    expect(get('daily: recorded share attempts per finished game').rate).toBe('26.7%');
    expect(get('daily: successful local actions per recorded share attempt')).toMatchObject({ numerator: 6, denominator: 8 });
  });
  it('uses the sampled denominator for question diagnostics and isolates official versus beta and QA', () => {
    const c = parseCounts([
      '/e/start/daily,1000', '/e/qa/start/daily,600', '/e/s1/start/daily,500',
      '/e/s1/complete/daily/400-500,380', '/e/s1/sample/start/daily,60',
      '/e/s1/sample/first-touch/daily,50', '/e/s1/sample/lock/daily/r1/hit,45',
      '/e/s1/sample/lock/daily/r2/miss,35', '/e/s1/lock/daily/r1/hit,850',
    ].join('\n'));
    const rows = readout(c, 30, 's1');
    const get = (m: string) => rows.find((r) => r.metric === m)!;
    expect(get('daily: finishes per start').rate).toBe('76.0%');
    expect(get('sampled daily: first touch per start').rate).toBe('83.3%');
    expect(get('sampled daily: round 1 locked per start').rate).toBe('75.0%');
    expect(get('sampled daily: round 2 lock per round 1 lock').rate).toBe('77.8%');
    expect(get('sampled daily: round 4 lock per round 3 lock').rate).toMatch(/^not enough data/);
  });
  it('says "not enough data" instead of a rate when the denominator is small', () => {
    const rows = readout(parseCounts('/e/start/daily,3\n/e/first-touch/daily,3'));
    expect(rows.find((r) => r.metric === 'daily: first touch per start')!.rate).toMatch(/^not enough data/);
  });
  it('reads Survival and the experiment from their fixed paths', () => {
    const c = parseCounts(['/e/complete/daily/200-299,100', '/e/survival/start/cta,40', '/e/survival/start/link,10', '/e/survival/start/again,20',
      '/e/survival/reach/r5,35', '/e/survival/end/r1-4/miss,30', '/e/survival/end/r5-8/short,5', '/e/survival/end/r5-8/miss,30', '/e/survival/win,1',
      '/e/x/survival-cta/cta/exposed,50', '/e/x/survival-cta/cta/next-day-start,20'].join('\n'));
    const rows = readout(c);
    const get = (m: string) => rows.find((r) => r.metric === m)!;
    expect(get('survival: starts from the results button per finished daily').rate).toBe('40.0%');
    expect(get('survival: deliberate "Run it again" per first start').rate).toBe('40.0%');
    expect(get('survival: survived round 5 per start').rate).toBe('50.0%');
    expect(get('survival: runs ending in rounds 5-8').numerator).toBe(35);
    expect(get('survival: ends that were inside but under the minimum').numerator).toBe(5);
    expect(get('experiment cta: next-day daily start per exposed browser-day').rate).toBe('40.0%');
    expect(get('experiment control: next-day daily start per exposed browser-day').rate).toMatch(/^not enough data/);
  });
  it('rejects malformed, duplicate, and unsafe event rows', () => {
    expect(() => parseCounts('/e/start/daily,1\n/e/start/daily,1')).toThrow('duplicate');
    expect(() => parseCounts('/e/start/daily,-1')).toThrow('Malformed');
    expect(() => parseCounts('/e/start/daily,9007199254740992')).toThrow('Invalid');
  });

  it('flags inconsistent funnels and presents returns and first exposures as event counts', () => {
    const rows = readout(parseCounts([
      '/e/s1/start/daily,40', '/e/s1/complete/daily/200-299,45',
      '/e/s1/sample/start/daily,30', '/e/s1/sample/lock/daily/r1/hit,31',
      '/e/s1/visit/return/gap-1/day1,5', '/e/s1/visit/return/gap-7plus/day7,3',
      '/e/s1/x/survival-cta/cta/first-exposure,20', '/e/s1/x/survival-cta/cta/next-day-start,20',
      '/e/s1/x/survival-cta/cta/exposed,19',
    ].join('\n')), 30, 's1');
    const get = (name: string) => rows.find(row => row.metric === name)!;
    expect(get('daily: finishes per start').rate).toContain('data quality warning');
    expect(get('sampled daily: round 1 locked per start').rate).toContain('data quality warning');
    expect(get('experiment cta: next-day daily start per exposed browser-day').rate).toContain('data quality warning');
    expect(get('experiment cta: first exposure events')).toMatchObject({ numerator: 20, rate: 'count only' });
    expect(get('D1 return events')).toMatchObject({ numerator: 5, rate: 'count only' });
    expect(get('D7 return events')).toMatchObject({ numerator: 3, rate: 'count only' });
  });

  it('withholds an interval for impossible or boundary counts', () => {
    for (const invalid of [-1, 0, 301, Number.NaN, 100.5, Number.POSITIVE_INFINITY]) {
      expect(diffInterval(invalid, 300, 120, 300)).toBeNull();
      expect(diffInterval(120, 300, invalid, 300)).toBeNull();
    }
    expect(diffInterval(120, 300, 120, 0)).toBeNull();
    expect(diffInterval(120, 300, 120, 300, 0)).toBeNull();
  });
  it('gives an interval only with enough exposures per arm', () => {
    expect(diffInterval(10, 50, 5, 50)).toBeNull();
    const ci = diffInterval(120, 400, 100, 400)!;
    expect(ci.diff).toBeCloseTo(0.05);
    expect(ci.lo).toBeLessThan(0);
    expect(ci.hi).toBeGreaterThan(0.1);
  });
});

describe('activation funnel and capacity', () => {
  it('reads the home, warm-up, question-link and return-start rows', () => {
    const counts = parseCounts([
      '/e/s1/home/view/new,40', '/e/s1/home/play/new,16', '/e/s1/home/view/return,30', '/e/s1/home/play/return,27',
      '/e/s1/warmup/home/start,20', '/e/s1/warmup/home/complete,18', '/e/s1/warmup/home/play,9',
      '/e/s1/return-start/daily/first,22', '/e/s1/return-start/daily/gap-1,12', '/e/s1/return-start/daily/gap-2-6,6',
      '/e/s1/referral/x/landing,31', '/e/s1/referral/x/complete,5',
    ].join('\n'));
    const rows = readout(counts, 10, 's1');
    const get = (m: string) => rows.find((r) => r.metric === m)!;
    expect(get('home (new browsers): Play pressed per home view, either button')).toMatchObject({ numerator: 25, denominator: 40, rate: '62.5%' });
    expect(get('home (new browsers): hero Play per home view')).toMatchObject({ numerator: 16, denominator: 40, rate: '40.0%' });
    expect(get('home: official starts per home view (any entry)')).toMatchObject({ numerator: 40, denominator: 70 });
    expect(get('home warm-up: Play pressed per reveal')).toMatchObject({ numerator: 9, denominator: 18 });
    expect(get('official starts by a browser that finished one before')).toMatchObject({ numerator: 18, denominator: 40 });
    expect(get('referral x: finishes per landing')).toMatchObject({ numerator: 5, denominator: 31 });
  });

  it('projects monthly events from the whole export and warns at 60% of the Hobby allowance', () => {
    expect(allEvents('/,1000\n/e/start/daily,200\n"/e/qa/home/view/new","1,000"\nnot a row')).toBe(2200);
    expect(capacity(2200, 7)).toEqual({ monthly: 9429, share: 9429 / 50_000, warn: false });
    expect(capacity(10_500, 7).warn).toBe(true);
  });
});
