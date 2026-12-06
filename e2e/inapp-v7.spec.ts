import { existsSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { collectErrors, lockAndSettle, next, startDailyIfNeeded } from './helpers';

/**
 * V7 surfaces under hostile browsers (docs/V7-SPRINT.md 4.2, 4.3; docs/DEVICE-CHECKLIST.md):
 * social apps' in-app browsers, blocked storage, no Clipboard API, no Web Share, and a share sheet
 * that refuses files. These are automated stand-ins: they spoof the user agent and APIs in Chromium,
 * they are not the real Instagram/TikTok/Facebook webviews (run the device checklist for those).
 *
 * The robustness checks run on every build. Checks of behaviour a V7 feature adds are `fixme` until
 * that feature's module exists, so the spec passes on the baseline and starts guarding each feature
 * the moment it lands (no edit needed here).
 */
const QUESTION_CHALLENGE = existsSync(new URL('../src/engine/question-challenge.ts', import.meta.url));
const RIVALRY = existsSync(new URL('../src/engine/rivalry.ts', import.meta.url));
const ARCHIVE = existsSync(new URL('../src/engine/archive.ts', import.meta.url));

const DAY = '2026-12-05';
const NOW = new Date(`${DAY}T15:00:00Z`);
const SLUG = 'biggest-blowout';
const TOKEN = 'k3v9x2qa';
const CHALLENGE = `/?day=${DAY}&vs=245&time=58213&v=2&r=84.61.0.100.0&g=HHhH3`;

const UA = {
  instagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0',
  tiktok: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 musical_ly_2023405030 BytedanceWebview/d8a21c6',
  facebook: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/450.0.0.0;]',
};

type Env = { name: string; ua?: string; storage?: 'blocked'; share?: 'none' | 'text-only'; clipboard?: 'none' };
// Each environment is what a real webview tends to combine: odd UA, no or partial share, no clipboard, storage refused.
const ENVS: Env[] = [
  { name: 'Instagram iOS, no share, no clipboard', ua: UA.instagram, share: 'none', clipboard: 'none' },
  { name: 'TikTok Android, text-only share sheet', ua: UA.tiktok, share: 'text-only', clipboard: 'none' },
  { name: 'Facebook Android, storage blocked', ua: UA.facebook, storage: 'blocked', share: 'text-only' },
  { name: 'plain browser, storage blocked, no share, no clipboard', storage: 'blocked', share: 'none', clipboard: 'none' },
];

async function harden(page: Page, env: Env) {
  await page.addInitScript((e: Env) => {
    const w = window as unknown as { __shared: unknown[]; __requests: string[] };
    w.__shared = [];
    if (e.storage === 'blocked') {
      for (const key of ['localStorage', 'sessionStorage'] as const) {
        Object.defineProperty(window, key, { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } });
      }
    }
    if (e.share === 'none') Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    if (e.share === 'text-only') {
      // A share sheet that exists but refuses files (common in webviews and older Android).
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: (d?: { files?: unknown[] }) => !d?.files?.length });
      Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: { files?: unknown[]; text?: string; url?: string }) => {
        if (d?.files?.length) throw new DOMException('files unsupported', 'NotAllowedError');
        w.__shared.push({ text: d?.text ?? null, url: d?.url ?? null });
      } });
    }
    if (e.clipboard === 'none') {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
      Document.prototype.execCommand = () => false;
    }
  }, env);
}

/** Every request after the first navigation, so a token that must stay local can be checked. */
function laterRequests(page: Page): string[] {
  const urls: string[] = [];
  let first = true;
  page.on('request', (r) => { if (first && r.isNavigationRequest()) { first = false; return; } urls.push(r.url()); });
  return urls;
}

/** What a share action produced: a native-share payload, or the selectable fallback's text. */
async function sharedText(page: Page): Promise<string> {
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const shared = (window as unknown as { __shared: { text: string | null; url: string | null }[] }).__shared;
    if (shared.length) return shared.map((s) => `${s.text ?? ''} ${s.url ?? ''}`).join('\n');
    const box = Array.from(document.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>('textarea, input[readonly]')).find((b) => b.value);
    return box?.value ?? '';
  });
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.route('**/api/**', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"status":"disabled"}' }));
});

for (const env of ENVS) {
  test.describe(env.name, () => {
    if (env.ua) test.use({ userAgent: env.ua });

    test('a question challenge link (/q?s=) opens, plays and never crashes', async ({ page }) => {
      await harden(page, env);
      const errors = collectErrors(page);
      await page.goto(`/q/${SLUG}?s=72&m=share`);
      const w = page.locator('.warm-up--link');
      await expect(w.getByRole('heading', { level: 1 })).toBeVisible();
      await w.getByRole('slider', { name: 'Low end of your window' }).focus();
      await page.keyboard.press('PageUp');
      await w.getByRole('button', { name: 'Lock it in' }).click();
      await expect(w.locator('.reveal-answer')).toBeVisible();
      // Today's game is one tap away whatever the browser allows.
      await expect(w.getByRole('button', { name: 'Play today’s game' })).toBeVisible();
      expect(errors).toEqual([]);
    });

    test('the claimed question score shows to the recipient, and invalid claims are ignored', async ({ page }) => {
      test.fixme(!QUESTION_CHALLENGE, 'V7 A (question challenge, contract 4.2) has not landed in this build');
      await harden(page, env);
      const errors = collectErrors(page);
      await page.goto(`/q/${SLUG}?s=72&m=share`);
      const w = page.locator('.warm-up--link');
      await expect(w.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(w).toContainText('72');
      for (const bad of ['007', '101', '72&s=73', '7.5', '-1']) {
        await page.goto(`/q/${SLUG}?s=${bad}`);
        await expect(w.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(w.getByText(/\b(007|101|73|7\.5)\b/)).toHaveCount(0);
      }
      expect(errors).toEqual([]);
    });

    test('a question result can be shared without Web Share, clipboard or file sharing', async ({ page }) => {
      test.fixme(!QUESTION_CHALLENGE, 'V7 A (question result share, contract 4.2) has not landed in this build');
      await harden(page, env);
      const errors = collectErrors(page);
      await page.goto(`/q/${SLUG}`);
      const w = page.locator('.warm-up--link');
      await w.getByRole('slider', { name: 'Low end of your window' }).focus();
      await page.keyboard.press('PageUp');
      await w.getByRole('button', { name: 'Lock it in' }).click();
      await expect(w.locator('.reveal-answer')).toBeVisible();
      await w.getByRole('button', { name: /share|copy|challenge|send/i }).first().click();
      const text = await sharedText(page);
      // The shared link carries a bounded score claim and the share method, never the answer.
      expect(text).toMatch(new RegExp(`/q/${SLUG}\\?s=(\\d|[1-9]\\d|100)&m=(copy|share|x|link)\\b`));
      expect(text).not.toMatch(/\b73\b/);
      expect(errors).toEqual([]);
    });

    test('a rematch link (rv) plays as a normal challenge and the token never leaves the page', async ({ page }) => {
      await harden(page, env);
      const errors = collectErrors(page);
      const later = laterRequests(page);
      await page.goto(`${CHALLENGE}&rv=${TOKEN}`);
      await expect(page.locator('.ready-card')).toBeVisible();
      await expect(page.locator('.ready-card')).toContainText('245');
      await startDailyIfNeeded(page);
      for (let i = 0; i < 5; i++) { await lockAndSettle(page); await next(page); }
      await expect(page.locator('.results-score')).toBeVisible();
      // Contract 4.3: never sent to analytics or the server.
      expect(later.filter((u) => u.includes(TOKEN))).toEqual([]);
      // `vite preview` has no /api, so the results leaderboard fetch 503s; that is the environment, not the link.
      expect(errors.filter((e) => !/api\/scores|status of 503/.test(e))).toEqual([]);
    });

    test('a rematch can be sent without Web Share or clipboard, and carries a fresh 8-character token', async ({ page }) => {
      test.fixme(!RIVALRY, 'V7 B (rematch, contract 4.3) has not landed in this build');
      await harden(page, env);
      const errors = collectErrors(page);
      await page.goto(`${CHALLENGE}&rv=${TOKEN}`);
      await startDailyIfNeeded(page);
      for (let i = 0; i < 5; i++) { await lockAndSettle(page); await next(page); }
      await expect(page.locator('.results-score')).toBeVisible();
      await page.getByRole('button', { name: /rematch|send it back|reply|share|copy result/i }).first().click();
      const text = await sharedText(page);
      expect(text).toMatch(/[?&]rv=[a-z0-9]{8}\b/);
      // Friend scores are claims, and the result still reads without storage.
      await expect(page.locator('main')).toContainText(/claim/i);
      expect(errors).toEqual([]);
    });

    test('the archive (?archive) opens and starts a past game', async ({ page }) => {
      test.fixme(!ARCHIVE, 'V7 E (archive) has not landed in this build');
      await harden(page, env);
      const errors = collectErrors(page);
      await page.goto('/?archive');
      const start = page.getByRole('button', { name: /Nov|Dec|Game \d+|play/i }).first();
      await expect(start).toBeVisible();
      await start.click();
      await startDailyIfNeeded(page);
      await expect(page.locator('.round-meta')).toBeVisible();
      // A past game is never today's (no spoilers, nothing counted as the official daily).
      await expect(page.locator('.round-meta')).not.toContainText('Game 8');
      expect(errors).toEqual([]);
    });
  });
}
