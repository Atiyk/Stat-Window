import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { puzzleStartUtcMs } from '../src/engine/daily';

/** Day 1 at 15:00 UTC. Every test pins the clock so the slate is deterministic. */
export const DAY1 = new Date('2026-11-15T15:00:00Z');
export const DAY2 = new Date('2026-11-16T15:00:00Z');
/** First, middle and last days of the NBA calendar, read from data/nba/calendar.json so a reschedule needs no test edits. */
const calendar = JSON.parse(readFileSync(new URL('../data/nba/calendar.json', import.meta.url), 'utf8')) as { cutover: string; days: { date: string }[] };
export const NBA_DAYS = calendar.days.map((d) => d.date);
export const NBA_CUTOVER = calendar.cutover;
const at3pm = (day: string) => new Date(`${day}T15:00:00Z`);
export const NBA_FIRST = at3pm(NBA_DAYS[0]!);
export const NBA_MIDDLE = at3pm(NBA_DAYS[24]!);
export const NBA_LAST = at3pm(NBA_DAYS.at(-1)!);
/** Ten minutes after midnight Eastern on a given day. */
export const justAfterMidnight = (day: string) => new Date(puzzleStartUtcMs(day) + 10 * 60_000);

/** Shared with legacy browser tests: an intentional Start is now mandatory before Q1. */
export async function startDailyIfNeeded(page: Page) {
  const skip = page.getByRole('button', { name: 'Skip tutorial and start' });
  const start = page.getByRole('button', { name: /^(Play today’s game|Play Game \d+|Start today's five|Start the challenge|Start practice)$/ }).first();
  await expect.poll(async () => {
    if (await skip.isVisible()) return 'skip';
    if (await start.isVisible()) return 'start';
    if (await page.locator('.question').isVisible()) return 'playing';
    // Do not mistake stale previous-day results during async archive navigation
    // for a finished new navigation; wait for the destination Start gate.
    return 'waiting';
  }, { timeout: 15_000 }).not.toBe('waiting');
  if (await skip.isVisible()) await skip.click();
  else if (await start.isVisible()) await start.click();
}

export async function openAt(page: Page, when: Date, path = '/') {
  await page.clock.setFixedTime(when);
  await page.goto(path);
  await startDailyIfNeeded(page);
  await expect(page.locator('.question')).toBeVisible();
}

export const lowBracket = (page: Page) => page.getByRole('slider', { name: 'Low end of your window' });
export const highBracket = (page: Page) => page.getByRole('slider', { name: 'High end of your window' });

/** Sets an exact window by typing into the two big numbers. */
export async function typeWindow(page: Page, lo: number, hi: number) {
  // Set high first when moving up so the low end never collides with it.
  await page.getByRole('button', { name: /^High end/ }).click();
  await page.getByRole('textbox', { name: /^High end/ }).fill(String(hi));
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: /^Low end/ }).click();
  await page.getByRole('textbox', { name: /^Low end/ }).fill(String(lo));
  await page.keyboard.press('Enter');
}

/** Locks the current window; if it is still the untouched full scale, nudges the low bracket in first. */
export async function lockAndSettle(page: Page) {
  if (await page.getByRole('button', { name: 'Pull the brackets in first' }).isVisible()) {
    await lowBracket(page).focus();
    await page.keyboard.press('ArrowRight');
  }
  await page.getByRole('button', { name: 'Lock the window' }).click();
  await expect(page.locator('.story')).toBeVisible({ timeout: 15_000 });
}

export async function next(page: Page) {
  await page.getByRole('button', { name: /Next question|See your day/ }).click();
}

/**
 * WebKit logs a same-origin request that a navigation (reload, goto) cancels as
 * "… cannot load <url> due to access control checks." (WebKit bugs 220621, 229515).
 * A same-origin load cannot fail an access-control check, so for the page's own origin (or a blob:
 * URL it made) this message only means "cancelled by leaving the page". Cross-origin
 * access-control errors stay in the gate.
 */
function cancelledByNavigation(origins: ReadonlySet<string>, text: string): boolean {
  const m = /\s(?:blob:)?(https?:\/\/\S+) due to access control checks\.$/.exec(text);
  if (!m) return false;
  try {
    return origins.has(new URL(m[1]!).origin);
  } catch {
    return false;
  }
}

export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  // Every origin this page's main frame has shown. page.url() alone is not enough: WebKit can
  // report the cancelled request while the next document is still provisional.
  const origins = new Set<string>();
  const remember = (url: string) => { try { const o = new URL(url).origin; if (o !== 'null') origins.add(o); } catch { /* about:blank */ } };
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) remember(f.url()); });
  page.on('request', (r) => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) remember(r.url()); });
  page.on('console', (m) => {
    // WebKit reports this unsupported, progressive-enhancement viewport token as
    // an error; Chromium uses it to resize the content for the virtual keyboard.
    // Keep every other console, runtime, network and HTTP error in the test gate.
    if (m.type() !== 'error' || m.text() === 'Viewport argument key "interactive-widget" not recognized and ignored.') return;
    if (cancelledByNavigation(origins, m.text())) return;
    // Say what the gate compared, so an unexpected access-control failure is diagnosable from CI.
    errors.push(m.text().includes('access control') ? `${JSON.stringify(m.text())} (page origins: ${[...origins].join(', ') || 'none'})` : m.text());
  });
  // WebKit can deliver the same cancelled-request message as a page error rather than a console line.
  page.on('pageerror', (e) => { if (!cancelledByNavigation(origins, e.message)) errors.push(e.message); });
  page.on('requestfailed', (r) => errors.push(`request failed: ${r.url()}`));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  return errors;
}

/** The home's Play button (the warm-up's own Play appears only after its reveal). */
export const homePlay = (page: Page) => page.locator('.home-play');

/** A new visitor's home carries the untimed warm-up below Play. */
export const warmUp = (page: Page) => page.locator('.home .warm-up');

/** Sets the home warm-up's window with the keyboard and locks it; resolves once the answer has landed. */
export async function playWarmUp(page: Page, steps: { lo: number; hi: number } = { lo: 55, hi: 4 }) {
  const w = warmUp(page);
  await w.getByRole('slider', { name: 'Low end of your window' }).focus();
  for (let i = 0; i < steps.lo; i++) await page.keyboard.press('ArrowRight');
  await w.getByRole('slider', { name: 'High end of your window' }).focus();
  for (let i = 0; i < steps.hi; i++) await page.keyboard.press('ArrowLeft');
  await w.getByRole('button', { name: 'Lock it in' }).click();
  await expect(w.locator('.teaching-story')).toBeVisible({ timeout: 15_000 });
}

/**
 * The exact copied-result layout (format E, src/share/result-text.ts) for a game number and total,
 * with or without a published percentile. Five tier marks, in order.
 */
export function resultTextPattern(no: number | string, total: number | string, top: number | string | null = null): RegExp {
  const marks = '(?:🧱|🏀|👌|🎯|🔥){5}';
  const tag = top === null ? '' : typeof top === 'number' ? ` · Top ${top}%` : ` · ${top}`;
  // e2: the last line is the personalized challenge link; untimed practice (no score in it) asks for a turn.
  const ask = top === 'Untimed practice' ? 'Your turn:' : 'Beat my score:';
  return new RegExp(`^Stat Window #${no} 🏀\n\n${total} PTS${tag}\n${marks}\n\n${ask}\nhttps://www\\.statwindow\\.app/c\\?day=\\d{4}-\\d{2}-\\d{2}(?:&\\S*)?&m=(?:copy|share)$`, 'u');
}

/** No share sheet and no way to copy (neither the Clipboard API nor the legacy execCommand path): the selectable-text fallback. */
export async function blockAllCopying(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    Document.prototype.execCommand = () => false;
  });
}
