import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { parseSlate } from '../src/content/schema';
import { addDays } from '../src/engine/daily';
import { totalPoints, type RoundRecord } from '../src/engine/game';
import { scoreWindow } from '../src/engine/scoring';
import { SAVE_KEY, type SaveData } from '../src/engine/storage';
import { justAfterMidnight } from './helpers';
import { openFold } from './results-helpers';

// A Thursday after the season launch: a new player's first week crosses a calendar Monday.
const THU = '2026-12-03';
const day = (n: number) => addDays(THU, n - 1);

/** A finished official run on `d` with windows `width` steps either side of each answer. */
function run(d: string, width: number, advanced = 5) {
  const slate = parseSlate(JSON.parse(readFileSync(new URL(`../content/days/${d}.json`, import.meta.url), 'utf8')));
  const results: RoundRecord[] = slate.questions.map((q) => {
    const w = { lo: Math.max(q.min, q.answer - width * q.step), hi: Math.min(q.max, q.answer + width * q.step) };
    return { questionId: q.id, ...w, ...scoreWindow(q, w), elapsedMs: 9000 };
  });
  return { results, advanced };
}
const score = (r: ReturnType<typeof run>) => totalPoints(r.results);

async function open(page: Page, at: Date, runs: SaveData['runs'], practice?: SaveData['practice']) {
  await page.clock.setFixedTime(at);
  await page.addInitScript(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), {
    key: SAVE_KEY,
    save: { version: 1, runs, practice, settings: { sound: false, introSeen: true } },
  });
  await page.goto('/');
}
const at3pm = (d: string) => new Date(`${d}T15:00:00Z`);
const strip = (page: Page) => page.getByRole('region', { name: 'Your first week' });

test('home on day 2: one strip from the first game, not a calendar week with days before it', async ({ page }) => {
  const first = run(day(1), 3);
  await open(page, at3pm(day(2)), { [day(1)]: first });
  await expect(strip(page)).toContainText('Day 2 of 7');
  await expect(strip(page).locator('.first-week__sum')).toHaveText(`1 game · ${score(first)} points`);
  const days = strip(page).getByRole('list', { name: /^Daily scores, Dec 3 – Dec 9, 2026$/ }).getByRole('listitem');
  await expect(days).toHaveCount(7);
  await expect(days.nth(0)).toContainText(`Thursday Dec 3: ${score(first)} points`);
  await expect(days.nth(1)).toContainText('Friday Dec 4: today, not finished');
  await expect(days.nth(6)).toContainText('Wednesday Dec 9: not yet played');
  await expect(page.getByRole('heading', { name: 'This week' })).toHaveCount(0);
  await expect(page.locator('.home-play')).toBeVisible();
});

test('results after game 3 show the first week under the return line', async ({ page }) => {
  const runs = { [day(1)]: run(day(1), 3), [day(2)]: run(day(2), 6), [day(3)]: run(day(3), 2, 4) };
  await open(page, at3pm(day(3)), runs);
  await page.getByRole('button', { name: 'See your day' }).click();
  await expect(page.locator('.results-next')).toBeVisible();
  const totals = Object.values(runs).map(score);
  const avg = Math.round(totals.reduce((a, b) => a + b, 0) / 3);
  await expect(strip(page)).toContainText('Day 3 of 7');
  await expect(strip(page).locator('.first-week__sum')).toHaveText(`3 games · best ${Math.max(...totals)} · average ${avg}`);
  // It follows the "Tomorrow's game opens" line, and stays out of the share area.
  const order = await page.evaluate(() => {
    const next = document.querySelector('.results-next')!;
    const week = document.querySelector('.first-week')!;
    return next.compareDocumentPosition(week) & Node.DOCUMENT_POSITION_FOLLOWING;
  });
  expect(order).toBeTruthy();
});

test('a missed day is counted and named, across a Monday', async ({ page }) => {
  const runs = { [day(1)]: run(day(1), 3), [day(2)]: run(day(2), 3), [day(4)]: run(day(4), 3) };
  await open(page, at3pm(day(5)), runs); // Monday Dec 7, Saturday missed
  await expect(strip(page)).toContainText('Day 5 of 7');
  await expect(strip(page).locator('.first-week__sum')).toContainText('3 of 4 days · best');
  await expect(strip(page).getByRole('listitem').nth(2)).toContainText('Saturday Dec 5: not played');
});

test('the seventh day says what happens next; the eighth shows the calendar week', async ({ page }) => {
  const runs = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [day(n), run(day(n), 3)]));
  await open(page, at3pm(day(8)), runs);
  await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible();
  await expect(strip(page)).toHaveCount(0);
});

test('day seven carries the handover note', async ({ page }) => {
  await open(page, at3pm(day(7)), { [day(1)]: run(day(1), 3) });
  await expect(strip(page)).toContainText('Day 7 of 7');
  await expect(strip(page).locator('.first-week__note')).toHaveText('Tomorrow your record switches to calendar weeks, Monday to Sunday.');
});

test('practice never starts a first week', async ({ page }) => {
  await open(page, at3pm(day(2)), {}, { [day(1)]: run(day(1), 3) });
  await expect(page.locator('.home-play')).toBeVisible();
  await expect(page.locator('.home .warm-up')).toHaveCount(0);
  await expect(strip(page)).toHaveCount(0);
});

test('the puzzle day is Eastern: ten minutes after Eastern midnight is already day 2', async ({ page }) => {
  await open(page, justAfterMidnight(day(2)), { [day(1)]: run(day(1), 3) });
  await expect(strip(page)).toContainText('Day 2 of 7');
});

test('the results strip fits 320 px at 200% text without sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, at3pm(day(2)), { [day(1)]: run(day(1), 3), [day(2)]: run(day(2), 3) });
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  await expect(strip(page)).toContainText('Day 2 of 7');
  await strip(page).scrollIntoViewIfNeeded();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const box = await strip(page).boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  // Critic H-04: in week one the stats fold doesn't repeat the week as a calendar-week glance.
  await openFold(page, 'Your stats');
  await expect(page.locator('.results-folds .week-glance')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Your first week' })).toHaveCount(1);
});

test('after week one, results keep the calendar-week glance in the stats fold', async ({ page }) => {
  const runs = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [day(n), run(day(n), 3)]));
  await open(page, at3pm(day(8)), runs);
  await expect(page.locator('.results-score')).toBeVisible();
  await expect(strip(page)).toHaveCount(0);
  await openFold(page, 'Your stats');
  await expect(page.locator('.results-folds .week-glance')).toBeVisible();
});

test('H-08: at 320 px with 200% text the share shortcuts never overlap and the strip stays one row of seven', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, at3pm(day(2)), { [day(1)]: run(day(1), 3), [day(2)]: run(day(2), 3) });
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  await expect(strip(page)).toContainText('Day 2 of 7');
  // Story appears only on touch screens (the mobile project), so measure every shortcut present.
  const boxes = await page.locator('.share-more > *').evaluateAll((els) => els.map((e) => {
    const r = e.getBoundingClientRect();
    return { name: e.textContent, x: r.left, y: r.top, r: r.right, b: r.bottom, h: r.height };
  }));
  expect(boxes.length).toBeGreaterThanOrEqual(2);
  for (const [i, a] of boxes.entries()) {
    expect(a.h, `${a.name} is a 44px-equivalent target`).toBeGreaterThanOrEqual(44);
    for (const b of boxes.slice(i + 1)) {
      const overlap = Math.max(0, Math.min(a.r, b.r) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.y, b.y));
      expect(overlap, `${a.name} overlaps ${b.name}`).toBe(0);
    }
  }
  const tops = await strip(page).locator('.week-strip__day').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(tops).toHaveLength(7);
  expect(new Set(tops).size).toBe(1);
  // Each day's score stays inside its own column.
  const values = await strip(page).locator('.week-strip__day').evaluateAll((els) => els.map((e) => {
    const v = e.querySelector('.week-strip__value')!.getBoundingClientRect();
    const d = e.getBoundingClientRect();
    return v.width <= d.width + 0.5;
  }));
  expect(values).toEqual(Array(7).fill(true));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
