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
/** The public game number of `day` (beta numbering from 2026-11-15 = No. 1). */
const NUMBER = Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse('2026-11-15T12:00:00Z')) / 86_400_000) + 1;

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

for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932], [768, 1024], [1440, 900], [844, 390]] as const) {
  test(`results at ${width}×${height}: score, archetype, signature and Copy result are on the first screen`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'Viewport sweep runs in desktop Chromium');
    await page.setViewportSize({ width, height });
    await openResults(page);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.locator('.results-score')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.results-archetype')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.signature')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.signature__mark')).toHaveCount(5);
    const copy = page.getByRole('button', { name: 'Copy result' });
    await expect(copy).toBeInViewport({ ratio: 1 });
    const box = (await copy.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    // The score is the largest thing on the screen; the archetype sits under it, smaller.
    const score = (await page.locator('.results-score').boundingBox())!;
    const archetype = (await page.locator('.results-archetype').boundingBox())!;
    expect(score.height).toBeGreaterThan(archetype.height * 2);
    expect(archetype.y).toBeGreaterThan(score.y);
    // The shortcuts are at least as easy to reach as anything else, and never above Copy result.
    for (const chip of await page.locator('.share-chip').all()) {
      const b = (await chip.boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.y).toBeGreaterThan(box.y);
    }
    // The Window Log follows with one row per question, inside the screen's width.
    await expect(page.locator('.window-log .wl-row')).toHaveCount(5);
    for (const row of await page.locator('.wl-row').all()) {
      const r = (await row.boundingBox())!;
      expect(r.x + r.width).toBeLessThanOrEqual(width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test('each Window Log row says what happened in words, on its own scale, and the drawing stays out of the accessibility tree', async ({ page }) => {
  await openResults(page);
  const rows = page.getByRole('region', { name: 'Window Log' }).getByRole('listitem');
  await expect(rows).toHaveCount(5);
  await expect(rows.last().locator('.sr-only')).toHaveText(/^Question 5: Brick\. The answer was outside your window, which covered \d+% of the scale\. 0 points\.$/);
  await expect(rows.first().locator('.sr-only')).toHaveText(/^Question 1: (On Fire|Sniper|Good Look|Bucket)\. The answer was inside your window, which covered (under 1|\d+)% of the scale\. \d+ points?\.$/);
  await expect(page.locator('.wl-track').first()).toHaveAttribute('aria-hidden', 'true');
  // Each row is drawn on that question's own scale: the pin sits where the answer is between min and max.
  for (const [i, q] of questions.entries()) {
    const left = await rows.nth(i).locator('.wl-answer').evaluate((el) => (el as HTMLElement).style.left);
    expect(Number.parseFloat(left)).toBeCloseTo(((q.answer - q.min) / (q.max - q.min)) * 100, 3);
  }
  // A missed row's window is drawn dashed and the tier is Brick.
  await expect(rows.last()).toHaveAttribute('data-kind', 'miss');
  await expect(rows.last()).toHaveAttribute('data-tier', 'brick');
});

test('Post on X opens a prefilled composer with the caption, score, challenge and personalized link', async ({ page }) => {
  await openResults(page);
  const x = page.getByRole('link', { name: 'Post on X (opens a new tab)' });
  const href = new URL((await x.getAttribute('href'))!);
  expect(href.origin + href.pathname).toBe('https://x.com/intent/tweet');
  const text = href.searchParams.get('text')!;
  expect(text).toContain(`${total}/500 on Stat Window`);
  expect(text).toMatch(/Beat my score:$/);
  const link = new URL(href.searchParams.get('url')!);
  expect(link.origin + link.pathname).toBe('https://www.statwindow.app/c');
  expect(link.searchParams.get('vs')).toBe(String(total));
  expect(link.searchParams.get('g')).toMatch(/^[HT0-9a-j]{5}$/);
  await expect(x).toHaveAttribute('target', '_blank');
  await expect(x).toHaveAttribute('rel', /noopener/);
});

test('Copy result copies the exact competitive-minimalist text; Copy link copies only the link', async ({ page, context, isMobile }) => {
  test.skip(isMobile, 'clipboard read is checked on desktop Chromium');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openResults(page);
  const copy = page.getByRole('button', { name: 'Copy result' });
  await copy.click();
  await expect(page.locator('.toast')).toHaveText('Result copied. Paste it anywhere.');
  await expect(page.getByRole('button', { name: 'Copied' })).toBeFocused();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const signature = (await page.locator('.signature__mark').allTextContents()).join('');
  const link = text.split('\n').at(-1)!;
  expect(text).toBe(`Stat Window #${NUMBER} 🏀\n\n${total} PTS\n${signature}\n\nBeat my score:\n${link}`);
  // The last line is this game's personalized challenge link, tagged as a copied result.
  const url = new URL(link);
  expect(url.origin + url.pathname).toBe('https://www.statwindow.app/c');
  expect(url.searchParams.get('day')).toBe(day);
  expect(url.searchParams.get('vs')).toBe(String(total));
  expect(url.searchParams.get('r')).toBe(results.map((r) => r.points).join('.'));
  expect(url.searchParams.get('g')).toMatch(/^[HT0-9a-j]{5}$/);
  expect(url.searchParams.get('m')).toBe('copy');
  expect(signature.endsWith('🧱')).toBe(true);
  // Spoiler-free: no answers, units or question text anywhere in it.
  for (const q of questions) {
    expect(text).not.toContain((q as unknown as { prompt: string }).prompt.slice(0, 20));
    expect(text).not.toContain(` ${q.answer} `);
  }
  // Copying again works, and still copies the same text.
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await expect(page.getByRole('button', { name: 'Copy result' })).toBeVisible({ timeout: 4000 });
  await page.getByRole('button', { name: 'Copy result' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(text);
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.locator('.toast')).toHaveText('Challenge link copied');
  const copiedLink = await page.evaluate(() => navigator.clipboard.readText());
  expect(copiedLink).toMatch(/^https:\/\/www\.statwindow\.app\/c\?day=/);
  // The same link as the copied result's, tagged as Copy link.
  expect(copiedLink).toBe(link.replace(/m=copy$/, 'm=link'));
});

/** A stub share sheet that records what it was given and settles as told. */
async function stubShare(page: Page, outcome: 'ok' | 'abort' | 'fail') {
  await page.addInitScript((how) => {
    const w = window as unknown as { shared: unknown[] };
    w.shared = [];
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: (data: unknown) => {
        w.shared.push(data);
        if (how === 'ok') return Promise.resolve();
        return Promise.reject(new DOMException('no', how === 'abort' ? 'AbortError' : 'NotAllowedError'));
      },
    });
  }, outcome);
}

test('Share sends the copied result as text only, ending on the link once, tagged as the share sheet', async ({ page }) => {
  await stubShare(page, 'ok');
  await openResults(page);
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const shared = await page.evaluate(() => (window as unknown as { shared: Record<string, string>[] }).shared);
  expect(shared).toHaveLength(1);
  expect(Object.keys(shared[0]!)).toEqual(['text']);
  const text = shared[0]!.text!;
  const lines = text.split('\n');
  expect(lines.slice(0, 6)).toEqual([`Stat Window #${NUMBER} 🏀`, '', `${total} PTS`, expect.any(String), '', 'Beat my score:']);
  expect(new URL(lines[6]!).searchParams.get('m')).toBe('share');
  expect(text.match(/https:/g)).toHaveLength(1);
});

test('closing the share sheet says nothing and copies nothing', async ({ page }) => {
  await stubShare(page, 'abort');
  await openResults(page);
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { shared: unknown[] }).shared.length)).toBe(1);
  await expect(page.locator('.toast')).toHaveText('');
  await expect(page.locator('.toast')).toHaveAttribute('data-visible', 'false');
  await expect(page.getByRole('textbox', { name: 'Your result to copy' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Copy result' })).toBeVisible();
});

test('when the share sheet and every copy path fail, the full text with its link is selected to copy by hand', async ({ page }) => {
  await stubShare(page, 'fail');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    Document.prototype.execCommand = () => false;
  });
  await openResults(page);
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const box = page.getByRole('textbox', { name: 'Your result to copy' });
  await expect(box).toBeFocused();
  await expect(box).toHaveValue(new RegExp(`^Stat Window #${NUMBER} 🏀\\n[^]*\\nBeat my score:\\nhttps://www\\.statwindow\\.app/c\\?day=${day}&vs=${total}&\\S*&m=copy$`, 'u'));
  await expect(page.locator('.toast')).toHaveText('Copying is blocked here. The text is selected below.');
});

test('without the Web Share API there is no Share button, and Copy result fills the row', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  });
  await openResults(page);
  await expect(page.getByRole('button', { name: 'Copy result' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0);
  await expect(page.locator('.share-secondary')).not.toHaveAttribute('data-pair', /.*/);
});

test('a personalized /c link opens the recipient gate with the friend’s ledger and the score to beat', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${day}T15:00:00Z`));
  await page.goto(`/c?day=${day}&vs=245&time=58213&v=2&r=84.61.0.100.0&g=HHhH3`);
  await expect(page).toHaveURL(new RegExp(`/\\?day=${day}&`));
  const gate = page.locator('.ready-card');
  await expect(gate.getByRole('heading', { level: 1 })).toHaveText('Beat 245/500');
  await expect(gate.locator('.challenge-card')).toContainText('Your friend’s game · 3/5 correct · 0:59');
  await expect(gate.locator('.range-row')).toHaveCount(5);
  await expect(gate.getByRole('listitem').nth(2).locator('.sr-only')).toHaveText('Question 3: just outside their window, 0 points.');
  await gate.getByRole('button', { name: 'Start the challenge' }).click();
  await expect(page.locator('.question')).toBeVisible();
});

test('in a social app’s in-app browser, Save image does not claim the image was saved', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    // Instagram's in-app browser token (src/lib/referral.ts inAppChannel); downloads there are often ignored.
    Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0' });
  });
  await openResults(page);
  await page.getByRole('button', { name: 'Save image' }).click();
  await expect(page.getByText('If nothing saved, open Stat Window in your browser and try again.')).toBeVisible();
  await expect(page.getByText('Image saved')).toHaveCount(0);
});
