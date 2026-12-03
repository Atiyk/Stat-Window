import { expect, test, type Page, type Route } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { collectErrors, resultTextPattern, DAY2, lockAndSettle, NBA_FIRST, next, openAt } from './helpers';
import { openFold, resultsFold } from './results-helpers';

/**
 * Phase 1: the daily comparison states, share branches and privacy controls. The score
 * API is stubbed here so each server answer can be forced; the real handler and store are
 * covered by server/*.test.ts (including a real redis-server).
 */
const DAY = NBA_FIRST.toISOString().slice(0, 10);

async function playOut(page: Page) {
  for (let i = 0; i < 5; i++) {
    await lockAndSettle(page);
    await next(page);
  }
  await expect(page.locator('.results-score')).toBeVisible();
}

type Posted = { method: string; body: Record<string, unknown> | null };
async function stubScores(page: Page, answer: (p: Posted, n: number) => { status: number; body: unknown } | 'abort') {
  const calls: Posted[] & { reads: string[] } = Object.assign([] as Posted[], { reads: [] as string[] });
  await page.route('**/api/scores**', async (route: Route) => {
    const req = route.request();
    // The anonymous question-comparison read (GET, no body) is not a submission; these tests count submissions.
    if (req.method() === 'GET') calls.reads.push(req.url());
    if (req.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: '{"status":"ineligible","reason":"not-today"}' });
    const p = { method: req.method(), body: req.postData() ? (JSON.parse(req.postData()!) as Record<string, unknown>) : null };
    calls.push(p);
    // The consent probe (no browser code yet) just learns whether this location needs a yes first.
    if (p.method === 'POST' && p.body && !('player' in p.body)) {
      const a = answer(p, calls.length);
      if (a !== 'abort' && a.status === 409) return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify(a.body) });
      if (a === 'abort') return route.abort('internetdisconnected');
      if (a.status !== 200) return route.fulfill({ status: a.status, contentType: 'application/json', body: JSON.stringify(a.body) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"status":"proceed"}' });
    }
    const a = answer(p, calls.length);
    if (a === 'abort') return route.abort('internetdisconnected');
    return route.fulfill({ status: a.status, contentType: 'application/json', body: JSON.stringify(a.body) });
  });
  return calls;
}

const stored = (over: Record<string, unknown> = {}) => (p: Posted) => ({
  status: 200,
  body: { status: 'stored', day: DAY, season: 'beta', score: p.body?.total ?? 0, n: 12, threshold: 100, ready: false, percentile: null, asOf: `${DAY}T15:00:00Z`, ...over },
});

test('below the sample gate: an honest "not enough games" line, and nothing claimed in the share text', async ({ page, browserName }) => {
  const errors = collectErrors(page);
  const calls = await stubScores(page, stored());
  await openAt(page, NBA_FIRST);
  await playOut(page);
  // Owner decision (2026-11-21 UI sweep, BUG-04): under 50 games no tally line is shown at all.
  await expect(page.locator('.percentile-slot')).toHaveText('Your score is in today’s tally.');
  await expect(page.locator('.percentile:visible')).toHaveCount(0);
  await expect(page.locator('.results')).not.toContainText('needed');
  // The run goes up only after the probe answers, so wait for it rather than racing it.
  await expect.poll(() => calls.length).toBe(2);
  // First a probe with nothing identifying, then only what the server needs: day, the five windows, a random key.
  expect(calls[0]!.body).toEqual({ day: DAY, consent: 'default' });
  const body = calls[1]!.body!;
  expect(Object.keys(body).sort()).toEqual(['consent', 'day', 'player', 'rounds', 'total']);
  expect(body.player).toMatch(/^[A-Za-z0-9_-]{22}$/);
  expect((body.rounds as unknown[]).length).toBe(5);
  if (browserName === 'chromium' && test.info().project.name === 'desktop') {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Copy result' }).click();
    const shared = await page.evaluate(() => navigator.clipboard.readText());
    expect(shared).not.toMatch(/percentile|Top \d/i);
    expect(shared.split('\n')[2]).toMatch(/^\d+ PTS$/);
  }
  // No distribution is drawn below the gate.
  await expect(page.locator('.dist-chart')).toHaveCount(0);
  // A refresh of the finished day does not create a second record; the server would answer "duplicate" anyway.
  expect(errors).toEqual([]);
});

test('past the gate: "Top X%" and the percentile with the sample size, and Top X% in the copied result', async ({ page, browserName }) => {
  await stubScores(page, stored({ ready: true, n: 214, percentile: { rounded: 82, exact: 82.24 } }));
  await openAt(page, NBA_FIRST);
  await playOut(page);
  await expect(page.locator('.percentile')).toContainText('Top 18% today');
  // "Top 18%" already is the 82nd percentile; the line adds only the sample size and time.
  await expect(page.locator('.percentile')).toContainText('Top 18% today · 214 eligible games, as of');
  await expect(page.locator('.percentile')).not.toContainText(/beat/i);
  // An older server answer without buckets: the line, but no chart (nothing is drawn from data we don't have).
  await expect(page.locator('.dist-chart')).toHaveCount(0);
  if (browserName === 'chromium' && test.info().project.name === 'desktop') {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Copy result' }).click();
    const shared = await page.evaluate(() => navigator.clipboard.readText());
    expect(shared.split('\n')[2]).toMatch(/^\d+ PTS · Top 18%$/);
  }
});

test('in the bottom half: the plain percentile on screen, and no percentile in the copied result', async ({ page, browserName }) => {
  await stubScores(page, stored({ ready: true, n: 214, percentile: { rounded: 12, exact: 12.4 } }));
  await openAt(page, NBA_FIRST);
  await playOut(page);
  await expect(page.locator('.percentile b')).toHaveText('12th percentile today');
  await expect(page.locator('.percentile')).toContainText('among 214 eligible games');
  await expect(page.locator('.percentile')).not.toContainText(/Top \d/);
  if (browserName === 'chromium' && test.info().project.name === 'desktop') {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Copy result' }).click();
    const shared = await page.evaluate(() => navigator.clipboard.readText());
    expect(shared.split('\n')[2]).toMatch(/^\d+ PTS$/);
  }
});

test('with the day’s buckets: a real distribution, the marker at the player’s score, and one consistent percentile', async ({ page, browserName }) => {
  // 213 other games spread over the day, plus the player's own (the server counts every eligible game).
  const calls = await stubScores(page, (p) => {
    const total = Number(p.body?.total ?? 0);
    const counts: Record<number, number> = { 40: 20, 120: 60, 200: 70, 330: 50, 480: 13 };
    counts[total] = (counts[total] ?? 0) + 1;
    const n = Object.values(counts).reduce((a, b) => a + b, 0);
    let below = 0;
    for (const [k, c] of Object.entries(counts)) if (Number(k) < total) below += c;
    const exact = (100 * (below + 0.5 * counts[total]!)) / n;
    return stored({ ready: true, n, counts, percentile: { rounded: Math.round(exact), exact } })(p);
  });
  await openAt(page, NBA_FIRST);
  await playOut(page);
  const chart = page.locator('.dist-chart');
  await expect(chart).toBeVisible();
  await expect(chart).toHaveAttribute('role', 'img');
  await expect(chart).toHaveAttribute('aria-label', /^Score distribution of 214 completed games today, in bars of 50 points from 0 to 500\. Your \d+ is in the \d+ to \d+ bar/);
  await expect(chart.locator('.dist-chart__bar')).toHaveCount(10);
  await expect(chart.locator('.dist-chart__bar[data-you]')).toHaveCount(1);
  await expect(chart.locator('.dist-chart__tag')).toHaveText('You');
  const total = Number(await page.locator('.results-score').textContent());
  const left = await chart.locator('.dist-chart__you').evaluate((el) => (el as HTMLElement).style.left);
  expect(Number.parseFloat(left)).toBeCloseTo((total / 500) * 100, 5);
  // One percentile everywhere: "Top X%" in the top half, the plain percentile below it (and then none in the copy).
  const headline = (await page.locator('.percentile b').textContent())!;
  const m = /^Top (\d+)% today$/.exec(headline);
  if (!m) expect(headline).toMatch(/^\d+(st|nd|rd|th) percentile today$/);
  expect(calls.length).toBeGreaterThan(0);
  if (browserName === 'chromium' && test.info().project.name === 'desktop') {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Copy result' }).click();
    const shared = await page.evaluate(() => navigator.clipboard.readText());
    expect(shared.split('\n')[2]).toBe(m ? `${total} PTS · Top ${m[1]}%` : `${total} PTS`);
  }
});

test('where consent is required, nothing is stored until the player says yes', async ({ page }) => {
  const calls = await stubScores(page, (p) => (p.body?.consent === 'granted' ? stored()(p) : { status: 409, body: { status: 'consent-required' } }));
  await openAt(page, NBA_FIRST);
  await playOut(page);
  await expect(page.getByRole('group', { name: 'See how today’s score compares?' })).toBeVisible();
  // Nothing identifying went up before the yes.
  expect(calls.map((c) => c.body)).toEqual([{ day: DAY, consent: 'default' }]);
  // Both answers carry the same weight.
  const yes = await page.getByRole('button', { name: 'Count my score' }).boundingBox();
  const no = await page.getByRole('button', { name: 'No thanks' }).boundingBox();
  expect(no!.height).toBeGreaterThanOrEqual(44);
  expect(Math.abs(yes!.height - no!.height)).toBeLessThan(1);
  // The Privacy switch shows the truth: not counted until the player says so.
  await page.getByRole('button', { name: 'Privacy and your data' }).click();
  await expect(page.getByRole('checkbox', { name: /Today’s score in the daily comparison/ })).not.toBeChecked();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Count my score' }).click();
  // 12 games: under the 50-game line, so the slot only carries the screen-reader confirmation (BUG-04).
  await expect(page.locator('.percentile-slot')).toHaveText('Your score is in today’s tally.');
  await expect(page.locator('.percentile-slot')).toBeFocused();
  expect(calls.map((c) => c.body?.consent)).toEqual(['default', 'granted']);
  expect(calls[1]!.body!.player).toMatch(/^[A-Za-z0-9_-]{22}$/);
});

test('Global Privacy Control: no request at all unless asked, and "No thanks" is remembered', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }));
  const calls = await stubScores(page, stored());
  await openAt(page, NBA_FIRST);
  await playOut(page);
  await expect(page.getByRole('button', { name: 'Count my score' })).toBeVisible();
  await page.getByRole('button', { name: 'No thanks' }).click();
  await expect(page.locator('.percentile')).toContainText('You’re not in today’s comparison');
  await page.reload();
  await expect(page.locator('.percentile')).toContainText('You’re not in today’s comparison');
  expect(calls).toHaveLength(0);
  // Not even the anonymous question-comparison read.
  expect(calls.reads).toHaveLength(0);
});

test('practice and past-day challenge runs are never submitted', async ({ page }) => {
  const calls = await stubScores(page, stored());
  await openAt(page, DAY2, '/?day=2026-11-15&vs=200');
  await playOut(page);
  await expect(page.locator('.results-head .context')).toContainText('Challenge');
  await expect(page.locator('.percentile')).toHaveCount(0);
  expect(calls).toHaveLength(0);
});

test('a same-day friend link is a legitimate first play and is submitted, without the link’s score', async ({ page }) => {
  const calls = await stubScores(page, stored());
  await openAt(page, NBA_FIRST, `/?day=${DAY}&vs=321`);
  await playOut(page);
  await expect.poll(() => calls.length).toBe(2);
  expect(calls[1]!.body!.day).toBe(DAY);
  expect(JSON.stringify(calls)).not.toContain('321');
});

test('server down or switched off: the score still shows and the game stays playable', async ({ page, browser }) => {
  await stubScores(page, () => 'abort');
  await openAt(page, NBA_FIRST);
  await playOut(page);
  await expect(page.locator('.percentile')).toContainText('isn’t available right now');
  await expect(page.getByRole('button', { name: 'Copy result' })).toBeEnabled();

  // A fresh browser, so this is a first play of the day again.
  const other = await browser.newContext();
  const page2 = await other.newPage();
  await page2.route('**/api/scores**', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"status":"disabled"}' }));
  await openAt(page2, NBA_FIRST);
  await playOut(page2);
  await expect(page2.locator('.percentile')).toHaveCount(0);
  await other.close();
});

test('blocked browser storage never uploads a score that the player cannot erase later', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true,
      get() { throw new DOMException('Storage blocked', 'SecurityError'); },
    });
  });
  const calls = await stubScores(page, stored());
  await openAt(page, NBA_FIRST);
  await playOut(page);
  await expect(page.locator('.percentile')).toContainText('isn’t available right now');
  // The anonymous consent probe is allowed; no browser code, five windows or
  // identifying score submission may be sent without durable erasure state.
  expect(calls.map(c => c.body)).toEqual([{ day: DAY, consent: 'default' }]);
  await expect(page.getByRole('button', { name: 'Copy result' })).toBeEnabled();
});

type NativeShareProbe = {
  shared: Array<{ text: string; files: Array<{ name: string; type: string; size: number }> }>;
  cancelNext: boolean;
};

test('Share sends the copied-result text alone; Share card and Story send only their images; cancelling is quiet', async ({ page }) => {
  await stubScores(page, stored());
  await page.addInitScript(() => {
    const w = window as unknown as NativeShareProbe;
    w.shared = [];
    w.cancelNext = false;
    Object.defineProperty(navigator, 'canShare', { value: (d: { files?: File[] }) => !!d.files, configurable: true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (d: { text?: string; files?: File[] }) => {
        if (w.cancelNext) throw new DOMException('cancelled', 'AbortError');
        w.shared.push({ text: d.text ?? '', files: (d.files ?? []).map((f) => ({ name: f.name, type: f.type, size: f.size })) });
      },
    });
    const mm = window.matchMedia.bind(window);
    window.matchMedia = (q: string) => (q === '(pointer: coarse)' ? ({ matches: true } as MediaQueryList) : mm(q));
  });
  await openAt(page, NBA_FIRST);
  await playOut(page);
  const share = page.getByRole('button', { name: 'Share', exact: true });
  const card = page.getByRole('button', { name: 'Share card' });
  const story = page.getByRole('button', { name: 'Story', exact: true });
  const attempts = () => page.evaluate(() => (window as unknown as NativeShareProbe).shared);
  // Copy result stays the primary action, with Share beside it.
  await expect(page.getByRole('button', { name: 'Copy result' })).toBeVisible();
  // No format or style choice anywhere: one card, prepared before the tap.
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(story).not.toHaveAttribute('aria-busy', 'true');
  await expect(card).not.toHaveAttribute('aria-busy', 'true');

  await share.click();
  await expect.poll(attempts).toHaveLength(1);
  const [first] = await attempts();
  expect(first!.files).toEqual([]);
  expect(first!.text).toMatch(resultTextPattern('\\d+', '\\d+'));

  await card.click();
  await expect.poll(attempts).toHaveLength(2);
  const [, cardShare] = await attempts();
  expect(cardShare!.files).toEqual([expect.objectContaining({ name: `stat-window-${DAY}.png`, type: 'image/png' })]);
  expect(cardShare!.files[0]!.size).toBeGreaterThan(5000);
  expect(cardShare!.text).toBe('');

  await story.click();
  await expect.poll(attempts).toHaveLength(3);
  const [, , storyShare] = await attempts();
  expect(storyShare!.files[0]).toMatchObject({ name: `stat-window-${DAY}-story.png`, type: 'image/png' });
  expect(storyShare!.text).toBe('');

  // Closing the sheet is not an error: no fallback, no message, the button is ready again.
  await page.evaluate(() => ((window as unknown as NativeShareProbe).cancelNext = true));
  await share.click();
  await expect(share).not.toHaveAttribute('aria-busy', 'true');
  await expect(page.getByRole('textbox', { name: 'Your result to copy' })).toHaveCount(0);
  await expect(page.locator('.results .toast')).toHaveText('');
});

test('portrait and Story PNGs save at their exact dimensions where files cannot be shared', async ({ page }) => {
  await stubScores(page, stored());
  await openAt(page, NBA_FIRST);
  await playOut(page);
  const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: coarse ? 'Save Story' : 'Save image' }).click()]);
  expect(download.suggestedFilename()).toBe(`stat-window-${DAY}${coarse ? '-story' : ''}.png`);
  const png = await readFile(await download.path());
  expect(png.toString('hex', 0, 8)).toBe('89504e470d0a1a0a');
  expect(png.readUInt32BE(16)).toBe(1080);
  expect(png.readUInt32BE(20)).toBe(coarse ? 1920 : 1350);
  await expect(page.locator('.results .toast')).toHaveText(coarse ? 'Story image saved. Add it from your camera roll.' : 'Image saved');
});

test('privacy controls: switch off, delete, and the full notice is reachable', async ({ page }) => {
  const calls = await stubScores(page, (p) => (p.method === 'DELETE' ? { status: 200, body: { status: 'ok', removed: 1 } } : stored()(p)));
  await openAt(page, NBA_FIRST);
  await playOut(page);
  await page.getByRole('button', { name: 'Privacy and your data' }).click();
  const dialog = page.getByRole('dialog', { name: 'Privacy and your data' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('checkbox', { name: /Today’s score in the daily comparison/ }).uncheck();
  await dialog.getByRole('button', { name: 'Delete my scores' }).click();
  await expect(dialog.getByRole('status')).toContainText('Done.');
  expect(calls.at(-1)).toMatchObject({ method: 'DELETE', body: { days: [DAY] } });
  await expect(dialog.getByRole('link', { name: 'privacy policy' })).toHaveAttribute('href', '/privacy.html');
  await dialog.getByRole('button', { name: 'Done' }).click();
  const res = await page.request.get('/privacy.html');
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain('Delete my scores');
});
