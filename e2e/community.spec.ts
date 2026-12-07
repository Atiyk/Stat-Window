import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { parseSlate } from '../src/content/schema';
import { normalizeWindow } from '../src/engine/game';
import { scoreWindow, scoringRuleForDay } from '../src/engine/scoring';
import { SAVE_KEY } from '../src/engine/storage';
import { openFold } from './results-helpers';

const TODAY = '2026-12-06';

test('daily results offer a dated group invitation beside the existing score sharing', async ({ page }) => {
  const slate = parseSlate(JSON.parse(readFileSync(new URL(`../content/days/${TODAY}.json`, import.meta.url), 'utf8')));
  const results = slate.questions.map((q) => {
    const window = normalizeWindow(q, { lo: q.answer, hi: Math.min(q.max, q.answer + q.step) });
    return { questionId: q.id, ...window, ...scoreWindow(q, window, scoringRuleForDay(TODAY)) };
  });
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00Z`));
  await page.addInitScript(({ key, day, results }) => {
    localStorage.setItem(key, JSON.stringify({
      version: 1,
      runs: { [day]: { results, advanced: results.length } },
      settings: { sound: false, introSeen: true },
    }));
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async (text: string) => { document.body.dataset.copied = text; },
    } });
  }, { key: SAVE_KEY, day: TODAY, results });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Copy result' })).toBeVisible();
  const invite = page.getByRole('button', { name: 'Copy group invite' });
  await expect(invite).toBeHidden();
  await openFold(page, 'Play with friends');
  await invite.click();
  await expect(page.getByText('Invite copied', { exact: true })).toBeVisible();
  const text = await page.locator('body').getAttribute('data-copied');
  expect(text).toContain('Stat Window Game 9');
  const url = new URL(text!.split('\n').at(-1)!);
  expect(url.searchParams.get('day')).toBe(TODAY);
  expect(url.searchParams.get('utm_campaign')).toBe('groupchat-1');
  expect(url.searchParams.has('vs')).toBe(false);
});

test('the weekly invitation works without a saved score and remains current after Monday rollover', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-07T05:00:10Z'));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
    document.execCommand = () => false;
  });
  await page.goto('/?weekly');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dec 7 – Dec 13, 2026');
  await expect(page.getByText('No completed daily games this week yet.')).toBeVisible();
  await openFold(page, 'Play with friends');
  await page.getByRole('button', { name: 'Copy weekly invite' }).click();
  const manual = page.getByRole('textbox', { name: 'Invite to copy' });
  await expect(manual).toBeFocused();
  await expect(manual).toHaveValue(/https:\/\/www\.statwindow\.app\/\?utm_source=groupchat&utm_campaign=groupchat-1$/);
  expect(await manual.evaluate((box: HTMLTextAreaElement) => box.selectionEnd - box.selectionStart)).toBe((await manual.inputValue()).length);
  await page.getByRole('button', { name: 'Previous week' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nov 30 – Dec 6, 2026');
  await expect(page.getByRole('button', { name: 'Copy weekly invite' })).toHaveCount(0);
});
