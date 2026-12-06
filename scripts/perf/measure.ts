/**
 * Field-like performance measurements of a built Stat Window, in headless Chrome with CDP throttling.
 * Reusable for before/after tables: run it against the baseline and the candidate with the same flags.
 *
 *   npx vite build --outDir dist-perf && npx vite preview --outDir dist-perf --port 4360 --strictPort &
 *   node --experimental-strip-types --no-warnings --import ./scripts/social/resolve-ts.mjs \
 *     scripts/perf/measure.ts --base http://localhost:4360 --runs 5 --out /tmp/perf.json
 *
 * Flags: --base URL (required), --runs N (default 5), --out file.json, --profiles a,b,c, --scenarios home,results,
 *        --day YYYY-MM-DD (the pinned puzzle day, default 2026-12-05), --q slug (default biggest-blowout).
 * Every run uses a fresh browser context (cold HTTP cache, empty storage), so numbers are first-visit numbers.
 * Medians are printed as a Markdown table. Times are ms from navigation start unless named "after".
 *
 * Caveat: `vite preview` serves without Vercel's edge (no brotli, no HTTP/2, different cache headers), so
 * bytes are what preview sends (gzip) and absolute times are indicative; compare like with like.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { parseSlate } from '../../src/content/schema';
import { normalizeWindow } from '../../src/engine/game';
import { scoreWindow } from '../../src/engine/scoring';
import { SAVE_KEY } from '../../src/engine/storage';

type Profile = { name: string; mobile: boolean; viewport: { width: number; height: number }; cpu: number; net: null | { latency: number; down: number; up: number } };
// DevTools presets. Chrome's current "Slow 4G" uses exactly the numbers of its former "Fast 3G"
// (562.5 ms, 1.44 Mbps down, 675 kbps up), so one profile covers both names; "Slow 3G" bounds the worst case.
const SLOW4G = { latency: 562.5, down: (1.6 * 1_000_000 / 8) * 0.9, up: (750 * 1_000 / 8) * 0.9 };
const SLOW3G = { latency: 2000, down: (500 * 1_000 / 8) * 0.8, up: (500 * 1_000 / 8) * 0.8 };
const PROFILES: Profile[] = [
  { name: 'mobile-slow4g-fast3g-cpu4x', mobile: true, viewport: { width: 390, height: 844 }, cpu: 4, net: SLOW4G },
  { name: 'mobile-slow3g-cpu4x', mobile: true, viewport: { width: 390, height: 844 }, cpu: 4, net: SLOW3G },
  { name: 'desktop-unthrottled', mobile: false, viewport: { width: 1440, height: 900 }, cpu: 1, net: null },
];

const arg = (name: string, fallback?: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BASE = arg('base');
if (!BASE) throw new Error('--base http://localhost:PORT is required');
const RUNS = Number(arg('runs', '5'));
const DAY = arg('day', '2026-12-05')!;
const Q = arg('q', 'biggest-blowout')!;
const ONLY = arg('profiles')?.split(',');
// --scenarios home,results: run only the scenarios whose names contain one of these words.
const SCENARIO_FILTER = arg('scenarios', '')?.split(',').filter(Boolean) ?? [];
const NOW = new Date(`${DAY}T15:00:00Z`).getTime();

function finishedRun(day: string) {
  const slate = parseSlate(JSON.parse(readFileSync(new URL(`../../content/days/${day}.json`, import.meta.url), 'utf8')));
  const results = slate.questions.map((q) => {
    const w = normalizeWindow(q, { lo: Math.max(q.min, q.answer - q.step), hi: Math.min(q.max, q.answer + q.step) });
    return { questionId: q.id, ...w, ...scoreWindow(q, w), elapsedMs: 9_000 };
  });
  return { results, advanced: results.length };
}

/** Injected before any page script: marks when key UI first becomes usable, plus LCP, CLS, long tasks and canvas exports. */
function instrument(arg: { now: number; save: string | null; key: string }) {
  const w = window as unknown as Record<string, unknown> & { __m: Record<string, number>; __lt: { start: number; duration: number }[]; __blobs: { start: number; end: number; size: number }[]; __lcp: number; __cls: number; __fonts: number; __shifts: unknown };
  // Pin the puzzle day without fake timers (timers and performance.now stay real).
  const RealDate = Date;
  const offset = arg.now - RealDate.now();
  class Pinned extends RealDate {
    constructor(...a: unknown[]) { if (a.length) super(...(a as [number])); else super(RealDate.now() + offset); }
    static now() { return RealDate.now() + offset; }
  }
  (window as unknown as { Date: DateConstructor }).Date = Pinned as unknown as DateConstructor;
  if (arg.save && !sessionStorage.getItem('seeded')) { localStorage.setItem(arg.key, arg.save); sessionStorage.setItem('seeded', '1'); }
  w.__m = {}; w.__shifts = []; w.__lt = []; w.__blobs = []; w.__lcp = 0; w.__cls = 0; w.__fonts = 0;
  const marks: [string, string][] = [
    ['homePlay', '.home-play:not([disabled])'],
    ['qPlayable', '.warm-up--link [role="slider"]'],
    // A playable round: the round header plus a bracket that is not the home warm-up's.
    ['question', '.round-meta'],
    ['story', '.story'],
    ['results', '.results-score'],
    ['qReveal', '.warm-up--link .reveal-answer'],
  ];
  const playable = () => Array.from(document.querySelectorAll('[role="slider"]')).some((el) => !el.closest('.warm-up'));
  const check = () => { for (const [k, sel] of marks) if (!w.__m[k] && document.querySelector(sel) && (k !== 'question' || playable())) w.__m[k] = performance.now(); };
  new MutationObserver(check).observe(document, { childList: true, subtree: true, attributes: true });
  document.addEventListener('click', () => { w.__m.lastClick = performance.now(); w.__m.clsAfterClick = 0; for (const k of ['question', 'story']) delete w.__m[k]; }, true);
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean; sources?: { node?: Node }[] })[]) if (!e.hadRecentInput) {
      w.__cls += e.value;
      if (w.__m.lastClick) w.__m.clsAfterClick = (w.__m.clsAfterClick ?? 0) + e.value;
      (w.__shifts as unknown[]).push({ t: Math.round(e.startTime), v: +e.value.toFixed(4), src: (e.sources ?? []).map((x) => (x.node as Element | undefined)?.className?.toString?.() ?? x.node?.nodeName).slice(0, 3) });
    } }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__lt.push({ start: e.startTime, duration: e.duration }); }).observe({ type: 'longtask', buffered: true });
  } catch { /* unsupported */ }
  // When the web font has actually finished loading (fonts.ready resolves before any face is requested).
  document.fonts?.addEventListener('loadingdone', () => { if (!w.__fonts) w.__fonts = performance.now(); });
  const toBlob = HTMLCanvasElement.prototype.toBlob;
  const getContext = HTMLCanvasElement.prototype.getContext;
  const started = new WeakMap<HTMLCanvasElement, number>();
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...a: Parameters<typeof getContext>) {
    if (!started.has(this)) started.set(this, performance.now());
    return (getContext as (...x: unknown[]) => unknown).apply(this, a);
  } as typeof getContext;
  HTMLCanvasElement.prototype.toBlob = function (this: HTMLCanvasElement, cb: BlobCallback, ...rest: unknown[]) {
    const start = started.get(this) ?? performance.now();
    return (toBlob as (...x: unknown[]) => void).call(this, (b: Blob | null) => { w.__blobs.push({ start, end: performance.now(), size: b?.size ?? 0 }); cb(b); }, ...rest);
  };
}

async function open(browser: Browser, p: Profile, save: string | null): Promise<{ ctx: BrowserContext; page: Page; net: { requests: number; bytes: number; byType: Record<string, number> } }> {
  const ctx = await browser.newContext({ viewport: p.viewport, isMobile: p.mobile, hasTouch: p.mobile, deviceScaleFactor: p.mobile ? 3 : 1 });
  // A leaderboard/percentile backend is not served by vite preview: answer as a disabled one would.
  await ctx.route('**/api/**', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"status":"disabled"}' }));
  await ctx.addInitScript(instrument, { now: NOW, save, key: SAVE_KEY });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  if (p.net) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: p.net.latency, downloadThroughput: p.net.down, uploadThroughput: p.net.up });
  if (p.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: p.cpu });
  const net = { requests: 0, bytes: 0, byType: {} as Record<string, number> };
  const types = new Map<string, string>();
  cdp.on('Network.responseReceived', (e) => types.set(e.requestId, e.type));
  cdp.on('Network.loadingFinished', (e) => {
    net.requests++;
    net.bytes += e.encodedDataLength;
    const t = types.get(e.requestId) ?? 'Other';
    net.byType[t] = (net.byType[t] ?? 0) + e.encodedDataLength;
  });
  return { ctx, page, net };
}

const marks = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { __m: Record<string, number>; __lt: { start: number; duration: number }[]; __blobs: { start: number; end: number; size: number }[]; __lcp: number; __cls: number; __fonts: number };
  const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;
  const fonts = (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter((r) => r.name.endsWith('.woff2')).map((r) => ({ name: r.name.split('/').pop(), end: r.responseEnd, start: r.startTime }));
  return { shifts: (window as unknown as { __shifts: unknown[] }).__shifts, m: { ...w.__m }, lt: [...w.__lt], blobs: [...w.__blobs], lcp: w.__lcp, cls: w.__cls, fontsReady: w.__fonts, fcp, fonts };
});
const ltIn = (lt: { start: number; duration: number }[], from: number, to: number) => {
  const xs = lt.filter((t) => t.start >= from && t.start <= to);
  return { count: xs.length, total: Math.round(xs.reduce((s, t) => s + t.duration, 0)), max: Math.round(Math.max(0, ...xs.map((t) => t.duration))) };
};
const settle = (page: Page, ms: number) => page.waitForTimeout(ms);

type Row = Record<string, number>;
async function homeCold(browser: Browser, p: Profile): Promise<Row> {
  const { ctx, page, net } = await open(browser, p, null);
  await page.goto(BASE!, { waitUntil: 'load', timeout: 120_000 });
  await page.locator('.home-play').waitFor({ timeout: 60_000 });
  await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {});
  await settle(page, 1000);
  const a = await marks(page);
  const bytes = net.bytes, requests = net.requests;
  await page.locator('.home-play').click();
  await page.locator('.round-meta').waitFor({ timeout: 60_000 });
  await page.waitForFunction(() => (window as unknown as { __m: Record<string, number> }).__m.question, null, { timeout: 60_000 });
  const b = await marks(page);
  const firstRound = b.m.question! - b.m.lastClick!;
  const fontEnd = Math.max(0, ...a.fonts.map((f) => f.end));
  await ctx.close();
  return { requests, kB: Math.round(bytes / 1024), jsKB: Math.round((net.byType.Script ?? 0) / 1024), fontKB: Math.round((net.byType.Font ?? 0) / 1024), fcp: a.fcp, homeUsable: a.m.homePlay!, lcp: a.lcp, cls: a.cls, fontsReady: a.fontsReady, fontFiles: a.fonts.length, fontLoaded: fontEnd, afterPlayToRound: firstRound };
}

async function qCold(browser: Browser, p: Profile): Promise<Row> {
  const { ctx, page, net } = await open(browser, p, null);
  await page.goto(`${BASE}/q/${Q}`, { waitUntil: 'load', timeout: 120_000 });
  await page.locator('.warm-up--link [role="slider"]').first().waitFor({ timeout: 60_000 });
  await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {});
  await settle(page, 1000);
  const a = await marks(page);
  const requests = net.requests, kB = Math.round(net.bytes / 1024);
  // Reveal on the question page.
  await page.locator('.warm-up--link [role="slider"]').first().focus();
  await page.keyboard.press('PageUp');
  await page.locator('.warm-up--link').getByRole('button', { name: 'Lock it in' }).click();
  await page.locator('.warm-up--link .reveal-answer').waitFor();
  await settle(page, 1500);
  const b = await marks(page);
  await ctx.close();
  return { requests, kB, fcp: a.fcp, qPlayable: a.m.qPlayable!, lcp: a.lcp, cls: a.cls, afterLockToReveal: b.m.qReveal! - b.m.lastClick!, revealLongTaskMs: ltIn(b.lt, b.m.lastClick!, b.m.lastClick! + 2500).total };
}

async function roundReveal(browser: Browser, p: Profile): Promise<Row> {
  const save = JSON.stringify({ version: 1, runs: {}, settings: { sound: false, introSeen: true } });
  const { ctx, page } = await open(browser, p, save);
  await page.goto(BASE!, { waitUntil: 'load', timeout: 120_000 });
  await page.locator('.home-play').waitFor({ timeout: 60_000 });
  await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {});
  await page.locator('.home-play').click();
  await page.waitForFunction(() => (window as unknown as { __m: Record<string, number> }).__m.question, null, { timeout: 60_000 });
  const a = await marks(page);
  const toRound = a.m.question! - a.m.lastClick!;
  await page.getByRole('slider', { name: 'Low end of your window' }).focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Lock the window' }).click();
  await page.locator('.story').waitFor({ timeout: 30_000 });
  await settle(page, 2000);
  const b = await marks(page);
  const lt = ltIn(b.lt, b.m.lastClick!, b.m.lastClick! + 2500);
  await ctx.close();
  if (process.env.PERF_DEBUG) console.error(JSON.stringify(b.shifts));
  return { afterPlayToRound: toRound, afterLockToStory: b.m.story! - b.m.lastClick!, revealLongTasks: lt.count, revealLongTaskMs: lt.total, revealLongTaskMax: lt.max, clsSession: b.cls, clsAfterLock: b.m.clsAfterClick ?? 0 };
}

async function resultsImage(browser: Browser, p: Profile): Promise<Row> {
  const save = JSON.stringify({ version: 1, runs: { [DAY]: finishedRun(DAY) }, settings: { sound: false, introSeen: true } });
  const { ctx, page } = await open(browser, p, save);
  await page.goto(BASE!, { waitUntil: 'load', timeout: 120_000 });
  await page.locator('.results-score').waitFor({ timeout: 60_000 });
  await page.waitForFunction(() => (window as unknown as { __blobs: unknown[] }).__blobs.length >= 2, null, { timeout: 60_000 }).catch(() => {});
  await settle(page, 500);
  const a = await marks(page);
  const r = a.m.results!;
  const [portrait, story] = a.blobs;
  const end = story?.end ?? portrait?.end ?? r;
  const lt = ltIn(a.lt, r, end + 100);
  await ctx.close();
  return {
    resultsShown: r, lcp: a.lcp, cls: a.cls,
    afterResultsPortraitReady: portrait ? portrait.end - r : NaN, afterResultsStoryReady: story ? story.end - r : NaN,
    portraitDrawMs: portrait ? portrait.end - portrait.start : NaN, storyDrawMs: story ? story.end - story.start : NaN,
    imageLongTasks: lt.count, imageLongTaskMs: lt.total, imageLongTaskMax: lt.max,
    portraitKB: portrait ? Math.round(portrait.size / 1024) : NaN,
  };
}

const SCENARIOS = { 'home (new visitor)': homeCold, '/q link': qCold, 'round + reveal (returning)': roundReveal, 'results + share image': resultsImage } as const;
const median = (xs: number[]) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return NaN; const m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
const fmt = (k: string, v: number) => (!Number.isFinite(v) ? 'n/a' : k.startsWith('cls') ? v.toFixed(3) : String(Math.round(v)));

const browser = await chromium.launch({ channel: process.env.PERF_CHANNEL ?? 'chrome', headless: true });
const all: Record<string, Record<string, Row[]>> = {};
try {
  for (const p of PROFILES.filter((x) => !ONLY || ONLY.includes(x.name))) {
    for (const [name, fn] of Object.entries(SCENARIOS).filter(([n]) => !SCENARIO_FILTER.length || SCENARIO_FILTER.some((f) => n.includes(f)))) {
      const rows: Row[] = [];
      for (let i = 0; i < RUNS; i++) {
        try { rows.push(await fn(browser, p)); } catch (e) { console.error(`${p.name} ${name} run ${i + 1}: ${(e as Error).message.split('\n')[0]}`); }
      }
      (all[p.name] ??= {})[name] = rows;
      console.error(`done ${p.name} / ${name} (${rows.length}/${RUNS})`);
    }
  }
} finally {
  await browser.close();
}
const out = arg('out');
if (out) writeFileSync(out, JSON.stringify({ base: BASE, day: DAY, q: Q, runs: RUNS, at: new Date().toISOString(), all }, null, 2));
for (const [profile, scenarios] of Object.entries(all)) {
  console.log(`\n### ${profile} (median of ${RUNS})\n`);
  for (const [name, rows] of Object.entries(scenarios)) {
    if (!rows.length) { console.log(`- ${name}: all runs failed`); continue; }
    const keys = Object.keys(rows[0]!);
    console.log(`**${name}** (n=${rows.length})\n\n| ${keys.join(' | ')} |\n|${keys.map(() => '---').join('|')}|\n| ${keys.map((k) => fmt(k, median(rows.map((r) => r[k]!)))).join(' | ')} |\n`);
  }
}
