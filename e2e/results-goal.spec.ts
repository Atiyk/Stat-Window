import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { parseSlate } from '../src/content/schema';
import { addDays } from '../src/engine/daily';
import { totalPoints, type RoundRecord } from '../src/engine/game';
import { scoreWindow } from '../src/engine/scoring';
import { SAVE_KEY, type SaveData } from '../src/engine/storage';
import { lockAndSettle, next, typeWindow } from './helpers';

// The return line on today's results: a goal that isn't only about streaks, and never "Beat 0".
const THU = '2026-12-03';
const day = (n: number) => addDays(THU, n - 1);

/** A finished official run: the first `misses` questions miss, the rest are `width` steps either side of the answer. */
function run(d: string, width: number, misses = 0) {
  const slate = parseSlate(JSON.parse(readFileSync(new URL(`../content/days/${d}.json`, import.meta.url), 'utf8')));
  const results: RoundRecord[] = slate.questions.map((q, i) => {
    const w = i < misses
      ? (q.answer > q.min + 3 * q.step ? { lo: q.min, hi: q.min + q.step } : { lo: q.max - q.step, hi: q.max })
      : { lo: Math.max(q.min, q.answer - width * q.step), hi: Math.min(q.max, q.answer + width * q.step) };
    return { questionId: q.id, ...w, ...scoreWindow(q, w), elapsedMs: 9000 };
  });
  return { results, advanced: 5 };
}
const score = (r: ReturnType<typeof run>) => totalPoints(r.results);

async function results(page: Page, today: string, runs: SaveData['runs']) {
  await page.clock.setFixedTime(new Date(`${today}T15:00:00Z`));
  await page.route('**/api/scores', (route) => route.fulfill({ status: 503, body: '{}' }));
  await page.addInitScript(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), {
    key: SAVE_KEY,
    save: { version: 1, runs, settings: { sound: false, introSeen: true } },
  });
  await page.goto('/');
  await expect(page.locator('.results-next')).toBeVisible();
}

test('a streak goal also names the best score when today fell short of it', async ({ page }) => {
  const runs = { [day(1)]: run(day(1), 1), [day(2)]: run(day(2), 3), [day(3)]: run(day(3), 3, 3) };
  const best = Math.max(...Object.values(runs).map(score));
  expect(best).toBeGreaterThan(score(runs[day(3)]!));
  await results(page, day(3), runs);
  await expect(page.locator('.results-next')).toContainText(`Keep your 3-day streak going. Your best is ${best}.`);
});

test('a scoreless day after a missed one never says "Beat 0"', async ({ page }) => {
  const zero = run(day(3), 0, 5);
  expect(score(zero)).toBe(0);
  await results(page, day(3), { [day(1)]: run(day(1), 3), [day(3)]: zero });
  await expect(page.locator('.results-next')).not.toContainText('Beat 0');
  await expect(page.locator('.results-next')).toContainText('Come back for five new questions.');
});

test('a score above the only earlier game is not called a personal best', async ({ page }) => {
  const first = run(day(1), 6);
  const second = run(day(2), 1);
  const gain = score(second) - score(first);
  expect(gain).toBeGreaterThan(0);
  // Finish the fifth question live: the post-game verdict is only shown on a fresh completion.
  await page.clock.setFixedTime(new Date(`${day(2)}T15:00:00Z`));
  await page.route('**/api/scores', (route) => route.fulfill({ status: 503, body: '{}' }));
  await page.addInitScript(({ key, save }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save)); }, {
    key: SAVE_KEY,
    save: { version: 1, runs: { [day(1)]: first, [day(2)]: { results: second.results.slice(0, 4), advanced: 4 } }, settings: { sound: false, introSeen: true } },
  });
  await page.goto('/');
  const last = second.results[4]!;
  await typeWindow(page, last.lo, last.hi);
  await lockAndSettle(page);
  await next(page);
  await expect(page.locator('.results-score')).toHaveText(String(score(second)));
  await expect(page.locator('.results-verdict')).toHaveText(`${gain} points better than your last game.`);
  await expect(page.getByText(/personal best/i)).toHaveCount(0);
});

test.describe('in a non-Eastern time zone', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });
  test('the visible next-game line says when tomorrow opens on the local clock', async ({ page }) => {
    await results(page, day(2), { [day(1)]: run(day(1), 3), [day(2)]: run(day(2), 3) });
    await expect(page.locator('.results-next')).toContainText(/^Tomorrow’s game opens at 9:00\sPM your time, in \d+h \d\dm \d\ds\./);
  });
});

test.describe('in UTC', () => {
  test.use({ timezoneId: 'UTC' });
  test('the visible next-game line names the Eastern opening time', async ({ page }) => {
    await results(page, day(2), { [day(1)]: run(day(1), 3), [day(2)]: run(day(2), 3) });
    await expect(page.locator('.results-next')).toContainText(/^Tomorrow’s game opens at 12:00 AM Eastern, in \d+h \d\dm \d\ds\./);
  });
});

const above = (page: Page, a: string, b: string) => page.evaluate(([x, y]) =>
  !!(document.querySelector(x!)!.compareDocumentPosition(document.querySelector(y!)!) & Node.DOCUMENT_POSITION_FOLLOWING), [a, b]);

test('a low score puts the coaching line above the share block', async ({ page }) => {
  const low = run(day(3), 2, 4);
  expect(score(low)).toBeLessThan(150);
  await results(page, day(3), { [day(1)]: run(day(1), 3), [day(3)]: low });
  await expect(page.locator('.results-tip')).toHaveCount(1);
  expect(await above(page, '.results-tip', '.results-actions')).toBe(true);
});

test('on a wide screen a low score’s lesson does not push the share block down beside the preview', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the side preview is desktop-only');
  await page.setViewportSize({ width: 1440, height: 900 });
  const low = run(day(3), 2, 4);
  await results(page, day(3), { [day(1)]: run(day(1), 3), [day(3)]: low });
  await expect(page.locator('.share-preview')).toBeVisible();
  const tip = await page.locator('.results-tip').boundingBox();
  const actions = await page.locator('.results-actions').boundingBox();
  // The share block follows the lesson directly, not after a gap the height of the preview.
  expect(actions!.y - (tip!.y + tip!.height)).toBeLessThan(80);
  expect(actions!.y).toBeLessThan(520);
});

test('a good score keeps the coaching line under the window log', async ({ page }) => {
  const good = run(day(3), 5);
  expect(score(good)).toBeGreaterThanOrEqual(150);
  await results(page, day(3), { [day(1)]: run(day(1), 3), [day(3)]: good });
  await expect(page.locator('.results-tip')).toHaveCount(1);
  expect(await above(page, '.window-log', '.results-tip')).toBe(true);
});
