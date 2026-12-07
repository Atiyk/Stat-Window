import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { addDays } from '../src/engine/daily';
import { LAUNCH_DAY } from '../src/engine/launch-config';
import { publicNumber } from '../src/engine/season';
import { lockAndSettle, next, openAt } from './helpers';

const themes = JSON.parse(readFileSync(new URL('../src/content/nba-themes.json', import.meta.url), 'utf8')) as Record<string, string>;
const day = Object.keys(themes).find((date) => themes[addDays(date, 1)])!;
const tomorrow = addDays(day, 1);

test('a themed daily shows its title and previews only the next confirmed title', async ({ page }) => {
  const requested: string[] = [];
  page.on('request', (request) => { requested.push(new URL(request.url()).pathname); });
  await openAt(page, new Date(`${day}T15:00:00Z`));
  await expect(page.locator('#round-theme')).toHaveText(themes[day]!);
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleDescription(themes[day]!);
  await expect(page.getByRole('timer')).toBeVisible();

  for (let round = 0; round < 5; round++) {
    await lockAndSettle(page);
    await next(page);
  }
  await expect(page.locator('.results-main')).toContainText(themes[day]!);
  await expect(page.locator('.results-next__theme')).toHaveText(`Tomorrow’s five · ${themes[tomorrow]}`);
  expect(requested.some((path) => path.includes(`/assets/${tomorrow}-`) || path.endsWith(`/days/${tomorrow}.json`))).toBe(false);
});

test('the archive carries the confirmed title on the same numbered game', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${tomorrow}T15:00:00Z`));
  await page.goto('/?archive');
  const row = page.locator('.archive-row').filter({ hasText: themes[day]! });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(publicNumber(day, { launchDay: LAUNCH_DAY }, tomorrow).display);
  await expect(page.locator('.archive-row').filter({ hasText: themes[tomorrow]! })).toHaveCount(0);
});
