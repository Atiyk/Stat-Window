import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { SAVE_KEY } from '../src/engine/storage';
import { blockAllCopying, lockAndSettle, next, startDailyIfNeeded } from './helpers';

// Opt-in accessibility evidence, never part of CI: A11Y_AUDIT_DIR=/abs/dir npx playwright test e2e/a11y-audit.spec.ts --project=desktop
// Records axe results, keyboard traversal, focus visibility, target sizes and 200% text reflow as JSON for
// a human to triage into defects vs suggestions. Automated checks only: never a screen-reader session.
const DIR = process.env.A11Y_AUDIT_DIR;
test.skip(!DIR, 'opt-in: set A11Y_AUDIT_DIR to an absolute output folder');
test.describe.configure({ mode: 'serial' });

const TODAY = process.env.CAPTURE_DAY ?? '2026-12-05';
const NOW = new Date(`${TODAY}T15:00:00Z`);
const out: Record<string, unknown> = {};
test.afterAll(() => {
  if (!DIR) return;
  mkdirSync(DIR, { recursive: true });
  writeFileSync(join(DIR, 'a11y-audit.json'), JSON.stringify(out, null, 2));
});

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 4).map((n) => ({ target: n.target.join(' '), summary: n.failureSummary?.split('\n').slice(0, 2).join(' ') })) }));
}

/** Interactive elements smaller than 24×24 (WCAG 2.2 AA 2.5.8) or 44×44 (2.5.5 AAA, platform guidance), visible only. */
const targets = (page: Page) => page.evaluate(() => {
  const els = Array.from(document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary, [role="slider"], [role="button"], [tabindex]:not([tabindex="-1"])'));
  return els.filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; })
    .map((el) => { const r = el.getBoundingClientRect(); return { el: `${el.tagName.toLowerCase()}${el.className ? `.${String(el.className).split(' ')[0]}` : ''} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}"`, w: Math.round(r.width), h: Math.round(r.height), inline: getComputedStyle(el).display === 'inline' }; })
    .filter((t) => t.w < 44 || t.h < 44);
});

/** Tabs through the page, recording each focused element and whether a focus indicator is drawn. */
async function tabWalk(page: Page, max = 40) {
  const seen: { el: string; indicator: string }[] = [];
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      const ring = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 ? `outline ${s.outlineWidth} ${s.outlineColor}` : s.boxShadow !== 'none' ? `box-shadow ${s.boxShadow.slice(0, 40)}` : 'NONE';
      return { el: `${el.tagName.toLowerCase()}${el.className ? `.${String(el.className).split(' ')[0]}` : ''} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}"`, indicator: ring };
    });
    if (!f) continue;
    if (seen.length && seen[0]!.el === f.el && i > 2) break;
    seen.push(f);
  }
  return seen;
}

async function seed(page: Page, runs: Record<string, unknown> = {}) {
  await page.addInitScript(({ key, save }) => {
    if (!sessionStorage.getItem('seeded')) { localStorage.setItem(key, JSON.stringify(save)); sessionStorage.setItem('seeded', '1'); }
  }, { key: SAVE_KEY, save: { version: 1, runs, settings: { sound: false, introSeen: true } } });
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.route('**/api/**', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"status":"disabled"}' }));
});

test('axe and targets on key screens at 390×844', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const screens: Record<string, unknown> = {};
  await page.goto('/');
  await expect(page.locator('.home-play')).toBeVisible();
  screens.homeNew = { axe: await axe(page), small: await targets(page) };
  await page.goto('/q/biggest-blowout');
  const w = page.locator('.warm-up--link');
  await expect(w.getByRole('heading', { level: 1 })).toBeVisible();
  screens.qUnanswered = { axe: await axe(page), small: await targets(page) };
  await w.getByRole('slider', { name: 'Low end of your window' }).focus();
  await page.keyboard.press('PageUp');
  await w.getByRole('button', { name: 'Lock it in' }).click();
  await expect(w.locator('.reveal-answer')).toBeVisible();
  screens.qRevealed = { axe: await axe(page), small: await targets(page), focusAfterReveal: await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120)) };
  await page.goto(`/?day=${TODAY}&vs=245&time=58213&v=2&r=84.61.0.100.0&g=HHhH3`);
  await expect(page.locator('.ready-card')).toBeVisible();
  screens.challenge = { axe: await axe(page), small: await targets(page) };
  await startDailyIfNeeded(page);
  screens.round = { axe: await axe(page), small: await targets(page) };
  await lockAndSettle(page);
  screens.reveal = { axe: await axe(page), small: await targets(page) };
  for (let i = 0; i < 4; i++) { await next(page); await lockAndSettle(page); }
  await next(page);
  await expect(page.locator('.results-score')).toBeVisible();
  await page.waitForTimeout(1000);
  screens.results = { axe: await axe(page), small: await targets(page) };
  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  screens.helpDialog = { axe: await axe(page) };
  out.screens = screens;
});

test('keyboard only: home to results, focus order and indicators', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page);
  await page.goto('/');
  await expect(page.locator('.home-play')).toBeVisible();
  const log: unknown[] = [];
  log.push({ step: 'home tab order', walk: await tabWalk(page, 25) });
  // Reach Play by keyboard only.
  await page.locator('body').focus();
  let reached = false;
  for (let i = 0; i < 30 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await page.evaluate(() => document.activeElement?.classList.contains('home-play') ?? false);
  }
  log.push({ step: 'Play reachable by Tab', reached });
  await page.keyboard.press('Enter');
  await expect(page.locator('.round-meta')).toBeVisible();
  for (let r = 1; r <= 5; r++) {
    const focusAtStart = await page.evaluate(() => `${document.activeElement?.tagName} ${document.activeElement?.className}`);
    // Tab from the heading to the low bracket, move it, then Enter locks.
    let onSlider = false; let tabs = 0;
    for (; tabs < 15 && !onSlider; tabs++) {
      await page.keyboard.press('Tab');
      onSlider = await page.evaluate(() => document.activeElement?.getAttribute('role') === 'slider');
    }
    const slider = await page.evaluate(() => { const e = document.activeElement!; return { name: e.getAttribute('aria-label'), now: e.getAttribute('aria-valuenow'), text: e.getAttribute('aria-valuetext'), min: e.getAttribute('aria-valuemin'), max: e.getAttribute('aria-valuemax') }; });
    for (const k of ['ArrowRight', 'ArrowRight', 'PageUp', 'Home', 'End', 'ArrowLeft']) await page.keyboard.press(k);
    const after = await page.evaluate(() => document.activeElement?.getAttribute('aria-valuetext') ?? document.activeElement?.getAttribute('aria-valuenow'));
    await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    const revealed = await page.locator('.story').isVisible({ timeout: 10_000 }).catch(() => false);
    await page.waitForTimeout(800);
    const focusAfterLock = await page.evaluate(() => `${document.activeElement?.tagName} ${document.activeElement?.className} "${document.activeElement?.textContent?.trim().slice(0, 30)}"`);
    let onNext = false; let nTabs = 0;
    for (; nTabs < 25 && !onNext; nTabs++) {
      onNext = await page.evaluate(() => /Next question|See your day/.test(document.activeElement?.textContent ?? ''));
      if (!onNext) await page.keyboard.press('Tab');
    }
    log.push({ round: r, focusAtStart, tabsToSlider: tabs, slider, afterKeys: after, revealed, focusAfterLock, tabsToNext: nTabs, nextReached: onNext });
    await page.keyboard.press('Enter');
  }
  await expect(page.locator('.results-score')).toBeVisible();
  log.push({ step: 'results focus', focus: await page.evaluate(() => `${document.activeElement?.tagName} ${document.activeElement?.className}`), walk: await tabWalk(page, 30) });
  out.keyboard = log;
});

test('dialogs: focus moves in, is contained, Escape closes and focus returns', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page);
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'How to play' }).first();
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  const inside = async () => page.evaluate(() => !!document.activeElement?.closest('dialog'));
  const res: Record<string, unknown> = { focusInside: await inside() };
  const escaped: boolean[] = [];
  for (let i = 0; i < 20; i++) { await page.keyboard.press('Tab'); escaped.push(await inside()); }
  res.containedOver20Tabs = escaped.every(Boolean);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0).catch(() => {});
  res.closed = !(await page.getByRole('dialog').isVisible().catch(() => false));
  res.focusReturned = await trigger.evaluate((el) => el === document.activeElement);
  out.dialog = res;
});

test('no clipboard, no Web Share: results fallback is focused, labelled text', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await blockAllCopying(page);
  await seed(page);
  await page.goto('/');
  await startDailyIfNeeded(page);
  for (let i = 0; i < 5; i++) { await lockAndSettle(page); await next(page); }
  await expect(page.locator('.results-score')).toBeVisible();
  await page.getByRole('button', { name: /Copy result|Share/ }).first().click();
  await page.waitForTimeout(500);
  out.copyFallback = await page.evaluate(() => {
    const a = document.activeElement as HTMLTextAreaElement | null;
    const label = a?.labels?.[0]?.textContent ?? a?.getAttribute('aria-label') ?? null;
    return { tag: a?.tagName, selected: a && 'selectionStart' in a ? a.selectionEnd! - a.selectionStart! > 0 : false, label, live: Array.from(document.querySelectorAll('[role="status"],[aria-live]')).map((e) => e.textContent?.trim()).filter(Boolean) };
  });
});

for (const width of [320, 390]) {
  test(`200% text at ${width}px: sideways scroll and clipped text on each screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await seed(page);
    const big = () => page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    const measure = () => page.evaluate(() => ({
      sideways: document.documentElement.scrollWidth - innerWidth,
      clipped: Array.from(document.querySelectorAll<HTMLElement>('h1, h2, p, button, label, .reveal-answer, .results-score'))
        .filter((el) => el.offsetWidth > 0 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible')
        .map((el) => `${el.tagName.toLowerCase()}.${el.className.split(' ')[0]} "${el.textContent?.trim().slice(0, 30)}"`).slice(0, 8),
      offscreen: Array.from(document.querySelectorAll<HTMLElement>('button, [role="slider"]')).filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1); }).map((el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)),
    }));
    const res: Record<string, unknown> = {};
    await page.goto('/');
    await big();
    res.home = await measure();
    await page.goto('/q/biggest-blowout');
    await big();
    res.q = await measure();
    await page.goto('/');
    await big();
    await startDailyIfNeeded(page);
    res.round = await measure();
    await lockAndSettle(page);
    res.reveal = await measure();
    for (let i = 0; i < 4; i++) { await next(page); await lockAndSettle(page); }
    await next(page);
    await expect(page.locator('.results-score')).toBeVisible();
    res.results = await measure();
    out[`text200_${width}`] = res;
  });
}

test('reduced motion: animations and transitions under prefers-reduced-motion', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page);
  await page.goto('/');
  await startDailyIfNeeded(page);
  await lowBracketNudge(page);
  await page.getByRole('button', { name: 'Lock the window' }).click();
  const t0 = Date.now();
  await expect(page.locator('.story')).toBeVisible();
  const revealMs = Date.now() - t0;
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => ({ name: (a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty ?? 'js', dur: (a.effect?.getComputedTiming().duration as number) ?? 0, el: (a.effect as KeyframeEffect | null)?.target?.className?.toString().slice(0, 40) })).filter((a) => a.dur > 150));
  out.reducedMotion = { lockToStoryMs: revealMs, longAnimationsStillRunning: running };
});

async function lowBracketNudge(page: Page) {
  await page.getByRole('slider', { name: 'Low end of your window' }).focus();
  await page.keyboard.press('ArrowRight');
}
