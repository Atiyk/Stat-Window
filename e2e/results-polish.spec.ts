import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { normalizeWindow } from '../src/engine/game';
import { scoreWindow, type Scored } from '../src/engine/scoring';
import { NBA_DAYS } from './helpers';
import { openFold } from './results-helpers';

const day = NBA_DAYS[8]!;
const dates = NBA_DAYS.slice(6, 9);
const saveRuns = (advanced: number) => Object.fromEntries(dates.map((date, dayIndex) => {
  const { questions } = JSON.parse(readFileSync(new URL(`../content/days/${date}.json`, import.meta.url), 'utf8')) as {
    questions: (Scored & { id: string })[];
  };
  return [date, {
    results: questions.map((q, index) => {
      const { answer, min, max, step } = q;
      const miss = dayIndex !== 2 && index === 4;
      const window = normalizeWindow(q, miss
        ? (answer > min + step ? { lo: min, hi: min + step } : { lo: max - step, hi: max })
        : (answer === min ? { lo: min, hi: min + step } : { lo: answer - step, hi: answer }));
      return { questionId: q.id, ...window, ...scoreWindow(q, window), elapsedMs: 5000 };
    }),
    advanced: dayIndex === 2 ? advanced : 5,
  }];
}));

test('one earned takeaway on completion, no repeat after refresh, and past games disclose in order', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date(`${day}T15:00:00Z`));
  await page.route('**/api/scores', async (route) => route.fulfill({ status: 503, body: '{}' }));
  await page.addInitScript((runs) => {
    if (!localStorage.getItem('stat-window:v1')) {
      localStorage.setItem('stat-window:v1', JSON.stringify({ version: 1, runs, settings: { introSeen: true, sound: false } }));
    }
  }, saveRuns(4));
  await page.goto('/');
  await page.getByRole('button', { name: 'See your day' }).click();
  await expect(page.getByRole('heading', { name: 'Score 500 of 500' })).toBeVisible();
  await expect(page.locator('.results-verdict')).toHaveText('New personal best by 100 points.');
  await expect(page.getByText('3 days in a row.', { exact: true })).toHaveCount(0);
  await expect(page.locator('.window-log .wl-row')).toHaveCount(5);
  await expect(page.locator('.window-log .wl-row').first()).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.signature')).toHaveAttribute('aria-label', 'Your marks: Question 1 On Fire, Question 2 On Fire, Question 3 On Fire, Question 4 On Fire, Question 5 On Fire');

  await openFold(page, 'Practice a past game');
  const archive = page.getByRole('region', { name: 'Past games' });
  const days = archive.getByRole('list').getByRole('listitem');
  await expect(days).toHaveCount(5);
  const recent = await days.allTextContents();
  const disclose = archive.getByRole('button', { name: 'View all past games' });
  await expect(disclose).toHaveAttribute('aria-expanded', 'false');
  await disclose.focus();
  await page.keyboard.press('Enter');
  const collapse = archive.getByRole('button', { name: 'Show recent games' });
  await expect(collapse).toBeFocused();
  await expect(collapse).toHaveAttribute('aria-expanded', 'true');
  expect(await days.count()).toBeGreaterThan(5);
  expect((await days.allTextContents()).slice(0, 5)).toEqual(recent);
  await collapse.click();
  await expect(days).toHaveCount(5);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Score 500 of 500' })).toBeVisible();
  // No longer news after the refresh; the stable archetype is the same as before.
  await expect(page.locator('.results-verdict')).toHaveCount(0);
  await expect(page.locator('.results-archetype')).toHaveText('🐐 Hall of Famer');
  await expect(page.locator('.window-log__rows')).not.toHaveAttribute('data-arrive');
  await expect(page.locator('.signature')).not.toHaveAttribute('data-arrive');
  await openFold(page, 'Practice a past game');

  await archive.getByRole('radio', { name: 'Untimed', exact: true }).check();
  await days.first().getByRole('button').click();
  await expect(page).toHaveURL(new RegExp(`\\?practice=${dates[1]}$`));
  await expect(page.getByRole('button', { name: 'Start practice' })).toBeVisible();
});

test('the five score cells stagger only when newly finished', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.setFixedTime(new Date(`${day}T15:00:00Z`));
  await page.route('**/api/scores', async (route) => route.fulfill({ status: 503, body: '{}' }));
  await page.addInitScript((runs) => {
    if (!localStorage.getItem('stat-window:v1')) {
      localStorage.setItem('stat-window:v1', JSON.stringify({ version: 1, runs, settings: { introSeen: true, sound: false } }));
    }
  }, saveRuns(4));
  await page.goto('/');
  await page.getByRole('button', { name: 'See your day' }).click();

  const cells = page.locator('.window-log .wl-row');
  await expect(cells.first()).toHaveCSS('animation-name', 'result-arrive');
  await expect(cells.last()).toHaveCSS('animation-delay', '0.2s');
  // The signature lands in question order, without holding up Copy result.
  await expect(page.locator('.signature__mark').first()).toHaveCSS('animation-name', 'signature-land');
  await expect(page.locator('.signature__mark').last()).toHaveCSS('animation-delay', '0.4s');
  const share = page.getByRole('button', { name: 'Copy result' });
  await expect(share).toBeEnabled();
  await expect(share).toBeInViewport();
  await page.reload();
  await expect(cells.first()).toHaveCSS('animation-name', 'none');
});

test('perfect scores fit inside all five Window Log rows at 320px with 200% text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.setFixedTime(new Date(`${day}T15:00:00Z`));
  await page.route('**/api/scores', (route) => route.fulfill({ status: 503, body: '{}' }));
  await page.addInitScript((runs) => {
    localStorage.setItem('stat-window:v1', JSON.stringify({ version: 1, runs, settings: { introSeen: true, sound: false } }));
  }, saveRuns(5));
  await page.goto('/');
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const cells = page.locator('.window-log .wl-row');
  await expect(cells).toHaveCount(5);
  for (const cell of await cells.all()) {
    const value = cell.locator('.wl-points');
    await expect(value).toHaveText('100');
    expect((await value.boundingBox())!.width).toBeLessThanOrEqual((await cell.boundingBox())!.width);
  }
});

test('expanded results place the weekly strip, stat cards and score distribution on separate rows', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date(`${day}T15:00:00Z`));
  await page.route('**/api/scores', (route) => route.fulfill({ status: 503, body: '{}' }));
  await page.addInitScript((runs) => {
    localStorage.setItem('stat-window:v1', JSON.stringify({ version: 1, runs, settings: { introSeen: true, sound: false } }));
  }, saveRuns(5));
  await page.goto('/');
  await openFold(page, 'Your stats');

  // Five games in one week is a first week: the strip sits above the folds, and the stats fold
  // doesn't repeat the week (critic H-04).
  const week = page.locator('.results .first-week');
  await expect(page.locator('.results .week-glance')).toHaveCount(0);
  const stats = page.locator('.results .stats');
  const distribution = page.getByRole('region', { name: 'Your days' });
  await expect(week).toBeVisible();
  await expect(stats.locator('dd')).toHaveCount(4);
  await expect(distribution.getByRole('listitem')).toHaveCount(5);

  const weekBox = (await week.boundingBox())!;
  const statsBox = (await stats.boundingBox())!;
  const distributionBox = (await distribution.boundingBox())!;
  expect(statsBox.y).toBeGreaterThanOrEqual(weekBox.y + weekBox.height);
  expect(distributionBox.y).toBeGreaterThanOrEqual(statsBox.y + statsBox.height);
  expect(statsBox.x).toBeCloseTo(weekBox.x);
  expect(distributionBox.x).toBeCloseTo(weekBox.x);
});

test('clipboard success is confirmed after completion and attempts cannot overlap', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${day}T15:00:00Z`));
  await page.route('**/api/scores', async (route) => route.fulfill({ status: 503, body: '{}' }));
  await page.addInitScript((runs) => {
    localStorage.setItem('stat-window:v1', JSON.stringify({ version: 1, runs, settings: { introSeen: true, sound: false } }));
    Object.defineProperty(navigator, 'share', { value: undefined });
    // Only the Clipboard API decides here: the legacy copy path is unavailable.
    Document.prototype.execCommand = () => false;
    let attempts = 0;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => {
      attempts++;
      document.body.dataset.copyAttempts = String(attempts);
      return new Promise<void>((resolve, reject) => {
        window.addEventListener('settle-copy', (event) => {
          const outcome = (event as CustomEvent<'complete' | 'abort' | 'reject'>).detail;
          if (outcome === 'complete') resolve();
          else if (outcome === 'abort') reject(new DOMException('Clipboard write aborted', 'AbortError'));
          else reject(new DOMException('Clipboard denied', 'NotAllowedError'));
        }, { once: true });
      });
    } } });
  }, saveRuns(5));
  await page.goto('/');
  const share = page.getByRole('button', { name: 'Copy result' });
  const toast = page.locator('.results .toast');
  const settleCopy = (outcome: 'complete' | 'abort' | 'reject') => page.evaluate((detail) => {
    window.dispatchEvent(new CustomEvent('settle-copy', { detail }));
  }, outcome);
  await share.click();
  await expect(share).toHaveAttribute('aria-busy', 'true');
  await expect(toast).toBeEmpty();
  await share.dispatchEvent('click');
  await expect(page.locator('body')).toHaveAttribute('data-copy-attempts', '1');
  await settleCopy('reject');
  const fallback = page.getByRole('textbox', { name: 'Your result to copy' });
  await expect(fallback).toBeFocused();
  await expect(toast).toHaveText('Copying is blocked here. The text is selected below.');
  await share.click();
  await expect(toast).toBeEmpty();
  await settleCopy('abort');
  await expect(fallback).toBeFocused();
  await expect(toast).toHaveText('Copying is blocked here. The text is selected below.');
  await share.click();
  await expect(toast).toBeEmpty();
  await settleCopy('complete');
  await expect(toast).toHaveText('Result copied. Paste it anywhere.');
  await expect(fallback).toHaveCount(0);
  // Success is shown on the button only now, after the clipboard accepted the text; focus stays put.
  await expect(page.getByRole('button', { name: 'Copied' })).toBeFocused();
});
