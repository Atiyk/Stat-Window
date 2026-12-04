import { expect, test, type Page } from '@playwright/test';
import { NBA_FIRST, homePlay, warmUp } from './helpers';

// Loading boundaries (docs/QA.md, "Loading and bundle"). The full question-link inventory
// (src/content/promo.ts) is a lazy chunk: the home and its warm-up never download it, and a
// /q/<slug> arrival loads it before anything playable is shown.

const promoChunk = /\/assets\/promo-[^/]+\.js$/;

function promoRequests(page: Page): string[] {
  const urls: string[] = [];
  page.on('request', (r) => { if (promoChunk.test(new URL(r.url()).pathname)) urls.push(r.url()); });
  return urls;
}

test('the home and its warm-up never download the question-link inventory', async ({ page }) => {
  await page.clock.setFixedTime(NBA_FIRST);
  const requested = promoRequests(page);
  await page.goto('/');
  await expect(homePlay(page)).toBeVisible();
  await expect(warmUp(page).getByRole('heading').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(requested).toEqual([]);
  // Nor is the inventory folded into the eager scripts: a link-only question's id is absent.
  const eager = await page.evaluate(async () => {
    const srcs = Array.from(document.querySelectorAll<HTMLScriptElement>('script[type="module"][src]'), (s) => s.src)
      .concat(Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"]'), (l) => l.href));
    return (await Promise.all(srcs.map(async (src) => (await fetch(src)).text()))).join('\n');
  });
  expect(eager.length).toBeGreaterThan(10_000);
  expect(eager.includes('teach-promo-wilt-1962-scoring-average'), 'link-only question id in the eager scripts').toBe(false);
});

test('a question link shows its question only once the inventory has loaded, never the home first', async ({ page }) => {
  await page.clock.setFixedTime(NBA_FIRST);
  const requested = promoRequests(page);
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(promoChunk, async (route) => { await held; await route.continue(); });
  await page.goto('/q/biggest-blowout');
  await expect(page.locator('.loading')).toBeVisible();
  await expect.poll(() => requested.length).toBe(1);
  await expect(homePlay(page)).toHaveCount(0);
  await expect(page.locator('.warm-up--link')).toHaveCount(0);
  release();
  await expect(page.locator('.warm-up--link').getByRole('heading', { level: 1 })).toContainText('largest margin in NBA history');
  await expect(homePlay(page)).toHaveCount(0);
});

test('a question link whose inventory chunk is gone after a deploy reloads once, then falls back to today', async ({ page }) => {
  await page.clock.setFixedTime(NBA_FIRST);
  let loads = 0;
  page.on('load', () => { loads++; });
  await page.route(promoChunk, (route) => route.fulfill({ status: 404, body: 'gone' }));
  await page.goto('/q/biggest-blowout');
  await expect(page.getByText('That question link isn’t available, so here’s today’s game.')).toBeVisible();
  await expect(homePlay(page)).toBeVisible();
  // One stale-asset reload (src/App.tsx reloadForNewVersion), never a loop.
  expect(loads).toBe(2);
});
