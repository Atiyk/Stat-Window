import { expect, test, type Page } from '@playwright/test';
import { lockAndSettle, next, openAt } from './helpers';

const CHART_DAY = new Date('2026-12-01T15:00:00Z'); // Q1 is a missing-point chart, Q2 a long text prompt

/** The revealed answer and the ruler's axis labels sit on screen, clear of the sticky Next bar. */
async function expectRevealClear(page: Page) {
  const bar = (await page.locator('.round .action-bar').boundingBox())!;
  const limit = Math.min(bar.y, page.viewportSize()!.height);
  await expect.poll(async () => {
    const answer = (await page.locator('.reveal-answer').boundingBox())!;
    const ruler = (await page.locator('.round .ruler').boundingBox())!;
    return answer.y >= 0 && ruler.y + ruler.height <= limit;
  }, { message: 'answer on screen and ruler axis above the Next bar' }).toBe(true);
  await expect(page.getByRole('button', { name: /Next question|See your day/ })).toBeInViewport({ ratio: 1 });
}

for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
  test(`reveal at ${size.width}×${size.height}: answer and ruler axis stay above the Next bar`, async ({ page }) => {
    await page.setViewportSize(size);
    await openAt(page, CHART_DAY);
    await lockAndSettle(page);
    await expectRevealClear(page);
    await next(page);
    await lockAndSettle(page);
    await expectRevealClear(page);
  });
}

// Reduced motion lands the answer at once; the scroll must still measure the settled layout.
test('reveal under reduced motion at 320×568: answer and ruler axis stay above the Next bar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 568 });
  await openAt(page, CHART_DAY);
  await lockAndSettle(page);
  await expectRevealClear(page);
  await next(page);
  await lockAndSettle(page);
  await expectRevealClear(page);
});

test('short landscape results: the score and Challenge a friend share the first screen', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await openAt(page, CHART_DAY);
  for (let q = 0; q < 5; q++) { await lockAndSettle(page); await next(page); }
  const challenge = page.getByRole('button', { name: /Copy result/ });
  await expect(challenge).toBeVisible({ timeout: 15_000 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator('.results-total')).toBeInViewport({ ratio: 1 });
  await expect(challenge).toBeInViewport({ ratio: 1 });
});

// A legacy challenge link (total only): the outcome against the friend is the point of the
// screen, so it sits with the score and Challenge, on the first screen in short landscape.
for (const size of [{ width: 844, height: 390 }, { width: 320, height: 568 }]) {
  test(`challenge results at ${size.width}×${size.height}: "Your friend leads by" sits with the score, above Challenge`, async ({ page }) => {
    await page.setViewportSize(size);
    await openAt(page, new Date('2026-11-17T05:05:00Z'), '/?day=2026-11-16&vs=500');
    for (let q = 0; q < 5; q++) { await lockAndSettle(page); await next(page); }
    // On a friend's challenge the primary is Send it back (V7 rematch, contract 4.3).
    const challenge = page.getByRole('button', { name: /Send it back/ });
    await expect(challenge).toBeVisible({ timeout: 15_000 });
    const versus = page.locator('.versus');
    await expect(versus).toContainText('Your friend leads by');
    const v = (await versus.boundingBox())!;
    const c = (await challenge.boundingBox())!;
    expect(v.y + v.height, 'outcome line above Challenge').toBeLessThanOrEqual(c.y);
    if (size.height < 500) {
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      for (const target of [versus, page.locator('.results-total'), challenge]) await expect(target).toBeInViewport({ ratio: 1 });
    }
  });
}

// V7 story (docs/V7-SPRINT.md 4.4). No published day carries one yet, so a fixture is injected into the
// day's chunk: the 2026-12-05 Q2 (Orlando's 23 threes) with two bars, built from that question's own prompt.
const STORY_DAY = new Date('2026-12-05T15:00:00Z');
async function withStory(page: Page) {
  const story = `story:{kind:"comparison",text:"More than half of what Golden State and Dallas made together in their 2016 game, by one team on one night.",compare:[{label:"Magic at Sacramento, 2009",value:23,answer:true},{label:"Warriors + Mavericks, 2016",value:39}],source:{name:"Wikipedia",url:"https://en.wikipedia.org/wiki/Orlando_Magic",quote:"fixture quote for a browser test"}},`;
  await page.route(/\/assets\/2026-12-05-[^/]*\.js$/, async (route) => {
    const res = await route.fetch();
    const body = await res.text();
    const at = body.indexOf('note:', body.indexOf('id:`nba-magic09-kings-threes`'));
    expect(at, 'fixture anchor').toBeGreaterThan(0);
    await route.fulfill({ response: res, body: body.slice(0, at) + story + body.slice(at) });
  });
}

for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`story with bars at ${size.width}×${size.height}: replaces the bonus fact, reads as text, Next stays reachable`, async ({ page }) => {
    await page.setViewportSize(size);
    await withStory(page);
    await openAt(page, STORY_DAY);
    await lockAndSettle(page);
    await expect(page.locator('.reveal-story')).toHaveCount(0); // Q1 has no story: note + fun fact as before
    await expect(page.locator('.story-extra')).toHaveCount(1);
    await next(page);
    await lockAndSettle(page);
    await expectRevealClear(page);
    const story = page.locator('.reveal-story');
    await expect(story).toHaveAttribute('data-kind', 'comparison');
    await expect(page.locator('.story-extra')).toHaveCount(0);
    await expect(page.locator('.story-note')).toBeVisible();
    const bars = page.getByRole('list', { name: 'For scale' });
    await expect(bars.getByRole('listitem')).toHaveText([/Magic at Sacramento, 2009\s*23 made three-pointers \(the answer\)/, /Warriors \+ Mavericks, 2016\s*39 made three-pointers/]);
    // Zero-based and proportional: 23 of 39.
    const [a, b] = await page.locator('.reveal-story__bar').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
    expect(a! / b!).toBeCloseTo(23 / 39, 2);
    // Nothing overflows the narrowest phone.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await story.scrollIntoViewIfNeeded();
    await expect(page.getByRole('button', { name: 'Next question' })).toBeInViewport({ ratio: 1 });
  });
}
