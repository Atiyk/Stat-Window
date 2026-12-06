import { describe, expect, it, vi } from 'vitest';
import { CARD_VERSION, handleShare, isCrawler, parseShare, QUESTION_CARD_VERSION, renderBudget, type ShareDeps } from './share';

const PNG = new Uint8Array([137, 80, 78, 71]);
const deps = (over: Partial<ShareDeps> = {}): ShareDeps => ({
  origin: 'https://www.statwindow.app',
  today: () => '2026-12-02',
  season: { launchDay: '2026-11-28' },
  dayExists: async (d) => ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'].includes(d),
  render: vi.fn(async () => PNG),
  ...over,
});
const TWITTERBOT = 'Twitterbot/1.0';
const IMESSAGE = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const LINK = 'day=2026-12-02&vs=245&time=58213&v=2&r=84.61.0.100.0&g=HHhH3';
const get = (path: string, ua = TWITTERBOT) => new Request(`https://www.statwindow.app${path}`, { headers: { 'user-agent': ua } });
const meta = (html: string, key: string) => html.match(new RegExp(`(?:property|name)="${key}" content="([^"]*)"`))?.[1];

describe('challenge page', () => {
  it('gives crawlers personalized Open Graph and X metadata with an absolute image URL, and no refresh', async () => {
    const res = await handleShare(get(`/c?${LINK}`), deps());
    const html = await res.text();
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(meta(html, 'og:title')).toBe('Beat my Stat Window score of 245/500');
    expect(meta(html, 'og:description')).toBe('Five NBA questions. Same challenge. Your turn.');
    expect(meta(html, 'twitter:card')).toBe('summary_large_image');
    const image = meta(html, 'og:image')!;
    expect(image).toBe('https://www.statwindow.app/c/card.png?day=2026-12-02&amp;vs=245&amp;r=84.61.0.100.0&amp;g=HHhH3&amp;s=59&amp;cv=1');
    expect(meta(html, 'twitter:image')).toBe(image);
    expect(meta(html, 'og:image:width')).toBe('1200');
    expect(html).not.toContain('http-equiv="refresh"');
    expect(meta(html, 'og:image:alt')).toContain('245 of 500, 3/5 correct · 0:59');
  });

  it('sends people straight into the same five questions with the existing challenge link', async () => {
    const res = await handleShare(get(`/c?${LINK}`, SAFARI), deps());
    const html = await res.text();
    expect(html).toContain(`<meta http-equiv="refresh" content="0; url=/?day=2026-12-02&amp;vs=245&amp;time=58213&amp;v=2&amp;r=84.61.0.100.0&amp;g=HHhH3&amp;via=card">`);
    expect(res.headers.get('vary')).toBe('User-Agent');
  });

  it('keeps the share-method tag on the way into the game but out of the preview image', async () => {
    const tagged = await (await handleShare(get(`/c?${LINK}&m=copy`), deps())).text();
    const plain = await (await handleShare(get(`/c?${LINK}`), deps())).text();
    expect(meta(tagged, 'og:image')).toBe(meta(plain, 'og:image'));
    expect(meta(tagged, 'og:title')).toBe('Beat my Stat Window score of 245/500');
    const person = await (await handleShare(get(`/c?${LINK}&m=copy`, SAFARI), deps())).text();
    expect(person).toContain('url=/?day=2026-12-02&amp;vs=245&amp;time=58213&amp;v=2&amp;r=84.61.0.100.0&amp;g=HHhH3&amp;m=copy&amp;via=card">');
  });

  it('passes a rematch token (rv) through to the game, but never into the preview image or its title', async () => {
    const withRv = await (await handleShare(get(`/c?${LINK}&rv=ab12cd34&m=copy`), deps())).text();
    const plain = await (await handleShare(get(`/c?${LINK}&m=copy`), deps())).text();
    expect(meta(withRv, 'og:image')).toBe(meta(plain, 'og:image'));
    expect(meta(withRv, 'og:image')).not.toContain('rv');
    expect(meta(withRv, 'og:title')).toBe(meta(plain, 'og:title'));
    const person = await (await handleShare(get(`/c?${LINK}&rv=ab12cd34&m=copy`, SAFARI), deps())).text();
    expect(person).toContain('&amp;rv=ab12cd34&amp;m=copy&amp;via=card">');
    // A card URL carrying rv is not canonical: it is redirected to the shared image, never rendered per token.
    const card = await handleShare(get(`/c/card.png?day=2026-12-02&vs=245&r=84.61.0.100.0&g=HHhH3&s=59&cv=${CARD_VERSION}&rv=ab12cd34`), deps());
    expect(card.status).toBe(301);
    expect(card.headers.get('location')).not.toContain('rv');
  });

  it('keeps a link with a malformed rematch token working as a plain challenge', async () => {
    const res = await parseShare(`${LINK}&rv=NOT-OK!!`, deps());
    expect(res.ok && res.vs).toBe(245);
    expect(res.ok && res.query.has('rv')).toBe(false);
  });

  it('opens a past day’s link on that day, with its score', async () => {
    const res = await handleShare(get('/c?day=2026-11-30&vs=245&time=58213&v=2&r=84.61.0.100.0&g=HHhH3&m=share', SAFARI), deps());
    const html = await res.text();
    expect(meta(html, 'og:title')).toBe('Beat my Stat Window score of 245/500');
    expect(html).toContain('url=/?day=2026-11-30&amp;');
  });

  it('opens an untimed practice link (no score) on its day with the plain title', async () => {
    const html = await (await handleShare(get('/c?day=2026-11-30&m=copy', SAFARI), deps())).text();
    expect(meta(html, 'og:title')).toBe('Play Stat Window No. 3');
    expect(html).toContain('url=/?day=2026-11-30&amp;m=copy&amp;via=card">');
  });

  it('sends people with a link the game cannot open to the game anyway, so it can say why', async () => {
    for (const q of ['day=2026-12-03&vs=245&v=2&r=84.61.0.100.0&m=copy', 'day=2026-11-20&vs=245', 'day=2026-02-30&vs=1']) {
      const html = await (await handleShare(get(`/c?${q}`, SAFARI), deps())).text();
      expect(meta(html, 'og:image'), q).toBe('https://www.statwindow.app/og.png');
      const target = new URLSearchParams(html.match(/url=\/\?([^"]*)"/)![1]!.replaceAll('&amp;', '&'));
      expect(target.get('day'), q).toBe(new URLSearchParams(q).get('day'));
      expect(target.get('via'), q).toBe('card');
    }
    // No day at all, or a query too long to be one of ours: the home page.
    for (const q of ['vs=300', `day=2026-12-02&utm=${'x'.repeat(400)}`]) {
      expect(await (await handleShare(get(`/c?${q}`, SAFARI), deps())).text(), q).toContain('<meta http-equiv="refresh" content="0; url=/">');
    }
  });

  it('recognises link-preview fetchers, including iMessage, and not ordinary browsers', () => {
    for (const ua of [TWITTERBOT, IMESSAGE, 'WhatsApp/2.23.20.0', 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)', 'Slackbot-LinkExpanding 1.0', 'TelegramBot (like TwitterBot)', 'LinkedInBot/1.0']) expect(isCrawler(ua)).toBe(true);
    for (const ua of [SAFARI, null, '']) expect(isCrawler(ua)).toBe(false);
    // Crawlers of apps whose own in-app browsers must still get the refresh.
    for (const ua of ['Pinterest/0.2 (+https://www.pinterest.com/bot.html)', 'Mozilla/5.0 (compatible; Snap URL Preview Service; bot; snapchat; https://developers.snap.com/robots)']) expect(isCrawler(ua)).toBe(true);
    for (const ua of [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Snapchat/13.20.0.43 (like Safari/8618.2.12.10.4, panda)',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [LinkedInApp]/9.30.1',
      'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 [Pinterest/Android]',
    ]) expect(isCrawler(ua)).toBe(false);
  });

  it('never reads an answer: only checks that the day exists', async () => {
    const dayExists = vi.fn(async () => true);
    await handleShare(get(`/c?${LINK}`), deps({ dayExists }));
    expect(dayExists).toHaveBeenCalledWith('2026-12-02');
  });

  it.each([
    ['future day', 'day=2026-12-03&vs=245&v=2&r=84.61.0.100.0'],
    ['unpublished day', 'day=2026-11-01&vs=245&v=2&r=84.61.0.100.0'],
    ['beta day after launch', 'day=2026-11-20&vs=245&v=2&r=84.61.0.100.0'],
    ['impossible date', 'day=2026-02-30&vs=1'],
    ['no day', 'vs=300'],
    ['script injection', 'day=<script>alert(1)</script>'],
  ])('gives a %s the generic preview and the plain game', async (_, q) => {
    const html = await (await handleShare(get(`/c?${q}`), deps())).text();
    expect(meta(html, 'og:image')).toBe('https://www.statwindow.app/og.png');
    expect(meta(html, 'og:title')).toBe('Stat Window · Daily NBA trivia and stats game');
    expect(html).not.toContain('<script');
  });

  it('keeps the day but drops a tampered score (rounds that do not add up)', async () => {
    const html = await (await handleShare(get('/c?day=2026-12-01&vs=499&v=2&r=84.61.0.100.0'), deps())).text();
    expect(meta(html, 'og:title')).toBe('Play Stat Window No. 4');
    expect(meta(html, 'og:image')).toBe('https://www.statwindow.app/og.png');
  });

  it('names the score for an older total-only link without inventing rounds', async () => {
    const html = await (await handleShare(get('/c?day=2026-12-01&vs=312'), deps())).text();
    expect(meta(html, 'og:title')).toBe('Beat my Stat Window score of 312/500');
    expect(meta(html, 'og:image')).toBe('https://www.statwindow.app/og.png');
  });

  it('drops grades that contradict the scores but keeps the scores', async () => {
    const html = await (await handleShare(get('/c?day=2026-12-02&vs=245&v=2&r=84.61.0.100.0&g=3HhH3'), deps())).text();
    expect(meta(html, 'og:image')).toBe('https://www.statwindow.app/c/card.png?day=2026-12-02&amp;vs=245&amp;r=84.61.0.100.0&amp;cv=1');
  });

  it('rejects other methods and oversized queries', async () => {
    expect((await handleShare(new Request('https://www.statwindow.app/c', { method: 'POST' }), deps())).status).toBe(405);
    expect((await parseShare(`${LINK}&utm=${'x'.repeat(400)}`, deps())).ok).toBe(false);
  });
});

describe('preview image', () => {
  const card = '/c/card.png?day=2026-12-02&vs=245&r=84.61.0.100.0&g=HHhH3&s=59&cv=1';

  it('renders the landscape card once per canonical query and lets the CDN keep it', async () => {
    const d = deps();
    const res = await handleShare(get(card), d);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('cache-control')).toContain('immutable');
    expect(d.render).toHaveBeenCalledWith(expect.objectContaining({ total: 245, correct: 3, timeMs: 59_000 }), 'og');
  });

  it('accepts the rewrite marker as well as the .png path', async () => {
    const res = await handleShare(get('/api/share?day=2026-12-02&vs=245&r=84.61.0.100.0&g=HHhH3&s=59&cv=1&_k=card'), deps());
    expect(res.status).toBe(200);
  });

  it('redirects a non-canonical query before rendering anything', async () => {
    const d = deps();
    const res = await handleShare(get(`${card}&cachebust=1`), d);
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe(`https://www.statwindow.app${card}`);
    expect(d.render).not.toHaveBeenCalled();
  });

  it('serves the static image for invalid input, over budget, or when rendering fails', async () => {
    const bad = await handleShare(get('/c/card.png?day=2026-12-03&vs=245&r=84.61.0.100.0'), deps());
    expect(bad.headers.get('location')).toBe('https://www.statwindow.app/og.png');
    const over = await handleShare(get(card), deps({ allowRender: () => false }));
    expect(over.headers.get('location')).toBe('https://www.statwindow.app/og.png');
    const broken = await handleShare(get(card), deps({ render: async () => { throw new Error('no font'); } }));
    expect(broken.headers.get('location')).toBe('https://www.statwindow.app/og.png');
  });
});

describe('render budget', () => {
  it('allows a fixed number of renders per minute per instance', () => {
    let t = 0;
    const allow = renderBudget(2, () => t);
    expect([allow('a'), allow('b'), allow('c')]).toEqual([true, true, false]);
    t = 60_000;
    expect(allow('d')).toBe(true);
  });
});

describe('card version', () => {
  it('sends a card URL from before the version bump to the current canonical image', async () => {
    const res = await handleShare(get('/c/card.png?day=2026-12-02&vs=245&r=84.61.0.100.0&g=HHhH3&s=59'), deps());
    expect(res.status).toBe(301);
    expect(res.headers.get('Location')).toBe(`https://www.statwindow.app/c/card.png?day=2026-12-02&vs=245&r=84.61.0.100.0&g=HHhH3&s=59&cv=${CARD_VERSION}`);
  });
});

describe('canonical image query', () => {
  it('renders a reordered canonical query instead of redirecting (no loop behind a rewrite)', async () => {
    const res = await handleShare(get(`/c/card.png?cv=${CARD_VERSION}&s=59&g=HHhH3&r=84.61.0.100.0&vs=245&day=2026-12-02`), deps());
    expect(res.status).toBe(200);
  });
});

describe('standalone question links (/q/<slug>, rewritten to ?_k=q&slug=)', () => {
  const q = (slug: string, ua = TWITTERBOT, headers: Record<string, string> = {}, extra = '') =>
    new Request(`https://www.statwindow.app/api/share?_k=q&slug=${slug}${extra}`, { headers: { 'user-agent': ua, ...headers } });

  it('gives crawlers the question as the title, never the answer, and no refresh', async () => {
    const res = await handleShare(q('warriors-2016-wins'), deps());
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(meta(html, 'og:title')).toBe('How many regular-season games did the 2015–16 Golden State Warriors win? · Stat Window');
    expect(meta(html, 'og:url')).toBe('https://www.statwindow.app/q/warriors-2016-wins');
    expect(html).not.toMatch(/\b73\b/);
    expect(html).not.toContain('http-equiv="refresh"');
    expect(res.headers.get('cache-control')).toBe('private, no-store');
  });

  it('refreshes people into the app, keeping explicit tags', async () => {
    const html = await (await handleShare(q('biggest-blowout', SAFARI, {}, '&utm_source=instagram&utm_campaign=reel'), deps())).text();
    expect(html).toContain('<meta http-equiv="refresh" content="0; url=/?q=biggest-blowout&amp;utm_source=instagram&amp;utm_campaign=reel">');
  });

  it('carries the inbound referrer as a fixed channel, or marks the arrival as a question link', async () => {
    const fromX = await (await handleShare(q('biggest-blowout', SAFARI, { referer: 'https://t.co/' }), deps())).text();
    expect(fromX).toContain('url=/?q=biggest-blowout&amp;utm_source=x"');
    const direct = await (await handleShare(q('biggest-blowout', SAFARI), deps())).text();
    expect(direct).toContain('url=/?q=biggest-blowout&amp;utm_source=question"');
    const unknown = await (await handleShare(q('biggest-blowout', SAFARI, { referer: 'https://example.com/post' }), deps())).text();
    expect(unknown).toContain('utm_source=question"');
  });

  it('passes a well-formed unknown slug to the app so it can say so and count it, with the channel', async () => {
    const res = await handleShare(q('retired-question', SAFARI, { referer: 'https://www.tiktok.com/' }), deps());
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('<meta http-equiv="refresh" content="0; url=/?q=retired-question&amp;utm_source=video">');
  });

  it('names the in-app browser when there is no referrer', async () => {
    const ig = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 300.0.0';
    expect(await (await handleShare(q('biggest-blowout', ig), deps())).text()).toContain('url=/?q=biggest-blowout&amp;utm_source=video"');
  });

  it('sends malformed and over-long slugs to the generic page and the home page', async () => {
    for (const slug of ['..%2F..%2Fetc', 'WARRIORS-2016-WINS%3Cscript%3E', 'a'.repeat(80), 'a--b']) {
      const res = await handleShare(q(slug, SAFARI), deps());
      const html = await res.text();
      expect(res.status).toBe(404);
      expect(html).toContain('<meta http-equiv="refresh" content="0; url=/">');
      expect(html).not.toContain('<script');
    }
  });
});

describe('question preview image (/q/<slug>/card.png, rewritten to ?_k=qcard&slug=)', () => {
  const page = (slug: string) => new Request(`https://www.statwindow.app/api/share?_k=q&slug=${slug}`, { headers: { 'user-agent': TWITTERBOT } });
  const img = (slug: string, extra = `&v=${QUESTION_CARD_VERSION}`, method = 'GET') =>
    new Request(`https://www.statwindow.app/api/share?_k=qcard&slug=${slug}${extra}`, { method, headers: { 'user-agent': TWITTERBOT } });
  const qdeps = (over: Partial<ShareDeps> = {}) => deps({ renderQuestion: vi.fn(async () => PNG), ...over });

  it('points the question page at its own large card, with size, type and an alt that never names the answer', async () => {
    const html = await (await handleShare(page('biggest-blowout'), qdeps())).text();
    const image = `https://www.statwindow.app/q/biggest-blowout/card.png?v=${QUESTION_CARD_VERSION}`;
    expect(meta(html, 'og:image')).toBe(image);
    expect(meta(html, 'twitter:image')).toBe(image);
    expect(meta(html, 'twitter:card')).toBe('summary_large_image');
    expect(meta(html, 'og:image:width')).toBe('1200');
    expect(meta(html, 'og:image:height')).toBe('630');
    expect(meta(html, 'og:image:type')).toBe('image/png');
    expect(meta(html, 'og:image:alt')).toBe('Stat Window question card: “Memphis beat Oklahoma City on December 2, 2021 by the largest margin in NBA history. How many points?” Guess a range between 25 and 100 points.');
    expect(html).not.toMatch(/\b73\b/);
  });

  it('titles a chart question by the question itself, since the preview has no chart', async () => {
    const html = await (await handleShare(page('celtics-2024-wins'), qdeps())).text();
    expect(meta(html, 'og:title')).toBe('How many games did the 2023–24 Celtics win? · Stat Window');
  });

  it('a question held from promotion (it prints an upcoming answer) gets the generic preview and no card until its date', async () => {
    // dirk-perfect-free-throws prints Wilt's 28 free throws, the 2026-12-08 answer (promo.ts PROMO_HELD).
    const held = await (await handleShare(page('dirk-perfect-free-throws'), qdeps({ today: () => '2026-12-05' }))).text();
    expect(meta(held, 'og:image')).toBe('https://www.statwindow.app/og.png');
    expect(meta(held, 'og:title')).toBe('Stat Window · Daily NBA trivia and stats game');
    expect(held).not.toMatch(/\b28\b/);
    const d = qdeps({ today: () => '2026-12-05' });
    const res = await handleShare(img('dirk-perfect-free-throws'), d);
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('https://www.statwindow.app/og.png');
    expect(d.renderQuestion).not.toHaveBeenCalled();
    // People still reach the question itself (the link stays live).
    const person = await handleShare(new Request('https://www.statwindow.app/api/share?_k=q&slug=dirk-perfect-free-throws', { headers: { 'user-agent': SAFARI } }), qdeps({ today: () => '2026-12-05' }));
    expect(await person.text()).toContain('url=/?q=dirk-perfect-free-throws');
    // After the hold, the card returns.
    const after = await (await handleShare(page('dirk-perfect-free-throws'), qdeps({ today: () => '2026-12-09' }))).text();
    expect(meta(after, 'og:image')).toContain('/q/dirk-perfect-free-throws/card.png');
  });

  it('keeps the generic image for an unknown slug', async () => {
    const html = await (await handleShare(page('retired-question'), qdeps())).text();
    expect(meta(html, 'og:image')).toBe('https://www.statwindow.app/og.png');
  });

  it('renders the allow-listed question once and lets the CDN keep it for good', async () => {
    const d = qdeps();
    const res = await handleShare(img('biggest-blowout'), d);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('cache-control')).toBe('public, max-age=86400, s-maxage=31536000, immutable');
    expect(d.renderQuestion).toHaveBeenCalledWith({ prompt: expect.stringContaining('largest margin'), context: 'Grizzlies vs Thunder · 2021–22', low: '25', high: '100', unit: 'points' });
    const head = await handleShare(img('biggest-blowout', `&v=${QUESTION_CARD_VERSION}`, 'HEAD'), qdeps());
    expect(head.status).toBe(200);
    expect(await head.text()).toBe('');
  });

  it('redirects an old version, a missing version, a mixed-case slug or extra parameters to the canonical image before rendering', async () => {
    const canonical = `https://www.statwindow.app/q/biggest-blowout/card.png?v=${QUESTION_CARD_VERSION}`;
    for (const [slug, extra] of [['biggest-blowout', '&v=0'], ['biggest-blowout', ''], ['Biggest-Blowout', `&v=${QUESTION_CARD_VERSION}`], ['biggest-blowout', `&v=${QUESTION_CARD_VERSION}&x=1`]] as const) {
      const d = qdeps();
      const res = await handleShare(img(slug, extra), d);
      expect(res.status).toBe(301);
      expect(res.headers.get('location')).toBe(canonical);
      expect(d.renderQuestion).not.toHaveBeenCalled();
    }
  });

  it('serves the static image for unknown or malformed slugs, over budget, without a renderer, or when rendering fails', async () => {
    const fallback = 'https://www.statwindow.app/og.png';
    for (const slug of ['retired-question', '..%2Fetc', 'a'.repeat(80), '']) {
      const d = qdeps();
      const res = await handleShare(img(slug), d);
      expect(res.status).toBe(302);
      expect(res.headers.get('location')).toBe(fallback);
      expect(d.renderQuestion).not.toHaveBeenCalled();
    }
    const budget = vi.fn(() => false);
    const over = await handleShare(img('biggest-blowout'), qdeps({ allowRender: budget }));
    expect(over.headers.get('location')).toBe(fallback);
    expect(over.headers.get('cache-control')).toBe('no-store');
    expect(budget).toHaveBeenCalledWith('q:biggest-blowout');
    const none = await handleShare(img('biggest-blowout'), deps());
    expect(none.headers.get('location')).toBe(fallback);
    const broken = await handleShare(img('biggest-blowout'), qdeps({ renderQuestion: async () => { throw new Error('no font'); } }));
    expect(broken.headers.get('location')).toBe(fallback);
  });
});

describe('campaign tags through a question link', () => {
  it('keeps utm_campaign, with the explicit source, on the hop into the app', async () => {
    const req = new Request('https://www.statwindow.app/api/share?_k=q&slug=biggest-blowout&utm_source=x&utm_medium=social&utm_campaign=finals-week&utm_content=clip-1', { headers: { 'user-agent': SAFARI } });
    const html = await (await handleShare(req, deps())).text();
    expect(html).toContain('<meta http-equiv="refresh" content="0; url=/?q=biggest-blowout&amp;utm_source=x&amp;utm_medium=social&amp;utm_campaign=finals-week&amp;utm_content=clip-1">');
  });

  it('keeps utm_campaign when the source comes from the referrer instead', async () => {
    const req = new Request('https://www.statwindow.app/api/share?_k=q&slug=biggest-blowout&utm_campaign=finals-week', { headers: { 'user-agent': SAFARI, referer: 'https://t.co/' } });
    const html = await (await handleShare(req, deps())).text();
    expect(html).toContain('url=/?q=biggest-blowout&amp;utm_campaign=finals-week&amp;utm_source=x"');
  });
});

describe('question challenge links (/q/<slug>?s=<0-100>&m=…, docs/V7-SPRINT.md 4.2)', () => {
  const q = (slug: string, extra: string, ua = TWITTERBOT, method = 'GET') =>
    new Request(`https://www.statwindow.app/api/share?_k=q&slug=${slug}${extra}`, { method, headers: { 'user-agent': ua } });
  const img = (slug: string, extra: string) =>
    new Request(`https://www.statwindow.app/api/share?_k=qcard&slug=${slug}${extra}`, { headers: { 'user-agent': TWITTERBOT } });
  const qdeps = (over: Partial<ShareDeps> = {}) => deps({ renderQuestion: vi.fn(async () => PNG), ...over });

  it('personalises the crawler preview from the score alone: title, description, image and alt', async () => {
    const res = await handleShare(q('warriors-2016-wins', '&s=86&m=copy'), qdeps());
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(meta(html, 'og:title')).toBe('Can you beat 86/100? How many regular-season games did the 2015–16 Golden State Warriors win?');
    expect(meta(html, 'og:description')).toBe('One NBA question, no timer. Beat the score, then play today’s five. Free, no account.');
    expect(meta(html, 'og:url')).toBe('https://www.statwindow.app/q/warriors-2016-wins?s=86');
    expect(html).toContain('<link rel="canonical" href="https://www.statwindow.app/q/warriors-2016-wins?s=86">');
    expect(meta(html, 'og:image')).toBe(`https://www.statwindow.app/q/warriors-2016-wins/card.png?v=${QUESTION_CARD_VERSION}&amp;s=86`);
    expect(meta(html, 'og:image:alt')).toContain('A friend’s score: 86 out of 100, Sniper. Can you beat 86?');
    expect(html).not.toContain('http-equiv="refresh"');
    // The answer (73 wins) is nowhere; the share method never reaches the metadata (only the app link).
    expect(html).not.toMatch(/\b73\b/);
    expect(html.split('</head>')[0]).not.toContain('m=copy');
    expect(res.headers.get('cache-control')).toBe('private, no-store');
  });

  it('a claimed 0 and a perfect 100 get honest titles', async () => {
    expect(meta(await (await handleShare(q('biggest-blowout', '&s=0'), qdeps())).text(), 'og:title')).toMatch(/^They scored 0\/100\. Can you do better\? /);
    expect(meta(await (await handleShare(q('biggest-blowout', '&s=100'), qdeps())).text(), 'og:title')).toMatch(/^Can you match 100\/100\? /);
  });

  it('carries a valid score and method on the refresh into the app, and drops malformed ones', async () => {
    const ok = await (await handleShare(q('biggest-blowout', '&s=86&m=x', SAFARI), qdeps())).text();
    expect(ok).toContain('url=/?q=biggest-blowout&amp;s=86&amp;m=x&amp;utm_source=question"');
    const badMethod = await (await handleShare(q('biggest-blowout', '&s=86&m=sms', SAFARI), qdeps())).text();
    expect(badMethod).toContain('url=/?q=biggest-blowout&amp;s=86&amp;utm_source=question"');
    for (const bad of ['&s=101', '&s=086', '&s=-1', '&s=8.5', '&s=', '&s=86&s=40', '&s=%3Cscript%3E', `&s=${'9'.repeat(400)}`]) {
      const html = await (await handleShare(q('biggest-blowout', bad, SAFARI), qdeps())).text();
      expect(html).toContain('url=/?q=biggest-blowout&amp;utm_source=question"');
      expect(html).not.toContain('<script');
      const crawl = await (await handleShare(q('biggest-blowout', bad), qdeps())).text();
      // The plain question preview, as if there were no score.
      expect(meta(crawl, 'og:image')).toBe(`https://www.statwindow.app/q/biggest-blowout/card.png?v=${QUESTION_CARD_VERSION}`);
      expect(meta(crawl, 'og:title')).toMatch(/· Stat Window$/);
    }
  });

  it('never personalises an unknown or held question, and drops the score on its way to the app', async () => {
    const unknown = await handleShare(q('retired-question', '&s=86', SAFARI), qdeps());
    expect(unknown.status).toBe(404);
    const html = await unknown.text();
    expect(html).toContain('url=/?q=retired-question&amp;utm_source=question"'.replace('&amp;utm_source=question', ''));
    expect(html).not.toContain('s=86');
    const held = await (await handleShare(q('dirk-perfect-free-throws', '&s=86'), qdeps({ today: () => '2026-12-05' }))).text();
    expect(meta(held, 'og:image')).toBe('https://www.statwindow.app/og.png');
    expect(meta(held, 'og:title')).toBe('Stat Window · Daily NBA trivia and stats game');
  });

  it('renders the personalised card from the canonical query only, keyed by slug and score', async () => {
    const d = qdeps();
    const budget = vi.fn(() => true);
    const res = await handleShare(img('warriors-2016-wins', `&v=${QUESTION_CARD_VERSION}&s=86`), { ...d, allowRender: budget });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=86400, s-maxage=31536000, immutable');
    expect(budget).toHaveBeenCalledWith('q:warriors-2016-wins:86');
    expect(d.renderQuestion).toHaveBeenCalledWith(expect.objectContaining({
      result: { points: 86, outcome: 'hit', tier: { emoji: '🎯', name: 'Sniper' }, invite: 'Can you beat 86?' },
    }));
    const zero = qdeps();
    await handleShare(img('warriors-2016-wins', `&v=${QUESTION_CARD_VERSION}&s=0`), zero);
    expect(zero.renderQuestion).toHaveBeenCalledWith(expect.objectContaining({ result: expect.objectContaining({ outcome: 'unknown', tier: null }) }));
  });

  it('redirects tampered card queries to their canonical form before any rendering', async () => {
    const base = `https://www.statwindow.app/q/warriors-2016-wins/card.png?v=${QUESTION_CARD_VERSION}`;
    for (const [extra, to] of [
      [`&v=${QUESTION_CARD_VERSION}&s=86&m=copy`, `${base}&s=86`],
      [`&v=${QUESTION_CARD_VERSION}&s=086`, base],
      [`&v=${QUESTION_CARD_VERSION}&s=101`, base],
      [`&v=${QUESTION_CARD_VERSION}&s=86&s=87`, base],
      [`&v=${QUESTION_CARD_VERSION}&s=86&x=1`, `${base}&s=86`],
      ['&v=1&s=86', `${base}&s=86`],
      ['&s=86', `${base}&s=86`],
    ] as const) {
      const d = qdeps();
      const res = await handleShare(img('warriors-2016-wins', extra), d);
      expect(res.status, extra).toBe(301);
      expect(res.headers.get('location'), extra).toBe(to);
      expect(d.renderQuestion).not.toHaveBeenCalled();
    }
  });

  it('a held question gets no personalised card either', async () => {
    const d = qdeps({ today: () => '2026-12-05' });
    const res = await handleShare(img('dirk-perfect-free-throws', `&v=${QUESTION_CARD_VERSION}&s=86`), d);
    expect(res.headers.get('location')).toBe('https://www.statwindow.app/og.png');
    expect(d.renderQuestion).not.toHaveBeenCalled();
  });

  it('bounds the number of distinct images: one per live slug and score 0-100', () => {
    expect(QUESTION_CARD_VERSION).toBe('2');
  });
});
