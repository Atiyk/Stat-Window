import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { parseSlate } from '../src/content/schema';
import { normalizeWindow } from '../src/engine/game';
import { scoreWindow } from '../src/engine/scoring';
import { SAVE_KEY, type SaveData } from '../src/engine/storage';
import { lockAndSettle, next, startDailyIfNeeded, typeWindow } from './helpers';

// Opt-in visual evidence, never part of CI: CAPTURE_DIR=/abs/dir npx playwright test e2e/baseline-capture.spec.ts --project=desktop
// Captures every key screen at seven viewports (first screen + full page) for before/after comparison.
// Returning states are seeded into localStorage the same way e2e/home-stats.spec.ts does.
const DIR = process.env.CAPTURE_DIR;
test.skip(!DIR, 'opt-in: set CAPTURE_DIR to an absolute output folder');

const TODAY = process.env.CAPTURE_DAY ?? '2026-12-05';
const NOW = new Date(`${TODAY}T15:00:00Z`);
const Q_SLUG = process.env.CAPTURE_Q ?? 'biggest-blowout';

const slate = (day: string) => parseSlate(JSON.parse(readFileSync(new URL(`../content/days/${day}.json`, import.meta.url), 'utf8')));
const shift = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** A finished run: `pad` steps either side of the answer, or a window `miss` steps away from it. */
function runFor(day: string, spec: { pad: number } | { miss: number } | { low: true }): SaveData['runs'][string] {
  const results = slate(day).questions.map((q, i) => {
    // `low`: a realistic weak day, two wide hits and three near misses.
    const mode = 'low' in spec ? (i % 2 === 0 && i < 4 ? { pad: 6 } : { miss: 2 }) : spec;
    const raw = 'pad' in mode
      ? { lo: Math.max(q.min, q.answer - q.step * mode.pad), hi: Math.min(q.max, q.answer + q.step * mode.pad) }
      : q.answer + q.step * (mode.miss + 4) <= q.max
        ? { lo: q.answer + q.step * mode.miss, hi: q.answer + q.step * (mode.miss + 4) }
        : { lo: q.answer - q.step * (mode.miss + 4), hi: q.answer - q.step * mode.miss };
    const window = normalizeWindow(q, raw);
    return { questionId: q.id, ...window, ...scoreWindow(q, window), elapsedMs: 9_000 };
  });
  return { results, advanced: results.length };
}

async function seed(page: Page, runs: SaveData['runs']) {
  await page.addInitScript(({ key, save }) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem(key, JSON.stringify(save));
      sessionStorage.setItem('seeded', '1');
    }
  }, { key: SAVE_KEY, save: { version: 1, runs, settings: { sound: false, introSeen: true } } });
}
const history = () => Object.fromEntries([1, 2, 3].map((n) => [shift(TODAY, -n), runFor(shift(TODAY, -n), { pad: n })]));

const VIEWPORTS = [
  { name: '320x568', width: 320, height: 568, mobile: true },
  { name: '375x667', width: 375, height: 667, mobile: true },
  { name: '390x844', width: 390, height: 844, mobile: true },
  { name: '430x932', width: 430, height: 932, mobile: true },
  { name: '768x1024', width: 768, height: 1024, mobile: true },
  { name: '1440x900', width: 1440, height: 900, mobile: false },
  { name: '844x390-landscape', width: 844, height: 390, mobile: true },
];

async function settle(page: Page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1200); // let reveal/count-up animations finish
}

for (const vp of VIEWPORTS) {
  test.describe(vp.name, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile, deviceScaleFactor: vp.width <= 430 ? 2 : 1 });
    const out = join(DIR ?? '/tmp', vp.name);

    async function shot(page: Page, name: string) {
      mkdirSync(out, { recursive: true });
      await settle(page);
      await page.screenshot({ path: join(out, `${name}.png`) });
      await page.screenshot({ path: join(out, `${name}--full.png`), fullPage: true });
    }

    test.beforeEach(async ({ page }) => {
      await page.clock.setFixedTime(NOW);
      // Leaderboard/percentile API is not served by vite preview; answer like a disabled backend.
      await page.route('**/api/**', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"status":"disabled"}' }));
    });

    test('new-visitor home', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('.home-play')).toBeVisible();
      await shot(page, '01-home-new-visitor');
    });

    test('question link, unanswered and revealed', async ({ page }) => {
      await page.goto(`/q/${Q_SLUG}`);
      const w = page.locator('.warm-up--link');
      await expect(w.getByRole('heading', { level: 1 })).toBeVisible();
      await shot(page, '02-q-link-unanswered');
      await w.getByRole('slider', { name: 'Low end of your window' }).focus();
      await page.keyboard.press('PageUp');
      await w.getByRole('button', { name: 'Lock it in' }).click();
      await expect(w.locator('.reveal-answer')).toBeVisible();
      await shot(page, '03-q-link-revealed');
    });

    test('round reveal hit and miss, then Q5', async ({ page }) => {
      await seed(page, history());
      await page.goto('/');
      await startDailyIfNeeded(page);
      const qs = slate(TODAY).questions;
      const q1 = qs[0]!;
      await typeWindow(page, Math.max(q1.min, q1.answer - q1.step), Math.min(q1.max, q1.answer + q1.step));
      await lockAndSettle(page);
      await shot(page, '04-reveal-hit');
      await next(page);
      const q2 = qs[1]!;
      const far = q2.answer + q2.step * 8 <= q2.max ? [q2.answer + q2.step * 4, q2.answer + q2.step * 8] : [q2.answer - q2.step * 8, q2.answer - q2.step * 4];
      await typeWindow(page, far[0]!, far[1]!);
      await lockAndSettle(page);
      await shot(page, '05-reveal-miss');
      await next(page);
      for (let i = 2; i < 4; i++) { await lockAndSettle(page); await next(page); }
      await expect(page.locator('.round-meta')).toContainText(/Final window|5\s+of\s+5/);
      await shot(page, '06-q5');
    });

    for (const [name, mode] of [['07-results-low', { low: true }], ['08-results-strong', { pad: 1 }]] as const) {
      test(name, async ({ page }) => {
        await seed(page, { ...history(), [TODAY]: runFor(TODAY, mode) });
        await page.goto('/');
        await expect(page.locator('.results-score')).toBeVisible();
        await shot(page, name);
      });
    }

    test('challenge landing', async ({ page }) => {
      await page.goto(`/?day=${TODAY}&vs=245&time=58213&v=2&r=84.61.0.100.0&g=HHhH3`);
      await expect(page.locator('.ready-card')).toBeVisible();
      await shot(page, '09-challenge-landing');
    });

    test('practice list', async ({ page }) => {
      await seed(page, history());
      await page.goto('/');
      await page.getByRole('button', { name: /^Practice/ }).click();
      await expect(page.locator('.home-practice .archive-list button').first()).toBeVisible();
      await page.locator('.home-practice').scrollIntoViewIfNeeded();
      await shot(page, '10-practice-list');
    });
  });
}
