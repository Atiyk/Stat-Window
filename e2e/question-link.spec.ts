import { expect, test } from '@playwright/test';
import { NBA_FIRST } from './helpers';

// A standalone question link (/q/<slug>) is one untimed, published question that saves nothing,
// then one way on to today's official game.

const saved = (page: import('@playwright/test').Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('stat-window:v1') || '{}') as { runs?: Record<string, unknown> });

test('a question link plays one untimed question, saves nothing, then starts today’s game', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/q/biggest-blowout');
  const w = page.locator('.warm-up--link');
  const title = w.getByRole('heading', { level: 1 });
  await expect(title).toContainText('largest margin in NBA history');
  await expect(title).toBeFocused();
  await expect(w.locator('.warm-up__status')).toHaveText('Stat Window · One NBA question · No timer');
  await expect(page.getByRole('timer')).toHaveCount(0);
  await expect(w.getByRole('button', { name: 'Drag a bracket first' })).toBeDisabled();

  await w.getByRole('slider', { name: 'Low end of your window' }).focus();
  await page.keyboard.press('PageUp');
  await w.getByRole('button', { name: 'Lock it in' }).click();
  await expect(w.locator('.reveal-answer')).toContainText('73');
  await expect(w.locator('.warm-up__today')).toHaveText('Today’s game: five new NBA questions, 24 seconds each.');
  await expect(w.locator('.warm-up__today')).toBeInViewport();
  expect((await saved(page)).runs ?? {}).toEqual({});

  await w.getByRole('button', { name: 'Play today’s game' }).click();
  await expect(page.locator('.question')).toBeVisible();
  await expect(page.getByRole('timer')).toHaveText('24s');
  expect(await page.evaluate(() => location.search)).toBe('');
});

test('a visitor who came for the game can skip the linked question to today’s home, clock not started', async ({ page }) => {
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/q/kobe-record-threes');
  const w = page.locator('.warm-up--link');
  await expect(w.getByRole('heading', { level: 1 })).toBeVisible();
  await w.getByRole('button', { name: 'Skip to today’s game' }).click();
  await expect(page.locator('.home-play')).toBeVisible();
  await expect(page.getByRole('timer')).toHaveCount(0);
  expect(await page.evaluate(() => location.search)).toBe('');
  await page.locator('.home-play').click();
  await expect(page.getByRole('timer')).toHaveText('24s');
});

test('an unknown question link says so and lands on today’s home', async ({ page }) => {
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/q/not-a-real-question');
  await expect(page.getByText('That question link isn’t available, so here’s today’s game.')).toBeVisible();
  await expect(page.locator('.home-play')).toBeVisible();
  await expect(page.locator('.warm-up--link')).toHaveCount(0);
});

for (const size of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
  test(`question link at ${size.width}×${size.height}: no sideways scroll and the question is on the first screen`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.clock.setFixedTime(NBA_FIRST);
    await page.goto('/q/biggest-blowout');
    const w = page.locator('.warm-up--link');
    await expect(w.getByRole('heading', { level: 1 })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await w.getByRole('button', { name: 'Skip to today’s game' }).scrollIntoViewIfNeeded();
    await expect(w.getByRole('button', { name: 'Skip to today’s game' })).toBeInViewport();
  });
}

test('question link at 320×568: nothing covers the brackets’ grips or the scale before the first drag', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/q/biggest-blowout');
  const w = page.locator('.warm-up--link');
  await expect(w.getByRole('heading', { level: 1 })).toBeInViewport();
  const overlap = await page.evaluate(() => {
    const bar = document.querySelector('.warm-up--link .action-bar')!.getBoundingClientRect();
    const covered = Array.from(document.querySelectorAll('.warm-up--link :is(.bracket-grip, .ruler-ticks)'))
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.bottom > bar.top && r.top < bar.bottom);
    return covered.length;
  });
  expect(overlap).toBe(0);
  // Lock still sits on the first screen.
  await expect(w.getByRole('button', { name: 'Drag a bracket first' })).toBeInViewport();
});
