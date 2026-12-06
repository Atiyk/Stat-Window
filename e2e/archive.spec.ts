import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { scoreWindow } from '../src/engine/scoring';
import { SAVE_KEY, UNTIMED_PRACTICE_KEY } from '../src/engine/storage';
import { lockAndSettle, next, startDailyIfNeeded } from './helpers';

/**
 * Past games (/?archive), the home's Past games row and the results continuation line.
 * Today is Game 8 of the season that began 2026-11-28; Games 1-7 are the archive.
 */
const TODAY = '2026-12-05';
const NOW = new Date(`${TODAY}T15:00:00Z`);
type Q = { id: string; answer: number; min: number; max: number; step: number };
type Run = { results: { points: number }[]; advanced: number };
type Save = { runs: Record<string, Run>; practice?: Record<string, Run> };

/** A finished run of `day` whose windows are `widen` steps either side of each answer (real scoring). */
function finished(day: string, widen = 3) {
  const slate = JSON.parse(readFileSync(`content/days/${day}.json`, 'utf8')) as { questions: Q[] };
  return {
    results: slate.questions.map((q) => {
      const lo = Math.max(q.min, Number((q.answer - widen * q.step).toFixed(2)));
      const hi = Math.min(q.max, Number((q.answer + widen * q.step).toFixed(2)));
      return { questionId: q.id, lo, hi, ...scoreWindow(q, { lo, hi }), elapsedMs: 9000 };
    }),
    advanced: 5,
  };
}

/** A returning player: official Games 6 and 7 (Dec 3 and 4) finished, nothing else. */
async function returning(page: Page, extra: Record<string, unknown> = {}) {
  const save = {
    version: 1,
    runs: { '2026-12-03': finished('2026-12-03'), '2026-12-04': finished('2026-12-04', 6) },
    settings: { sound: false, introSeen: true },
    visits: { first: '2026-12-03', last: '2026-12-04' },
    ...extra,
  };
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(([key, value]) => {
    if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, value);
  }, [SAVE_KEY, JSON.stringify(save)] as const);
  return save;
}

const saved = (page: Page) => page.evaluate((key) => JSON.parse(window.localStorage.getItem(key) ?? '{}') as Save, SAVE_KEY);
const rows = (page: Page) => page.locator('.archive-row');

test.use({ reducedMotion: 'reduce' });

test('a returning player reaches an unplayed game from the home in three taps', async ({ page }) => {
  await returning(page);
  await page.goto('/');
  const entry = page.getByRole('button', { name: /^Past games/ });
  await expect(entry).toContainText('5 you haven’t played yet.');
  // Today's game stays the one primary action.
  await expect(page.locator('.home .btn-primary')).toHaveCount(1);
  await entry.click();
  await expect(page).toHaveURL(/\/\?archive$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Past games' })).toBeFocused();
  await expect(rows(page)).toHaveCount(7);
  await expect(rows(page).first()).toContainText('Game 7');
  await expect(rows(page).first()).toContainText('Your daily:');

  await page.getByRole('button', { name: /^Unplayed/ }).click();
  await expect(page.getByRole('button', { name: /^Unplayed/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(rows(page)).toHaveCount(5);
  const game5 = rows(page).first();
  await expect(game5).toContainText('Game 5');
  await expect(game5).toContainText('Not played');
  // Labels come from the game's own subjects, never today's.
  await expect(game5.locator('.archive-row__label')).toContainText('Toronto Raptors');
  await game5.click();
  await expect(page).toHaveURL(/\?practice=2026-12-02&practice-timing=timed$/);
  await expect(page.locator('.ready-card .context')).toHaveText('Practice · Game 5 · Dec 2');

  // Back returns to the archive; back again to today's home.
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Past games' })).toBeVisible();
  await page.getByRole('button', { name: '← Today’s game' }).click();
  await expect(page.getByRole('button', { name: 'Play today’s game' })).toBeVisible();
});

test('practising a finished official game never touches the official record', async ({ page }) => {
  const seed = await returning(page);
  await page.goto('/?archive');
  const game7 = rows(page).filter({ hasText: 'Game 7' });
  await expect(game7).toContainText('Play');
  await game7.click();
  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect(page.locator('.round-meta')).toContainText('Practice · Question 1 of 5');
  for (let round = 0; round < 5; round++) {
    await lockAndSettle(page);
    await next(page);
  }
  await expect(page.locator('.results-context')).toContainText('not counted in your stats');
  const after = await saved(page);
  // The seeded official days are byte-for-byte unchanged; today's daily is still unstarted.
  expect(after.runs['2026-12-03']).toEqual(seed.runs['2026-12-03']);
  expect(after.runs['2026-12-04']).toEqual(seed.runs['2026-12-04']);
  expect(after.runs[TODAY]?.results ?? []).toEqual([]);
  expect(after.practice?.['2026-12-04']?.results).toHaveLength(5);
  // The practice result offers the next unplayed game, newest first.
  await expect(page.locator('.archive-next')).toContainText('You haven’t played Game 5 (Dec 2)');

  await page.getByRole('button', { name: 'All past games' }).click();
  const row = rows(page).filter({ hasText: 'Game 7' });
  await expect(row).toContainText(/Your daily: \d+ · Practice: \d+/);
  await expect(row).toContainText('See result');
  // Untimed is a separate record: the same game can still be played untimed.
  await page.getByRole('radio', { name: 'Untimed' }).check();
  await expect(row).toContainText('Play');
});

test('an unfinished practice resumes in its own timing', async ({ page }) => {
  const half = finished('2026-12-01');
  await returning(page);
  await page.addInitScript(([key, value]) => {
    if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, value);
  }, [UNTIMED_PRACTICE_KEY, JSON.stringify({ version: 1, runs: {}, practice: { '2026-12-01': { results: half.results.slice(0, 2), advanced: 2 } }, settings: { sound: false, introSeen: true } })] as const);
  await page.goto('/?archive');
  const game4 = rows(page).filter({ hasText: 'Game 4' });
  await expect(game4).toContainText('Untimed practice in progress');
  await expect(game4).toContainText('Play');
  await page.getByRole('radio', { name: 'Untimed' }).check();
  await expect(game4).toContainText('Resume');
  await game4.click();
  await expect(page.locator('.round-meta')).toContainText('Untimed practice');
  await expect(page.locator('.round-meta')).toContainText('Question 3 of 5');
});

test('the results continuation names one unplayed game after today’s official game', async ({ page }) => {
  await returning(page, { runs: { '2026-12-03': finished('2026-12-03'), '2026-12-04': finished('2026-12-04', 6), [TODAY]: finished(TODAY, 4) } });
  await page.goto('/');
  const line = page.locator('.archive-next');
  await expect(line).toContainText('You haven’t played Game 5 (Dec 2): Toronto Raptors');
  // It sits below the share actions and the come-back-tomorrow line.
  const order = await page.evaluate(() => {
    const y = (s: string) => document.querySelector(s)!.getBoundingClientRect().top;
    return [y('.results-actions'), y('.results-next'), y('.archive-next')];
  });
  expect(order[0]).toBeLessThan(order[1]!);
  expect(order[1]).toBeLessThan(order[2]!);
  await line.getByRole('button', { name: 'Play Game 5' }).click();
  await expect(page).toHaveURL(/\?practice=2026-12-02&practice-timing=timed$/);
  await expect(page.locator('.ready-card .context')).toHaveText('Practice · Game 5 · Dec 2');
  expect((await saved(page)).runs[TODAY]?.results).toHaveLength(5);
});

test('original practice, challenge and retired-day routes still work beside ?archive', async ({ page }) => {
  await returning(page);
  await page.goto('/?practice=2026-12-02');
  await expect(page.locator('.ready-card .context')).toHaveText('Untimed practice');
  await page.goto('/?practice=2026-12-02&practice-timing=timed');
  await expect(page.locator('.ready-card .context')).toHaveText('Practice · Game 5 · Dec 2');
  await page.goto('/?day=2026-12-02&vs=200');
  await expect(page.locator('.ready-card .context')).toContainText('Challenge · Game 5');
  await page.goto('/?practice=2026-11-20');
  await expect(page.locator('.link-note')).toContainText('beta puzzle was retired');
  // Retired beta days are never listed.
  await page.goto('/?archive');
  await expect(page.locator('.day-label')).toHaveText('Past games');
  await expect(rows(page)).toHaveCount(7);
  await expect(rows(page).last()).toContainText('Game 1');
  // Today is never in the archive.
  await expect(page.locator('.archive-rows')).not.toContainText('Game 8');
});

test('collections are single question links, never a themed game', async ({ page }) => {
  await returning(page);
  await page.goto('/?archive');
  const finals = page.locator('.archive-collection', { hasText: 'NBA Finals' });
  await finals.locator('summary').click();
  const links = finals.getByRole('link');
  expect(await links.count()).toBeGreaterThanOrEqual(4);
  for (const href of await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')))) expect(href).toMatch(/^\/q\/[a-z0-9-]+$/);
  // Held links stay out (dirk-perfect-free-throws is held until Dec 9).
  await expect(page.locator('a[href="/q/dirk-perfect-free-throws"]')).toHaveCount(0);
  await links.first().click();
  await expect(page).toHaveURL(/(\/q\/|\?q=)[a-z0-9-]+$/);
  await expect(page.locator('.warm-up')).toBeVisible();
});

test('the archive works from the keyboard alone', async ({ page }) => {
  await returning(page);
  await page.goto('/?archive');
  await expect(page.getByRole('heading', { level: 1, name: 'Past games' })).toBeFocused();
  // Focus starts on the heading, so the next stop is the first filter.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: /^All/ })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /^Unplayed/ })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Timed', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Untimed' })).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(rows(page).first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.ready-card .context')).toHaveText('Untimed practice');
});

for (const [width, height] of [[320, 568], [1440, 900]] as const) {
  test(`the archive fits ${width}x${height} without sideways scroll`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await returning(page);
    await page.goto('/?archive');
    await expect(rows(page)).toHaveCount(7);
    await expect(rows(page).first().locator('.archive-row__label')).not.toBeEmpty();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const box = await rows(page).first().boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    // The action stays on the row's right edge, inside the page.
    const action = await rows(page).first().locator('.archive-row__action').boundingBox();
    expect(action!.x + action!.width).toBeLessThanOrEqual(width);
  });
}

test('a first-time visitor’s home keeps past games to one quiet row', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^Past games/ })).toContainText('Replay earlier games at your own pace.');
  await expect(page.locator('.home .archive-list, .home .practice-timing')).toHaveCount(0);
  await startDailyIfNeeded(page);
});

test('archive events follow contract 4.1 once a day', async ({ page }) => {
  test.skip(!process.env.ANALYTICS_E2E, 'needs a VITE_ANALYTICS=vercel build');
  await page.route('**/_vercel/insights/script.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  const views = () => page.evaluate(() =>
    ((window as unknown as { vaq?: unknown[][] }).vaq ?? []).filter((c) => c[0] === 'pageview').map((c) => (c[1] as { path: string }).path))
    // The season cohort prefixes every path once the season is live (/e/s1/…); compare without it.
    .then((paths) => paths.map((p) => p.replace(/^\/e\/s1\//, '/e/')));
  await returning(page);
  await page.goto('/');
  await page.getByRole('button', { name: /^Past games/ }).click();
  await expect.poll(views).toEqual(expect.arrayContaining(['/e/practice/expand/home', '/e/archive/open/home']));
  await page.getByRole('radio', { name: 'Untimed' }).check();
  await rows(page).filter({ hasText: 'Game 5' }).click();
  await expect.poll(views).toEqual(expect.arrayContaining(['/e/archive/start/home', '/e/practice/start/home']));
  await page.getByRole('button', { name: 'Start practice' }).click();
  for (let round = 0; round < 5; round++) {
    await lockAndSettle(page);
    await next(page);
  }
  await expect.poll(views).toContain('/e/archive/complete/home');
  // Opening the archive again the same day sends no second open.
  await page.getByRole('button', { name: 'All past games' }).click();
  await expect(page.locator('.archive-view')).toBeVisible();
  expect((await views()).filter((p) => p.startsWith('/e/archive/open/'))).toHaveLength(1);
});

test('the archive reflows at 320px with 200% text: no sideways scroll (WCAG 1.4.10)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await returning(page);
  await page.goto('/?archive');
  await expect(rows(page)).toHaveCount(7);
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  const overflow = () => page.evaluate(() => {
    const filter = document.querySelector('.archive-filter')!.getBoundingClientRect();
    return { page: document.documentElement.scrollWidth - document.documentElement.clientWidth, filterRight: filter.right - document.documentElement.clientWidth };
  });
  await expect.poll(async () => (await overflow()).page).toBeLessThanOrEqual(0);
  expect((await overflow()).filterRight).toBeLessThanOrEqual(0);
  // Every filter stays reachable and labelled.
  for (const name of [/^All/, /^Unplayed/, /^Played/]) await expect(page.locator('.archive-filter').getByRole('button', { name })).toBeVisible();
});
