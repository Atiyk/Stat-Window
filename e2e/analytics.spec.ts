import { expect, test, type Page } from '@playwright/test';
import { lockAndSettle, justAfterMidnight, NBA_DAYS, NBA_FIRST, next, openAt, startDailyIfNeeded } from './helpers';
import { openFold } from './results-helpers';

/**
 * Runs only against a build made with VITE_ANALYTICS=vercel (npm run test:e2e:analytics).
 * The Vercel script is stubbed, so nothing leaves the machine: the test reads the
 * calls the app queued for it (window.vaq) and checks exactly which virtual page
 * views would be sent, and that refreshes and remounts don't send them twice.
 */
test.skip(!process.env.ANALYTICS_E2E, 'needs a VITE_ANALYTICS=vercel build');
test.skip(({ isMobile }) => isMobile, 'event wiring is the same on mobile; run once');

const views = (page: Page) =>
  page.evaluate(() =>
    ((window as unknown as { vaq?: unknown[][] }).vaq ?? []).filter((c) => c[0] === 'pageview').map((c) => (c[1] as { path: string }).path),
  );

test.beforeEach(async ({ page }) => {
  await page.route('**/_vercel/insights/script.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await page.addInitScript(() => { Math.random = () => 0.9; });
});

test('a sampled daily reuses its own denominator across reloads', async ({ page }) => {
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/');
  await page.evaluate(() => { Math.random = () => 0.05; });
  await startDailyIfNeeded(page);
  await expect.poll(() => views(page)).toEqual(['/', '/e/visit/new', '/e/start/daily', '/e/sample/start/daily']);
  const inject = await page.evaluate(() => document.querySelector('script[src*="/_vercel/insights/script.js"]')?.getAttribute('data-disable-auto-track'));
  expect(inject).toBe('1');

  await page.getByRole('slider', { name: 'Low end of your window' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => views(page)).toContain('/e/sample/first-touch/daily');

  // A refresh before locking: a real page view, but no second start or first touch.
  await page.reload();
  await expect(page.locator('.question')).toBeVisible();
  await page.getByRole('slider', { name: 'Low end of your window' }).focus();
  await page.keyboard.press('ArrowRight');
  await lockAndSettle(page);
  await expect.poll(() => views(page)).toEqual(['/', expect.stringMatching(/^\/e\/sample\/lock\/daily\/r1\/(hit|miss)$/)]);
  await next(page);
  for (let r = 2; r <= 5; r++) {
    await lockAndSettle(page);
    await next(page);
  }
  await expect(page.locator('.results-score')).toBeVisible();
  const after = await views(page);
  expect(after.filter((p) => p.startsWith('/e/sample/lock/daily/'))).toHaveLength(5);
  expect(after.some((p) => p.startsWith('/e/next/'))).toBe(false);
  expect(after.filter((p) => p.startsWith('/e/complete/daily/'))).toHaveLength(1);

  // Coming back to a finished day sends only the real page view.
  await page.reload();
  await expect(page.locator('.results-score')).toBeVisible();
  await expect.poll(() => views(page)).toEqual(['/']);
});

test('an ordinary daily queues five views before sharing, then the tap and its outcome', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openAt(page, NBA_FIRST);
  await page.getByRole('slider', { name: 'Low end of your window' }).focus();
  await page.keyboard.press('ArrowRight');
  for (let r = 1; r <= 5; r++) {
    await lockAndSettle(page);
    await next(page);
  }
  await expect(page.locator('.results-score')).toBeVisible();
  await expect.poll(() => views(page)).toEqual([
    '/', '/e/visit/new', '/e/start/daily', expect.stringMatching(/^\/e\/complete\/daily\//), '/e/streak/daily/1',
  ]);
  await page.getByRole('button', { name: 'Copy result' }).click();
  await expect.poll(async () => (await views(page)).slice(5)).toEqual(['/e/tap-share/daily/copy', '/e/share/daily/clipboard']);
  // A second copy counts the tap again but not a second completed share (one per results view).
  await page.getByRole('button', { name: 'Copied' }).click();
  await expect.poll(async () => (await views(page)).slice(5)).toEqual(['/e/tap-share/daily/copy', '/e/share/daily/clipboard', '/e/tap-share/daily/copy']);
  await page.waitForTimeout(300);
  expect((await views(page)).filter((v) => v === '/e/share/daily/clipboard')).toHaveLength(1);
  // Continued play from the results is measured with the existing events.
  await page.getByRole('button', { name: 'Weekly Scoreboard' }).click();
  await expect.poll(async () => (await views(page)).at(-1)).toBe('/e/weekly/open/results');
});

test('a Share that fails falls back to copying, and a copy after it is not counted twice', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // A share sheet that exists but refuses (not a cancel): the result is copied instead.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.reject(new DOMException('blocked', 'NotAllowedError')) });
  });
  await openAt(page, NBA_FIRST);
  await page.getByRole('slider', { name: 'Low end of your window' }).focus();
  await page.keyboard.press('ArrowRight');
  for (let r = 1; r <= 5; r++) {
    await lockAndSettle(page);
    await next(page);
  }
  await expect(page.locator('.results-score')).toBeVisible();
  await expect.poll(async () => (await views(page)).length).toBeGreaterThanOrEqual(5);
  const before = (await views(page)).length;
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('so your result was copied');
  await expect.poll(async () => (await views(page)).slice(before)).toEqual(['/e/tap-share/daily/text', '/e/share/daily/clipboard']);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Stat Window (Beta )?#\d+ 🏀\n/);
  await page.getByRole('button', { name: /^Cop(y result|ied)$/ }).click();
  await expect.poll(async () => (await views(page)).slice(before)).toEqual(['/e/tap-share/daily/text', '/e/share/daily/clipboard', '/e/tap-share/daily/copy']);
  await page.waitForTimeout(300);
  expect((await views(page)).filter((v) => v === '/e/share/daily/clipboard')).toHaveLength(1);
});

test('closing the share sheet is a choice: counted as cancelled, no toast, nothing copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.reject(new DOMException('closed', 'AbortError')) });
  });
  await openAt(page, NBA_FIRST);
  await page.getByRole('slider', { name: 'Low end of your window' }).focus();
  await page.keyboard.press('ArrowRight');
  for (let r = 1; r <= 5; r++) {
    await lockAndSettle(page);
    await next(page);
  }
  await expect(page.locator('.results-score')).toBeVisible();
  await expect.poll(async () => (await views(page)).length).toBeGreaterThanOrEqual(5);
  const before = (await views(page)).length;
  await page.evaluate(() => navigator.clipboard.writeText('untouched'));
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await expect.poll(async () => (await views(page)).slice(before)).toEqual(['/e/tap-share/daily/text', '/e/share/daily/cancelled']);
  await expect(page.locator('.toast')).not.toHaveAttribute('data-visible', 'true');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('untouched');
  await expect(page.locator('.share-fallback')).toHaveCount(0);
});

test('the daily still completes when the analytics service cannot load', async ({ page }) => {
  await page.route('**/_vercel/insights/script.js', (r) => r.abort('failed'));
  await openAt(page, NBA_FIRST);
  for (let r = 1; r <= 5; r++) {
    await lockAndSettle(page);
    await next(page);
  }
  await expect(page.locator('.results-score')).toBeVisible();
});

test('challenge links count as challenges, never as the daily', async ({ page }) => {
  await openAt(page, NBA_FIRST, '/?day=2026-11-15&vs=274');
  await expect.poll(() => views(page)).toEqual(['/', '/e/visit/new', '/e/challenge-open/past/with-score', '/e/start/challenge']);
  for (let r = 1; r <= 5; r++) {
    await lockAndSettle(page);
    await next(page);
  }
  await expect(page.locator('.results-score')).toBeVisible();
  await expect.poll(async () => (await views(page)).slice(4)).toEqual([expect.stringMatching(/^\/e\/complete\/challenge\//)]);
  await openAt(page, NBA_FIRST, '/?day=2099-01-01');
  await expect.poll(() => views(page)).toContain('/e/challenge-open/future');
  expect(await views(page)).not.toContain('/e/start/challenge');
});

test('the real page view never carries the challenge query string', async ({ page }) => {
  await openAt(page, NBA_FIRST, '/?day=2026-11-16&vs=120');
  const stripped = await page.evaluate(() => {
    const q = (window as unknown as { vaq?: unknown[][] }).vaq ?? [];
    const before = q.find((c) => c[0] === 'beforeSend')?.[1] as (e: { url: string }) => { url: string };
    return before({ url: location.href }).url;
  });
  expect(stripped).toBe(new URL('/', page.url()).href);
});

for (const referrerPolicy of ['unsafe-url', 'origin']) {
  test(`the provider receives one root view and no external referrer (${referrerPolicy})`, async ({ page, baseURL }) => {
    await page.route('https://external.example/**', route => route.fulfill({
      contentType: 'text/html',
      headers: { 'Referrer-Policy': referrerPolicy },
      body: `<a href="${baseURL}/?utm_source=reddit&utm_campaign=private">Play</a>`,
    }));
    await page.goto('https://external.example/private?query=secret');
    await page.getByRole('link', { name: 'Play' }).click();
    // The test runs on the real clock, so from launch day (2026-11-28) events carry the season
    // prefix (/e/s1/…). The privacy assertions below hold for either cohort.
    const landing = (p: string | undefined) => !!p && /^\/e\/(s1\/)?referral\/reddit\/landing$/.test(p);
    await expect.poll(async () => (await views(page)).some(landing)).toBe(true);
    const outcomes = await page.evaluate(() => {
      const entries = (window as unknown as { vaq?: unknown[][] }).vaq ?? [];
      const beforeSend = entries.find(([kind]) => kind === 'beforeSend')?.[1] as (event: { type: string; url: string }) => { url: string } | null;
      const paths = entries
        .filter(([kind]) => kind === 'pageview')
        .map(([, event]) => (event as { path: string }).path);
      return {
        referrer: document.referrer,
        paths,
        sent: paths.map(path => beforeSend({ type: 'pageview', url: location.origin + path + '?private=1' })?.url),
      };
    });
    expect(outcomes.referrer).toBe(referrerPolicy === 'origin'
      ? 'https://external.example/' : 'https://external.example/private?query=secret');
    expect(outcomes.paths.slice(0, 2)).toEqual(['/', '/']);
    expect(landing(outcomes.paths[2])).toBe(true);
    expect(outcomes.sent[0]).toBeUndefined();
    expect(outcomes.sent.filter(url => url === baseURL + '/')).toHaveLength(1);
    expect(outcomes.sent[2]).toBe(`${baseURL}${outcomes.paths[2]}`);
    expect(outcomes.sent.every(url => !url?.includes('?'))).toBe(true);
  });
}

test('a QA link stays in the QA cohort when browser storage is blocked', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get: () => { throw new DOMException('Storage is blocked', 'SecurityError'); },
  }));
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/?qa=1');
  await startDailyIfNeeded(page);
  await expect.poll(() => views(page)).toContain('/e/qa/start/daily');
  expect((await views(page)).every((path) => path === '/' || path.startsWith('/e/qa/'))).toBe(true);
});

test('Do Not Track and Global Privacy Control send nothing and load no script', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true }));
  let loaded = false;
  await page.route('**/_vercel/insights/script.js', (r) => {
    loaded = true;
    return r.fulfill({ status: 200, body: '' });
  });
  await openAt(page, NBA_FIRST);
  await lockAndSettle(page);
  expect(await views(page)).toEqual([]);
  expect(loaded).toBe(false);
});

test('switching Play counts on in the Privacy dialog starts analytics without a reload (CR-5)', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true }));
  // Privacy is intentionally modal on first load. Complete consent before
  // clicking the gameplay Start gate, otherwise the dialog blocks the button.
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/?privacy');
  const dialog = page.getByRole('dialog', { name: 'Privacy and your data' });
  await expect(dialog).toBeVisible();
  const box = dialog.getByRole('checkbox', { name: /Play counts/ });
  await expect(box).not.toBeChecked();
  expect(await views(page)).toEqual([]);
  await box.check();
  await expect(box).toBeChecked();
  await expect.poll(() => views(page)).toEqual(['/']);
  await dialog.getByRole('button', { name: 'Done' }).click();
  await startDailyIfNeeded(page);
  await lockAndSettle(page);
  await expect.poll(() => views(page)).toContain('/e/start/daily');
  // And off again stops it at once (the reload itself is counted: the stored choice is now "on").
  await page.goto('/?privacy');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('checkbox', { name: /Play counts/ }).uncheck();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await next(page);
  for (let r = 2; r <= 5; r++) {
    await lockAndSettle(page);
    await next(page);
  }
  await expect(page.locator('.results-score')).toBeVisible();
  expect(await views(page)).toEqual(['/']);
});

test('a completed daily sends one streak event, bucketed 1, 2-6 or 7plus; practice sends none', async ({ page }) => {
  const playFive = async () => {
    for (let r = 1; r <= 5; r++) {
      await lockAndSettle(page);
      await next(page);
    }
    await expect(page.locator('.results-score')).toBeVisible();
  };
  await openAt(page, new Date('2026-11-20T15:00:00Z'));
  await playFive();
  await expect.poll(async () => (await views(page)).filter((p) => p.startsWith('/e/streak/'))).toEqual(['/e/streak/daily/1']);
  // Reloading the finished day sends no second streak event.
  await page.reload();
  await expect(page.locator('.results-score')).toBeVisible();
  await expect.poll(() => views(page)).toEqual(['/']);
  // The next day: a two-day streak.
  await openAt(page, new Date('2026-11-21T15:00:00Z'));
  await playFive();
  await expect.poll(async () => (await views(page)).filter((p) => p.startsWith('/e/streak/'))).toEqual(['/e/streak/daily/2-6']);
  // A practice run of an earlier day is not a daily.
  await openFold(page, 'Practice a past game');
  await page.getByRole('button', { name: 'Nov 18' }).click();
  // Opening an archive practice slate mounts its own deliberate Start gate.
  // Wait for the destination rather than treating the previous results as play.
  await expect(page.getByRole('heading', { name: 'Ready for five?' })).toBeVisible();
  await startDailyIfNeeded(page);
  await expect(page.locator('.round-meta')).toContainText('Practice');
  await playFive();
  expect((await views(page)).filter((p) => p.startsWith('/e/streak/'))).toEqual(['/e/streak/daily/2-6']);
});

test('first-time tutorial impressions and practice do not count as daily starts', async ({ page }) => {
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/');
  await page.getByRole('button', { name: 'Try a practice question first' }).click();
  await expect(page.getByRole('heading', { name: 'How many regular-season games did the 2015–16 Golden State Warriors win?' })).toBeVisible();
  // The tutorial counts as a tutorial start, never as a daily start.
  await expect.poll(() => views(page)).toEqual(['/', '/e/visit/new', '/e/tutorial/start']);
  // Practice now uses the real ruler and Lock action; it must not emit a real run start.
  await page.getByRole('slider', { name: 'Low end of your window' }).focus();
  await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Lock the window' }).click();
  await expect(page.locator('.onboarding-play .reveal-answer')).toBeVisible();
  await expect.poll(() => views(page)).toEqual(['/', '/e/visit/new', '/e/tutorial/start']);
  await page.getByRole('button', { name: /^Play Game \d+$/ }).click();
  await expect(page.locator('.question')).toBeVisible();
  await expect.poll(() => views(page)).toEqual(['/', '/e/visit/new', '/e/tutorial/start', '/e/tutorial/complete', '/e/start/daily']);
  // Refresh preserves an in-progress clock, not a second run-start event.
  await page.reload();
  await expect(page.locator('.question')).toBeVisible();
  await expect.poll(() => views(page)).toEqual(['/']);
});

test('skipping the tutorial counts a skip, not a completion', async ({ page }) => {
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/');
  await page.getByRole('button', { name: 'Try a practice question first' }).click();
  await page.getByRole('button', { name: 'Skip tutorial and start' }).click();
  await expect(page.locator('.question')).toBeVisible();
  await expect.poll(() => views(page)).toEqual(['/', '/e/visit/new', '/e/tutorial/start', '/e/tutorial/skip', '/e/start/daily']);
});

test('a returning player can leave the ready screen without registering a start', async ({ page }) => {
  await page.clock.setFixedTime(NBA_FIRST);
  await page.addInitScript(() => {
    localStorage.setItem('stat-window:v1', JSON.stringify({
      version: 1, runs: {}, settings: { sound: false, introSeen: true },
    }));
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'How well do you know ball?' })).toBeVisible();
  await expect.poll(() => views(page)).toEqual(['/', '/e/visit/new']);
  await page.getByRole('button', { name: /^Play Game \d+$/ }).click();
  await expect(page.locator('.question')).toBeVisible();
  await expect.poll(() => views(page)).toContain('/e/start/daily');
});

test('opening from the calendar event counts once per day, before the start, and leaves no query string', async ({ page }) => {
  await openAt(page, NBA_FIRST, '/?from=calendar');
  await expect.poll(() => views(page)).toEqual(['/', '/e/visit/new', '/e/remind/open', '/e/start/daily']);
  expect(await page.evaluate(() => location.search)).toBe('');
  const stripped = await page.evaluate(() => {
    const q = (window as unknown as { vaq?: unknown[][] }).vaq ?? [];
    const before = q.find((c) => c[0] === 'beforeSend')?.[1] as (e: { url: string }) => { url: string };
    return before({ url: location.href }).url;
  });
  expect(stripped).toBe(new URL('/', page.url()).href);
  // Opening the event again the same day sends only the real page view.
  await openAt(page, NBA_FIRST, '/?from=calendar');
  await expect.poll(() => views(page)).toEqual(['/']);
});

test('tapping a reminder link queues /e/remind/ics or /e/remind/google', async ({ page, context }) => {
  await context.route('**/remind/*.ics', (r) => r.fulfill({ status: 204, body: '' }));
  await context.route('https://calendar.google.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
  await openAt(page, NBA_FIRST);
  for (let r = 1; r <= 5; r++) {
    await lockAndSettle(page);
    await next(page);
  }
  await openFold(page, 'Next puzzle and reminders');
  await page.getByRole('link', { name: 'Apple or Outlook calendar' }).click();
  await expect.poll(async () => (await views(page)).filter((p) => p.startsWith('/e/remind/'))).toEqual(['/e/remind/ics']);
  const popup = context.waitForEvent('page');
  await page.getByRole('link', { name: 'Google Calendar (opens in a new tab)' }).click();
  await (await popup).close();
  await expect.poll(async () => (await views(page)).filter((p) => p.startsWith('/e/remind/'))).toEqual(['/e/remind/ics', '/e/remind/google']);
});

test('under Global Privacy Control the reminder sends nothing and loads no script', async ({ page, context }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true }));
  let loaded = false;
  await page.route('**/_vercel/insights/script.js', (r) => {
    loaded = true;
    return r.fulfill({ status: 200, body: '' });
  });
  await context.route('**/remind/*.ics', (r) => r.fulfill({ status: 204, body: '' }));
  await context.route('https://calendar.google.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
  await openAt(page, NBA_FIRST, '/?from=calendar');
  for (let r = 1; r <= 5; r++) {
    await lockAndSettle(page);
    await next(page);
  }
  await openFold(page, 'Next puzzle and reminders');
  await page.getByRole('link', { name: 'Apple or Outlook calendar' }).click();
  const popup = context.waitForEvent('page');
  await page.getByRole('link', { name: 'Google Calendar (opens in a new tab)' }).click();
  await (await popup).close();
  expect(await views(page)).toEqual([]);
  expect(loaded).toBe(false);
});

test('tagged landing and game funnel use only the coarse channel and the QA cohort', async ({ page }) => {
  await openAt(page, NBA_FIRST, '/?qa=1&utm_source=reddit&utm_campaign=private-value');
  for (let r = 1; r <= 5; r++) {
    await lockAndSettle(page);
    await next(page);
  }
  await expect(page.locator('.results-score')).toBeVisible();
  await expect.poll(async () => (await views(page)).filter(p => p.includes('/referral/'))).toEqual([
    '/e/qa/referral/reddit/landing', '/e/qa/referral/reddit/start', '/e/qa/referral/reddit/complete',
  ]);
  expect((await views(page)).some(p => p.includes('private-value'))).toBe(false);
});

test('a tagged referral does not bypass Global Privacy Control', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true }));
  await openAt(page, NBA_FIRST, '/?utm_source=reddit');
  await lockAndSettle(page);
  expect(await views(page)).toEqual([]);
});

test('an untagged reload keeps referral completion but does not repeat landing or start', async ({ page }) => {
  await openAt(page,NBA_FIRST,'/?qa=1&utm_source=reddit');
  await lockAndSettle(page);
  await next(page);
  await expect.poll(async () => (await views(page)).filter(p=>p.includes('/referral/'))).toEqual(['/e/qa/referral/reddit/landing','/e/qa/referral/reddit/start']);
  await page.goto('/');
  await expect(page.locator('.question')).toBeVisible();
  for(let r=2;r<=5;r++){await lockAndSettle(page);await next(page);}
  await expect(page.locator('.results-score')).toBeVisible();
  await expect.poll(async()=> (await views(page)).filter(p=>p.includes('/referral/'))).toEqual(['/e/qa/referral/reddit/complete']);
});

test('blocked session storage still permits a tagged page-load attribution', async ({page})=>{
  await page.addInitScript(()=>Object.defineProperty(window,'sessionStorage',{get:()=>{throw new DOMException('blocked','SecurityError');}}));
  await openAt(page,NBA_FIRST,'/?utm_source=reddit');
  await expect.poll(async()=> (await views(page)).filter(p=>p.includes('/referral/'))).toEqual(['/e/referral/reddit/landing','/e/referral/reddit/start']);
});

test('a tagged reload does not repeat the landing or credit a new puzzle day', async ({ page }) => {
  // Playwright's fake clock also replaces performance entries. Freeze Date alone
  // so Chromium can report the real navigation type on both reloads.
  await page.addInitScript((initialTime) => {
    const time = Number(sessionStorage.getItem('qa-referral-clock') ?? initialTime);
    window.Date = new Proxy(Date, {
      construct(target, args) { return Reflect.construct(target, args.length ? args : [time]); },
      get(target, key) { return key === 'now' ? () => time : Reflect.get(target, key); },
    });
  }, NBA_FIRST.getTime());
  await page.goto('/?qa=1&utm_source=reddit');
  await startDailyIfNeeded(page);
  await expect.poll(async () => (await views(page)).filter(path => path.includes('/referral/'))).toEqual([
    '/e/qa/referral/reddit/landing', '/e/qa/referral/reddit/start',
  ]);
  await page.reload();
  await expect(page.locator('.question')).toBeVisible();
  await expect.poll(() => views(page)).toEqual(['/']);

  await page.evaluate(time => sessionStorage.setItem('qa-referral-clock', String(time)), justAfterMidnight(NBA_DAYS[1]!).getTime());
  await page.reload();
  await startDailyIfNeeded(page);
  await expect.poll(() => views(page)).toContain('/e/qa/start/daily');
  expect((await views(page)).filter(path => path.includes('/referral/'))).toEqual([]);
});

test('turning play counts off clears the channel and prevents queued views from flushing', async ({ page }) => {
  await page.clock.setFixedTime(NBA_FIRST);
  await page.goto('/?privacy&utm_source=reddit');
  const dialog = page.getByRole('dialog', { name: 'Privacy and your data' });
  const playCounts = dialog.getByRole('checkbox', { name: /Play counts/ });
  await expect(playCounts).toBeChecked();
  await expect.poll(() => views(page)).toContain('/e/referral/reddit/landing');
  await playCounts.uncheck();
  expect(await page.evaluate(() => {
    const entries = (window as unknown as { vaq?: unknown[][] }).vaq ?? [];
    const beforeSend = entries.find(([kind]) => kind === 'beforeSend')?.[1] as (event: { url: string }) => unknown;
    return beforeSend({ url: location.href });
  })).toBeNull();
  await playCounts.check();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await startDailyIfNeeded(page);
  await expect.poll(() => views(page)).toContain('/e/start/daily');
  expect((await views(page)).filter(path => path.includes('/referral/'))).toEqual(['/e/referral/reddit/landing']);
});
