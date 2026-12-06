import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { collectErrors, DAY2, lockAndSettle, next, openAt, startDailyIfNeeded, typeWindow } from './helpers';

// Friend Ghost Race (challenge link v2): the friend's five round scores travel in the
// link, and each one appears only after the recipient finishes the same round.

const RACE = '/?day=2026-11-16&vs=247&time=61000&v=2&r=48.61.0.100.38';
const AFTER_MIDNIGHT = new Date('2026-11-17T05:05:00Z');

/** The challenge link (Copy link): the copied result itself carries no link, only statwindow.app. */
async function sharedText(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect.poll(() => page.evaluate(() => document.body.dataset.shared ?? '')).not.toBe('');
  return page.evaluate(() => document.body.dataset.shared!);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { document.body.dataset.shared = t; } } });
  });
});

test('a race link reveals the friend round by round, then compares every round', async ({ page }) => {
  const errors = collectErrors(page);
  await openAt(page, AFTER_MIDNIGHT, RACE);
  // No total up front: with it, the friend's last round could be worked out before it is played.
  await expect(page.locator('.challenge-note')).toHaveCount(0);
  await expect(page.locator('.race-line')).toHaveText('Race your friend, one question at a time.');
  // The court is on for the race, and nothing about the friend's rounds shows before a reveal.
  await expect(page.locator('.live-court')).toBeVisible();
  await expect(page.locator('[data-court-friend]')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Friend 48');

  await typeWindow(page, 70, 75); // Bonds, 73: 89 points
  await lockAndSettle(page);
  await expect(page.locator('.race-line')).toContainText('Friend 48');
  await expect(page.locator('.race-line')).toContainText('up 41');
  await expect(page.locator('[data-court-friend]')).toHaveAttribute('data-court-friend', '48');
  // Only round one: the later rounds (61, 100, 38) are not on the page.
  await expect(page.locator('.race-line')).not.toContainText('109');
  await next(page);
  await expect(page.locator('.race-line')).toContainText('Friend 48');
  await lockAndSettle(page);
  await expect(page.locator('.race-line')).toContainText('Friend 109');

  // A refresh keeps the race and the equivalent-round standing.
  await page.reload();
  await expect(page.locator('.race-line')).toContainText('Friend 109');
  for (let i = 2; i < 5; i++) {
    await next(page);
    await lockAndSettle(page);
  }
  await expect(page.locator('.race-line')).toContainText('Friend 247');
  await next(page);

  const race = page.locator('.race-result');
  await expect(race).toBeVisible();
  // The race verdict is the hero's payoff line, with the score (P-03); the table follows below.
  await expect(page.locator('.results-head .race-verdict')).toHaveText(/^(You won by \d+ points?\.|Your friend won by \d+ points?\.|Tied at \d+\.|You won on time, tied at \d+\.|Your friend won on time, tied at \d+\.)$/);
  // The friend's row is labelled as claimed (P-09).
  await expect(race.locator('tr[data-row="friend"] th')).toHaveText('Friend claimed');
  await expect(race.locator('tr[data-row="friend"] td')).toHaveText(['48', '61', '0', '100', '38', '247']);
  await expect(race.locator('tr[data-row="you"] td')).toHaveCount(6);
  // The legacy total-only line is not shown twice.
  await expect(page.locator('.versus')).toHaveCount(0);

  // The recipient's own link is a race link too, with no answers or question text in it.
  const text = await sharedText(page);
  const url = new URL(text.match(/https?:\/\/\S+/)![0]);
  expect([...url.searchParams.keys()].sort()).toEqual(['day', 'g', 'm', 'r', 'time', 'v', 'vs']);
  const rounds = url.searchParams.get('r')!.split('.').map(Number);
  expect(rounds.reduce((a, b) => a + b, 0)).toBe(Number(url.searchParams.get('vs')));
  expect(errors).toEqual([]);
});

// P-03: on race results the verdict is the top payoff, with the score and above the share
// buttons, on the first screen at 320×568.
test('race results at 320×568: the verdict sits with the score, above the primary action, on the first screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openAt(page, AFTER_MIDNIGHT, RACE);
  for (let q = 0; q < 5; q++) { await lockAndSettle(page); await next(page); }
  const primary = page.locator('.share-primary');
  await expect(primary).toHaveText(/Send it back/);
  const verdict = page.locator('.race-verdict');
  await expect(verdict).toHaveText(/^Your friend won by \d+ points?\.$/);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(verdict).toBeInViewport({ ratio: 1 });
  const v = (await verdict.boundingBox())!;
  const c = (await primary.boundingBox())!;
  expect(v.y + v.height).toBeLessThanOrEqual(c.y);
  // Said once: no second headline in the race section.
  await expect(page.getByText(/Your friend won by \d+ points?\./)).toHaveCount(1);
});

test('a legacy link from a 1-point friend reads "1 point", not "1 points"', async ({ page }) => {
  await openAt(page, AFTER_MIDNIGHT, '/?day=2026-11-16&vs=1');
  await expect(page.locator('.challenge-note')).toHaveText('Beat your friend’s 1 point.');
});

test('legacy and tampered links keep working without a race', async ({ page }) => {
  // Legacy: total only. No race line, the old final comparison.
  await openAt(page, AFTER_MIDNIGHT, '/?day=2026-11-16&vs=247');
  await expect(page.locator('.challenge-note')).toContainText('Beat your friend’s 247');
  await expect(page.locator('.race-line')).toHaveCount(0);

  // Tampered: rounds that do not add up. Same five questions, no friend score at all.
  await openAt(page, AFTER_MIDNIGHT, '/?day=2026-11-16&vs=300&time=61000&v=2&r=48.61.0.100.38');
  await expect(page.locator('.challenge-note')).toHaveText('A friend sent you these five.');
  await expect(page.locator('.race-line')).toHaveCount(0);
});

test('the sender’s link carries five round scores that add up to the total', async ({ page }) => {
  await openAt(page, DAY2);
  await typeWindow(page, 70, 75);
  for (let i = 0; i < 5; i++) {
    await lockAndSettle(page);
    await next(page);
  }
  const total = Number(await page.locator('.results-score').textContent());
  const text = await sharedText(page);
  const url = new URL(text.match(/https?:\/\/\S+/)![0]);
  expect(url.searchParams.get('vs')).toBe(String(total));
  expect(url.searchParams.get('v')).toBe('2');
  expect(url.searchParams.get('r')).toMatch(/^\d{1,3}(\.\d{1,3}){4}$/);
});

// V7 rematch loop (contract 4.3): a reply carries a random `rv` token, and each browser keeps its
// own head-to-head from days where its own finished daily meets a claimed score that came by link.
test.describe('rematch loop', () => {
  const DAY3 = new Date('2026-11-17T15:00:00Z');
  const RV = /[?&]rv=([a-z0-9]{8})(?:&|$)/;
  const linkOf = (text: string) => new URL(text.match(/https?:\/\/\S+/)![0]);
  const appPath = (u: URL) => `/?${u.searchParams.toString()}`;
  const copied = (page: Page) => page.evaluate(() => document.body.dataset.shared ?? '');
  async function finish(page: Page, lo: number, hi: number) {
    await typeWindow(page, lo, hi);
    for (let i = 0; i < 5; i++) {
      await lockAndSettle(page);
      await next(page);
    }
    await expect(page.locator('.results-title')).toBeVisible();
  }
  const newPlayer = async (browser: import('@playwright/test').Browser) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { document.body.dataset.shared = t; } } });
    });
    return { ctx, page };
  };

  test('A shares, B plays and sends it back, A sees an honest record, then a later daily rematch', async ({ browser }) => {
    const A = await newPlayer(browser);
    const a = A.page;
    const errors = collectErrors(a);
    await openAt(a, DAY2);
    await finish(a, 70, 75); // 89
    await expect(a.locator('.rivalry')).toHaveCount(0);
    await a.getByRole('button', { name: 'Copy result' }).click();
    const shared = await copied(a);
    // A public share never carries a rematch token.
    expect(shared).not.toMatch(RV);

    // B: a separate clean browser, same day, so this is B's own daily.
    const B = await newPlayer(browser);
    const b = B.page;
    await b.clock.setFixedTime(DAY2);
    await b.goto(appPath(linkOf(shared)));
    await expect(b.locator('h1')).toHaveText('Beat 89/500');
    await b.getByRole('button', { name: 'Start the challenge' }).click();
    await finish(b, 60, 80); // 53: B loses
    await expect(b.locator('.race-verdict')).toHaveText('Your friend won by 36 points.');
    // One primary: the existing button, reframed.
    await expect(b.locator('.btn-primary:visible')).toHaveCount(1);
    await b.getByRole('button', { name: 'Send it back' }).click();
    const reply = await copied(b);
    expect(reply.split('\n').slice(-2, -1)[0]).toBe('Your 89 beat my 53. See the race:');
    // The share card says the same thing as the reply, not "Beat my score." (P-04).
    await expect(b.locator('.share-preview img')).toHaveAttribute('alt', /Your 89 beat my 53\.$/);
    const token = reply.match(RV)![1]!;
    await expect(b.getByRole('button', { name: 'Copied' })).toBeVisible();
    await expect(b.locator('.rivalry .rivalry__score')).toHaveText('You 0 · Them 1');
    // The token stays in B's browser; nothing about it in the page text.
    await expect(b.locator('body')).not.toContainText(token);

    // A opens the reply: the record counts the day both scores are known here. (Let A's lazy chunks
    // finish first, so a navigation-aborted request isn't read as an app error.)
    await a.waitForLoadState('networkidle');
    await a.goto(appPath(linkOf(reply)));
    await expect(a.locator('.results-title')).toBeVisible();
    await expect(a.locator('.rivalry .rivalry__score')).toHaveText('You 1 · Them 0');
    await expect(a.locator('.rivalry__note')).toContainText('Their scores are as sent, not checked.');
    // B already has A's score for this day: no Send it back for A.
    await expect(a.getByRole('button', { name: 'Send it back' })).toHaveCount(0);
    // Nor a "Send again" in the record: each already has the other's score for this day (P-06).
    await expect(a.getByRole('button', { name: /^Send today’s score to / })).toHaveCount(0);

    // Next day: A plays the daily and sends a rematch to the same rival from the head-to-head slot.
    // A leaves the page first, then the day changes: a live page would start its midnight check
    // (/launch.json) on the new time and the goto would cancel it mid-flight.
    await a.goto('about:blank');
    await a.clock.setFixedTime(DAY3);
    await a.goto('/');
    await expect(a.locator('.rivalry--home')).toContainText('You 1 · Them 0');
    await startDailyIfNeeded(a);
    await finish(a, 0, 100);
    await a.getByRole('button', { name: /^Send today’s score to / }).click();
    const rematch = await copied(a);
    expect(rematch.match(RV)![1]).toBe(token);
    expect(rematch).toContain('Beat my score:');

    // B opens the rematch on Day 3, plays it as their daily, and can send it back again with the same token.
    await b.clock.setFixedTime(DAY3);
    await b.goto(appPath(linkOf(rematch)));
    await b.getByRole('button', { name: 'Start the challenge' }).click();
    await finish(b, 0, 100);
    await b.getByRole('button', { name: 'Send it back' }).click();
    expect((await copied(b)).match(RV)![1]).toBe(token);
    await expect(b.locator('.rivalry .rivalry__score')).toHaveText(/^You \d · Them \d( · Tied \d)?$/);
    // Two counted days now (Day 2 and Day 3) on B's side.
    const counted = await b.locator('.rivalry .rivalry__score').textContent();
    const n = [...counted!.matchAll(/\d/g)].reduce((s, m) => s + Number(m[0]), 0);
    expect(n).toBe(2);
    expect(errors).toEqual([]);
    await A.ctx.close();
    await B.ctx.close();
  });

  test('win, loss and tie replies say exactly what happened, one record per sender', async ({ browser }) => {
    const { ctx, page } = await newPlayer(browser);
    // First challenge: B scores 89 (all five at 0 s under the fixed clock).
    await page.clock.setFixedTime(DAY2);
    await page.goto('/?day=2026-11-16&vs=50&time=0&v=2&r=50.0.0.0.0');
    await page.getByRole('button', { name: 'Start the challenge' }).click();
    await finish(page, 70, 75);
    const cases: [string, string][] = [
      ['/?day=2026-11-16&vs=50&time=0&v=2&r=50.0.0.0.0', 'I beat your 50 by 39. See the race:'],
      ['/?day=2026-11-16&vs=200&time=0&v=2&r=100.100.0.0.0', 'Your 200 beat my 89. See the race:'],
      ['/?day=2026-11-16&vs=89&time=0&v=2&r=89.0.0.0.0', 'Tied at 89. See the race:'],
    ];
    const tokens = new Set<string>();
    for (const [path, line] of cases) {
      await page.goto(path);
      await expect(page.locator('.results-title')).toBeVisible();
      await page.getByRole('button', { name: 'Send it back' }).click();
      const text = await copied(page);
      expect(text.split('\n').slice(-2, -1)[0]).toBe(line);
      tokens.add(text.match(RV)![1]!);
    }
    // Three different senders in one group chat: three tokens, three separate records.
    expect(tokens.size).toBe(3);
    const book = await page.evaluate(() => JSON.parse(localStorage.getItem('stat-window:rivals:v1')!));
    expect(Object.keys(book.rivals).sort()).toEqual([...tokens].sort());
    await ctx.close();
  });

  test('a malformed or repeated rv is ignored: the challenge still opens and no record is made from it', async ({ browser }) => {
    const { ctx, page } = await newPlayer(browser);
    await page.clock.setFixedTime(DAY2);
    await page.goto('/?day=2026-11-16&vs=50&time=0&v=2&r=50.0.0.0.0&rv=BAD-TOKN');
    await expect(page.locator('h1')).toHaveText('Beat 50/500');
    await page.goto('/?day=2026-11-16&vs=50&time=0&v=2&r=50.0.0.0.0&rv=abcd1234&rv=abcd1234');
    await page.getByRole('button', { name: 'Start the challenge' }).click();
    await finish(page, 70, 75);
    expect(await page.evaluate(() => localStorage.getItem('stat-window:rivals:v1'))).toBeNull();
    // A valid token with no claimed score files nothing either.
    await page.goto('/?day=2026-11-16&rv=abcd1234');
    await expect(page.locator('.results-title')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('stat-window:rivals:v1'))).toBeNull();
    await ctx.close();
  });

  test('the record: rename keeps its visible word and returns focus; forget is local and two-step', async ({ browser }) => {
    const P = await newPlayer(browser);
    const p = P.page;
    const errors = collectErrors(p);
    await p.addInitScript(() => {
      if (localStorage.getItem('stat-window:rivals:v1')) return;
      localStorage.setItem('stat-window:rivals:v1', JSON.stringify({
        rivals: { abcd2345: { token: 'abcd2345', minted: false, since: '2026-11-16', touched: '2026-11-16', claims: { '2026-11-16': { total: 40, ms: null } }, out: [] } },
        replies: {},
      }));
    });
    await openAt(p, DAY2);
    await finish(p, 70, 75);
    const record = p.locator('.rivalry');
    await expect(record.locator('.rivalry__score')).toHaveText('You 1 · Them 0');
    // E3: the accessible name starts with the visible word.
    const name = record.getByRole('button', { name: 'Name this rival, Friend since Nov 16' });
    await expect(name).toHaveText('Name');
    expect((await new AxeBuilder({ page: p }).include('.rivalry').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map((v) => v.id)).toEqual([]);
    // E4: Save returns focus to the control; Escape cancels and does the same.
    await name.click();
    await p.keyboard.type('Sam');
    await p.keyboard.press('Enter');
    const rename = record.getByRole('button', { name: 'Rename Sam' });
    await expect(rename).toBeFocused();
    await rename.click();
    await p.keyboard.type('xx');
    await p.keyboard.press('Escape');
    await expect(rename).toBeFocused();
    await expect(record.locator('.rivalry__name')).toHaveText('Sam');
    // Forget: an inline confirmation, no native dialog; Keep backs out.
    p.on('dialog', () => { throw new Error('no native dialogs'); });
    await record.getByRole('button', { name: 'Forget Sam' }).click();
    await expect(record.getByText('Forget this record? This can’t be undone.')).toBeVisible();
    await record.getByRole('button', { name: 'Keep' }).click();
    await expect(record.getByRole('button', { name: 'Forget Sam' })).toBeFocused();
    await record.getByRole('button', { name: 'Forget Sam' }).click();
    await record.getByRole('button', { name: 'Forget record' }).click();
    await expect(p.getByText('Record forgotten in this browser. Opening one of their old rematch links would start a new one.')).toBeFocused();
    const book = await p.evaluate(() => JSON.parse(localStorage.getItem('stat-window:rivals:v1') ?? '{}'));
    expect(book).toEqual({ rivals: {}, replies: {} });
    expect(errors).toEqual([]);
    await P.ctx.close();
  });
});
