// V7 D: the final question's one objective and its payoff (src/engine/final-shot.ts finalObjective / finalPayoff).
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { parseSlate, type Question } from '../src/content/schema';
import { normalizeWindow, totalPoints, type RoundRecord } from '../src/engine/game';
import { scoreWindow, type Window } from '../src/engine/scoring';
import { SAVE_KEY } from '../src/engine/storage';
import { lockAndSettle, startDailyIfNeeded, typeWindow } from './helpers';

const day = '2026-12-05';
const now = new Date(`${day}T15:00:00Z`);
const read = (d: string) => parseSlate(JSON.parse(readFileSync(new URL(`../content/days/${d}.json`, import.meta.url), 'utf8')));
const slate = read(day);
const made = (q: Question, w = 2) => normalizeWindow(q, { lo: q.answer - w * q.step, hi: q.answer + w * q.step });
const missed = (q: Question) => q.answer > q.min + q.step
  ? normalizeWindow(q, { lo: q.min, hi: q.min + q.step })
  : normalizeWindow(q, { lo: q.max - q.step, hi: q.max });
const wide = (q: Question) => normalizeWindow(q, { lo: q.min + q.step, hi: q.max - q.step });
const rec = (q: Question, w: Window): RoundRecord => ({ questionId: q.id, ...w, ...scoreWindow(q, w), elapsedMs: 9000 });
const run = (d: string, pick: (q: Question, i: number) => Window) => ({ advanced: 5, results: read(d).questions.map((q, i) => rec(q, pick(q, i))) });

const prefix = slate.questions.slice(0, 4).map((q, i) => rec(q, i < 2 ? made(q) : i === 2 ? wide(q) : missed(q)));
const running = totalPoints(prefix);
const last = slate.questions[4]!;
const finalPoints = scoreWindow(last, made(last)).points;
const pts = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;
const target = (page: Page) => page.locator('.round-record-target');
const payoff = (page: Page) => page.locator('.story-payoff-line');

async function open(page: Page, runs: Record<string, unknown>, path = '/') {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/scores*', (r) => r.fulfill({ status: 503, body: '{}' }));
  await page.addInitScript(({ key, save }) => { if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(save)); },
    { key: SAVE_KEY, save: { version: 1, runs: { ...runs, [day]: { advanced: 4, results: prefix } }, settings: { sound: false, introSeen: true } } });
  await page.clock.setFixedTime(now);
  await page.goto(path);
  await startDailyIfNeeded(page);
  await expect(page.locator('.round-label')).toContainText('Final');
}

async function play(page: Page, w: Window) {
  await typeWindow(page, w.lo, w.hi);
  await lockAndSettle(page);
}

test.beforeAll(() => {
  // The fixtures below rely on this shape: Starter (200) is in reach of the final question.
  expect(running).toBeLessThan(200);
  expect(running + finalPoints).toBeGreaterThanOrEqual(200);
});

test('first game: the next archetype, then what the final window did, carried into results', async ({ page }) => {
  await open(page, {});
  await expect(target(page)).toHaveText(`${pts(200 - running)} to reach Starter.`);
  await expect(page.getByRole('timer')).toHaveText('24s');
  await play(page, made(last));
  await expect(target(page)).toHaveCount(0);
  await expect(payoff(page)).toHaveText('You reached Starter.');
  await expect(page.getByRole('button', { name: 'See your day' })).toBeInViewport();
  await page.getByRole('button', { name: 'See your day' }).click();
  await expect(page.locator('.results-final-line')).toHaveText('The final question took you to Starter.');
});

test('a narrow miss says by how much, a zero-point catch included', async ({ page }) => {
  await open(page, {});
  await play(page, wide(last));
  const got = running + scoreWindow(last, wide(last)).points;
  await expect(payoff(page)).toHaveText(`${pts(200 - got)} short of Starter.`);
  await page.getByRole('button', { name: 'See your day' }).click();
  await expect(page.locator('.results-final-line')).toHaveText(`${pts(200 - got)} short of Starter.`);
});

test('several earlier games: a reachable verified best leads, and results keeps its own verdict', async ({ page }) => {
  const best = run('2026-12-03', (q, i) => i < 3 ? made(q) : missed(q));
  const bestTotal = totalPoints(best.results);
  const needed = bestTotal + 1 - running;
  expect(needed).toBeGreaterThan(0);
  expect(needed).toBeLessThanOrEqual(finalPoints);
  await open(page, { '2026-12-02': run('2026-12-02', (q, i) => i < 1 ? made(q) : missed(q)), '2026-12-03': best });
  await expect(target(page)).toHaveText(`${pts(needed)} for a new personal best.`);
  await play(page, made(last));
  await expect(payoff(page)).toHaveText(`New personal best by ${running + finalPoints - bestTotal}.`);
  await page.getByRole('button', { name: 'See your day' }).click();
  await expect(page.locator('.results-verdict').first()).toHaveText(`New personal best by ${running + finalPoints - bestTotal} points.`);
  await expect(page.locator('.results-final-line')).toHaveCount(0);
});

test('one earlier game is "your last game", never a personal best (V6 F-13)', async ({ page }) => {
  const lastGame = run('2026-12-04', (q, i) => i < 3 ? made(q) : missed(q));
  const lastTotal = totalPoints(lastGame.results);
  await open(page, { '2026-12-04': lastGame });
  await expect(target(page)).toHaveText(`${pts(lastTotal + 1 - running)} to beat your last game.`);
  await play(page, missed(last));
  await expect(payoff(page)).toHaveText(`${pts(lastTotal - running)} short of your last game.`);
  await expect(page.locator('.round')).not.toContainText('personal best');
});

test('a best already beaten is said once, and the archetype is still in play', async ({ page }) => {
  const low = run('2026-12-03', (q, i) => i < 1 ? made(q) : missed(q));
  expect(totalPoints(low.results)).toBeLessThan(running);
  await open(page, { '2026-12-03': low, '2026-12-04': low });
  await expect(target(page)).toHaveText(`A new personal best is already locked in. ${pts(200 - running)} to reach Starter.`);
  await play(page, made(last));
  await expect(payoff(page)).toHaveText(`New personal best by ${running + finalPoints - totalPoints(low.results)}. You reached Starter.`);
});

test('a friend race: finishing ahead needs one more than the claimed total', async ({ page }) => {
  const friend = [60, 60, 60, 50, 30];
  const friendTotal = friend.reduce((a, b) => a + b, 0);
  await open(page, {}, `/?day=${day}&vs=${friendTotal}&time=61000&v=2&r=${friend.join('.')}`);
  await expect(target(page)).toHaveText(`${pts(friendTotal + 1 - running)} to finish ahead of your friend.`);
  await play(page, made(last));
  const margin = running + finalPoints - friendTotal;
  await expect(payoff(page)).toHaveText(margin > 0 ? `That puts you ${pts(margin)} ahead of your friend.` : `Your friend stays ${pts(-margin)} ahead.`);
});

test('a timeout on the final question resolves the objective as missed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/scores*', (r) => r.fulfill({ status: 503, body: '{}' }));
  await page.addInitScript(({ key, save }) => { if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(save)); },
    { key: SAVE_KEY, save: { version: 1, runs: { [day]: { advanced: 4, results: prefix } }, settings: { sound: false, introSeen: true } } });
  await page.clock.install({ time: now });
  await page.goto('/');
  await expect(target(page)).toHaveText(`${pts(200 - running)} to reach Starter.`);
  await page.clock.runFor(25_000);
  await expect(payoff(page)).toHaveText(`${pts(200 - running)} short of Starter.`);
});

test('reload: the objective survives a reload before the lock, and the payoff after it', async ({ page }) => {
  await open(page, {});
  await page.reload();
  await expect(target(page)).toHaveText(`${pts(200 - running)} to reach Starter.`);
  await play(page, made(last));
  await page.reload();
  await expect(payoff(page)).toHaveText('You reached Starter.');
});
