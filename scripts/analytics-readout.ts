/**
 * Turns the Vercel Web Analytics "Pages" counts into the funnel in docs/MEASUREMENT.md.
 *
 * Input: a text or CSV file with one "path,count" (or "path<TAB>count", or
 * "path count") pair per line, e.g. copied or exported from the dashboard's Pages
 * panel for one date range. Lines that are not /e/… paths are ignored.
 *
 *   node --experimental-strip-types scripts/analytics-readout.ts pages.csv [--min 30]
 *
 * Every rate needs at least --min events in its denominator (default 30);
 * below that it prints "not enough data" instead of a percentage.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type Counts = Map<string, number>;
export type Cohort = 'beta' | 's1' | 'qa';

export function parseCounts(text: string): Counts {
  const counts: Counts = new Map();
  let total = 0;
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (!/^"?\/e\//.test(line)) continue;
    const match = /^(?:"(\/e\/[a-z0-9/-]+)"|(\/e\/[a-z0-9/-]+))\s*[,\t ]\s*(?:"(\d+(?:,\d{3})*)"|(\d+(?:,\d{3})*))$/.exec(line);
    if (!match) throw new Error(`Malformed event count at row ${index + 1}`);
    const path = match[1] ?? match[2]!;
    const count = Number((match[3] ?? match[4]!).replace(/,/g, ''));
    if (!Number.isSafeInteger(count) || counts.has(path)) throw new Error(`Invalid or duplicate event count at row ${index + 1}`);
    total += count;
    if (!Number.isSafeInteger(total)) throw new Error('Event total exceeds safe integer range');
    counts.set(path, count);
  }
  return counts;
}

/** Sum of every path that starts with one of the prefixes. */
export function sum(counts: Counts, ...prefixes: string[]): number {
  let total = 0;
  for (const [path, n] of counts) if (prefixes.some((p) => path === p || path.startsWith(`${p}/`))) total += n;
  return total;
}

export type Row = { metric: string; numerator: number; denominator: number; rate: string; equation: string };

export function forCohort(counts: Counts, cohort: Cohort): Counts {
  const prefix = `/e/${cohort}/`;
  if (cohort === 'beta') return new Map([...counts].filter(([path]) => !/^\/e\/(s1|qa)\//.test(path)));
  return new Map([...counts].filter(([path]) => path.startsWith(prefix)).map(([path, n]) => [`/e/${path.slice(prefix.length)}`, n]));
}

export function readout(raw: Counts, min = 30, cohort: Cohort = 'beta'): Row[] {
  const counts = forCohort(raw, cohort);
  const rate = (num: number, den: number) =>
    den < min ? `not enough data (${den} < ${min})` : `${((num / den) * 100).toFixed(1)}%`;
  const row = (metric: string, equation: string, num: number, den: number, bounded = false): Row => ({
    metric,
    numerator: num,
    denominator: den,
    rate: num > 0 && den === 0 ? 'no denominator rows (missing, not zero)' : bounded && num > den ? 'data quality warning (downstream count exceeds upstream)' : rate(num, den),
    equation,
  });
  const countOnly = (metric: string, equation: string, n: number): Row => ({
    metric, equation, numerator: n, denominator: 0, rate: 'count only',
  });
  const rows: Row[] = [];
  // Activation (growth sprint, docs/GROWTH-ACTIVATION-SPRINT.md). Home views are browser-days on the
  // pregame home for today's official daily, a cleaner denominator than raw page loads.
  const viewsNew = sum(counts, '/e/home/view/new');
  const viewsReturn = sum(counts, '/e/home/view/return');
  // The headline activation rate: either Play on the new-browser home (the hero's, or the warm-up's
  // after its reveal, which starts the daily without a home/play).
  const playsNew = sum(counts, '/e/home/play/new') + sum(counts, '/e/warmup/home/play');
  rows.push(row('home (new browsers): Play pressed per home view, either button', '(home/play/new + warmup/home/play) ÷ home/view/new', playsNew, viewsNew, true));
  rows.push(row('home (new browsers): hero Play per home view', 'home/play/new ÷ home/view/new', sum(counts, '/e/home/play/new'), viewsNew, true));
  rows.push(row('home (returning): Play pressed per home view', 'home/play/return ÷ home/view/return', sum(counts, '/e/home/play/return'), viewsReturn, true));
  rows.push(row('home: official starts per home view (any entry)', 'return-start/daily/* ÷ home/view/*', sum(counts, '/e/return-start/daily'), viewsNew + viewsReturn));
  const wuStart = sum(counts, '/e/warmup/home/start');
  const wuDone = sum(counts, '/e/warmup/home/complete');
  rows.push(row('home warm-up: tried per new-browser home view', 'warmup/home/start ÷ home/view/new', wuStart, viewsNew, true));
  rows.push(row('home warm-up: answer revealed per try', 'warmup/home/complete ÷ warmup/home/start', wuDone, wuStart, true));
  rows.push(row('home warm-up: Play pressed per reveal', 'warmup/home/play ÷ warmup/home/complete', sum(counts, '/e/warmup/home/play'), wuDone, true));
  const qOpen = sum(counts, '/e/warmup/link/open');
  const qStart = sum(counts, '/e/warmup/link/start');
  const qDone = sum(counts, '/e/warmup/link/complete');
  rows.push(row('question links: tried per open', 'warmup/link/start ÷ warmup/link/open', qStart, qOpen, true));
  rows.push(row('question links: answer revealed per try', 'warmup/link/complete ÷ warmup/link/start', qDone, qStart, true));
  rows.push(row('question links: Play pressed per reveal', 'warmup/link/play ÷ warmup/link/complete', sum(counts, '/e/warmup/link/play'), qDone, true));
  rows.push(row('question links: skipped to today per open', 'warmup/link/skip ÷ warmup/link/open', sum(counts, '/e/warmup/link/skip'), qOpen, true));
  rows.push(countOnly('question links: unknown or retired slugs', 'warmup/link/invalid', sum(counts, '/e/warmup/link/invalid')));
  const returnStarts = sum(counts, '/e/return-start/daily');
  rows.push(row('official starts by a browser that finished one before', 'return-start/daily/gap-* ÷ return-start/daily/*', returnStarts - sum(counts, '/e/return-start/daily/first'), returnStarts, true));
  rows.push(countOnly('official starts the day after a finished daily', 'return-start/daily/gap-1', sum(counts, '/e/return-start/daily/gap-1')));
  rows.push(row('daily: results screens per finished game', 'results/daily ÷ complete/daily/*', sum(counts, '/e/results/daily'), sum(counts, '/e/complete/daily')));
  for (const mode of ['daily', 'practice', 'challenge'] as const) {
    rows.push(row(`${mode}: finishes per start`, `complete/${mode}/* ÷ start/${mode}`, sum(counts, `/e/complete/${mode}`), sum(counts, `/e/start/${mode}`), true));
  }
  const sampled = cohort !== 'beta' || sum(counts, '/e/sample') > 0;
  if (sampled) {
    const path = '/e/sample';
    const r1 = sum(counts, `${path}/lock/daily/r1`);
    const starts = sum(counts, `${path}/start/daily`);
    rows.push(row('sampled daily: first touch per start', 'sample/first-touch/daily ÷ sample/start/daily', sum(counts, `${path}/first-touch/daily`), starts, true));
    rows.push(row('sampled daily: round 1 locked per start', 'sample/lock/daily/r1/* ÷ sample/start/daily', r1, starts, true));
    for (let r = 2; r <= 5; r++) {
      rows.push(row(`sampled daily: round ${r} lock per round ${r - 1} lock`, `sample/lock/daily/r${r}/* ÷ sample/lock/daily/r${r - 1}/*`, sum(counts, `${path}/lock/daily/r${r}`), sum(counts, `${path}/lock/daily/r${r - 1}`), true));
    }
  } else for (const mode of ['daily', 'practice', 'challenge'] as const) {
    const start = sum(counts, `/e/start/${mode}`);
    const r1 = sum(counts, `/e/lock/${mode}/r1`);
    rows.push(row(`${mode}: first touch per start`, `first-touch/${mode} ÷ start/${mode}`, sum(counts, `/e/first-touch/${mode}`), start, true));
    rows.push(row(`${mode}: round 1 locked per start`, `lock/${mode}/r1/* ÷ start/${mode}`, r1, start, true));
    rows.push(row(`${mode}: finished all five per round 1 lock`, `complete/${mode}/* ÷ lock/${mode}/r1/*`, sum(counts, `/e/complete/${mode}`), r1, true));
    for (let r = 2; r <= 5; r++) {
      rows.push(
        row(`${mode}: reached round ${r} per round ${r - 1}`, `lock/${mode}/r${r}/* ÷ lock/${mode}/r${r - 1}/*`, sum(counts, `/e/lock/${mode}/r${r}`), sum(counts, `/e/lock/${mode}/r${r - 1}`), true),
      );
    }
  }
  const completes = sum(counts, '/e/complete/daily');
  const shares = sum(counts, '/e/share/daily');
  const shareActions = sum(counts, '/e/share/daily/native', '/e/share/daily/clipboard', '/e/share/daily/native-image', '/e/share/daily/image-saved');
  rows.push(row('daily: recorded share attempts per finished game', 'share/daily/* ÷ complete/daily/*', shares, completes));
  rows.push(row('daily: successful local actions per recorded share attempt', 'share/daily/{native,clipboard,native-image,image-saved} ÷ share/daily/*', shareActions, shares, true));
  const allShares = sum(counts, '/e/share/daily/native', '/e/share/daily/clipboard', '/e/share/practice/native', '/e/share/practice/clipboard', '/e/share/challenge/native', '/e/share/challenge/clipboard');
  rows.push(row('challenge starts per copied or handed-off link', 'start/challenge ÷ share/*/{native,clipboard}', sum(counts, '/e/start/challenge'), allShares));
  const opens = sum(counts, '/e/challenge-open/today', '/e/challenge-open/past');
  rows.push(row('challenge links that opened a playable day', 'challenge-open/{today,past}/* ÷ challenge-open/*', opens, sum(counts, '/e/challenge-open'), true));
  rows.push(row('referred finishes per playable challenge arrival', 'complete/challenge/* ÷ challenge-open/{today,past}/*', sum(counts, '/e/complete/challenge'), opens));
  let day1 = 0;
  let day7 = 0;
  for (const [path, n] of counts) {
    if (path.startsWith('/e/visit/return/') && path.endsWith('/day1')) day1 += n;
    if (path.startsWith('/e/visit/return/') && path.endsWith('/day7')) day7 += n;
  }
  const channels = new Set<string>();
  for (const path of counts.keys()) { const m = /^\/e\/referral\/([a-z-]+)\/landing$/.exec(path); if (m) channels.add(m[1]!); }
  for (const ch of [...channels].sort()) {
    rows.push(row(`referral ${ch}: finishes per landing`, `referral/${ch}/complete ÷ referral/${ch}/landing`, sum(counts, `/e/referral/${ch}/complete`), sum(counts, `/e/referral/${ch}/landing`)));
  }
  rows.push(countOnly('D1 return events', 'visit/return/*/day1 (no aligned acquisition cohort denominator)', day1));
  rows.push(countOnly('D7 return events', 'visit/return/*/day7 (no aligned acquisition cohort denominator)', day7));

  // Growth V2 funnel additions. Share taps (top of the share funnel) vs local outcomes.
  const primaryOutcomes = sum(counts, '/e/share/daily/native', '/e/share/daily/native-image', '/e/share/daily/clipboard');
  rows.push(row('daily: primary share outcomes per share tap', 'share/daily/{native,native-image,clipboard} ÷ tap-share/daily/*', primaryOutcomes, sum(counts, '/e/tap-share/daily'), true));
  rows.push(countOnly('challenge starts', 'start/challenge', sum(counts, '/e/start/challenge')));
  rows.push(countOnly('challenge finishes', 'complete/challenge/*', sum(counts, '/e/complete/challenge')));
  // Extension point: every distinct challenge-arrival path is listed, so a later marker on /c links
  // (for example a bounded share-method segment) shows up here without a readout change.
  for (const path of [...counts.keys()].filter((p) => p.startsWith('/e/challenge-open/')).sort()) {
    rows.push(countOnly(`challenge arrivals: ${path.slice(3)}`, path.slice(3), counts.get(path)!));
  }
  // Campaigns (src/lib/campaigns.ts): starts and finishes per tagged landing.
  const campaigns = new Set<string>();
  for (const path of counts.keys()) { const m = /^\/e\/campaign\/([a-z0-9-]+)\/(landing|start|complete)$/.exec(path); if (m) campaigns.add(m[1]!); }
  for (const id of [...campaigns].sort()) {
    const landings = sum(counts, `/e/campaign/${id}/landing`);
    rows.push(row(`campaign ${id}: starts per landing`, `campaign/${id}/start ÷ campaign/${id}/landing`, sum(counts, `/e/campaign/${id}/start`), landings));
    rows.push(row(`campaign ${id}: finishes per landing`, `campaign/${id}/complete ÷ campaign/${id}/landing`, sum(counts, `/e/campaign/${id}/complete`), landings));
  }
  // Promo question links, per slug and in total (start = official daily start that followed).
  const slugs = new Set<string>();
  for (const path of counts.keys()) { const m = /^\/e\/q\/([a-z0-9-]+)\/(open|complete|start)$/.exec(path); if (m) slugs.add(m[1]!); }
  if (slugs.size) {
    const qOpens = [...slugs].reduce((n, s) => n + sum(counts, `/e/q/${s}/open`), 0);
    const qStarts = [...slugs].reduce((n, s) => n + sum(counts, `/e/q/${s}/start`), 0);
    const qReveals = [...slugs].reduce((n, s) => n + sum(counts, `/e/q/${s}/complete`), 0);
    rows.push(row('question links (all slugs): reveals per open', 'q/*/complete ÷ q/*/open', qReveals, qOpens, true));
    rows.push(row('question links (all slugs): daily starts per open', 'q/*/start ÷ q/*/open', qStarts, qOpens, true));
    for (const slug of [...slugs].sort()) {
      rows.push(row(`question ${slug}: daily starts per open`, `q/${slug}/start ÷ q/${slug}/open`, sum(counts, `/e/q/${slug}/start`), sum(counts, `/e/q/${slug}/open`), true));
    }
  }

  // Survival (docs/SURVIVAL.md). Every start has exactly one source.
  const svStarts = sum(counts, '/e/survival/start');
  const svFirst = sum(counts, '/e/survival/start/cta', '/e/survival/start/link');
  rows.push(row('survival: starts from the results button per finished daily', 'survival/start/cta ÷ complete/daily/*', sum(counts, '/e/survival/start/cta'), completes));
  rows.push(row('survival: deliberate "Run it again" per first start', 'survival/start/again ÷ survival/start/{cta,link}', sum(counts, '/e/survival/start/again'), svFirst));
  for (const r of [5, 10, 15]) rows.push(row(`survival: survived round ${r} per start`, `survival/reach/r${r} ÷ survival/start/*`, sum(counts, `/e/survival/reach/r${r}`), svStarts, true));
  rows.push(row('survival: wins per start', 'survival/win ÷ survival/start/*', sum(counts, '/e/survival/win'), svStarts, true));
  const ends = sum(counts, '/e/survival/end');
  for (const band of ['r1-4', 'r5-8', 'r9-12', 'r13-16', 'r17-20']) {
    rows.push(row(`survival: runs ending in rounds ${band.slice(1)}`, `survival/end/${band}/* ÷ survival/end/*`, sum(counts, `/e/survival/end/${band}`), ends));
  }
  let short = 0;
  for (const [path, n] of counts) if (path.startsWith('/e/survival/end/') && path.endsWith('/short')) short += n;
  rows.push(row('survival: ends that were inside but under the minimum', 'survival/end/*/short ÷ survival/end/*', short, ends));

  // The experiment: per arm, per exposed browser-day.
  for (const arm of ['cta', 'control'] as const) {
    const exposed = sum(counts, `/e/x/survival-cta/${arm}/exposed`);
    rows.push(countOnly(`experiment ${arm}: first exposure events`, `x/survival-cta/${arm}/first-exposure`, sum(counts, `/e/x/survival-cta/${arm}/first-exposure`)));
    rows.push(row(`experiment ${arm}: next-day daily start per exposed browser-day`, `x/survival-cta/${arm}/next-day-start ÷ …/exposed (the range's two edges roughly cancel; not exact)`, sum(counts, `/e/x/survival-cta/${arm}/next-day-start`), exposed, true));
    rows.push(row(`experiment ${arm}: daily share attempts per exposed browser-day (guardrail)`, `x/survival-cta/${arm}/daily-share ÷ …/exposed`, sum(counts, `/e/x/survival-cta/${arm}/daily-share`), exposed));
  }
  return rows;
}

/** Vercel Hobby includes 50,000 Web Analytics events a month per team, across all its projects. */
export const HOBBY_MONTHLY_EVENTS = 50_000;

/**
 * Projected monthly analytics events from a Pages export covering `days` days. Counts every row of
 * the export (real page views and every cohort's `/e/` views), since all of them use the allowance.
 */
export function capacity(totalEvents: number, days: number, budget = HOBBY_MONTHLY_EVENTS): { monthly: number; share: number; warn: boolean } {
  const monthly = Math.round((totalEvents / Math.max(1, days)) * 30);
  const share = monthly / budget;
  return { monthly, share, warn: share >= 0.6 };
}

/** Sum of every count in an export, including non-/e/ rows such as the real `/` page view. */
export function allEvents(text: string): number {
  let total = 0;
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = /^"?(\/[^",\t ]*)"?\s*[,\t ]\s*"?(\d+(?:,\d{3})*)"?$/.exec(raw.trim());
    if (m) total += Number(m[2]!.replace(/,/g, ''));
  }
  return total;
}

/**
 * Difference in proportions (a − b) with a 95% normal-approximation interval.
 * Null for invalid counts, small samples or a boundary where the normal
 * approximation would give a misleading interval.
 */
export function diffInterval(aNum: number, aDen: number, bNum: number, bDen: number, min = 200): { diff: number; lo: number; hi: number } | null {
  if (![aNum, aDen, bNum, bDen, min].every(n => Number.isSafeInteger(n) && n >= 0)) return null;
  if (min < 1 || aDen < min || bDen < min || aNum === 0 || bNum === 0 || aNum >= aDen || bNum >= bDen) return null;
  const pa = aNum / aDen;
  const pb = bNum / bDen;
  const se = Math.sqrt((pa * (1 - pa)) / aDen + (pb * (1 - pb)) / bDen);
  const diff = pa - pb;
  return { diff, lo: diff - 1.96 * se, hi: diff + 1.96 * se };
}

/** Every row whose path is a sampled diagnostic (`/e/[cohort/]sample/…`): the part VITE_DIAGNOSTIC_SAMPLE scales. */
export function sampledEvents(text: string): number {
  let total = 0;
  for (const raw of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const m = /^"?(\/e\/(?:(?:s1|qa)\/)?sample\/[^",\t ]*)"?\s*[,\t ]\s*"?(\d+(?:,\d{3})*)"?$/.exec(raw.trim());
    if (m) total += Number(m[2]!.replace(/,/g, ''));
  }
  return total;
}

/**
 * Exact analytics events for one finished official daily, from the code (src/lib/track.ts, App.tsx,
 * Home.tsx, WarmUp.tsx) and pinned by e2e/analytics.spec.ts. Entry: `home` = Play on the home;
 * `warmup` = the home warm-up's Play; `question` = a /q/<slug> link's Play.
 */
export type GameProfile = {
  player: 'new' | 'return';
  entry: 'home' | 'warmup' | 'question';
  sampled: boolean;
  referral?: boolean;
  campaign?: boolean;
  shares?: number;
};
export function eventsPerGame(p: GameProfile): number {
  let n = 1; // the real `/` page view
  n += 1; // visit/new, or visit/return on the browser's first open of a new puzzle day
  n += p.entry === 'home' ? 2 // home/view + home/play
    : p.entry === 'warmup' ? 4 // home/view + warmup/home/{start,complete,play}
      : 7; // warmup/link/{open,start,complete,play} + q/<slug>/{open,complete,start}
  n += 5; // start/daily, return-start/daily/*, complete/daily/*, streak/daily/*, results/daily
  if (p.sampled) n += 7; // sample/start, sample/first-touch, five sample/lock
  if (p.referral) n += 3; // referral/<channel>/{landing,start,complete}
  if (p.campaign) n += 3; // campaign/<id>/{landing,start,complete}
  n += 2 * (p.shares ?? 0); // tap-share + share outcome
  return n;
}

export type CapacityLevel = 'ok' | 'warn' | 'urgent';
/**
 * Monthly projection split into sampled diagnostics and everything else, and what to do about it.
 * `rate` is the VITE_DIAGNOSTIC_SAMPLE the export was collected at (production default 1).
 */
export function capacityReport(totalEvents: number, sampled: number, days: number, rate = 1, budget = HOBBY_MONTHLY_EVENTS) {
  const per = 30 / Math.max(1, days);
  const monthly = Math.round(totalEvents * per);
  const sampledMonthly = Math.round(sampled * per);
  const share = monthly / budget;
  const ifRate = (next: number) => monthly - sampledMonthly + (rate > 0 ? Math.round(sampledMonthly * (next / rate)) : 0);
  const level: CapacityLevel = share >= 0.85 ? 'urgent' : share >= 0.6 ? 'warn' : 'ok';
  const advice = level === 'ok'
    ? 'No change needed.'
    : level === 'warn'
      ? `Owner: set VITE_DIAGNOSTIC_SAMPLE=0.25 for Production and redeploy through main (projected ${ifRate(0.25).toLocaleString('en-US')} a month after it).`
      : `Owner: set VITE_DIAGNOSTIC_SAMPLE=0 for Production and redeploy through main now (projected ${ifRate(0).toLocaleString('en-US')} a month after it). If that is still over the allowance, collection pauses for the rest of the month across the team; VITE_ANALYTICS=off is the last resort.`;
  return { monthly, sampledMonthly, share, level, advice, ifRate };
}

/** Wilson score 95% interval for k of n. Null when n is 0 or k is outside 0..n. */
export function wilson(k: number, n: number, z = 1.96): { lo: number; hi: number } | null {
  if (!(n > 0) || k < 0 || k > n) return null;
  const p = k / n;
  const den = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / den;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
  return { lo: Math.max(0, mid - half), hi: Math.min(1, mid + half) };
}

export type Pooled = { returns: number; cohort: number };
export type ScoreRow = {
  metric: string;
  target: string;
  numerator: number;
  denominator: number;
  rate: string;
  basis: 'measured' | 'estimated' | 'not supplied';
  status: string;
  equation: string;
};

/** True when the export has at least one row under any prefix (a missing row is not a zero). */
function has(counts: Counts, ...prefixes: string[]): boolean {
  for (const path of counts.keys()) if (prefixes.some((p) => path === p || path.startsWith(`${p}/`))) return true;
  return false;
}
const pct = (x: number) => (x * 100).toFixed(1);

/**
 * The growth scorecard: observed counts and rates against provisional targets. A rate is suppressed
 * under `floor` (default 10), shown with its Wilson interval but not assessed under `min` (default 30),
 * and assessed only by its interval: "meets" when the whole interval clears the target, "below" when
 * it is entirely under it.
 */
export function scorecard(raw: Counts, cohort: Cohort = 'beta', opts: { min?: number; floor?: number; retention?: { d1?: Pooled; d7?: Pooled } } = {}): ScoreRow[] {
  const min = opts.min ?? 30;
  const floor = opts.floor ?? 10;
  const c = forCohort(raw, cohort);
  const out: ScoreRow[] = [];
  const add = (metric: string, lo: number, hi: number | null, basis: ScoreRow['basis'], num: number, den: number, equation: string, numPresent = true) => {
    const target = `${hi === null ? `${lo * 100}%+` : `${lo * 100}–${hi * 100}%`} (provisional)`;
    const base = { metric, target, numerator: num, denominator: den, basis, equation };
    if (basis === 'not supplied' || den === 0) { out.push({ ...base, rate: 'not supplied', status: 'no data' }); return; }
    if (num > den) { out.push({ ...base, rate: 'n/a', status: 'data quality warning (numerator exceeds denominator)' }); return; }
    if (den < floor) { out.push({ ...base, rate: `suppressed (n = ${den} < ${floor})`, status: `not assessed (n < ${floor})` }); return; }
    const ci = wilson(num, den)!;
    const text = `${pct(num / den)}% (95% CI ${pct(ci.lo)}–${pct(ci.hi)})`;
    if (den < min) { out.push({ ...base, rate: `${text}, small sample`, status: `not assessed (n < ${min})` }); return; }
    if (!numPresent) { out.push({ ...base, rate: text, status: 'not assessed (no numerator rows: zero, or not in the export)' }); return; }
    let status = ci.hi < lo ? 'below target'
      : hi !== null && ci.lo > hi ? 'above target band'
        : ci.lo >= lo && (hi === null || ci.hi <= hi) ? 'meets target'
          : 'inconclusive (interval overlaps target)';
    if (basis === 'estimated') status += ', estimated';
    out.push({ ...base, rate: text, status });
  };
  const viewsNew = sum(c, '/e/home/view/new');
  add('New-player activation', 0.4, 0.5, has(c, '/e/home/view/new') ? 'measured' : 'not supplied',
    sum(c, '/e/home/play/new') + sum(c, '/e/warmup/home/play'), viewsNew, '(home/play/new + warmup/home/play) ÷ home/view/new', has(c, '/e/home/play/new', '/e/warmup/home/play'));

  const touches = sum(c, '/e/sample/first-touch/daily');
  if (has(c, '/e/sample/start/daily')) add('First interaction among starters', 0.9, null, 'measured', touches, sum(c, '/e/sample/start/daily'), 'sample/first-touch/daily ÷ sample/start/daily', has(c, '/e/sample/first-touch/daily'));
  else if (has(c, '/e/sample/first-touch/daily') && has(c, '/e/start/daily')) add('First interaction among starters', 0.9, null, 'estimated', touches, sum(c, '/e/start/daily'), 'sample/first-touch/daily ÷ start/daily (sample/start row missing; assumes sample rate 1 and writable storage)');
  else add('First interaction among starters', 0.9, null, 'not supplied', 0, 0, 'sample/first-touch/daily ÷ sample/start/daily');

  const completes = sum(c, '/e/complete/daily');
  add('Daily completion', 0.8, null, has(c, '/e/start/daily') ? 'measured' : 'not supplied', completes, sum(c, '/e/start/daily'), 'complete/daily/* ÷ start/daily', has(c, '/e/complete/daily'));

  const outcomes = ['native', 'native-image', 'native-story', 'clipboard', 'link-copied', 'x', 'image-saved', 'story-saved'].map((m) => `/e/share/daily/${m}`);
  // Share actions are not one per player (one player can copy and also post to X), so this is a
  // plain ratio: no binomial interval, no proportion grading, and a value above 1 is valid.
  const shares = sum(c, ...outcomes);
  {
    const base = { metric: 'Share actions per completion', target: '0.25+ per completion (provisional)', numerator: shares, denominator: completes,
      basis: (has(c, '/e/complete/daily') ? 'measured' : 'not supplied') as ScoreRow['basis'],
      equation: 'share/daily/{native,native-image,native-story,clipboard,link-copied,x,image-saved,story-saved} ÷ complete/daily/* (local actions, not deliveries or players)' };
    const ratio = completes ? `${(shares / completes).toFixed(2)} per completion (actions, not players)` : '';
    if (base.basis === 'not supplied' || completes === 0) out.push({ ...base, rate: 'not supplied', status: 'no data' });
    else if (completes < floor) out.push({ ...base, rate: `suppressed (n = ${completes} < ${floor})`, status: `not assessed (n < ${floor})` });
    else if (completes < min) out.push({ ...base, rate: `${ratio}, small sample`, status: `not assessed (n < ${min})` });
    else if (!has(c, ...outcomes)) out.push({ ...base, rate: ratio, status: 'not assessed (no numerator rows: zero, or not in the export)' });
    else out.push({ ...base, rate: ratio, status: `${shares / completes >= 0.25 ? 'above' : 'below'} target (point estimate, ratio)` });
  }

  const ret = (name: string, lo: number, hi: number, k: 1 | 7, pooled: Pooled | undefined) => {
    if (pooled) { add(name, lo, hi, 'measured', pooled.returns, pooled.cohort, `visit/return/*/day${k} on cohort day + ${k} ÷ visit/new on cohort day (mature cohorts, dated exports)`); return; }
    let n = 0;
    let any = false;
    for (const [path, v] of c) if (path.startsWith('/e/visit/return/') && path.endsWith(`/day${k}`)) { n += v; any = true; }
    add(name, lo, hi, any && has(c, '/e/visit/new') ? 'estimated' : 'not supplied', n, sum(c, '/e/visit/new'),
      `visit/return/*/day${k} ÷ visit/new in the same range (range approximation; use --daily for cohorts)`);
  };
  ret('D1 return', 0.25, 0.35, 1, opts.retention?.d1);
  ret('D7 return', 0.1, 0.2, 7, opts.retention?.d7);

  let qOpen = 0, qStart = 0, qAny = false;
  for (const [path, v] of c) {
    if (/^\/e\/q\/[a-z0-9-]+\/open$/.test(path)) { qOpen += v; qAny = true; }
    if (/^\/e\/q\/[a-z0-9-]+\/start$/.test(path)) qStart += v;
  }
  if (qAny) add('Question link to daily start', 0.3, null, 'measured', qStart, qOpen, 'q/*/start ÷ q/*/open', [...c.keys()].some((p) => /^\/e\/q\/[a-z0-9-]+\/start$/.test(p)));
  else if (has(c, '/e/warmup/link/open')) add('Question link to daily start', 0.3, null, 'estimated', sum(c, '/e/warmup/link/play'), sum(c, '/e/warmup/link/open'), 'warmup/link/play ÷ warmup/link/open (Play press, not a confirmed start)');
  else add('Question link to daily start', 0.3, null, 'not supplied', 0, 0, 'q/*/start ÷ q/*/open');
  return out;
}

export type CohortDay = {
  date: string;
  newBrowsers: number;
  d1: number | null; d1Mature: boolean;
  d7: number | null; d7Mature: boolean;
  /** Official starts on date + 1 by browsers that finished an official daily on `date` (return-start gap-1). */
  restarts: number | null;
  /** Completed official dailies on `date`, one per browser (streak/daily/*). */
  finishers: number;
};

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * D1/D7 cohorts from one export per Eastern puzzle day. `/e/visit/return/…/day1` on day N + 1 counts
 * browsers whose first visit was day N, so D1 = that ÷ visit/new on day N. A cohort is mature only
 * when the export for day N + k is present. Pooled rates use mature cohorts only.
 */
export function retentionCohorts(days: { date: string; counts: Counts }[], cohort: Cohort = 'beta') {
  const byDate = new Map<string, Counts>();
  for (const d of days) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || addDays(d.date, 0) !== d.date) throw new Error(`Bad export date ${d.date}`);
    if (byDate.has(d.date)) throw new Error(`Duplicate export date ${d.date}`);
    byDate.set(d.date, forCohort(d.counts, cohort));
  }
  const returnsOn = (date: string, k: 1 | 7) => {
    const c = byDate.get(date);
    if (!c) return null;
    let n = 0;
    for (const [path, v] of c) if (path.startsWith('/e/visit/return/') && path.endsWith(`/day${k}`)) n += v;
    return n;
  };
  const cohorts: CohortDay[] = [...byDate.keys()].sort().map((date) => {
    const c = byDate.get(date)!;
    const d1 = returnsOn(addDays(date, 1), 1);
    const d7 = returnsOn(addDays(date, 7), 7);
    const next = byDate.get(addDays(date, 1));
    return {
      date, newBrowsers: sum(c, '/e/visit/new'),
      d1, d1Mature: d1 !== null, d7, d7Mature: d7 !== null,
      restarts: next ? sum(next, '/e/return-start/daily/gap-1') : null,
      finishers: sum(c, '/e/streak/daily'),
    };
  });
  const pool = (pick: (x: CohortDay) => [number | null, number]): Pooled => cohorts.reduce((acc, x) => {
    const [r, den] = pick(x);
    return r === null ? acc : { returns: acc.returns + r, cohort: acc.cohort + den };
  }, { returns: 0, cohort: 0 });
  return {
    cohorts,
    d1: pool((x) => [x.d1, x.newBrowsers]),
    d7: pool((x) => [x.d7, x.newBrowsers]),
    restart: pool((x) => [x.restarts, x.finishers]),
  };
}

if (process.argv[1]?.endsWith('analytics-readout.ts')) {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: analytics-readout.ts <pages.csv> [--cohort beta|s1|qa] [--min 30] [--days N] [--sample-rate R] [--daily <dir of YYYY-MM-DD*.csv>]');
    process.exit(2);
  }
  const i = process.argv.indexOf('--min');
  const min = i > -1 ? Number(process.argv[i + 1]) : 30;
  if (!Number.isSafeInteger(min) || min < 1) {
    console.error('--min must be a positive whole number');
    process.exit(2);
  }
  const j = process.argv.indexOf('--cohort');
  const cohort = j > -1 ? process.argv[j + 1] : 'beta';
  if (cohort !== 'beta' && cohort !== 's1' && cohort !== 'qa') {
    console.error('--cohort must be beta, s1 or qa');
    process.exit(2);
  }
  const k = process.argv.indexOf('--days');
  const days = k > -1 ? Number(process.argv[k + 1]) : null;
  if (days !== null && (!Number.isSafeInteger(days) || days < 1)) {
    console.error('--days must be a positive whole number');
    process.exit(2);
  }
  let parsed: Counts;
  let text = '';
  try {
    text = readFileSync(file, 'utf8');
    parsed = parseCounts(text);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  }
  const counts = forCohort(parsed, cohort);
  if (counts.size === 0) {
    console.log('No /e/… paths found: analytics is off, or no events have arrived yet. Not enough data.');
    process.exit(0);
  }
  console.log('| Metric | Count | Of | Rate | Equation |\n|---|---|---|---|---|');
  for (const r of readout(parsed, min, cohort)) console.log(`| ${r.metric} | ${r.numerator} | ${r.denominator} | ${r.rate} | ${r.equation} |`);
  const x = (arm: string, step: string) => sum(counts, `/e/x/survival-cta/${arm}/${step}`);
  const enoughBrowsers = x('cta', 'first-exposure') >= 200 && x('control', 'first-exposure') >= 200;
  const ctaStarts = x('cta', 'next-day-start');
  const controlStarts = x('control', 'next-day-start');
  const ctaExposed = x('cta', 'exposed');
  const controlExposed = x('control', 'exposed');
  const impossible = ctaStarts > ctaExposed || controlStarts > controlExposed;
  const ci = enoughBrowsers ? diffInterval(ctaStarts, ctaExposed, controlStarts, controlExposed) : null;
  console.log(
    ci
      ? `\nExperiment, next-day start per exposed browser-day, cta − control: ${(ci.diff * 100).toFixed(1)} points (rough 95% interval ${(ci.lo * 100).toFixed(1)} to ${(ci.hi * 100).toFixed(1)}). It treats each browser-day as independent, so the real interval is wider; an interval near or across 0 is no evidence either way.`
      : impossible
        ? '\nExperiment data quality warning: next-day starts exceed exposures. Check reporting dates and deduplication.'
        : '\nExperiment: insufficient data for an interval. Each arm needs 200 first exposures, 200 total exposure events and next-day start counts between zero and total exposures.',
  );
  const r = process.argv.indexOf('--sample-rate');
  const sampleRate = r > -1 ? Number(process.argv[r + 1]) : 1;
  if (!Number.isFinite(sampleRate) || sampleRate < 0 || sampleRate > 1) {
    console.error('--sample-rate must be between 0 and 1 (the VITE_DIAGNOSTIC_SAMPLE the export was collected at)');
    process.exit(2);
  }
  const dd = process.argv.indexOf('--daily');
  let retention: ReturnType<typeof retentionCohorts> | null = null;
  if (dd > -1) {
    const dir = process.argv[dd + 1];
    try {
      const files = readdirSync(dir!).filter((f) => /^\d{4}-\d{2}-\d{2}.*\.csv$/.test(f));
      retention = retentionCohorts(files.map((f) => ({ date: f.slice(0, 10), counts: parseCounts(readFileSync(join(dir!, f), 'utf8')) })), cohort);
    } catch (error) {
      console.error(`--daily: ${error instanceof Error ? error.message : String(error)}`);
      process.exit(2);
    }
  }

  console.log('\n## Growth scorecard\n');
  console.log('Targets are provisional. Rates under 10 are suppressed; under ' + min + ' they show a 95% Wilson interval but are not assessed. "Estimated" rows use a proxy denominator named in the equation.\n');
  console.log('| Metric | Target | Count | Of | Rate | Basis | Status | Equation |\n|---|---|---|---|---|---|---|---|');
  const mature = retention ? { d1: retention.d1.cohort > 0 ? retention.d1 : undefined, d7: retention.d7.cohort > 0 ? retention.d7 : undefined } : undefined;
  for (const row of scorecard(parsed, cohort, { min, retention: mature })) {
    console.log(`| ${row.metric} | ${row.target} | ${row.numerator} | ${row.denominator} | ${row.rate} | ${row.basis} | ${row.status} | ${row.equation} |`);
  }
  if (retention) {
    console.log('\n## Retention cohorts (dated daily exports)\n');
    console.log('| Cohort day | New browsers | D1 returns | D7 returns | Next-day restarts / finishers |\n|---|---|---|---|---|');
    for (const c of retention.cohorts) {
      console.log(`| ${c.date} | ${c.newBrowsers} | ${c.d1Mature ? c.d1 : 'immature'} | ${c.d7Mature ? c.d7 : 'immature'} | ${c.restarts === null ? 'immature' : `${c.restarts} / ${c.finishers}`} |`);
    }
    const line = (name: string, p: Pooled) => {
      const ci = wilson(p.returns, p.cohort);
      return p.cohort < 10 || !ci ? `${name}: ${p.returns} of ${p.cohort} (suppressed under 10)` : `${name}: ${p.returns} of ${p.cohort}, ${pct(p.returns / p.cohort)}% (95% CI ${pct(ci.lo)}–${pct(ci.hi)})${p.cohort < min ? ', small sample' : ''}`;
    };
    console.log(`\n${line('Pooled D1 (mature cohorts)', retention.d1)}\n${line('Pooled D7 (mature cohorts)', retention.d7)}\n${line('Next-day restart per finisher', retention.restart)}`);
  }

  if (days !== null) {
    const c = capacityReport(allEvents(text), sampledEvents(text), days, sampleRate);
    console.log(`\n## Capacity\n\nAbout ${c.monthly.toLocaleString('en-US')} events a month at this rate (${(c.share * 100).toFixed(0)}% of the 50,000 Hobby team allowance, before other projects on the team). Sampled diagnostics: ${c.sampledMonthly.toLocaleString('en-US')} of them, at VITE_DIAGNOSTIC_SAMPLE=${sampleRate}. ${c.level === 'ok' ? 'Under 60%: no change needed.' : `${c.level === 'warn' ? 'Warning, over 60%.' : 'Urgent, over 85%.'} ${c.advice}`} See docs/MEASUREMENT.md, "Diagnostics sampling".`);
  } else {
    console.log('\nCapacity: pass --days N (the export\'s date range) to project monthly events against the Hobby allowance.');
  }
  console.log('\nBrowsers, not people; share attempts, not deliveries. See docs/MEASUREMENT.md.');
}
