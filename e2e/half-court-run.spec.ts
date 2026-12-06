import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { parseSlate, type Question } from '../src/content/schema';
import { HOOP } from '../src/engine/court';
import { courtPosition } from '../src/engine/court-run';
import { shotDistance } from '../src/engine/shot-chart';
import { normalizeWindow, totalPoints, type RoundRecord } from '../src/engine/game';
import { potentialPoints as potential, scoreWindow, type Window } from '../src/engine/scoring';
import { SAVE_KEY, type SaveData } from '../src/engine/storage';
import { lockAndSettle, next, startDailyIfNeeded, typeWindow } from './helpers';
import { openFold } from './results-helpers';

const day = '2026-11-24';
const previousDay = '2026-11-23';
const now = new Date(`${day}T15:00:00Z`);
const readSlate = (date: string) =>
  parseSlate(JSON.parse(readFileSync(new URL(`../content/days/${date}.json`, import.meta.url), 'utf8')));
const slate = readSlate(day);
const yesterday = readSlate(previousDay);
const made = (q: Question) => q.answer === q.min
  ? normalizeWindow(q, { lo: q.min, hi: q.min + q.step })
  : normalizeWindow(q, { lo: q.answer - q.step, hi: q.answer });
const missed = (q: Question) => q.answer > q.min + q.step
  ? normalizeWindow(q, { lo: q.min, hi: q.min + q.step })
  : normalizeWindow(q, { lo: q.max - q.step, hi: q.max });
const catchZero = (q: Question) => q.answer === q.min
  ? normalizeWindow(q, { lo: q.min, hi: q.max - q.step })
  : normalizeWindow(q, { lo: q.min + q.step, hi: q.max });
const record = (q: Question, window: Window): RoundRecord =>
  ({ questionId: q.id, ...window, ...scoreWindow(q, window), elapsedMs: 2000 });
const prefix = slate.questions.slice(0, 4).map((q, i) => record(q, i < 2 ? made(q) : missed(q)));
const last = slate.questions[4]!;
const complete = { results: [...prefix, record(last, made(last))], advanced: 5 };
const previousRecord = (wins: number, extra = false) => ({
  advanced: 5,
  results: yesterday.questions.map((q, i) => record(q, i < wins ? made(q) : extra && i === wins
    ? normalizeWindow(q, { lo: q.min, hi: Math.max(q.answer, q.min + (q.max - q.min) / 2) })
    : missed(q))),
});
const progress = (page: Page) => page.locator('.live-court');

async function seed(page: Page, runs: SaveData['runs'] = {}, practice?: SaveData['practice']) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/scores*', (route) => route.fulfill({ status: 503, body: '{}' }));
  await page.addInitScript(({ key, save }) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(save));
  }, { key: SAVE_KEY, save: { version: 1, runs, practice, settings: { sound: false, introSeen: true } } });
}

async function expectCourt(page: Page, points: number) {
  const { x, y } = courtPosition(points);
  await expect(progress(page)).toHaveAttribute('data-total', String(points));
  await expect(progress(page).locator('[data-court-ball]')).toHaveAttribute('transform', `translate(${x} ${y})`);
}

async function submit(page: Page, { lo, hi }: Window) {
  await typeWindow(page, lo, hi);
  await lockAndSettle(page);
  await expect(page.getByRole('button', { name: /Next question|See your day/ })).toBeEnabled();
}

test('the ball follows earned points through a hit, miss, timeout, zero-point catch and restored run', async ({ page }) => {
  await seed(page);
  await page.clock.install({ time: now });
  await page.goto('/');
  await startDailyIfNeeded(page);
  await expect(page.getByRole('timer')).toHaveAttribute('aria-label', 'Shot clock: 24 seconds left');
  await expectCourt(page, 0);
  await submit(page, made(slate.questions[0]!));
  await expectCourt(page, 100);
  await expect(progress(page).locator('[data-court-marker]').evaluate((marker) => marker.getAnimations().length)).resolves.toBe(0);
  await page.reload();
  await expectCourt(page, 100);
  await next(page);
  await submit(page, missed(slate.questions[1]!));
  await expectCourt(page, 100);
  await next(page);
  await page.clock.fastForward('00:25');
  await page.clock.runFor(500);
  await expect(page.locator('.outcome-word')).toHaveText('Time’s up.');
  await expectCourt(page, 100);
  await next(page);
  await submit(page, catchZero(slate.questions[3]!));
  await expect(page.locator('.outcome-word')).toContainText('too wide to score');
  await expectCourt(page, 100);
  await next(page);
  // A first game has no history: the final question aims at the next archetype instead (V7).
  await expect(page.locator('.round-record-target')).toHaveText('100 points to reach Starter.');
  await submit(page, made(last));
  await expectCourt(page, 200);
  await next(page);

  await expect(page.getByRole('heading', { name: 'Score 200 of 500' })).toBeVisible();
  // The finished game's court reads the total: the ball stops where 200 points carried it.
  await expectCourt(page, 200);
  await expect(page.locator('.results-court__caption')).toHaveText('16 more points reach the three-point line.');
  await openFold(page, 'Your answers');
  const recap = page.getByRole('region', { name: 'Your game on the court' });
  const shotsTab = recap.getByRole('tab', { name: 'Shot chart' });
  await expect(shotsTab).toHaveAttribute('aria-selected', 'true');
  const shots = recap.getByRole('list', { name: 'Each shot' }).getByRole('listitem');
  await expect(shots).toHaveCount(5);
  await expect(shots.nth(0)).toContainText('Scored');
  // A miss scores 0; what the window was worth is only a secondary note.
  await expect(shots.nth(1).locator('strong')).toHaveText('0');
  await expect(shots.nth(1)).toContainText('Missed');
  await expect(shots.nth(2)).toContainText('Timeout');
  await expect(shots.nth(3)).toContainText('0-point catch');
  // Distance from the basket is the window's value when it was locked: risk, not reward.
  const far = async (n: number) => {
    const [x, y] = (await recap.locator(`[data-shot="${n}"]`).getAttribute('transform'))!.match(/-?[\d.]+/g)!.map(Number);
    return Math.hypot(x! - HOOP.x, y! - HOOP.y);
  };
  const worth = (i: number) => potential(slate.questions[i]!, [made, missed, made, catchZero][i]!(slate.questions[i]!));
  expect(await far(1)).toBeCloseTo(shotDistance(worth(0)), 2);
  expect(await far(2)).toBeCloseTo(shotDistance(worth(1)), 2);
  expect(await far(4)).toBeCloseTo(shotDistance(0), 2);
  await expect(shots.nth(1).locator('.sr-only')).toHaveText(`, window worth ${worth(1)} points`);
  await expect(shots.nth(1).locator('.performance-worth')).toHaveText(`worth ${worth(1)}`);
  await expect(shots.nth(0).locator('strong')).toHaveText(String(worth(0)));
  await shotsTab.focus();
  await page.keyboard.press('ArrowRight');
  const runTab = recap.getByRole('tab', { name: 'Court run' });
  await expect(runTab).toBeFocused();
  await expect(runTab).toHaveAttribute('aria-selected', 'true');
  const checkpoints = recap.getByRole('list', { name: 'Cumulative score by question' });
  await expect(checkpoints.locator('strong')).toHaveText(['100', '100', '100', '100', '200']);
  await expect(recap.locator('.performance-caption')).toHaveText('16 more points reach the three-point line.');
  const accessibility = await new AxeBuilder({ page }).include('.performance').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(accessibility.violations).toEqual([]);
});

test('the outlined ball previews the window live, freezes on lock and resolves into the earned ball', async ({ page }) => {
  await seed(page);
  await page.clock.install({ time: now });
  await page.goto('/');
  await startDailyIfNeeded(page);
  const q = slate.questions[0]!;
  const ghost = progress(page).locator('[data-court-ghost]');
  await expect(ghost).toHaveCount(0);
  const lo = page.getByRole('slider', { name: 'Low end of your window' });
  await lo.focus();
  let last = -1;
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('PageUp');
    const window = { lo: Number(await lo.getAttribute('aria-valuenow')), hi: q.max };
    const worth = potential(q, window);
    if (worth > 0) {
      await expect(progress(page)).toHaveAttribute('data-potential', String(worth));
      const { x } = courtPosition(worth);
      await expect(ghost).toHaveAttribute('transform', `translate(${x} 25)`);
      expect(worth).toBeGreaterThanOrEqual(last);
      last = worth;
    }
  }
  expect(last).toBeGreaterThan(0);
  await expect(progress(page)).toHaveAttribute('data-total', '0');
  await lo.focus();
  await page.keyboard.press('Home');
  await submit(page, made(q));
  await expect(ghost).toHaveCount(0);
  await expectCourt(page, scoreWindow(q, made(q)).points);
});

test('with motion on, the destination freezes on lock, the ball travels once, and nothing waits or replays', async ({ page }) => {
  await page.route('**/api/scores*', (route) => route.fulfill({ status: 503, body: '{}' }));
  await page.addInitScript(({ key, save }) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(save));
  }, { key: SAVE_KEY, save: { version: 1, runs: { [day]: { results: prefix.slice(0, 1), advanced: 1 } }, settings: { sound: false, introSeen: true } } });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install({ time: now });
  await page.goto('/');
  const q = slate.questions[1]!;
  const window = made(q);
  const worth = potential(q, window);
  const earned = prefix[0]!.points;
  await typeWindow(page, window.lo, window.hi);
  await expect(progress(page)).toHaveAttribute('data-potential', String(earned + worth));
  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 500));
  await page.getByRole('button', { name: 'Lock the window' }).click();
  await expect(page.locator('.round')).toHaveAttribute('data-phase', /locked|revealing/);
  // Locked: the outline holds the submitted destination and the ball has not moved.
  await expect(progress(page)).toHaveAttribute('data-potential', String(earned + worth));
  await expect(progress(page)).toHaveAttribute('data-total', String(earned));
  await page.clock.resume();
  await expect(page.locator('.round')).toHaveAttribute('data-phase', 'resolved');
  await expectCourt(page, earned + worth);
  const marker = progress(page).locator('[data-court-marker]');
  expect(await marker.evaluate((node) => node.getAnimations().length)).toBe(1);
  // Next is available at once and cancels the decorative travel.
  const nextButton = page.getByRole('button', { name: 'Next question' });
  await expect(nextButton).toBeEnabled();
  await nextButton.click();
  await expect(page.locator('.round')).toHaveAttribute('data-phase', 'ready');
  expect(await marker.evaluate((node) => node.getAnimations().length)).toBe(0);
  await page.reload();
  await expectCourt(page, earned + worth);
  expect(await progress(page).locator('[data-court-marker]').evaluate((node) => node.getAnimations().length)).toBe(0);
});

test('the final target compares real prior scores and resolves from the fifth awarded score', async ({ page }) => {
  const best = previousRecord(2, true);
  const needed = totalPoints(best.results) + 1 - totalPoints(prefix);
  expect(needed).toBeGreaterThan(1);
  expect(needed).toBeLessThanOrEqual(100);
  await seed(page, { [day]: { results: prefix, advanced: 4 }, [previousDay]: best });
  await page.clock.setFixedTime(now);
  await page.goto('/');
  // One earlier game: it is "your last game", not a personal best (V6 F-13).
  await expect(page.locator('.round-record-target')).toHaveText(`${needed} points to beat your last game.`);
  await expectCourt(page, 200);
  const flag = progress(page).locator('[data-court-record]');
  const record = courtPosition(totalPoints(best.results) + 1);
  await expect(flag).toHaveAttribute('transform', `translate(${record.x} ${record.y})`);
  await typeWindow(page, made(last).lo, made(last).hi);
  await expect(progress(page).locator('.live-court__tag')).toHaveText(`${200 + potential(last, made(last))} if inside · beats last game`);
  await lockAndSettle(page);
  await expect(flag).toHaveCount(0);
  await expect(page.locator('.round-record-target')).toHaveCount(0);
  await expect(page.locator('.story-payoff-line')).toHaveText(`${101 - needed} points better than your last game.`);
  await next(page);
  // One earlier game only: results say what it is, not a personal best (retention audit D#3).
  await expect(page.locator('.results-verdict')).toHaveText(`${101 - needed} points better than your last game.`);
});

test('a final window below the target can still lock', async ({ page }) => {
  const best = previousRecord(2, true);
  await seed(page, { [day]: { results: prefix, advanced: 4 }, [previousDay]: best });
  await page.clock.setFixedTime(now);
  await page.goto('/');
  await expect(page.locator('.round-record-target')).toContainText('to beat your last game');
  await submit(page, catchZero(last));
  await expect(page.locator('.story-payoff-line')).toHaveText(`${totalPoints(best.results) - 200} points short of your last game.`);
});

test('the final question acknowledges a record already secured', async ({ page }) => {
  const beaten = previousRecord(1);
  await seed(page, { [day]: { results: prefix, advanced: 4 }, [previousDay]: beaten });
  await page.clock.setFixedTime(now);
  await page.goto('/');
  await expect(page.locator('.round-record-target')).toHaveText('Already past your last game. 75 points to reach All-Star.');
  await submit(page, missed(last));
  await expect(page.locator('.story-payoff-line')).toHaveText(`${200 - totalPoints(beaten.results)} points better than your last game. 75 points short of All-Star.`);
});

test('unattainable records and practice history do not supply a target', async ({ page }) => {
  await seed(page, { [day]: { results: prefix, advanced: 4 }, [previousDay]: previousRecord(4) },
    { [previousDay]: previousRecord(2, true) });
  await page.clock.setFixedTime(now);
  await page.goto('/');
  await expect(page.locator('.round-label')).toContainText('Final window');
  await submit(page, made(last));
  await expect(page.locator('.round-record-target')).toHaveCount(0);
});

test('a same-day challenge uses the existing timed run without a new personal-best goal', async ({ page }) => {
  await seed(page, { [day]: { results: prefix, advanced: 4 }, [previousDay]: previousRecord(2, true) });
  await page.clock.setFixedTime(now);
  await page.goto(`/?day=${day}&vs=250`);
  await expect(page.locator('.round-label')).toContainText('Final window');
  await expect(page.getByRole('timer')).toHaveText('24s');
  // The friend's claimed total is the objective, never this browser's own record.
  await expect(page.locator('.round-record-target')).toHaveText('51 points to finish ahead of your friend.');
});

test('an official round settled in another tab appears at its earned position without replay', async ({ page, context }) => {
  await seed(page);
  await page.clock.setFixedTime(now);
  await page.goto('/');
  await startDailyIfNeeded(page);
  const other = await context.newPage();
  await other.clock.setFixedTime(now);
  await other.goto('/');
  await startDailyIfNeeded(other);
  await expectCourt(other, 0);
  await submit(page, made(slate.questions[0]!));
  await expectCourt(other, 100);
  await expect(other.locator('.round')).not.toHaveAttribute('data-fresh-result');
  await other.close();
});

test('finishing yesterday in another tab updates the record used by the final shot', async ({ page, context }) => {
  const older = readSlate('2026-11-22');
  const olderBest = { advanced: 5, results: older.questions.map((q, i) => record(q, i < 4 ? made(q) : missed(q))) };
  const fourHits = slate.questions.slice(0, 4).map((q) => record(q, made(q)));
  await seed(page, {
    [older.date]: olderBest,
    [previousDay]: { ...previousRecord(5), advanced: 4 },
    [day]: { results: fourHits, advanced: 4 },
  });
  await page.clock.setFixedTime(now);
  await page.goto('/');
  await expect(page.locator('.round-record-target')).toHaveText('1 point to beat your last game.');

  const other = await context.newPage();
  await other.route('**/api/scores*', (route) => route.fulfill({ status: 503, body: '{}' }));
  await other.clock.setFixedTime(new Date(`${previousDay}T23:59:00Z`));
  await other.goto('/');
  await other.getByRole('button', { name: 'See your day' }).click();
  await expect(other.getByRole('heading', { name: 'Score 500 of 500' })).toBeVisible();
  // 500 is out of reach: the record target gives way to the next archetype.
  await expect(page.locator('.round-record-target')).toContainText('to reach');
  await expect(page.locator('.round-record-target')).not.toContainText('best');
  await other.close();
});

test('the mobile share callbacks run during the tap: Share sends the result text, Share card the prepared card', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Native file sharing is offered on coarse pointer devices');
  await seed(page, { [day]: complete });
  await page.clock.setFixedTime(now);
  await page.addInitScript(() => {
    let click: MouseEvent | null = null;
    document.addEventListener('click', (event) => {
      click = event;
    }, { capture: true });
    Object.defineProperty(navigator, 'canShare', { value: () => true });
    Object.defineProperty(navigator, 'share', { value: (data: ShareData) => {
      document.body.dataset.shareTap = String(click !== null && click.eventPhase !== Event.NONE);
      document.body.dataset.shareFile = data.files?.[0]?.name ?? '';
      document.body.dataset.shareText = data.text ?? '';
      return Promise.resolve();
    } });
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Story', exact: true })).not.toHaveAttribute('aria-busy', 'true');
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-share-tap', 'true');
  await expect(page.locator('body')).toHaveAttribute('data-share-file', '');
  await expect(page.locator('body')).toHaveAttribute('data-share-text', /^Stat Window #\d+ 🏀\n\n300 PTS\n/u);
  await page.evaluate(() => { document.body.dataset.shareTap = ''; });
  await page.getByRole('button', { name: 'Share card' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-share-tap', 'true');
  await expect(page.locator('body')).toHaveAttribute('data-share-file', `stat-window-${day}.png`);
  await expect(page.locator('body')).toHaveAttribute('data-share-text', '');
});

test('a failed image keeps sharing available and says so when an image is asked for', async ({ page }) => {
  await seed(page, { [day]: complete });
  await page.clock.setFixedTime(now);
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.toBlob = (callback) => callback(null);
  });
  await page.goto('/');
  await page.getByRole('button', { name: /^Save (image|Story)$/ }).first().click();
  await expect(page.getByText('Couldn’t make the image. Try again.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy result' })).toBeEnabled();
});

test('the final window and completed courts fit requested phone, tablet and desktop sizes', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Viewport sweep runs in desktop Chromium');
  await seed(page, { [day]: { results: prefix, advanced: 4 }, [previousDay]: previousRecord(2, true) });
  await page.clock.setFixedTime(now);
  await page.goto('/');
  await expect(page.locator('.round-record-target')).toContainText('to beat your last game');
  const sizes = [[320, 568], [375, 812], [390, 844], [430, 932], [720, 450], [768, 1024], [1024, 768], [1440, 900]];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width: width!, height: height! });
    await expect(progress(page)).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('timer')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.ruler-track')).toBeInViewport({ ratio: 1 });
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('.action-bar .btn-primary'), `${width}x${height} Lock`).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px`).toBeLessThanOrEqual(width!);
  }
  await submit(page, made(last));
  await next(page);
  await openFold(page, 'Your answers');
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width: width!, height: height! });
    for (const tab of ['Court run', 'Shot chart']) {
      await page.getByRole('tab', { name: tab }).click();
      const court = page.locator('.performance-court');
      const box = (await court.boundingBox())!;
      // The full half court keeps its real 47 × 50 proportions at every size.
      expect(box.width / box.height).toBeCloseTo(48.2 / 51.2, 2);
      const rect = box;
      expect(rect!.x).toBeGreaterThanOrEqual(0);
      expect(Math.ceil(rect!.x + rect!.width)).toBeLessThanOrEqual(width!);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px results`).toBeLessThanOrEqual(width!);
  }
});
