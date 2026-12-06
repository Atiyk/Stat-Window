import { expect, test } from '@playwright/test';
import { NBA_FIRST } from './helpers';

// A standalone question link (/q/<slug>) is one untimed, published question that saves nothing,
// then one way on to today's official game.

const saved = (page: import('@playwright/test').Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('stat-window:v1') || '{}') as { runs?: Record<string, unknown> });

test('a question link plays one untimed question, saves nothing, then starts today’s game', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/q/biggest-blowout');
  const w = page.locator('.warm-up--link');
  const title = w.getByRole('heading', { level: 1 });
  await expect(title).toContainText('largest margin in NBA history');
  await expect(title).toBeFocused();
  await expect(w.locator('.warm-up__status')).toHaveText('Stat Window · One NBA question · No timer');
  await expect(page.getByRole('timer')).toHaveCount(0);
  await expect(w.getByRole('button', { name: 'Drag a bracket first' })).toBeDisabled();

  await w.getByRole('slider', { name: 'Low end of your window' }).focus();
  await page.keyboard.press('PageUp');
  await w.getByRole('button', { name: 'Lock it in' }).click();
  await expect(w.locator('.reveal-answer')).toContainText('73');
  await expect(w.locator('.warm-up__today')).toHaveText('Today’s game: five new NBA questions, 24 seconds each.');
  await expect(w.locator('.warm-up__today')).toBeInViewport();
  expect((await saved(page)).runs ?? {}).toEqual({});

  await w.getByRole('button', { name: 'Play today’s game' }).click();
  await expect(page.locator('.question')).toBeVisible();
  await expect(page.getByRole('timer')).toHaveText('24s');
  expect(await page.evaluate(() => location.search)).toBe('');
});

test('a visitor who came for the game can skip the linked question to today’s home, clock not started', async ({ page }) => {
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/q/kobe-record-threes');
  const w = page.locator('.warm-up--link');
  await expect(w.getByRole('heading', { level: 1 })).toBeVisible();
  await w.getByRole('button', { name: 'Skip to today’s game' }).click();
  await expect(page.locator('.home-play')).toBeVisible();
  await expect(page.getByRole('timer')).toHaveCount(0);
  expect(await page.evaluate(() => location.search)).toBe('');
  await page.locator('.home-play').click();
  await expect(page.getByRole('timer')).toHaveText('24s');
});

test('an unknown question link says so and lands on today’s home', async ({ page }) => {
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/q/not-a-real-question');
  await expect(page.getByText('That question link isn’t available, so here’s today’s game.')).toBeVisible();
  await expect(page.locator('.home-play')).toBeVisible();
  await expect(page.locator('.warm-up--link')).toHaveCount(0);
});

for (const size of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
  test(`question link at ${size.width}×${size.height}: no sideways scroll and the question is on the first screen`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.clock.setFixedTime(NBA_FIRST);
    await page.goto('/q/biggest-blowout');
    const w = page.locator('.warm-up--link');
    await expect(w.getByRole('heading', { level: 1 })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await w.getByRole('button', { name: 'Skip to today’s game' }).scrollIntoViewIfNeeded();
    await expect(w.getByRole('button', { name: 'Skip to today’s game' })).toBeInViewport();
  });
}

test('question link at 320×568: nothing covers the brackets’ grips or the scale before the first drag', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/q/biggest-blowout');
  const w = page.locator('.warm-up--link');
  await expect(w.getByRole('heading', { level: 1 })).toBeInViewport();
  const overlap = await page.evaluate(() => {
    const bar = document.querySelector('.warm-up--link .action-bar')!.getBoundingClientRect();
    const covered = Array.from(document.querySelectorAll('.warm-up--link :is(.bracket-grip, .ruler-ticks)'))
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.bottom > bar.top && r.top < bar.bottom);
    return covered.length;
  });
  expect(overlap).toBe(0);
  // Lock still sits on the first screen.
  await expect(w.getByRole('button', { name: 'Drag a bracket first' })).toBeInViewport();
});

/* ---------------------------------------------------------------------------------------------- */
/* V7 question challenges: /q/<slug>?s=<0-100>&m=<method> (docs/V7-SPRINT.md 4.2).                  */

type Page = import('@playwright/test').Page;

/** Plays the linked question with a fixed window (49–92 on biggest-blowout: 19 points, a Bucket). */
async function playQuestion(page: Page) {
  const w = page.locator('.warm-up--link');
  await w.getByRole('slider', { name: 'Low end of your window' }).focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('PageUp');
  await w.getByRole('slider', { name: 'High end of your window' }).focus();
  await page.keyboard.press('PageDown');
  await w.getByRole('button', { name: 'Lock it in' }).click();
  await expect(w).toHaveAttribute('data-phase', 'resolved');
  return w;
}

/** Records what the page handed to the share sheet, or makes the sheet fail in a given way. */
async function stubShare(page: Page, mode: 'ok' | 'abort' | 'refuse' | 'none') {
  await page.addInitScript((m) => {
    const w = window as unknown as { shared: ShareData[] };
    w.shared = [];
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: m === 'none' ? undefined : (data: ShareData) => {
        w.shared.push(data);
        return m === 'ok' ? Promise.resolve() : Promise.reject(new DOMException('x', m === 'abort' ? 'AbortError' : 'NotAllowedError'));
      },
    });
  }, mode);
}

async function stubClipboard(page: Page, works: boolean) {
  await page.addInitScript((ok) => {
    const w = window as unknown as { copied: string[] };
    w.copied = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (t: string) => (ok ? (w.copied.push(t), Promise.resolve()) : Promise.reject(new DOMException('no', 'NotAllowedError'))) },
    });
    if (!ok) document.execCommand = () => false;
  }, works);
}

const EXPECTED_TEXT = (method: string) => [
  'Stat Window 🏀',
  'Memphis beat Oklahoma City on December 2, 2021 by the largest margin in NBA history. How many points?',
  '19/100 · 🏀 Bucket',
  'Think you can get closer?',
  `https://www.statwindow.app/q/biggest-blowout?s=19&m=${method}`,
].join('\n');

test('after the reveal: the tier, today’s game first, and one way to challenge a friend through the share sheet', async ({ page }) => {
  await stubShare(page, 'ok');
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/q/biggest-blowout');
  const w = await playQuestion(page);
  await expect(w.locator('.warm-up__result')).toHaveText('🏀 Bucket · 19/100');
  const actions = w.locator('.action-bar');
  // Play first and primary; Challenge second; Try again a quiet text link.
  await expect(actions.locator('button.btn-primary')).toHaveText('Play today’s game');
  await expect(actions.locator('button.btn-primary')).toHaveCount(1);
  await actions.getByRole('button', { name: 'Challenge a friend' }).click();
  expect(await page.evaluate(() => (window as unknown as { shared: ShareData[] }).shared)).toEqual([{ text: EXPECTED_TEXT('share') }]);
  // A completed share sheet is not a post: nothing claims it was sent.
  await expect(page.locator('.toast')).not.toHaveAttribute('data-visible', 'true');
  expect((await saved(page)).runs ?? {}).toEqual({});
});

test('without a share sheet, Copy challenge copies the text and the X composer gets the link', async ({ page }) => {
  await stubShare(page, 'none');
  await stubClipboard(page, true);
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/q/biggest-blowout');
  const w = await playQuestion(page);
  await w.getByRole('button', { name: 'Copy challenge' }).click();
  await expect(page.locator('.toast')).toHaveText('Challenge copied. Paste it anywhere.');
  expect(await page.evaluate(() => (window as unknown as { copied: string[] }).copied)).toEqual([EXPECTED_TEXT('copy')]);
  const x = new URL((await w.getByRole('link', { name: 'Post on X' }).getAttribute('href'))!);
  expect(x.origin + x.pathname).toBe('https://x.com/intent/tweet');
  expect(x.searchParams.get('url')).toBe('https://www.statwindow.app/q/biggest-blowout?s=19&m=x');
});

test('a refused share sheet falls back to copying; a closed one says nothing', async ({ page, browser }) => {
  await stubShare(page, 'refuse');
  await stubClipboard(page, true);
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/q/biggest-blowout');
  const w = await playQuestion(page);
  await w.getByRole('button', { name: 'Challenge a friend' }).click();
  await expect(page.locator('.toast')).toHaveText('Sharing isn’t available here, so the challenge was copied.');
  expect(await page.evaluate(() => (window as unknown as { copied: string[] }).copied)).toEqual([EXPECTED_TEXT('copy')]);

  const ctx = await browser.newContext();
  const other = await ctx.newPage();
  await stubShare(other, 'abort');
  await stubClipboard(other, true);
  await other.clock.setFixedTime(NBA_FIRST);
  await other.goto('/q/biggest-blowout');
  const w2 = await playQuestion(other);
  await w2.getByRole('button', { name: 'Challenge a friend' }).click();
  await other.waitForTimeout(200);
  await expect(other.locator('.toast')).not.toHaveAttribute('data-visible', 'true');
  expect(await other.evaluate(() => (window as unknown as { copied: string[] }).copied)).toEqual([]);
  await ctx.close();
});

test('when copying is blocked too, the challenge text is selected for a manual copy', async ({ page }) => {
  await stubShare(page, 'none');
  await stubClipboard(page, false);
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/q/biggest-blowout');
  const w = await playQuestion(page);
  await w.getByRole('button', { name: 'Copy challenge' }).click();
  await expect(page.locator('.toast')).toHaveText('Copying is blocked here. The text is selected below.');
  const box = w.getByRole('textbox', { name: 'Your challenge to copy' });
  await expect(box).toHaveValue(EXPECTED_TEXT('copy'));
  await expect(box).toBeFocused();
});

test('sender to recipient: the friend opens the personalised link in a clean browser, beats or trails the claim, then starts today’s game', async ({ page, browser }) => {
  await stubShare(page, 'ok');
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/q/biggest-blowout');
  const sender = await playQuestion(page);
  await sender.getByRole('button', { name: 'Challenge a friend' }).click();
  const text = (await page.evaluate(() => (window as unknown as { shared: ShareData[] }).shared))[0]!.text!;
  const link = new URL(text.split('\n').at(-1)!);
  expect(link.search).toBe('?s=19&m=share');

  // The recipient: a separate, empty browser context, opening the same path and query.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const friend = await ctx.newPage();
  await stubShare(friend, 'ok');
  await friend.clock.setFixedTime(NBA_FIRST);
  await friend.goto(`${link.pathname}${link.search}`);
  const w = friend.locator('.warm-up--link');
  await expect(w.locator('.warm-up__claim')).toContainText('Can you beat 19/100?');
  await expect(w.getByRole('heading', { level: 1 })).toContainText('largest margin');
  // Plays a tighter window: 61–85 (PageUp ×6 from 25, PageDown ×3 from 100 at a step of 5? read the real score).
  await w.getByRole('slider', { name: 'Low end of your window' }).focus();
  for (let i = 0; i < 4; i++) await friend.keyboard.press('PageUp');
  await w.getByRole('slider', { name: 'High end of your window' }).focus();
  for (let i = 0; i < 2; i++) await friend.keyboard.press('PageDown');
  await w.getByRole('button', { name: 'Lock it in' }).click();
  await expect(w).toHaveAttribute('data-phase', 'resolved');
  const mine = Number((await w.locator('.outcome-points').textContent())!.replace('+', ''));
  const expected = mine > 19 ? `You beat their 19 by ${mine - 19}.` : mine < 19 ? `They win by ${19 - mine}: 19 to your ${mine}.` : 'Tied at 19.';
  await expect(w.locator('.warm-up__vs-line')).toHaveText(expected);
  await expect(w.locator('.warm-up__vs-note')).toHaveText('Their score came with the link. Stat Window doesn’t check it.');
  // One shot against a claim: no retry; the next challenge goes to someone else.
  await expect(w.getByRole('button', { name: 'Try another window' })).toHaveCount(0);
  // One share action, and it carries the result back with the recipient's own score (P-02).
  await w.getByRole('button', { name: 'Send it back' }).click();
  const reply = (await friend.evaluate(() => (window as unknown as { shared?: ShareData[] }).shared ?? []));
  expect(reply).toHaveLength(1);
  const lines = reply[0]!.text!.split('\n');
  const back = mine > 19 ? `I beat your 19 by ${mine - 19}.` : mine < 19 ? `Your 19 beat my ${mine}.` : 'Tied at 19.';
  expect(lines.at(-2)).toBe(back);
  expect(new URL(lines.at(-1)!).pathname).toBe(link.pathname);
  expect(new URL(lines.at(-1)!).search).toBe(`?s=${mine}&m=share`);
  // The claim is never saved as anyone's result.
  expect(JSON.stringify(await friend.evaluate(() => ({ ...localStorage })))).not.toContain('"19"');
  expect((await saved(friend)).runs ?? {}).toEqual({});
  await w.getByRole('button', { name: 'Play today’s game' }).click();
  await expect(friend.getByRole('timer')).toHaveText('24s');
  expect(await friend.evaluate(() => location.search)).toBe('');
  await ctx.close();
});

for (const bad of ['s=086', 's=101', 's=abc', 's=50&s=60', 's=', 's=-5', 's=9.5']) {
  test(`a malformed claimed score (${bad}) opens the question without a claim`, async ({ page }) => {
    await page.clock.setFixedTime(NBA_FIRST);
    await page.goto(`/q/biggest-blowout?${bad}&m=copy`);
    const w = page.locator('.warm-up--link');
    await expect(w.getByRole('heading', { level: 1 })).toContainText('largest margin');
    await expect(w.locator('.warm-up__claim')).toHaveCount(0);
    await playQuestion(page);
    await expect(w.locator('.warm-up__vs-line')).toHaveCount(0);
  });
}

test('a claimed score on an unknown question link is dropped with the link', async ({ page }) => {
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/q/not-a-real-question?s=86&m=copy');
  await expect(page.getByText('That question link isn’t available, so here’s today’s game.')).toBeVisible();
  expect(await page.evaluate(() => location.search)).toBe('');
});

test('desktop: the challenge card preview is the friend’s card; a failed image leaves the challenge working', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the card preview is a wide-screen extra');
  await stubShare(page, 'none');
  await stubClipboard(page, true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/q/biggest-blowout');
  const w = await playQuestion(page);
  const img = w.getByRole('img', { name: /A friend’s score: 19 out of 100, Bucket/ });
  await expect(img).toBeVisible();
  expect(await img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(1200);
  const download = page.waitForEvent('download');
  await w.getByRole('button', { name: 'Save image' }).click();
  expect((await download).suggestedFilename()).toBe('stat-window-biggest-blowout-19.png');
  await expect(page.locator('.toast')).toHaveText('Downloading the image.');

  const ctx = await page.context().browser()!.newContext({ viewport: { width: 1440, height: 900 } });
  const broken = await ctx.newPage();
  await broken.addInitScript(() => { HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback) { cb(null); }; });
  await stubShare(broken, 'none');
  await stubClipboard(broken, true);
  await broken.clock.setFixedTime(NBA_FIRST);
  await broken.goto('/q/biggest-blowout');
  const bw = await playQuestion(broken);
  await expect(bw.locator('.warm-up__card')).toHaveCount(0);
  await bw.getByRole('button', { name: 'Copy challenge' }).click();
  await expect(broken.locator('.toast')).toHaveText('Challenge copied. Paste it anywhere.');
  await ctx.close();
});

for (const size of [{ width: 320, height: 568 }, { width: 1440, height: 900 }]) {
  test(`challenge result at ${size.width}×${size.height}: no sideways scroll, Play and Challenge reachable`, async ({ page }) => {
    await stubShare(page, 'ok');
    await page.setViewportSize(size);
    await page.clock.setFixedTime(NBA_FIRST);
    await page.goto('/q/biggest-blowout?s=86&m=copy');
    await expect(page.locator('.warm-up__claim')).toBeInViewport();
    const w = await playQuestion(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await expect(w.getByRole('button', { name: 'Play today’s game' })).toBeInViewport();
    await w.getByRole('button', { name: 'Send it back' }).scrollIntoViewIfNeeded();
    await expect(w.getByRole('button', { name: 'Send it back' })).toBeInViewport();
    await expect(w.locator('.warm-up__vs-line')).toContainText('86');
  });
}

// P-01: the comparison is the recipient's whole reward, so it leads the reveal and nothing covers it.
for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
  test(`challenge result at ${size.width}×${size.height}: the comparison is on screen, clear of the action bar, without scrolling`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.clock.setFixedTime(NBA_FIRST);
    await page.goto('/q/biggest-blowout?s=47&m=copy');
    const w = await playQuestion(page);
    const line = w.locator('.warm-up__vs-line');
    await expect(line).toHaveText('They win by 28: 47 to your 19.');
    await expect(line).toBeInViewport({ ratio: 1 });
    const box = (await line.boundingBox())!;
    const bar = (await w.locator('.action-bar').boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
    // It sits with the answer and points, before the explanation.
    expect(await w.locator('.field .warm-up__vs-line').count()).toBe(1);
  });
}
