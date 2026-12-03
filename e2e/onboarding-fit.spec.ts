import { expect, test } from '@playwright/test';
import { NBA_FIRST, homePlay, playWarmUp, warmUp } from './helpers';

// A new visitor's home (growth sprint): the offer and "Play today's game" on the first screen at
// every size, the warm-up question right below (beside it on wide screens), and after the warm-up's
// reveal its own Play is in reach and starts the timed daily at once.
for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 375, height: 667 }, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
  test(`new-visitor home at ${size.width}×${size.height}: the offer and Play on the first screen, the warm-up next`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.clock.setFixedTime(NBA_FIRST);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Five NBA questions. 500 points on the line.' })).toBeInViewport({ ratio: 1 });
    await expect(homePlay(page)).toBeInViewport({ ratio: 1 });
    await expect(homePlay(page)).toHaveText('Play today’s game');
    // The warm-up starts on the first screen (its heading at least partly visible) wherever there is room.
    if (size.height >= 800 || size.width >= 960) await expect(warmUp(page).getByRole('heading', { level: 2 })).toBeInViewport();
    await expect(page.getByRole('timer')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(size.width);
    await page.screenshot({ path: `test-results/home-new-${size.width}x${size.height}.png` });
  });
}

for (const size of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
  test(`warm-up at ${size.width}×${size.height}: its Play is in reach after the reveal and starts the clock`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.setFixedTime(NBA_FIRST);
    await page.goto('/');
    await playWarmUp(page);
    const play = warmUp(page).getByRole('button', { name: 'Play today’s game' });
    await play.scrollIntoViewIfNeeded();
    await expect(play).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('timer')).toHaveCount(0);
    await play.click();
    await expect(page.getByRole('timer')).toHaveText('24s');
    await expect(page.locator('.question')).toBeInViewport();
  });
}

test('at 200% text the new-visitor home and warm-up never scroll sideways, and Play stays reachable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await expect(homePlay(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await playWarmUp(page);
  await warmUp(page).getByRole('button', { name: 'Try another window' }).click();
  await expect(warmUp(page).getByRole('button', { name: 'Drag a bracket first' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
