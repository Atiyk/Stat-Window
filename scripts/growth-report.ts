/**
 * The daily growth report (docs/GROWTH-REPORTING.md): one command over one export, emitting
 * Markdown and JSON.
 *
 *   npm run growth:report -- <export.csv|.json> [--days N] [--daily <dir>] [--compare <prior export>]
 *                            [--cohort beta|s1|qa] [--min 30] [--sample-rate R] [--json] [--out <base>]
 *
 * Sections: acquisition (daily table and trailing 7 vs prior 7 with --daily), activation, starts and
 * completions, returning, sharing, challenges, question links, campaigns (legacy, placement and SEO
 * ids), errors, capacity, and three to five rule-based recommendations that refuse to conclude on
 * small samples. Rates follow the scorecard rules in analytics-readout.ts: suppressed under 10, a
 * Wilson 95% interval always, "small sample" under --min (30), and never called significant.
 * Replaces the older scripts/growth-report.mjs.
 */
import { writeFileSync } from 'node:fs';
import { CAMPAIGNS } from '../src/lib/campaigns.ts';
import {
  capacityReport, comparePeriods, detectCohort, emptyCohortMessage, forCohort, parseCounts, rateText, readExport, readFlags,
  renderComparison, retentionCohorts, scorecard, sharedOptions, sum, sumCounts, trailingWindows, wilson,
  allEvents, sampledEvents, type Cohort, type CompareRow, type Counts,
} from './analytics-readout.ts';

export const PLACEMENT_IDS = ['ig-bio', 'ig-story', 'tt-bio', 'yt-short', 'x-post', 'x-reply', 'threads-post', 'bsky-post', 'reddit-post', 'reddit-comment', 'dm'] as const;
export const campaignKind = (id: string): 'placement' | 'seo' | 'other' | 'legacy' =>
  id === 'other' ? 'other' : id.startsWith('seo-') ? 'seo' : (PLACEMENT_IDS as readonly string[]).includes(id) ? 'placement' : 'legacy';

type Line = { label: string; count: number; of?: number; rate?: string };
type Table = { title: string; columns: string[]; rows: (string | number)[][] };

/** Rows that are not /e/ events (the real `/` page view, static SEO pages): counted, never cohort-scoped. */
export function pageRows(text: string): { path: string; count: number }[] {
  const out: { path: string; count: number }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const m = /^"?(\/(?!e\/)[^",\t ]*)"?\s*[,\t ]\s*"?(\d+(?:,\d{3})*)"?$/.exec(raw.trim());
    if (m) out.push({ path: m[1]!, count: Number(m[2]!.replace(/,/g, '')) });
  }
  return out;
}

/** A count, or null when the export has no row under the prefix (missing is not zero). */
export const maybe = (c: Counts, ...prefixes: string[]): number | null =>
  [...c.keys()].some((p) => prefixes.some((x) => p === x || p.startsWith(`${x}/`))) ? sum(c, ...prefixes) : null;
// Missing is not zero: say so in words rather than print 0.
const v = (n: number | null) => (n === null ? 'not in this export' : String(n));
const matching = (c: Counts, re: RegExp) => [...c].filter(([p]) => re.test(p));
const total = (rows: [string, number][]) => rows.reduce((n, [, v]) => n + v, 0);

export type GrowthOptions = {
  cohort?: Cohort | undefined; min?: number; days?: number | null; sampleRate?: number;
  daily?: { date: string; counts: Counts }[] | null; prior?: { label: string; text: string } | null;
};

export function growthReport(text: string, opts: GrowthOptions = {}) {
  const min = opts.min ?? 30;
  const raw = parseCounts(text);
  const detected = detectCohort(raw);
  const cohort = opts.cohort ?? detected.cohort;
  const cohortNote = opts.cohort ? `Cohort ${cohort} (from --cohort).` : detected.note;
  const c = forCohort(raw, cohort);
  const r = (k: number, n: number) => rateText(k, n, min);
  if (c.size === 0) return { cohort, cohortNote, empty: emptyCohortMessage(cohort, detected.totals) } as const;

  // Acquisition
  const pages = pageRows(text);
  const root = pages.find((p) => p.path === '/')?.count ?? null;
  const referral = [...new Set(matching(c, /^\/e\/referral\/[a-z-]+\/landing$/).map(([p]) => p.split('/')[3]!))].sort()
    .map((ch) => ({ channel: ch, landing: sum(c, `/e/referral/${ch}/landing`), start: sum(c, `/e/referral/${ch}/start`), complete: sum(c, `/e/referral/${ch}/complete`) }));
  const acquisition = {
    rootPageViews: root,
    otherPages: pages.filter((p) => p.path !== '/'),
    newBrowsers: maybe(c, '/e/visit/new'),
    returningBrowserDays: maybe(c, '/e/visit/return'),
    homeViewsNew: maybe(c, '/e/home/view/new'),
    referral: referral.map((x) => ({ ...x, startsPerLanding: r(x.start, x.landing) })),
    daily: null as Table | null,
    trailing: null as { current: string; prior: string; rows: CompareRow[] } | null,
    trailingNote: '',
  };
  if (opts.daily?.length) {
    acquisition.daily = {
      title: 'Daily', columns: ['Day', 'New browsers', 'Home views (new)', 'Daily starts', 'Completions', 'Referral landings', 'Campaign landings'],
      rows: opts.daily.map((d) => {
        const x = forCohort(d.counts, cohort);
        return [d.date, sum(x, '/e/visit/new'), sum(x, '/e/home/view/new'), sum(x, '/e/start/daily'), sum(x, '/e/complete/daily'),
          total(matching(x, /^\/e\/referral\/[a-z-]+\/landing$/)), total(matching(x, /^\/e\/campaign\/[a-z0-9-]+\/landing$/))];
      }),
    };
    const w = trailingWindows(opts.daily);
    if (w) acquisition.trailing = { current: `${w.current.from} to ${w.current.to}`, prior: `${w.prior.from} to ${w.prior.to}`, rows: comparePeriods(w.current.counts, w.prior.counts, cohort, { min }) };
    else acquisition.trailingNote = `Trailing 7 vs prior 7 needs 14 consecutive daily exports ending on the latest one (have ${opts.daily.length}).`;
  } else acquisition.trailingNote = 'Pass --daily <folder of YYYY-MM-DD.csv> for the daily table and trailing 7 vs prior 7.';

  // Activation, starts and completions
  const playsNew = sum(c, '/e/home/play/new') + sum(c, '/e/warmup/home/play');
  const viewsNew = acquisition.homeViewsNew ?? 0;
  const activation: Line[] = [
    { label: 'Home views (new browsers)', count: viewsNew },
    { label: 'Play pressed (directly or after the introduction), per new-browser home view', count: playsNew, of: viewsNew, rate: r(playsNew, viewsNew) },
    { label: 'Home warm-up tried, per new-browser home view', count: sum(c, '/e/warmup/home/start'), of: viewsNew, rate: r(sum(c, '/e/warmup/home/start'), viewsNew) },
    { label: 'Official daily starts (any entry)', count: sum(c, '/e/start/daily') },
  ];
  const introViews = sum(c, '/e/warmup/home/open');
  if (introViews > 0) {
    const tried = sum(c, '/e/warmup/home/start');
    const done = sum(c, '/e/warmup/home/complete');
    const playAfter = sum(c, '/e/warmup/home/play');
    activation.push(
      { label: 'Introduction tried, per introduction shown', count: tried, of: introViews, rate: r(tried, introViews) },
      { label: 'Introduction revealed, per try', count: done, of: tried, rate: r(done, tried) },
      { label: 'Play pressed after introduction, per reveal', count: playAfter, of: done, rate: r(playAfter, done) },
    );
  }
  const modes = (['daily', 'practice', 'challenge'] as const).map((m) => ({ mode: m, starts: sum(c, `/e/start/${m}`), completions: sum(c, `/e/complete/${m}`), rate: r(sum(c, `/e/complete/${m}`), sum(c, `/e/start/${m}`)) }));

  // Returning
  const gaps = matching(c, /^\/e\/return-start\/daily\/[a-z0-9-]+$/).map(([p, n]) => ({ gap: p.split('/').at(-1)!, starts: n })).sort((a, b) => a.gap.localeCompare(b.gap));
  const retention = opts.daily?.length ? retentionCohorts(opts.daily, cohort) : null;
  const card = scorecard(raw, cohort, { min, retention: retention ? { d1: retention.d1.cohort ? retention.d1 : undefined, d7: retention.d7.cohort ? retention.d7 : undefined } : undefined });
  const returning = { returningBrowserDays: acquisition.returningBrowserDays, returnStarts: gaps, d1: card.find((x) => x.metric === 'D1 return')!, d7: card.find((x) => x.metric === 'D7 return')! };

  // Sharing
  const completes = sum(c, '/e/complete/daily');
  const outcomes = ['native', 'native-image', 'native-story', 'clipboard', 'link-copied', 'x', 'image-saved', 'story-saved'];
  const sharing = {
    taps: maybe(c, '/e/tap-share/daily'),
    byMethod: outcomes.map((m) => ({ method: m, count: sum(c, `/e/share/daily/${m}`) })).filter((x) => x.count > 0),
    actionsPerCompletion: card.find((x) => x.metric === 'Share actions per completion')!,
  };

  // Challenges
  const playable = sum(c, '/e/challenge-open/today', '/e/challenge-open/past');
  const challenge = {
    arrivals: maybe(c, '/e/challenge-open'), playable,
    arrivalPaths: matching(c, /^\/e\/challenge-open\//).map(([p, n]) => ({ path: p.slice(3), count: n })),
    starts: sum(c, '/e/start/challenge'), completions: sum(c, '/e/complete/challenge'),
    finishesPerPlayableArrival: r(sum(c, '/e/complete/challenge'), playable),
  };

  // Question links
  const slugs = [...new Set(matching(c, /^\/e\/q\/[a-z0-9-]+\/(open|complete|start)$/).map(([p]) => p.split('/')[3]!))].sort();
  const questions = slugs.map((s) => ({ slug: s, open: sum(c, `/e/q/${s}/open`), reveal: sum(c, `/e/q/${s}/complete`), start: sum(c, `/e/q/${s}/start`), startsPerOpen: r(sum(c, `/e/q/${s}/start`), sum(c, `/e/q/${s}/open`)) }));
  const qOpen = questions.reduce((n, q) => n + q.open, 0);
  const qStart = questions.reduce((n, q) => n + q.start, 0);

  // Campaigns
  const ids = [...new Set(matching(c, /^\/e\/campaign\/[a-z0-9-]+\/(landing|start|complete)$/).map(([p]) => p.split('/')[3]!))].sort();
  const campaigns = ids.map((id) => ({ id, kind: campaignKind(id), landing: sum(c, `/e/campaign/${id}/landing`), start: sum(c, `/e/campaign/${id}/start`), complete: sum(c, `/e/campaign/${id}/complete`), startsPerLanding: r(sum(c, `/e/campaign/${id}/start`), sum(c, `/e/campaign/${id}/landing`)) }));
  const silent = CAMPAIGNS.map((x) => x.id).filter((id) => !ids.includes(id) && campaignKind(id) !== 'legacy');

  // Errors and capacity
  const errors = matching(c, /^\/e\/failure\//).map(([p, n]) => ({ path: p.slice(3), count: n }));
  const days = opts.days ?? null;
  const capacity = days ? (({ ifRate: _f, ...rest }) => rest)(capacityReport(allEvents(text), sampledEvents(text), days, opts.sampleRate ?? 1)) : null;
  const comparison = opts.prior ? { current: 'this export', prior: opts.prior.label, rows: comparePeriods(raw, parseCounts(opts.prior.text), cohort, { min }) } : null;

  const starts = modes[0]!.starts;
  const recommendations = recommend({
    min, errors, capacity, starts, completes, viewsNew, playsNew, qOpen, qStart,
    shares: sharing.byMethod.reduce((n, x) => n + x.count, 0),
    channels: [...referral.map((x) => ({ name: `referral ${x.channel}`, landing: x.landing, start: x.start })), ...campaigns.map((x) => ({ name: `campaign ${x.id}`, landing: x.landing, start: x.start }))],
    hasCampaigns: ids.length > 0, hasDaily: Boolean(opts.daily?.length),
  });

  return {
    cohort, cohortNote, min, days,
    acquisition, activation, modes, returning, sharing, challenge,
    questions: { total: { open: qOpen, start: qStart, startsPerOpen: r(qStart, qOpen) }, bySlug: questions },
    campaigns: { rows: campaigns, noRowsYet: silent },
    errors, capacity, comparison, recommendations,
  };
}

type RecInput = {
  min: number; errors: { path: string; count: number }[]; capacity: { level: string; advice: string } | null;
  starts: number; completes: number; viewsNew: number; playsNew: number; qOpen: number; qStart: number; shares: number;
  channels: { name: string; landing: number; start: number }[]; hasCampaigns: boolean; hasDaily: boolean;
};

/** Three to five rule-based recommendations. Rate rules fire only when the whole Wilson interval is past the threshold and n >= min. */
export function recommend(x: RecInput): string[] {
  const out: string[] = [];
  const below = (k: number, n: number, target: number) => n >= x.min && k <= n && wilson(k, n)!.hi < target;
  const failures = x.errors.reduce((n, e) => n + e.count, 0);
  if (failures > 0) out.push(`Investigate ${failures} failure event${failures === 1 ? '' : 's'} (${x.errors.map((e) => e.path).join(', ')}) before pushing more traffic.`);
  if (x.capacity && x.capacity.level !== 'ok') out.push(x.capacity.advice);
  if (x.starts < x.min) out.push(`Too few daily starts to judge conversion (${x.starts} < ${x.min}). Keep collecting; don't change the funnel on these numbers.`);
  if (below(x.playsNew, x.viewsNew, 0.4)) out.push(`New-player activation is below the 40% target with n = ${x.viewsNew} (whole interval under it): review the home hero and warm-up.`);
  if (below(x.completes, x.starts, 0.8)) out.push(`Daily completion is below the 80% target with n = ${x.starts}: inspect the sampled round-by-round drop-off.`);
  if (below(x.qStart, x.qOpen, 0.3)) out.push(`Question links convert below the 30% target with n = ${x.qOpen}: check the Play step after the reveal.`);
  if (x.completes >= x.min && x.shares / x.completes < 0.25) out.push(`Share actions are ${(x.shares / x.completes).toFixed(2)} per completion (target 0.25, ratio, not a rate): look at the results share prompt.`);
  for (const ch of x.channels) if (ch.landing >= 10 && ch.start === 0) out.push(`${ch.name}: ${ch.landing} landings and 0 starts. Check the link opens a playable page.`);
  if (!x.hasCampaigns) out.push('No campaign rows yet. Tag posts with `npm run -s social -- links <slug> --placement <id>` so each placement can be read.');
  if (!x.hasDaily) out.push('Archive one export per Eastern day (YYYY-MM-DD.csv) and pass --daily, to get D1/D7 cohorts and trailing 7 vs prior 7.');
  out.push('Keep the baseline stable and rerun with --compare against the previous period before changing anything.');
  return [...new Set(out)].slice(0, 5);
}

type Report = ReturnType<typeof growthReport>;

export function renderGrowthReport(rep: Report): string {
  if ('empty' in rep) return `# Stat Window growth report\n\n${rep.cohortNote}\n\n${rep.empty}\n`;
  const o: string[] = ['# Stat Window growth report', '', rep.cohortNote, `Rates: suppressed under 10, a 95% Wilson interval otherwise, "small sample" under ${rep.min}; none is called significant. Events count browsers and actions, not people.`, ''];
  const table = (cols: string[], rows: (string | number | null)[][]) => [`| ${cols.join(' | ')} |`, `|${cols.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map((v) => (v === null ? 'not in export' : v)).join(' | ')} |`)].join('\n');
  const a = rep.acquisition;
  o.push('## Acquisition', '', table(['Measure', 'Count'], [
    ['Root page views (`/`, all cohorts)', a.rootPageViews], ...a.otherPages.map((p) => [`Page views \`${p.path}\``, p.count]),
    ['New browsers (visit/new)', a.newBrowsers], ['Returning browser-days (visit/return)', a.returningBrowserDays], ['Home views, new browsers', a.homeViewsNew],
  ]));
  if (a.referral.length) o.push('', table(['Referral channel', 'Landings', 'Starts', 'Finishes', 'Starts per landing'], a.referral.map((x) => [x.channel, x.landing, x.start, x.complete, x.startsPerLanding])));
  if (a.daily) o.push('', table(a.daily.columns, a.daily.rows));
  if (a.trailing) o.push('', '### Trailing 7 vs prior 7', '', renderComparison(a.trailing));
  else o.push('', a.trailingNote);
  o.push('', '## Activation', '', table(['Step', 'Count', 'Of', 'Rate'], rep.activation.map((x) => [x.label, x.count, x.of ?? '', x.rate ?? ''])));
  o.push('', '## Starts and completions', '', table(['Mode', 'Starts', 'Completions', 'Completion'], rep.modes.map((m) => [m.mode, m.starts, m.completions, m.rate])));
  o.push('', '## Returning', '', `Returning browser-days: ${v(rep.returning.returningBrowserDays)}.`);
  if (rep.returning.returnStarts.length) o.push('', table(['Official starts by gap since last finish', 'Starts'], rep.returning.returnStarts.map((g) => [g.gap, g.starts])));
  for (const d of [rep.returning.d1, rep.returning.d7]) o.push('', d.basis === 'not supplied' ? `${d.metric}: not supplied. Formula: ${d.equation}.` : `${d.metric}: ${d.numerator} of ${d.denominator}, ${d.rate}. Basis: ${d.basis}; ${d.status}. Formula: ${d.equation}.`);
  const outcomes = rep.sharing.byMethod.map((m) => `${m.method} ${m.count}`).join(', ');
  o.push('', '## Sharing', '', `Share taps: ${v(rep.sharing.taps)}. ${outcomes ? `Share outcomes: ${outcomes}.` : 'No share outcome rows.'}`,
    `Share actions per completion: ${rep.sharing.actionsPerCompletion.rate}; ${rep.sharing.actionsPerCompletion.status}.`);
  const ch = rep.challenge;
  o.push('', '## Challenges', '', `Arrivals ${v(ch.arrivals)} (playable ${ch.playable}), starts ${ch.starts}, finishes ${ch.completions}. Finishes per playable arrival: ${ch.finishesPerPlayableArrival}.`);
  if (ch.arrivalPaths.length) o.push('', table(['Arrival path', 'Count'], ch.arrivalPaths.map((x) => [x.path, x.count])));
  o.push('', '## Question links', '', `All slugs: ${rep.questions.total.open} opens, ${rep.questions.total.start} daily starts. Starts per open: ${rep.questions.total.startsPerOpen}.`);
  if (rep.questions.bySlug.length) o.push('', table(['Slug', 'Opens', 'Reveals', 'Daily starts', 'Starts per open'], rep.questions.bySlug.map((q) => [q.slug, q.open, q.reveal, q.start, q.startsPerOpen])));
  o.push('', '## Campaigns', '');
  o.push(rep.campaigns.rows.length ? table(['Id', 'Kind', 'Landings', 'Starts', 'Finishes', 'Starts per landing'], rep.campaigns.rows.map((x) => [x.id, x.kind, x.landing, x.start, x.complete, x.startsPerLanding])) : 'No campaign rows in this export.');
  if (rep.campaigns.noRowsYet.length) o.push('', `Placement and SEO ids with no rows yet: ${rep.campaigns.noRowsYet.join(', ')}.`);
  o.push('', '## Errors', '', rep.errors.length ? table(['Path', 'Count'], rep.errors.map((e) => [e.path, e.count])) : 'No failure rows.');
  o.push('', '## Capacity', '', rep.capacity
    ? `About ${rep.capacity.monthly.toLocaleString('en-US')} events a month at this rate (${(rep.capacity.share * 100).toFixed(0)}% of the 50,000 Hobby team allowance, this project only). ${rep.capacity.level === 'ok' ? 'Under 60%: no change needed.' : rep.capacity.advice}`
    : 'Pass --days N (the export\'s date range) to project monthly events.');
  if (rep.comparison) o.push('', '## Period comparison', '', renderComparison(rep.comparison));
  o.push('', '## Recommendations', '', ...rep.recommendations.map((x, i) => `${i + 1}. ${x}`), '');
  return o.join('\n');
}

if (process.argv[1]?.endsWith('growth-report.ts')) {
  try {
    const { positional, flags } = readFlags(process.argv.slice(2));
    const o = sharedOptions(flags);
    const file = positional[0];
    let text: string;
    let days = o.days;
    if (file) text = readExport(file);
    else if (o.daily?.length) {
      // No single export: report on the latest seven daily exports.
      const last = o.daily.slice(-7);
      text = [...sumCounts(last.map((d) => d.counts))].map(([p, n]) => `${p},${n}`).join('\n');
      days ??= last.length;
    } else throw new Error('usage: npm run growth:report -- <export.csv|.json> [--days N] [--daily <dir>] [--compare <prior export>] [--cohort beta|s1|qa] [--min 30] [--sample-rate R] [--json] [--out <base>]');
    const rep = growthReport(text, { ...o, days });
    const md = renderGrowthReport(rep);
    const json = `${JSON.stringify(rep, null, 2)}\n`;
    const out = flags.get('out');
    if (typeof out === 'string') {
      writeFileSync(`${out}.md`, md);
      writeFileSync(`${out}.json`, json);
      process.stderr.write(`Wrote ${out}.md and ${out}.json\n`);
    } else process.stdout.write(o.json ? json : md);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  }
}
