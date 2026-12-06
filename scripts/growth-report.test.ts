import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseCounts } from './analytics-readout.ts';
import { campaignKind, growthReport, pageRows, recommend, renderGrowthReport } from './growth-report.ts';

const DEC = fileURLToPath(new URL('./fixtures/pages-dec3-4-reconstructed.csv', import.meta.url));
const root = fileURLToPath(new URL('../', import.meta.url));

describe('growth report', () => {
  const text = readFileSync(DEC, 'utf8');
  it('reads the reconstructed December 3-4 export as s1 with every section', () => {
    const r = growthReport(text, { days: 2 });
    if ('empty' in r) throw new Error('empty');
    expect(r.cohort).toBe('s1');
    expect(r.acquisition.rootPageViews).toBe(26);
    expect(r.acquisition.newBrowsers).toBeNull(); // not in the export: missing, not zero
    expect(r.acquisition.referral).toEqual([{ channel: 'x', landing: 4, start: 4, complete: 2, startsPerLanding: 'suppressed (n = 4 < 10)' }]);
    expect(r.modes[0]).toMatchObject({ mode: 'daily', starts: 11, completions: 9 });
    expect(r.modes[0]!.rate).toMatch(/small sample$/);
    expect(r.capacity!.level).toBe('ok');
    expect(r.recommendations.length).toBeGreaterThanOrEqual(3);
    expect(r.recommendations.length).toBeLessThanOrEqual(5);
    expect(r.recommendations[0]).toMatch(/^Too few daily starts to judge conversion \(11 < 30\)/);
    const md = renderGrowthReport(r);
    for (const h of ['Acquisition', 'Activation', 'Starts and completions', 'Returning', 'Sharing', 'Challenges', 'Question links', 'Campaigns', 'Errors', 'Capacity', 'Recommendations']) expect(md).toContain(`## ${h}`);
    expect(md).not.toMatch(/significant (change|difference|increase|drop)|~10%/);
    // V6 F-10: whole percents under n = 100, plain phrasing, no doubled parentheses.
    expect(md).toContain('| 7 | 14 | 50% (95% CI 27–73), small sample |');
    expect(md).not.toMatch(/\d\.\d% \(95% CI/);
    expect(md).toContain('Share taps: not in this export. Share outcomes: clipboard 2.');
    expect(md).toMatch(/^D1 return: not supplied\. Formula: visit\/return\/\*\/day1 ÷ visit\/new in the same range \(range approximation; use --daily for cohorts\)\.$/m);
    expect(md).not.toMatch(/\)\)/);
  }, 20_000);

  it('discovers every referral channel and campaign from the paths, grouping placement and SEO ids', () => {
    const t = ['/e/s1/referral/bluesky/landing,12', '/e/s1/referral/foundplay/landing,3', '/e/s1/referral/reminder/landing,2',
      '/e/s1/campaign/ig-bio/landing,20', '/e/s1/campaign/ig-bio/start,0', '/e/s1/campaign/seo-finals/landing,5', '/e/s1/campaign/x-launch/landing,1',
      '/e/s1/start/daily,3', '/nba-finals-trivia.html,9', '/,40'].join('\n');
    const r = growthReport(t, {});
    if ('empty' in r) throw new Error('empty');
    expect(r.acquisition.referral.map((x) => x.channel)).toEqual(['bluesky', 'foundplay', 'reminder']);
    expect(r.campaigns.rows.map((x) => [x.id, x.kind])).toEqual([['ig-bio', 'placement'], ['seo-finals', 'seo'], ['x-launch', 'legacy']]);
    expect(r.campaigns.noRowsYet).toContain('tt-bio');
    expect(r.acquisition.otherPages).toEqual([{ path: '/nba-finals-trivia.html', count: 9 }]);
    expect(r.recommendations.join(' ')).toMatch(/campaign ig-bio: 20 landings and 0 starts/);
  });

  it('lists failures first and adds a comparison with --compare', () => {
    const cur = '/e/s1/start/daily,40\n/e/s1/complete/daily,30\n/e/s1/failure/game,2';
    const r = growthReport(cur, { prior: { label: 'prior.csv', text: '/e/s1/start/daily,20\n/e/s1/complete/daily,10' } });
    if ('empty' in r) throw new Error('empty');
    expect(r.recommendations[0]).toMatch(/^Investigate 2 failure events \(failure\/game\)/);
    expect(r.comparison!.rows.find((x) => x.metric === 'Daily starts')).toMatchObject({ current: 40, prior: 20, change: '+20 (+100%)' });
    expect(renderGrowthReport(r)).toContain('## Period comparison');
  });

  it('says which cohort has rows when the chosen one is empty', () => {
    const r = growthReport(text, { cohort: 'beta' });
    expect(renderGrowthReport(r)).toMatch(/It does have s1 \(84 events\): pass --cohort s1/);
  });

  it('grades rates only when n >= min and the whole interval is past the threshold', () => {
    const base = { min: 30, errors: [], capacity: null, starts: 100, completes: 90, viewsNew: 29, playsNew: 1, qOpen: 0, qStart: 0, shares: 30, channels: [], hasCampaigns: true, hasDaily: true };
    expect(recommend(base).join(' ')).not.toMatch(/activation/i);
    expect(recommend({ ...base, viewsNew: 100, playsNew: 20 }).join(' ')).toMatch(/activation is below the 40% target/);
    expect(recommend({ ...base, viewsNew: 100, playsNew: 35 }).join(' ')).not.toMatch(/activation/i);
    expect(recommend(base).length).toBeGreaterThanOrEqual(1);
  });

  it('classifies campaign ids and reads non-event page rows', () => {
    expect(campaignKind('dm')).toBe('placement');
    expect(campaignKind('seo-how-to-play')).toBe('seo');
    expect(campaignKind('organic')).toBe('legacy');
    expect(pageRows('/,3\n/e/s1/x,4\n/how-to-play.html,2')).toEqual([{ path: '/', count: 3 }, { path: '/how-to-play.html', count: 2 }]);
    expect(parseCounts('/,3').size).toBe(0);
  });

  it('runs as one command and prints valid JSON with --json', () => {
    const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--import', './scripts/social/resolve-ts.mjs', 'scripts/growth-report.ts', DEC, '--days', '2', '--json'], { cwd: root, encoding: 'utf8', timeout: 60_000 });
    expect(r.status).toBe(0);
    expect((JSON.parse(r.stdout) as { cohort: string }).cohort).toBe('s1');
  }, 60_000);
});
