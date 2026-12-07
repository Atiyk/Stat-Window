import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { allEvents, buildReadout, renderReadout, capacity, capacityReport, comparePeriods, detectCohort, diffInterval, eventsPerGame, parseCounts, rateText, readout, retentionCohorts, sampledEvents, scorecard, sum, toPathCounts, trailingWindows, wilson } from './analytics-readout.ts';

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
      '/e/s1/warmup/home/open,36', '/e/s1/warmup/home/skip,15', '/e/s1/warmup/home/start,20', '/e/s1/warmup/home/complete,18', '/e/s1/warmup/home/play,9',
      '/e/s1/return-start/daily/first,22', '/e/s1/return-start/daily/gap-1,12', '/e/s1/return-start/daily/gap-2-6,6',
      '/e/s1/referral/x/landing,31', '/e/s1/referral/x/complete,5',
    ].join('\n'));
    const rows = readout(counts, 10, 's1');
    const get = (m: string) => rows.find((r) => r.metric === m)!;
    expect(get('home (new browsers): Play pressed per home view, either button')).toMatchObject({ numerator: 25, denominator: 40, rate: '62.5%' });
    expect(get('home (new browsers): direct Play per home view')).toMatchObject({ numerator: 16, denominator: 40, rate: '40.0%' });
    expect(get('home: official starts per home view (any entry)')).toMatchObject({ numerator: 40, denominator: 70 });
    expect(get('home warm-up: Play pressed per reveal')).toMatchObject({ numerator: 9, denominator: 18 });
    expect(get('home warm-up: tried per introduction shown')).toMatchObject({ numerator: 20, denominator: 36 });
    expect(get('home warm-up: skipped per introduction shown')).toMatchObject({ numerator: 15, denominator: 36 });
    expect(get('official starts by a browser that finished one before')).toMatchObject({ numerator: 18, denominator: 40 });
    expect(get('referral x: finishes per landing')).toMatchObject({ numerator: 5, denominator: 31 });
  });

  it('projects monthly events from the whole export and warns at 60% of the Hobby allowance', () => {
    expect(allEvents('/,1000\n/e/start/daily,200\n"/e/qa/home/view/new","1,000"\nnot a row')).toBe(2200);
    expect(capacity(2200, 7)).toEqual({ monthly: 9429, share: 9429 / 50_000, warn: false });
    expect(capacity(10_500, 7).warn).toBe(true);
  });
});

describe('growth funnel additions (Growth V2)', () => {
  it('reads campaign, per-question link and share tap rows, and lists every challenge-arrival path', () => {
    const rows = readout(parseCounts([
      '/e/s1/campaign/x-launch/landing,40', '/e/s1/campaign/x-launch/start,20', '/e/s1/campaign/x-launch/complete,16',
      '/e/s1/q/biggest-blowout/open,50', '/e/s1/q/biggest-blowout/complete,40', '/e/s1/q/biggest-blowout/start,20',
      '/e/s1/q/kobe-record-threes/open,10', '/e/s1/q/kobe-record-threes/start,1',
      '/e/s1/tap-share/daily/file,30', '/e/s1/tap-share/daily/copy,10', '/e/s1/share/daily/native-image,20', '/e/s1/share/daily/clipboard,8', '/e/s1/share/daily/cancelled,9',
      '/e/s1/challenge-open/today/with-score/card,3', '/e/s1/challenge-open/today/with-score/card/m-x,2',
    ].join('\n')), 30, 's1');
    const get = (m: string) => rows.find((r) => r.metric === m)!;
    expect(get('campaign x-launch: starts per landing')).toMatchObject({ numerator: 20, denominator: 40, rate: '50.0%' });
    expect(get('campaign x-launch: finishes per landing')).toMatchObject({ numerator: 16, denominator: 40 });
    expect(get('question links (all slugs): daily starts per open')).toMatchObject({ numerator: 21, denominator: 60, rate: '35.0%' });
    expect(get('question links (all slugs): reveals per open')).toMatchObject({ numerator: 40, denominator: 60 });
    expect(get('question biggest-blowout: daily starts per open')).toMatchObject({ numerator: 20, denominator: 50, rate: '40.0%' });
    expect(get('question kobe-record-threes: daily starts per open').rate).toMatch(/^not enough data/);
    expect(get('daily: primary share outcomes per share tap')).toMatchObject({ numerator: 28, denominator: 40, rate: '70.0%' });
    expect(get('challenge arrivals: challenge-open/today/with-score/card/m-x')).toMatchObject({ numerator: 2, rate: 'count only' });
  });
});

describe('Wilson interval', () => {
  it('matches known values and stays inside 0..1 at the edges', () => {
    const a = wilson(7, 10)!;
    expect(a.lo).toBeCloseTo(0.3968, 3);
    expect(a.hi).toBeCloseTo(0.8922, 3);
    expect(wilson(0, 10)!.lo).toBe(0);
    expect(wilson(10, 10)!.hi).toBeCloseTo(1, 10);
    expect(wilson(1, 0)).toBeNull();
    expect(wilson(5, 4)).toBeNull();
  });
});

describe('growth scorecard', () => {
  const big = parseCounts([
    '/e/s1/home/view/new,200', '/e/s1/home/play/new,80', '/e/s1/warmup/home/play,10',
    '/e/s1/start/daily,150', '/e/s1/sample/start/daily,150', '/e/s1/sample/first-touch/daily,147',
    '/e/s1/complete/daily/200-299,100', '/e/s1/complete/daily/300-399,10',
    '/e/s1/share/daily/clipboard,20', '/e/s1/share/daily/native,10', '/e/s1/share/daily/cancelled,30', '/e/s1/share/daily/x,2',
    '/e/s1/visit/new,300', '/e/s1/visit/return/gap-1/day1,60',
    '/e/s1/q/biggest-blowout/open,40', '/e/s1/q/biggest-blowout/start,4',
  ].join('\n'));
  const card = scorecard(big, 's1');
  const get = (m: string) => card.find((r) => r.metric.startsWith(m))!;

  it('labels every target provisional and every row measured, estimated or not supplied', () => {
    expect(card.map((r) => r.metric)).toEqual([
      'New-player activation', 'First interaction among starters', 'Daily completion', 'Share actions per completion', 'D1 return', 'D7 return', 'Question link to daily start',
    ]);
    for (const r of card) {
      expect(r.target).toMatch(/provisional/);
      expect(['measured', 'estimated', 'not supplied']).toContain(r.basis);
    }
  });
  it('compares the 95% interval with the target, never the point alone', () => {
    // 90/200 = 45%, interval about 38-52%: inside the 40-50% band, but not clearly.
    expect(get('New-player activation')).toMatchObject({ numerator: 90, denominator: 200, basis: 'measured', status: 'inconclusive (interval overlaps target)' });
    expect(get('New-player activation').rate).toMatch(/^45\.0% \(95% CI 38\.\d–5\d\.\d\)$/);
    // 147/150 = 98%, interval about 94-99%: meets 90%+.
    expect(get('First interaction among starters')).toMatchObject({ basis: 'measured', status: 'meets target' });
    // 110/150 = 73%: interval entirely under 80%.
    expect(get('Daily completion')).toMatchObject({ numerator: 110, status: 'below target' });
    // Outcomes exclude cancels and failures: (20 + 10 + 2) / 110.
    // Share actions are not one per player (a player can copy and post), so this is a plain ratio:
    // no interval, no proportion grading, and above 1 is allowed (critic H-03).
    expect(get('Share actions per completion')).toMatchObject({ numerator: 32, denominator: 110, rate: '0.29 per completion (actions, not players)', status: 'above target (point estimate, ratio)' });
    expect(scorecard(new Map([['/e/start/daily', 40], ['/e/complete/daily/300-399', 40], ['/e/share/daily/clipboard', 40], ['/e/share/daily/x', 20]]), 'beta')
      .find((r) => r.metric === 'Share actions per completion')).toMatchObject({ rate: '1.50 per completion (actions, not players)', status: 'above target (point estimate, ratio)' });
    expect(get('Question link to daily start')).toMatchObject({ numerator: 4, denominator: 40, basis: 'measured', status: 'below target' });
  });
  it('estimates D1 from one export and says so; D7 with no rows is not supplied', () => {
    expect(get('D1 return')).toMatchObject({ numerator: 60, denominator: 300, basis: 'estimated' });
    expect(get('D1 return').status).toMatch(/estimated/);
    expect(get('D7 return')).toMatchObject({ basis: 'not supplied', status: 'no data' });
  });
  it('suppresses rates under 10 and qualifies rates under 30', () => {
    const small = scorecard(parseCounts('/e/home/view/new,14\n/e/home/play/new,7\n/e/start/daily,8\n/e/complete/daily,7'), 'beta');
    const s = (m: string) => small.find((r) => r.metric.startsWith(m))!;
    // Whole percents under n = 100: a decimal on 14 browsers is false precision (V6 F-10).
    expect(s('New-player activation').rate).toBe('50% (95% CI 27–73), small sample');
    expect(s('New-player activation').status).toBe('not assessed (n < 30)');
    expect(s('Daily completion').rate).toBe('suppressed (n = 8 < 10)');
    expect(s('Daily completion').status).toBe('not assessed (n < 10)');
  });
  it('falls back to labelled estimates when the measured denominator is missing', () => {
    const c = scorecard(parseCounts('/e/start/daily,40\n/e/sample/first-touch/daily,38\n/e/warmup/link/open,40\n/e/warmup/link/play,16'), 'beta');
    expect(c.find((r) => r.metric === 'First interaction among starters')).toMatchObject({ numerator: 38, denominator: 40, basis: 'estimated' });
    expect(c.find((r) => r.metric === 'Question link to daily start')).toMatchObject({ numerator: 16, denominator: 40, basis: 'estimated' });
  });
  it('flags a downstream count above its denominator instead of a rate', () => {
    const c = scorecard(parseCounts('/e/start/daily,30\n/e/complete/daily/200-299,31'), 'beta');
    expect(c.find((r) => r.metric === 'Daily completion')!.status).toMatch(/data quality/);
  });
  it('uses a mature cohort readout for D1 and D7 when one is supplied', () => {
    const c = scorecard(big, 's1', { retention: { d1: { returns: 30, cohort: 100 }, d7: { returns: 12, cohort: 100 } } });
    expect(c.find((r) => r.metric === 'D1 return')).toMatchObject({ numerator: 30, denominator: 100, basis: 'measured' });
    expect(c.find((r) => r.metric === 'D7 return')).toMatchObject({ numerator: 12, denominator: 100, basis: 'measured' });
  });
});

describe('retention cohorts from dated daily exports', () => {
  const day = (d: string, rows: string[]) => ({ date: d, counts: parseCounts(rows.join('\n')) });
  const days = [
    day('2026-12-01', ['/e/s1/visit/new,40', '/e/s1/streak/daily/1,20']),
    day('2026-12-02', ['/e/s1/visit/new,50', '/e/s1/visit/return/gap-1/day1,12', '/e/s1/return-start/daily/gap-1,8', '/e/s1/streak/daily/1,25']),
    day('2026-12-03', ['/e/s1/visit/new,30', '/e/s1/visit/return/gap-1/day1,10', '/e/s1/return-start/daily/gap-1,5']),
    day('2026-12-08', ['/e/s1/visit/new,10', '/e/s1/visit/return/gap-7plus/day7,6']),
  ];
  it('pairs each cohort day with the export one and seven days later, and marks the rest immature', () => {
    const r = retentionCohorts(days, 's1');
    const d1 = r.cohorts.find((c) => c.date === '2026-12-01')!;
    expect(d1).toMatchObject({ newBrowsers: 40, d1: 12, d1Mature: true, d7: 6, d7Mature: true, restarts: 8, finishers: 20 });
    expect(r.cohorts.find((c) => c.date === '2026-12-03')).toMatchObject({ d1Mature: false, d1: null, d7Mature: false });
    // Pooled over mature cohorts only: (12 + 10) / (40 + 50).
    expect(r.d1).toEqual({ returns: 22, cohort: 90 });
    expect(r.d7).toEqual({ returns: 6, cohort: 40 });
    expect(r.restart).toEqual({ returns: 13, cohort: 45 });
  });
  it('rejects bad or duplicate dates', () => {
    expect(() => retentionCohorts([day('2026-13-01', [])], 's1')).toThrow();
    expect(() => retentionCohorts([day('2026-12-01', []), day('2026-12-01', [])], 's1')).toThrow();
  });
});

describe('capacity model (exact per-game event counts from the code)', () => {
  it('counts a new player through the home: 9 unsampled, 16 sampled, plus 2 per share', () => {
    expect(eventsPerGame({ player: 'new', entry: 'home', sampled: false })).toBe(11);
    expect(eventsPerGame({ player: 'new', entry: 'home', sampled: true })).toBe(18);
    expect(eventsPerGame({ player: 'new', entry: 'home', sampled: true, shares: 1 })).toBe(20);
    expect(eventsPerGame({ player: 'return', entry: 'home', sampled: true })).toBe(16);
    expect(eventsPerGame({ player: 'new', entry: 'warmup', sampled: false })).toBe(12);
  });
  it('matches the e2e queue of a campaign-tagged question link (20 unsampled, 27 sampled)', () => {
    const p = { player: 'new', entry: 'question', referral: true, campaign: true } as const;
    expect(eventsPerGame({ ...p, sampled: false })).toBe(20);
    expect(eventsPerGame({ ...p, sampled: true })).toBe(27);
  });
  it('splits sampled diagnostics out of the projection and names the knob and value to use', () => {
    const text = '/,3000\n/e/start/daily,3000\n/e/sample/start/daily,3000\n/e/sample/lock/daily/r1/hit,3000\n/e/s1/sample/first-touch/daily,3000';
    expect(sampledEvents(text)).toBe(9000);
    const ok = capacityReport(allEvents(text), sampledEvents(text), 30, 1);
    expect(ok).toMatchObject({ monthly: 15000, sampledMonthly: 9000, level: 'ok' });
    const warn = capacityReport(32_000, 14_000, 30, 1);
    expect(warn.level).toBe('warn');
    expect(warn.advice).toContain('VITE_DIAGNOSTIC_SAMPLE=0.25');
    expect(warn.ifRate(0.25)).toBe(32_000 - 14_000 + 3_500);
    const urgent = capacityReport(46_000, 20_000, 30, 1);
    expect(urgent.level).toBe('urgent');
    expect(urgent.advice).toContain('VITE_DIAGNOSTIC_SAMPLE=0');
  });
});

describe('missing denominators', () => {
  it('says the denominator rows are missing instead of a data quality warning', () => {
    const rows = readout(parseCounts('/e/s1/sample/first-touch/daily,10\n/e/s1/share/daily/clipboard,2'), 30, 's1');
    expect(rows.find((r) => r.metric === 'sampled daily: first touch per start')!.rate).toBe('no denominator rows (missing, not zero)');
    expect(rows.find((r) => r.metric === 'daily: primary share outcomes per share tap')!.rate).toBe('no denominator rows (missing, not zero)');
  });
});

describe('scorecard with a missing numerator', () => {
  it('does not grade a zero that may only be a missing export row', () => {
    const c = scorecard(parseCounts('/e/start/daily,40'), 'beta');
    expect(c.find((r) => r.metric === 'Daily completion')!.status).toBe('not assessed (no numerator rows: zero, or not in the export)');
  });
});

describe('cohort detection (V6)', () => {
  it('picks the cohort with the most events and says why', () => {
    const d = detectCohort(parseCounts(['/,26', '/e/s1/start/daily,11', '/e/s1/complete/daily,9', '/e/qa/start/daily,3', '/e/start/daily,1'].join('\n')));
    expect(d.cohort).toBe('s1');
    expect(d.totals).toEqual({ s1: 20, beta: 1, qa: 3 });
    expect(d.note).toMatch(/^Cohort s1, auto-detected from the export \(s1 20 events, beta 1, qa 3\)\. Pass --cohort/);
  });
  it('prefers s1 (production) on a tie or an empty export', () => {
    expect(detectCohort(parseCounts('/e/s1/a,2\n/e/b,2')).cohort).toBe('s1');
    expect(detectCohort(parseCounts('/,5')).cohort).toBe('s1');
    expect(detectCohort(parseCounts('/e/start/daily,7')).cohort).toBe('beta');
  });
  it('reads the reconstructed December 3-4 export as s1, not "analytics is off"', () => {
    const text = readFileSync(new URL('./fixtures/pages-dec3-4-reconstructed.csv', import.meta.url), 'utf8');
    expect(detectCohort(parseCounts(toPathCounts(text))).cohort).toBe('s1');
  });
});

describe('export formats (V6)', () => {
  it('keeps path,count text and comments as they are', () => {
    expect(toPathCounts('# note\n/e/s1/a,3')).toBe('# note\n/e/s1/a,3');
  });
  it('picks the page-views column from a multi-column CSV with a header', () => {
    const csv = ['Page,Visitors,Page Views,Bounce Rate', '/,20,26,40%', '"/e/s1/start/daily",9,11,0%', '/nba-trivia.html,3,4,10%'].join('\n');
    const c = parseCounts(toPathCounts(csv));
    expect(c.get('/e/s1/start/daily')).toBe(11);
    expect(allEvents(toPathCounts(csv))).toBe(41);
  });
  it('reads a JSON aggregate of requestPath and pageviews, and refuses an "Others" bucket', () => {
    const json = JSON.stringify({ result: { data: [{ requestPath: '/', pageviews: 26 }, { requestPath: '/e/s1/start/daily', pageviews: 11 }] } });
    expect(parseCounts(toPathCounts(json)).get('/e/s1/start/daily')).toBe(11);
    expect(() => toPathCounts(JSON.stringify({ data: [{ requestPath: 'Others', pageviews: 4 }] }))).toThrow(/Others/);
  });
});

describe('rates with small-sample rules (V6)', () => {
  it('suppresses under 10, qualifies under min, and shows a Wilson interval otherwise', () => {
    expect(rateText(3, 9)).toBe('suppressed (n = 9 < 10)');
    expect(rateText(7, 14)).toBe('50% (95% CI 27–73), small sample');
    expect(rateText(30, 60)).toMatch(/^50% \(95% CI \d+–\d+\)$/);
    // One decimal only from n = 100.
    expect(rateText(45, 100)).toMatch(/^45\.0% \(95% CI \d+\.\d–\d+\.\d\)$/);
    expect(rateText(5, 0)).toBe('no denominator');
    expect(rateText(12, 10)).toBe('n/a (count exceeds its denominator)');
  });
});

describe('period comparison (V6)', () => {
  const cur = parseCounts(['/e/s1/home/view/new,40', '/e/s1/home/play/new,20', '/e/s1/start/daily,30', '/e/s1/complete/daily,24', '/e/s1/visit/new,40'].join('\n'));
  const prior = parseCounts(['/e/s1/home/view/new,20', '/e/s1/home/play/new,8', '/e/s1/start/daily,12', '/e/s1/complete/daily,9', '/e/s1/visit/new,20'].join('\n'));
  it('shows counts, rates and change, and calls small samples directional', () => {
    const rows = comparePeriods(cur, prior, 's1');
    const starts = rows.find((r) => r.metric === 'Daily starts')!;
    expect(starts).toMatchObject({ kind: 'count', current: 30, prior: 12, change: '+18 (+150%)' });
    expect(starts.verdict).toMatch(/directional/);
    const act = rows.find((r) => r.metric === 'New-player activation')!;
    expect(act.kind).toBe('rate');
    expect(act.currentRate).toMatch(/^50%/);
    expect(act.priorRate).toMatch(/^40%/);
    expect(act.change).toBe('+10 points');
    expect(act.verdict).toMatch(/^directional only/);
    for (const r of rows) expect(r.verdict).not.toMatch(/significant/i);
  });
  it('suppresses a rate change when either period is under 10', () => {
    const tiny = parseCounts(['/e/s1/start/daily,6', '/e/s1/complete/daily,5'].join('\n'));
    expect(comparePeriods(cur, tiny, 's1').find((r) => r.metric === 'Daily completion')!.verdict).toMatch(/^suppressed/);
  });
  it('gives a rough interval only with 200+ per period', () => {
    const big = parseCounts(['/e/s1/start/daily,400', '/e/s1/complete/daily,360'].join('\n'));
    const old = parseCounts(['/e/s1/start/daily,400', '/e/s1/complete/daily,240'].join('\n'));
    expect(comparePeriods(big, old, 's1').find((r) => r.metric === 'Daily completion')!.verdict).toMatch(/^rough 95% interval .* excludes 0/);
  });
  it('splits 14 consecutive daily exports into trailing 7 and prior 7, and refuses gaps', () => {
    const days = Array.from({ length: 14 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, counts: parseCounts(`/e/s1/start/daily,${i + 1}`) }));
    const w = trailingWindows(days)!;
    expect(w.current.from).toBe('2026-12-08');
    expect(w.current.to).toBe('2026-12-14');
    expect(w.prior.from).toBe('2026-12-01');
    expect(sum(w.current.counts, '/e/s1/start/daily')).toBe(8 + 9 + 10 + 11 + 12 + 13 + 14);
    expect(sum(w.prior.counts, '/e/s1/start/daily')).toBe(28);
    expect(trailingWindows(days.slice(1))).toBeNull();
    expect(trailingWindows(days.filter((d) => d.date !== '2026-12-05'))).toBeNull();
  });
});

describe('readout as data (--json) and its markdown', () => {
  const text = readFileSync(new URL('./fixtures/pages-dec3-4-reconstructed.csv', import.meta.url), 'utf8');
  it('auto-detects s1 and says so; an explicit empty cohort names the one that has rows', () => {
    const r = buildReadout(text, { days: 2 });
    expect(r.cohort).toBe('s1');
    expect(renderReadout(r)).toMatch(/^Cohort s1, auto-detected/);
    expect(renderReadout(r)).not.toMatch(/analytics is off/);
    const beta = buildReadout(text, { cohort: 'beta' });
    expect(renderReadout(beta)).toMatch(/No \/e\/… \(beta, no season prefix\) paths in this export\. It does have s1 \(84 events\): pass --cohort s1\./);
  });
  it('is JSON-serialisable and keeps the Wilson/suppression rules', () => {
    const r = buildReadout(text, { days: 2 });
    const j = JSON.parse(JSON.stringify(r)) as { scorecard: { metric: string; status: string }[]; capacity: { level: string } };
    expect(j.scorecard.find((x) => x.metric === 'New-player activation')!.status).toBe('not assessed (n < 30)');
    expect(j.capacity.level).toBe('ok');
  });
  it('compares trailing 7 with prior 7 when the daily exports cover 14 days', () => {
    const daily = Array.from({ length: 14 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, counts: parseCounts(`/e/s1/start/daily,${i < 7 ? 2 : 4}\n/e/s1/complete/daily,${i < 7 ? 1 : 3}`) }));
    const r = buildReadout('/e/s1/start/daily,4', { daily });
    if ('empty' in r) throw new Error('unexpected');
    expect(r.comparison!.current).toBe('2026-12-08 to 2026-12-14');
    expect(r.comparison!.rows.find((x) => x.metric === 'Daily starts')).toMatchObject({ current: 28, prior: 14 });
    expect(renderReadout(r)).toMatch(/## Period comparison/);
  });
});
