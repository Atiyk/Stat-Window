import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { collectErrors, lockAndSettle, NBA_CUTOVER, NBA_DAYS, next, openAt, startDailyIfNeeded } from './helpers';
import { puzzleStartUtcMs } from '../src/engine/daily';

/**
 * The move from the mixed-sport launch days to the NBA calendar. Dates come from
 * data/nba/calendar.json, so these keep testing the real boundary after a reschedule.
 */
const dayBefore = new Date(Date.parse(`${NBA_CUTOVER}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
const firstNba = JSON.parse(readFileSync(new URL(`../content/days/${NBA_CUTOVER}.json`, import.meta.url), 'utf8')) as {
  theme: { title: string };
  questions: { prompt: string }[];
};
const lastMixed = JSON.parse(readFileSync(new URL(`../content/days/${dayBefore}.json`, import.meta.url), 'utf8')) as {
  theme?: unknown;
  questions: { prompt: string }[];
};

async function playOut(page: import('@playwright/test').Page, from = 0) {
  for (let i = from; i < 5; i++) {
    await lockAndSettle(page);
    await next(page);
  }
  await expect(page.locator('.results-score')).toBeVisible();
}

test('the last mixed-sport day is unthemed and the cutover day is the first NBA day', () => {
  expect(lastMixed.theme).toBeUndefined();
  expect(NBA_DAYS[0]).toBe(NBA_CUTOVER);
  // The founding NBA calendar had 50 slates; expanding it must not break the launch cutover.
  expect(NBA_DAYS.length).toBeGreaterThanOrEqual(50);
  for (let i = 1; i < NBA_DAYS.length; i++) {
    const expected = new Date(Date.parse(`${NBA_DAYS[i - 1]}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    expect(NBA_DAYS[i], `NBA day ${i + 1} should immediately follow its predecessor`).toBe(expected);
  }
});

test('an unfinished mixed-sport run at midnight is finished on its own day, then the NBA day opens', async ({ page }) => {
  const errors = collectErrors(page);
  await page.clock.install({ time: new Date(puzzleStartUtcMs(NBA_CUTOVER) - 10_000) });
  await page.goto('/');
  await startDailyIfNeeded(page);
  await expect(page.locator('.question')).toContainText(lastMixed.questions[0]!.prompt);
  await lockAndSettle(page);
  await next(page);
  await page.clock.setFixedTime(new Date(puzzleStartUtcMs(NBA_CUTOVER) + 5_000));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('.round-meta')).toContainText('Question 2 of 5');
  await expect(page.locator('.question')).toContainText(lastMixed.questions[1]!.prompt);
  await expect(page.locator('.theme-line')).toHaveCount(0);
  await playOut(page, 1);
  await page.getByRole('button', { name: 'Play today’s puzzle' }).click();
  // The previous results screen remains visible while the new day loads.
  // Wait for the actual destination before asking the Start helper to act;
  // otherwise it may treat the stale results as a final/no-puzzle screen.
  await expect(page.locator('.day-label')).toHaveText('Game 3');
  await startDailyIfNeeded(page);
  await expect(page.locator('.question')).toContainText(firstNba.questions[0]!.prompt);
  expect(errors).toEqual([]);
});

test('a tab idle on the finished mixed day moves to the NBA day at midnight', async ({ page }) => {
  await page.clock.install({ time: new Date(puzzleStartUtcMs(NBA_CUTOVER) - 10 * 60_000) });
  await page.goto('/');
  await startDailyIfNeeded(page);
  await expect(page.locator('.question')).toBeVisible();
  await playOut(page);
  await page.clock.fastForward('11:00');
  await expect(page.locator('.day-label')).toHaveText('Game 3');
  // Finished run: the new slate opens to a ready gate rather than burning Q1 time.
  await expect(page.locator('.question')).toHaveCount(0);
  await startDailyIfNeeded(page);
  await expect(page.locator('.question')).toContainText(firstNba.questions[0]!.prompt);
});

test('after the cutover, a friend link to a mixed-sport day still plays that day, and the archive labels it', async ({ page }) => {
  const errors = collectErrors(page);
  await openAt(page, new Date(`${NBA_CUTOVER}T12:00:00Z`), `/?day=${dayBefore}&vs=210`);
  await expect(page.locator('.challenge-note')).toContainText('210');
  await expect(page.locator('.question')).toContainText(lastMixed.questions[0]!.prompt);
  await playOut(page);
  await expect(page.locator('.versus')).toBeVisible();
  await expect(page.locator('.archive-list')).toContainText('mixed sports');
  expect(errors).toEqual([]);
});

test('on the cutover day, a link to the next NBA day is refused as a future day', async ({ page }) => {
  await openAt(page, new Date(`${NBA_CUTOVER}T12:00:00Z`), `/?day=${NBA_DAYS[1]}&vs=300`);
  await expect(page.locator('.question')).toContainText(firstNba.questions[0]!.prompt);
  await expect(page.locator('.challenge-note')).toHaveCount(0);
});

test('a tab from before a deploy reloads once when its day file has gone, then plays', async ({ page }) => {
  let refused = 0;
  await page.route(/\/assets\/\d{4}-\d{2}-\d{2}-[^/]+\.js$/, async (route) => {
    if (refused === 0) {
      refused++;
      return route.fulfill({ status: 404, body: 'gone' });
    }
    return route.continue();
  });
  await page.clock.setFixedTime(new Date(`${NBA_CUTOVER}T12:00:00Z`));
  await page.goto('/');
  await startDailyIfNeeded(page);
  await expect(page.locator('.question')).toContainText(firstNba.questions[0]!.prompt);
  expect(refused).toBe(1);
});

test('a day file that stays missing does not reload forever', async ({ page }) => {
  let loads = 0;
  page.on('load', () => loads++);
  await page.route(/\/assets\/\d{4}-\d{2}-\d{2}-[^/]+\.js$/, (route) => route.fulfill({ status: 404, body: 'gone' }));
  await page.clock.setFixedTime(new Date(`${NBA_CUTOVER}T12:00:00Z`));
  await page.goto('/');
  // When this fixture intentionally 404s every day chunk, there is no slate
  // and therefore no Start gate. Assert the app's failure state directly;
  // the regular onboarding helper would wait for a button that must not exist.
  await expect(page.locator('.results-title')).toHaveText('Today’s puzzle is still being checked.');
  await expect(page.getByRole('button', { name: /^(Play today’s game|Play Game \d+|Start today's five)$/ })).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(loads).toBeLessThanOrEqual(2);
});
