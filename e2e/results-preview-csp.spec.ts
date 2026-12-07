import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { normalizeWindow } from '../src/engine/game';
import { scoreWindow, type Scored } from '../src/engine/scoring';
import { NBA_DAYS } from './helpers';

// vite preview sends no CSP, so serve the deployed one (vercel.json) on the document: the desktop
// share-card preview must render under it (a blob: URL is blocked by `img-src 'self' data:`).
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as {
  headers: { headers: { key: string; value: string }[] }[];
};
const CSP = vercel.headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy')!.value;

const day = NBA_DAYS[8]!;
const { questions } = JSON.parse(readFileSync(new URL(`../content/days/${day}.json`, import.meta.url), 'utf8')) as {
  questions: (Scored & { id: string })[];
};
const run = {
  results: questions.map((q) => {
    const w = normalizeWindow(q, q.answer === q.min ? { lo: q.min, hi: q.min + q.step } : { lo: q.answer - q.step, hi: q.answer });
    return { questionId: q.id, ...w, ...scoreWindow(q, w), elapsedMs: 5000 };
  }),
  advanced: 5,
};

test('desktop share-card preview renders under the deployed CSP (data URL, not blob:)', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The preview column shows only on wide screens.');
  const violations: string[] = [];
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) violations.push(m.text()); });
  await page.clock.setFixedTime(new Date(`${day}T15:00:00Z`));
  await page.route('**/api/scores', (route) => route.fulfill({ status: 503, body: '{}' }));
  await page.route((url) => url.pathname === '/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': CSP } });
  });
  await page.addInitScript(([date, saved]) => {
    if (!localStorage.getItem('stat-window:v1')) {
      localStorage.setItem('stat-window:v1', JSON.stringify({ version: 1, runs: { [date]: saved }, settings: { introSeen: true, sound: false } }));
    }
  }, [day, run] as const);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /score 500 of 500/i })).toBeVisible();
  const img = page.locator('.share-preview img');
  await expect(img).toBeVisible();
  expect(await img.getAttribute('src')).toMatch(/^data:image\//);
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  expect(violations).toEqual([]);
});

test('the single-question result card also decodes under the deployed CSP', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The question card shows only on wide screens.');
  await page.clock.setFixedTime(new Date(`${day}T15:00:00Z`));
  await page.route((url) => url.pathname === '/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': CSP } });
  });
  await page.goto('/?q=biggest-blowout');
  await page.getByRole('slider', { name: 'Low end of your window' }).press('PageUp');
  await page.getByRole('button', { name: 'Lock it in' }).click();
  const img = page.locator('.warm-up__card img');
  await expect(img).toHaveAttribute('src', /^data:image\//);
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBeGreaterThan(0);
});
