import { expect, test } from '@playwright/test';
import { DAY1, NBA_FIRST, homePlay, playWarmUp, warmUp } from './helpers';

// The new visitor can answer the question from the first screen, with official play in reach.
for (const size of [{ width: 1440, height: 900 }, { width: 768, height: 1024 }, { width: 430, height: 932 }, { width: 390, height: 844 }, { width: 375, height: 667 }, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
  test(`new-visitor home at ${size.width}×${size.height}: playable question and skip on the first screen`, async ({ page }, info) => {
    await page.setViewportSize(size);
    await page.clock.setFixedTime(NBA_FIRST);
    await page.goto('/');
    await expect(warmUp(page).getByRole('heading', { level: 1, name: /Golden State Warriors/ })).toBeInViewport({ ratio: 1 });
    for (const slider of await warmUp(page).getByRole('slider').all()) await expect(slider).toBeInViewport({ ratio: 1 });
    await expect(warmUp(page).getByRole('button', { name: 'Lock it in' })).toBeInViewport({ ratio: 1 });
    await expect(homePlay(page)).toBeInViewport({ ratio: 1 });
    await expect(homePlay(page)).toHaveText('Skip to today’s game');
    await expect(homePlay(page)).toHaveAccessibleDescription(/24 seconds per question/);
    await expect(page.getByRole('timer')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(size.width);
    await page.screenshot({ path: info.outputPath(`home-new-${size.width}x${size.height}.png`) });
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
    await play.evaluate((button) => button.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(play).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('timer')).toHaveCount(0);
    await play.click();
    await expect(page.getByRole('timer')).toHaveText('24s');
    await expect(page.locator('.question')).toBeInViewport();
  });
}

test('at 320×568 the themed reveal shows the answer, fact and Play without scrolling', async ({ page, isMobile }, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date('2026-12-14T15:00:00Z'));
  await page.goto('/');
  const intro = warmUp(page);
  await intro.getByRole('slider', { name: 'Low end of your window' }).press('PageUp');
  const lock = intro.getByRole('button', { name: 'Lock it in' });
  await expect(lock).toBeInViewport({ ratio: 1 });
  const { x, y, width, height } = (await lock.boundingBox())!;
  if (isMobile) await page.touchscreen.tap(x + width / 2, y + height / 2);
  else await page.mouse.click(x + width / 2, y + height / 2);
  await expect(intro.locator('.reveal-answer')).toBeInViewport({ ratio: 1 });
  await expect(intro.locator('.story-note')).toBeInViewport({ ratio: 1 });
  await expect(intro.getByRole('button', { name: 'Play today’s game' })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.screenshot({ path: info.outputPath('intro-reveal-320x568.png') });
});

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
  await expect(warmUp(page).getByRole('button', { name: 'Lock it in' })).toBeDisabled();
  await expect(warmUp(page).getByRole('heading', { level: 1 })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('the introduction uses a different question if today’s slate contains its usual question', async ({ page }) => {
  await page.clock.setFixedTime(DAY1);
  await page.goto('/');
  await expect(warmUp(page).getByRole('heading', { level: 1 })).toContainText('Kobe Bryant');
  await homePlay(page).click();
  await expect(page.locator('h1.question')).toContainText('Golden State Warriors');
});
