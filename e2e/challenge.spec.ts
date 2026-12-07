import { expect, test, type Page } from '@playwright/test';
import { blockAllCopying, collectErrors, DAY2, lockAndSettle, next, openAt, typeWindow, startDailyIfNeeded } from './helpers';
import { openFold } from './results-helpers';

// Day 2 (content/days/2026-11-16.json) opens with Barry Bonds; day 3 with the 1995–96 Bulls.
const BONDS = 'Barry Bonds';

async function playOut(page: Page, from = 0) {
  for (let i = from; i < 5; i++) {
    await lockAndSettle(page);
    await next(page);
  }
  await expect(page.locator('.results-title')).toBeVisible();
}

test('a friend opens a challenge link after Eastern midnight and gets the same five questions', async ({ browser }) => {
  // Sender: plays No. 2 on Nov 16 in their own browser.
  const sender = await browser.newContext();
  const a = await sender.newPage();
  await openAt(a, DAY2);
  await expect(a.locator('.question')).toContainText(BONDS);
  await typeWindow(a, 70, 75); // 5 of 70 steps around 73: round(100 * (65/69)^2) = 89
  await lockAndSettle(a);
  await next(a);
  await playOut(a, 1);
  const total = Number(await a.locator('.results-score').textContent());
  expect(total).toBeGreaterThanOrEqual(89);
  await sender.close();

  // Recipient: a clean browser, opening the link on Nov 17 UTC, after the sender's day rolled over.
  const recipient = await browser.newContext();
  const b = await recipient.newPage();
  const errors = collectErrors(b);
  await openAt(b, new Date('2026-11-17T05:05:00Z'), `/?day=2026-11-16&vs=${total}`);
  await expect(b.locator('.question')).toContainText(BONDS);
  await expect(b.locator('.day-label')).toHaveText('Game 2');
  await expect(b.locator('.round-meta')).toContainText('Question 1 of 5');
  await expect(b.locator('.challenge-note')).toContainText(`Beat your friend’s ${total}`);
  // No spoilers before play: the answer and its note are not on the page yet.
  await expect(b.locator('.story')).toHaveCount(0);

  // A refresh part-way through keeps the recipient's own saved run.
  await lockAndSettle(b);
  await next(b);
  await b.reload();
  await expect(b.locator('.round-meta')).toContainText('Question 2 of 5');
  await playOut(b, 1);
  await expect(b.locator('.results-head')).toContainText('Challenge · Game 2');
  await expect(b.locator('.results-head')).toContainText('not counted in your stats');
  await expect(b.locator('.versus')).toContainText(`Your friend leads by`);

  // Their own daily (No. 3) is untouched and still to play.
  await b.getByRole('button', { name: 'Play today’s puzzle' }).click();
  await expect(b.locator('.day-label')).toHaveText('Game 3');
  // A new official day requires a deliberate Start, even after a completed challenge.
  await expect(b.locator('.question')).toHaveCount(0);
  await startDailyIfNeeded(b);
  await expect(b.locator('.round-meta')).toContainText('Question 1 of 5');
  await expect(b).toHaveURL(/\/$/);
  expect(errors).toEqual([]);
  await recipient.close();
});

test('a link for today plays the official daily, with the friend’s score shown', async ({ page }) => {
  await openAt(page, DAY2, '/?day=2026-11-16&vs=120');
  await expect(page.locator('.day-label')).toHaveText('Game 2');
  await expect(page.locator('.challenge-note')).toContainText('120');
  await playOut(page);
  await expect(page.locator('.stats')).toContainText('Played1');
  await expect(page.locator('.versus')).toContainText('120');
});

test('future, malformed and tampered links fall back to today without leaking anything', async ({ page }) => {
  const errors = collectErrors(page);
  for (const q of ['/?day=2026-11-20', '/?day=2026-11-20&vs=300', '/?day=not-a-day&vs=9999', '/?day=2026-02-30', '/?vs=<script>', '/?day=2030-01-01']) {
    await openAt(page, DAY2, q);
    await expect(page.locator('.question')).toContainText(BONDS);
    await expect(page.locator('.day-label')).toHaveText('Game 2');
    await expect(page.locator('.challenge-note')).toHaveCount(0);
  }
  // A link with no score still says where the five came from.
  await openAt(page, DAY2, '/?day=2026-11-15');
  await expect(page.locator('.challenge-note')).toHaveText('A friend sent you these five.');
  // An out-of-range score is dropped but the day still opens.
  await openAt(page, DAY2, '/?day=2026-11-15&vs=9999');
  await expect(page.locator('.question')).toContainText('Golden State Warriors');
  await expect(page.locator('.challenge-note')).toHaveText('A friend sent you these five.');
  expect(errors).toEqual([]);
});

test('a run in progress at Eastern midnight is finished on its own day, then today opens', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-16T04:59:50Z') });
  await page.goto('/');
  await startDailyIfNeeded(page);
  await expect(page.locator('.question')).toBeVisible();
  await expect(page.locator('.day-label')).toHaveText('Game 1');
  await lockAndSettle(page);
  await next(page);
  await page.clock.setFixedTime(new Date('2026-11-16T05:00:05Z'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  // Still No. 1, round 2: midnight does not pull the player out of a run.
  await expect(page.locator('.day-label')).toHaveText('Game 1');
  await expect(page.locator('.round-meta')).toContainText('Question 2 of 5');
  await playOut(page, 1);
  await expect(page.locator('.stats')).toContainText('Played1');
  await page.getByRole('button', { name: 'Play today’s puzzle' }).click();
  await expect(page.locator('.day-label')).toHaveText('Game 2');
  await startDailyIfNeeded(page);
  await expect(page.locator('.question')).toContainText(BONDS);
});

test('sharing falls back to selectable text when there is no share sheet or clipboard', async ({ page }) => {
  await blockAllCopying(page);
  await openAt(page, DAY2);
  await playOut(page);
  const share = page.getByRole('button', { name: 'Copy result' });
  await share.click();
  const box = page.getByRole('textbox', { name: 'Your result to copy' });
  await expect(box).toBeVisible();
  await expect(box).toHaveValue(new RegExp('^Stat Window #2 🏀\n\n\\d+ PTS\n(?:🧱|🏀|👌|🎯|🔥){5}\n\nBeat my score:\nhttps://www\\.statwindow\\.app/c\\?day=2026-11-16&vs=\\d+&[^\\s]*&m=copy$', 'u'));
  await expect(box).toBeFocused();
  // Never claims a copy that did not happen.
  await expect(share).toHaveText('Copy result');
  await share.focus();
  await share.press('Enter');
  await expect(box).toBeFocused();
  await expect(box).toBeInViewport();
  // The challenge link is still one tap away, and falls back the same way.
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(box).toHaveValue(/\/c\?day=2026-11-16&vs=\d+&time=\d+&v=2&r=\d+(\.\d+){4}&g=[HT0-9a-j]{5}&m=link$/);
});

test('practice runs of earlier days are saved, so a refresh does not re-roll them', async ({ page }) => {
  await openAt(page, DAY2);
  await playOut(page);
  await openFold(page, 'Practice a past game');
  await page.getByRole('button', { name: 'Nov 15' }).click();
  await startDailyIfNeeded(page);
  await expect(page.locator('.round-meta')).toContainText('Practice');
  await lockAndSettle(page);
  await next(page);
  await page.reload();
  // Timed archive routes now survive reload, just like untimed practice.
  await expect(page).toHaveURL(/\?practice=2026-11-15&practice-timing=timed$/);
  await expect(page.locator('.round-meta')).toContainText('Practice · Question 2 of 5');
  await expect(page.getByRole('timer')).toBeVisible();
  await expect(page.locator('.stats')).toHaveCount(0);
  // Returning to the daily still shows the completed official result.
  await page.goto('/');
  await expect(page.locator('.results-title')).toBeVisible();
  await expect(page.locator('.stats')).toContainText('Played1');
});

test('a first-time recipient lands on a gate that says a friend challenged them, one tap from the first question', async ({ page }) => {
  await page.clock.setFixedTime(DAY2);
  await page.goto('/?day=2026-11-16&vs=274&time=61000');
  const gate = page.locator('.ready-card');
  await expect(gate.getByRole('heading', { level: 1 })).toHaveText('Beat 274/500');
  await expect(gate).toContainText('The same five NBA questions your friend played, 24 seconds each. This counts as today’s daily.');
  // No tutorial or home screen in the way: one Start, then the question.
  await expect(page.getByRole('button', { name: 'Skip tutorial and start' })).toHaveCount(0);
  await gate.getByRole('button', { name: 'Start the challenge' }).click();
  await expect(page.locator('.question')).toContainText(BONDS);

  // A scoreless invitation carries the same date and format, without a played-score claim.
  await page.goto('/?day=2026-11-15');
  await expect(page.getByRole('heading', { name: 'A friend challenged you' })).toBeVisible();
  await expect(page.locator('.ready-card')).toContainText('Five NBA questions, 24 seconds each. An earlier game (Nov 15): it won’t change your streak or stats.');
  await expect(page.locator('.ready-card')).not.toContainText('your friend played');
});

test('the friend’s rounds on a challenge gate are read aloud as their windows, not yours', async ({ page }) => {
  await page.clock.setFixedTime(DAY2);
  await page.goto('/?day=2026-11-16&vs=248&time=45000&v=2&r=94.16.3.68.67&g=HHHHH');
  const rows = page.locator('.challenge-card .sr-only');
  await expect(rows.first()).toContainText('their window');
  await expect(page.locator('.challenge-card')).not.toContainText('your window');
});

// The gate's copy must match where the run is saved. A link for today counts as the daily; a link
// opened after its day is practice (the friend's score is still the target). Both go THROUGH the gate.
test('a challenge gate says a same-day link counts as the daily, then the run does', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-30T15:00:00Z'));
  await page.goto('/?day=2026-11-30&vs=177&time=26200&v=2&r=89.0.0.0.88');
  const gate = page.locator('.ready-card');
  await expect(gate.getByRole('heading', { level: 1 })).toHaveText('Beat 177/500');
  await expect(gate).toContainText('This counts as today’s daily.');
  await expect(gate).not.toContainText('not counted', { ignoreCase: true });
  await gate.getByRole('button', { name: 'Start the challenge' }).click();
  await playOut(page);
  await expect(page.locator('.results-head')).not.toContainText('not counted');
  await expect(page.locator('.stats')).toContainText('Played1');
});

for (const seenOnItsDay of [false, true]) test(`a challenge gate opened after its day says practice, keeps the friend’s score, and the run is practice${seenOnItsDay ? ' (gate first seen on its day, not started)' : ''}`, async ({ page }) => {
  const link = '/?day=2026-11-30&vs=177&time=26200&v=2&r=89.0.0.0.88';
  if (seenOnItsDay) {
    // Seeing the same-day gate without pressing Start must not make the day "already started".
    await page.clock.setFixedTime(new Date('2026-11-30T14:00:00Z'));
    await page.goto(link);
    await expect(page.locator('.ready-card')).toContainText('This counts as today’s daily.');
  }
  await page.clock.setFixedTime(new Date('2026-12-01T15:00:00Z'));
  await page.goto(link);
  const gate = page.locator('.ready-card');
  await expect(gate.getByRole('heading', { level: 1 })).toHaveText('Beat 177/500');
  await expect(gate).toContainText('An earlier game (Nov 30): it won’t change your streak or stats.');
  await expect(gate).not.toContainText('counts as today’s daily');
  await gate.getByRole('button', { name: 'Start the challenge' }).click();
  await playOut(page);
  await expect(page.locator('.results-head')).toContainText('not counted in your stats');
  // The friend's score is kept: the race table still totals 177.
  await expect(page.locator('.race-result')).toContainText('177');
});

test('a practice replay of an earlier day copies as Practice, with a link to that day that opens its gate', async ({ page, browser }) => {
  await blockAllCopying(page);
  await openAt(page, DAY2, '/?practice=2026-11-15&practice-timing=timed');
  await startDailyIfNeeded(page);
  await expect(page.locator('.round-meta')).toContainText('Practice');
  await playOut(page);
  await page.getByRole('button', { name: 'Copy result' }).click();
  const box = page.getByRole('textbox', { name: 'Your result to copy' });
  const text = await box.inputValue();
  const lines = text.split('\n');
  expect(lines[0]).toBe('Stat Window #1 🏀');
  expect(lines[2]).toMatch(/^\d+ PTS · Practice$/);
  expect(lines[5]).toBe('Beat my score:');
  const link = new URL(lines[6]!);
  expect(link.origin + link.pathname).toBe('https://www.statwindow.app/c');
  expect(link.searchParams.get('day')).toBe('2026-11-15');
  const total = lines[2]!.split(' ')[0]!;
  expect(link.searchParams.get('vs')).toBe(total);
  // The recipient, in a clean browser: the link opens the same earlier day, with the score to beat, as practice.
  const recipient = await browser.newContext();
  const b = await recipient.newPage();
  await b.clock.setFixedTime(DAY2);
  await b.goto(`/c${link.search}`);
  await expect(b).toHaveURL(/\/\?day=2026-11-15&.*m=copy.*via=card/);
  const gate = b.locator('.ready-card');
  await expect(gate.getByRole('heading', { level: 1 })).toHaveText(total === '0' ? 'A friend challenged you' : `Beat ${total}/500`);
  await expect(gate).toContainText('An earlier game (Nov 15): it won’t change your streak or stats.');
  await recipient.close();
});

test('untimed practice copies with no score to beat, and its link opens the same day without one', async ({ page, browser }) => {
  await blockAllCopying(page);
  await openAt(page, DAY2, '/?practice=2026-11-15');
  await startDailyIfNeeded(page);
  await playOut(page);
  await page.getByRole('button', { name: 'Copy result' }).click();
  const lines = (await page.getByRole('textbox', { name: 'Your result to copy' }).inputValue()).split('\n');
  expect(lines[2]).toMatch(/^\d+ PTS · Untimed practice$/);
  expect(lines.slice(5)).toEqual(['Your turn:', 'https://www.statwindow.app/c?day=2026-11-15&m=copy']);
  // A clean browser: the link opens the same day's gate, with no score to beat.
  const b = await browser.newPage();
  await b.clock.setFixedTime(DAY2);
  await b.goto('/c?day=2026-11-15&m=copy');
  await expect(b.getByRole('heading', { name: 'A friend challenged you' })).toBeVisible();
  await b.close();
});
