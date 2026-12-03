import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { normalizeWindow } from '../src/engine/game';
import { scoreWindow, type Scored } from '../src/engine/scoring';
import { NBA_DAYS } from './helpers';

// V5.3 one-tap sharing: the results open as a share-ready scorecard with Share on the first screen.
const day = NBA_DAYS[8]!;
const { questions } = JSON.parse(readFileSync(new URL(`../content/days/${day}.json`, import.meta.url), 'utf8')) as { questions: (Scored & { id: string })[] };
const results = questions.map((q, i) => {
  const { answer, min, max, step } = q;
  const span = max - min;
  const raw = i === 4
    ? (answer - min > span / 2 ? { lo: min, hi: min + step * 3 } : { lo: max - step * 3, hi: max })
    : { lo: Math.max(min, answer - step * (i + 1)), hi: Math.min(max, answer + step * (i + 1)) };
  const w = normalizeWindow(q, raw);
  return { questionId: q.id, ...w, ...scoreWindow(q, w), elapsedMs: 9000 + i * 1000 };
});
const total = results.reduce((s, r) => s + r.points, 0);

async function openResults(page: Page) {
  await page.clock.setFixedTime(new Date(`${day}T15:00:00Z`));
  await page.route('**/api/scores', (route) => route.fulfill({ status: 503, body: '{}' }));
  await page.addInitScript((runs) => {
    localStorage.setItem('stat-window:v1', JSON.stringify({ version: 1, runs, settings: { introSeen: true, sound: false } }));
  }, { [day]: { results, advanced: 5 } });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const see = page.getByRole('button', { name: 'See your day' });
  if (await see.count()) await see.click();
  await expect(page.locator('.results-score')).toHaveText(String(total));
}

for (const [width, height] of [[320, 568], [375, 667], [390, 844], [768, 1024], [1440, 900], [844, 390]] as const) {
  test(`results at ${width}×${height}: headline, score, five questions and Share are on the first screen`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'Viewport sweep runs in desktop Chromium');
    await page.setViewportSize({ width, height });
    await openResults(page);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.locator('.share-headline')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.results-score')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.range-row')).toHaveCount(5);
    for (const row of await page.locator('.range-row').all()) await expect(row).toBeInViewport({ ratio: 1 });
    const share = page.getByRole('button', { name: 'Share my score' });
    await expect(share).toBeInViewport({ ratio: 1 });
    const box = (await share.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    // The shortcuts are at least as easy to reach as anything else, and never above Share.
    for (const chip of await page.locator('.share-chip').all()) {
      const b = (await chip.boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.y).toBeGreaterThan(box.y);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test('each question row says what happened in words, and the drawing stays out of the accessibility tree', async ({ page }) => {
  await openResults(page);
  const rows = page.getByRole('list', { name: 'Question by question' }).getByRole('listitem');
  await expect(rows).toHaveCount(5);
  await expect(rows.last().locator('.sr-only')).toHaveText(/^Question 5: (just )?outside your window, 0 points\.$/);
  await expect(page.locator('.range-track').first()).toHaveAttribute('aria-hidden', 'true');
});

test('Post on X opens a prefilled composer with the caption, score, challenge and personalized link', async ({ page }) => {
  await openResults(page);
  const x = page.getByRole('link', { name: 'Post on X (opens a new tab)' });
  const href = new URL((await x.getAttribute('href'))!);
  expect(href.origin + href.pathname).toBe('https://x.com/intent/tweet');
  const text = href.searchParams.get('text')!;
  expect(text).toContain(`${total}/500 on Stat Window`);
  expect(text).toMatch(/Beat my score:$/);
  expect(text.startsWith(`${await page.locator('.share-headline').textContent()} `)).toBe(true);
  const link = new URL(href.searchParams.get('url')!);
  expect(link.origin + link.pathname).toBe('https://www.statwindow.app/c');
  expect(link.searchParams.get('vs')).toBe(String(total));
  expect(link.searchParams.get('g')).toMatch(/^[HT0-9a-j]{5}$/);
  await expect(x).toHaveAttribute('target', '_blank');
  await expect(x).toHaveAttribute('rel', /noopener/);
});

test('desktop Share copies the whole result; Copy link copies only the link', async ({ page, context, isMobile }) => {
  test.skip(isMobile, 'clipboard read is checked on desktop Chromium');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openResults(page);
  await page.getByRole('button', { name: 'Share my score' }).click();
  await expect(page.locator('.toast')).toHaveText('Copied your score and challenge link. Paste it anywhere.');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const lines = text.split('\n');
  expect(lines[0]).toMatch(/^Stat Window No\. \d+ · \d+\/500$/);
  expect(lines[1]).toMatch(/^[🟦⬜🟧⬛]{5}$/u);
  expect(lines.at(-1)).toMatch(/^https:\/\/www\.statwindow\.app\/c\?day=/);
  // Spoiler-free: no answers or question text anywhere in the share.
  for (const q of questions) expect(text).not.toContain((q as unknown as { prompt: string }).prompt);
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.locator('.toast')).toHaveText('Challenge link copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(lines.at(-1));
});

test('a personalized /c link opens the recipient gate with the friend’s ledger and the score to beat', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${day}T15:00:00Z`));
  await page.goto(`/c?day=${day}&vs=245&time=58213&v=2&r=84.61.0.100.0&g=HHhH3`);
  await expect(page).toHaveURL(new RegExp(`/\\?day=${day}&`));
  const gate = page.locator('.ready-card');
  await expect(gate.getByRole('heading', { level: 1 })).toHaveText('Beat 245/500');
  await expect(gate.locator('.challenge-card')).toContainText('Your friend’s game · 3/5 correct · 0:59');
  await expect(gate.locator('.range-row')).toHaveCount(5);
  await expect(gate.getByRole('listitem').nth(2).locator('.sr-only')).toHaveText('Question 3: just outside your window, 0 points.');
  await gate.getByRole('button', { name: 'Start the challenge' }).click();
  await expect(page.locator('.question')).toBeVisible();
});
