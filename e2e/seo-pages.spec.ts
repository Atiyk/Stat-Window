import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROMO_HELD, PROMO_PLAYED_BY, PROMO_QUESTIONS } from '../src/content/promo';

/**
 * Search pages (docs/SEO.md): the sitemap, canonicals and titles agree with the files in public/,
 * the evergreen quiz pages only use already-played promo questions, and no later daily leaks.
 * The file checks need no server; the browser checks run with JavaScript off, as a crawler sees it.
 */
const ORIGIN = 'https://www.statwindow.app';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const EVERGREEN = ['/nba-trivia.html', '/nba-finals-trivia.html', '/nba-history-quiz.html', '/basketball-stats-quiz.html'];

const read = (path: string) => readFileSync(path, 'utf8');
const fileFor = (url: string) => {
  const path = new URL(url).pathname;
  return path === '/' ? join(ROOT, 'index.html') : join(PUBLIC, path);
};
const sitemapUrls = () => [...read(join(PUBLIC, 'sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
const htmlFiles = () => [
  join(ROOT, 'index.html'),
  ...readdirSync(PUBLIC).filter((f) => f.endsWith('.html')).map((f) => join(PUBLIC, f)),
];
const attr = (html: string, re: RegExp) => html.match(re)?.[1] ?? null;
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const slugs = new Map(PROMO_QUESTIONS.map((p) => [p.slug, p]));

test.describe('search files', () => {
  test.skip(({ isMobile }) => isMobile, 'file checks run once');

  test('every sitemap URL is a page in the build with a matching canonical and its own title and description', () => {
    const urls = sitemapUrls();
    for (const path of ['/', ...EVERGREEN, '/how-to-play.html']) expect(urls).toContain(ORIGIN + path);
    expect(new Set(urls).size).toBe(urls.length);
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const url of urls) {
      expect(url.startsWith(`${ORIGIN}/`) && !url.includes('?'), url).toBe(true);
      const html = read(fileFor(url));
      expect(attr(html, /<link rel="canonical" href="([^"]+)"/), url).toBe(url);
      const title = attr(html, /<title>([^<]+)<\/title>/);
      const description = attr(html, /<meta name="description" content="([^"]+)"/);
      expect(title, url).toBeTruthy();
      expect(description, url).toBeTruthy();
      expect(titles.has(title!), `duplicate title ${title}`).toBe(false);
      expect(descriptions.has(description!), `duplicate description on ${url}`).toBe(false);
      titles.add(title!);
      descriptions.add(description!);
    }
    for (const path of EVERGREEN) {
      const html = read(join(PUBLIC, path));
      expect(attr(html, /<meta property="og:url" content="([^"]+)"/)).toBe(ORIGIN + path);
      const title = attr(html, /<title>([^<]+)<\/title>/)!;
      expect(decode(title).length, title).toBeLessThanOrEqual(65);
      expect(decode(attr(html, /<meta name="description" content="([^"]+)"/)!).length).toBeLessThanOrEqual(160);
    }
  });

  test('every JSON-LD block parses, and breadcrumbs point at canonical pages in the sitemap', () => {
    const urls = new Set(sitemapUrls());
    for (const file of htmlFiles()) {
      for (const [, json] of read(file).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
        const data = JSON.parse(json!) as { '@type': string; itemListElement?: { item: string; position: number }[] };
        expect(data['@type'], file).toBeTruthy();
        if (data['@type'] === 'BreadcrumbList') {
          data.itemListElement!.forEach((item, i) => {
            expect(item.position).toBe(i + 1);
            expect(urls.has(item.item), item.item).toBe(true);
          });
        }
      }
    }
    for (const path of EVERGREEN) expect(read(join(PUBLIC, path))).toContain('"@type": "BreadcrumbList"');
  });

  test('question links and quiz answers come only from live, already-played promo questions', () => {
    const used = new Set<string>();
    for (const file of htmlFiles()) {
      for (const [, slug] of read(file).matchAll(/href="\/q\/([^"?#/]+)/g)) {
        expect(slugs.has(slug!), `${file} links to /q/${slug}`).toBe(true);
        // Static pages can't expire a hold, so a held question (it prints an upcoming answer) stays off them.
        expect(PROMO_HELD[slug!], `${file} links to held /q/${slug}`).toBeUndefined();
      }
    }
    for (const path of EVERGREEN) {
      const html = read(join(PUBLIC, path));
      const blocks = [...html.matchAll(/<li id="([^"]+)" class="quiz-q" data-slug="([^"]+)">([\s\S]*?)<\/li>/g)];
      expect(blocks.length, path).toBeGreaterThanOrEqual(5);
      for (const [, id, slug, block] of blocks) {
        const promo = slugs.get(slug!);
        expect(promo, slug).toBeTruthy();
        expect(id).toBe(slug);
        expect(used.has(slug!), `${slug} appears on more than one page`).toBe(false);
        used.add(slug!);
        const q = promo!.example.question;
        expect(decode(block!)).toContain(q.prompt);
        expect(block).toContain(`href="/q/${slug}?`);
        expect(block).toContain(`href="${q.source.url}"`);
        expect(Number(attr(block!, /data-answer="([^"]+)"/))).toBe(q.answer);
        // The answer sits inside a closed <details>, never in the first paint.
        expect(block!.indexOf('data-answer')).toBeGreaterThan(block!.indexOf('<details>'));
        expect(block).not.toMatch(/<details open/);
      }
    }
    expect(used.size).toBeGreaterThanOrEqual(25);
  });

  test('no public page carries a daily scheduled after the promo cutoff', () => {
    const later = readdirSync(join(ROOT, 'content/days'))
      .filter((f) => f.endsWith('.json') && f.slice(0, 10) > PROMO_PLAYED_BY)
      .flatMap((f) => (JSON.parse(read(join(ROOT, 'content/days', f))) as { questions: { id: string; prompt: string; note?: string; funFacts?: { text: string }[] }[] }).questions);
    expect(later.length).toBeGreaterThan(0);
    const needles = later.flatMap((q) => [q.id, q.prompt, q.note, ...(q.funFacts ?? []).map((f) => f.text)])
      .filter((s): s is string => !!s && s.length >= 12);
    for (const file of htmlFiles()) {
      const text = decode(read(file));
      for (const needle of needles) expect(text.includes(needle), `${file} contains "${needle.slice(0, 60)}"`).toBe(false);
    }
  });

  test('the old Vercel host sends each evergreen page to its canonical URL', () => {
    const { redirects } = JSON.parse(read(join(ROOT, 'vercel.json'))) as {
      redirects: { source: string; destination: string; permanent: boolean; has?: { type: string; value: string }[] }[];
    };
    for (const path of EVERGREEN) {
      const rule = redirects.find((r) => r.source === path && r.has?.some((h) => h.type === 'host' && h.value === 'stat-window.vercel.app'));
      expect(rule, path).toMatchObject({ destination: ORIGIN + path, permanent: true });
    }
  });

  test('every link into the app carries its page\'s own campaign id', () => {
    const ids: Record<string, string> = {
      '/nba-trivia.html': 'seo-nba-trivia', '/nba-finals-trivia.html': 'seo-finals', '/nba-history-quiz.html': 'seo-history',
      '/basketball-stats-quiz.html': 'seo-stats', '/how-to-play.html': 'seo-how-to-play',
    };
    for (const [path, id] of Object.entries(ids)) {
      const links = [...read(join(PUBLIC, path)).matchAll(/href="(\/(?:\?|q\/)[^"]*)"/g)].map((m) => decode(m[1]!));
      expect(links.length, path).toBeGreaterThan(0);
      for (const link of links) {
        const q = new URLSearchParams(link.split('?')[1] ?? '');
        expect(q.get('utm_source'), link).toBe(path === '/how-to-play.html' ? 'how-to-play' : 'guide');
        expect(q.get('utm_medium'), link).toBe('site');
        expect(q.get('utm_campaign'), link).toBe(id);
      }
    }
  });

  test('the evergreen pages and the guide link to each other and into the daily game', () => {
    for (const path of [...EVERGREEN, '/how-to-play.html']) {
      const html = read(join(PUBLIC, path));
      for (const other of EVERGREEN) if (other !== path) expect(html, `${path} → ${other}`).toContain(`href="${other}"`);
      expect(html).toMatch(/class="cta" href="\/\?utm_source=/);
    }
  });
});

test.describe('quiz pages as a crawler and a keyboard user see them', () => {
  test.use({ javaScriptEnabled: false });

  for (const path of EVERGREEN) {
    test(`${path} reads without JavaScript and keeps answers closed until asked`, async ({ page, isMobile }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      const first = page.locator('li.quiz-q').first();
      const answer = first.locator('.answer');
      await expect(first.getByRole('heading', { level: 3 })).toBeVisible();
      await expect(answer).toBeHidden();
      await expect(first.getByRole('link', { name: /Play it as a range/ })).toHaveAttribute('href', /^\/q\/[a-z0-9-]+\?utm_source=guide/);

      const summary = first.locator('summary');
      if (isMobile) await summary.tap();
      else {
        await summary.focus();
        await expect(summary).toBeFocused();
        await page.keyboard.press('Enter');
      }
      await expect(answer).toBeVisible();

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      const box = await summary.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    });
  }
});

test.describe('the daily is one tap away from the intro', () => {
  for (const path of EVERGREEN) {
    test(`${path} links to today's five inside the first screen`, async ({ page }) => {
      await page.goto(path);
      const link = page.locator('p.lede a', { hasText: /^play today’s five$/i });
      await expect(link).toHaveCount(1);
      await expect(link).toHaveAttribute('href', /^\/\?utm_source=guide&utm_medium=site&utm_campaign=seo-[a-z-]+$/);
      const box = await link.boundingBox();
      expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
    });
  }
});

test.describe('guide page view counts (public/seo-count.js)', () => {
  const PAGES = [...EVERGREEN, '/how-to-play.html'];

  test('every guide page loads the counter, and no other page does', () => {
    for (const file of htmlFiles()) {
      const tags = read(file).match(/<script[^>]*src="\/seo-count\.js"[^>]*><\/script>/g) ?? [];
      const page = '/' + file.split('/').pop();
      expect(tags, file).toEqual(PAGES.includes(page) ? ['<script type="module" src="/seo-count.js"></script>'] : []);
    }
  });

  test('on localhost it loads but sends nothing', async ({ page }) => {
    const analytics: string[] = [];
    page.on('request', (r) => { if (r.url().includes('/_vercel/')) analytics.push(r.url()); });
    const loaded = page.waitForResponse((r) => r.url().endsWith('/seo-count.js'));
    await page.goto('/nba-trivia.html');
    expect((await loaded).status()).toBe(200);
    await page.waitForLoadState('networkidle');
    expect(analytics).toEqual([]);
    expect(await page.evaluate(() => 'va' in window || 'vaq' in window)).toBe(false);
  });

  test('on the production host it queues exactly one query-free view and honours the opt-out', async ({ page, baseURL }) => {
    // Serve the local build under the production hostname; the Vercel script itself is never fetched.
    const insights: string[] = [];
    await page.route('https://www.statwindow.app/**', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/_vercel/')) { insights.push(url.pathname); return route.fulfill({ status: 204, body: '' }); }
      const res = await route.fetch({ url: baseURL + url.pathname });
      return route.fulfill({ response: res });
    });
    await page.goto('https://www.statwindow.app/nba-history-quiz.html?utm_source=x&gclid=abc');
    await expect.poll(() => page.evaluate(() => (window as unknown as { vaq?: unknown[][] }).vaq?.length ?? 0)).toBe(2);
    const queued = await page.evaluate(() => (window as unknown as { vaq: [string, unknown][] }).vaq.map(([k, v]) => k === 'pageview' ? v : k));
    expect(queued).toEqual(['beforeSend', { route: '/e/s1/seo/history/view', path: '/e/s1/seo/history/view' }]);
    expect(insights).toEqual(['/_vercel/insights/script.js']);
    const tag = page.locator('script[src="/_vercel/insights/script.js"]');
    await expect(tag).toHaveAttribute('data-disable-auto-track', '1');

    await page.evaluate(() => localStorage.setItem('stat-window:privacy:v1', JSON.stringify({ analytics: 'off' })));
    await page.reload();
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => 'vaq' in window)).toBe(false);
  });
});

test.describe('the home page for readers without JavaScript', () => {
  test('describes the game in static HTML that only shows when scripting is off', async ({ browser }) => {
    const off = await browser.newContext({ javaScriptEnabled: false });
    const page = await off.newPage();
    await page.goto('/');
    const about = page.locator('#root .sw-fallback');
    await expect(about).toBeVisible();
    const text = (await about.innerText()).replace(/\s+/g, ' ').toLowerCase();
    for (const fact of ['five nba questions', 'every day', 'range', '24-second shot clock', 'narrower', 'free', 'no account'])
      expect(text, fact).toContain(fact);
    expect(text.split(' ').length).toBeGreaterThanOrEqual(50);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await off.close();
  });

  test('stays hidden while the app script loads, then React replaces it', async ({ page }) => {
    let release!: () => void;
    const held = new Promise<void>((r) => { release = r; });
    await page.route(/\/(assets|src)\/.*\.(js|tsx?)(\?.*)?$/, async (route) => { await held; await route.continue(); });
    // A module script holds DOMContentLoaded, so wait only for the parsed markup.
    await page.goto('/', { waitUntil: 'commit' });
    const about = page.locator('#root .sw-fallback');
    await expect(about).toHaveCount(1);
    await page.waitForTimeout(300);
    await expect(about).toBeHidden();
    release();
    await expect(about).toHaveCount(0);
  });
});
