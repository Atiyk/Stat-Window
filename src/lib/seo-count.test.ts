import { describe, expect, it } from 'vitest';
import { PRODUCTION_HOSTS } from './site';
import { PRIVACY_KEY } from './privacy';
import { LAUNCH_DAY } from '../engine/launch-config';
import { currentSeason } from '../engine/season';
import { puzzleDay } from '../engine/daily';

/**
 * public/seo-count.js is a plain same-origin module served to the static SEO pages (docs/MEASUREMENT.md,
 * "SEO page views"). It cannot import from src, so these tests hold it to the app's own gating rules.
 */
type Env = { host: string; pathname: string; search?: string; privacy?: string | null; qa?: string | null; gpc?: boolean; dnt?: string | null };
type Mod = {
  SEO_HOSTS: readonly string[];
  SEO_PAGES: Readonly<Record<string, string>>;
  SEO_COHORT: string;
  PRIVACY_KEY: string;
  seoPage(pathname: string): string | null;
  seoCountPath(env: Env): string | null;
  startSeoCount(win: unknown): boolean;
};
const path = '../../public/seo-count.js';
const m = (await import(/* @vite-ignore */ path as string)) as Mod;

const prod = { host: 'www.statwindow.app', pathname: '/nba-finals-trivia.html' };

describe('seo-count gating and paths', () => {
  it('uses the same production hosts, privacy key and season cohort as the app', () => {
    expect([...m.SEO_HOSTS]).toEqual([...PRODUCTION_HOSTS]);
    expect(m.PRIVACY_KEY).toBe(PRIVACY_KEY);
    expect(m.SEO_COHORT).toBe(currentSeason(puzzleDay(new Date()), { launchDay: LAUNCH_DAY ?? undefined } as never));
  });

  it('maps only the five allow-listed pages', () => {
    expect(Object.values(m.SEO_PAGES).sort()).toEqual(['finals', 'history', 'how-to-play', 'nba-trivia', 'stats']);
    expect(m.seoPage('/nba-trivia.html')).toBe('nba-trivia');
    expect(m.seoPage('/basketball-stats-quiz.html')).toBe('stats');
    for (const p of ['/', '/privacy.html', '/nba-trivia', '/NBA-trivia.html', '/nba-trivia.html/x', '/q/abc']) expect(m.seoPage(p), p).toBeNull();
  });

  it('counts a production view under a fixed path with no query or identifiers', () => {
    expect(m.seoCountPath({ ...prod, search: '?utm_source=x&id=123' })).toBe('/e/s1/seo/finals/view');
    expect(m.seoCountPath({ host: 'statwindow.app', pathname: '/how-to-play.html' })).toBe('/e/s1/seo/how-to-play/view');
    expect(m.seoCountPath({ host: 'stat-window.vercel.app', pathname: '/nba-history-quiz.html' })).toBe('/e/s1/seo/history/view');
  });

  it('sends nothing off the exact production hosts or on other pages', () => {
    for (const host of ['localhost', '127.0.0.1', 'stat-window-git-x.vercel.app', 'statwindow.app.evil.com', ''])
      expect(m.seoCountPath({ ...prod, host }), host).toBeNull();
    expect(m.seoCountPath({ ...prod, host: 'WWW.STATWINDOW.APP' })).toBe('/e/s1/seo/finals/view');
    expect(m.seoCountPath({ ...prod, pathname: '/privacy.html' })).toBeNull();
  });

  it('respects GPC, DNT and the in-app analytics choice exactly as analyticsAllowed does', () => {
    const on = JSON.stringify({ analytics: 'on' });
    const off = JSON.stringify({ analytics: 'off' });
    expect(m.seoCountPath({ ...prod, gpc: true })).toBeNull();
    expect(m.seoCountPath({ ...prod, dnt: '1' })).toBeNull();
    expect(m.seoCountPath({ ...prod, dnt: '0' })).toBe('/e/s1/seo/finals/view');
    expect(m.seoCountPath({ ...prod, privacy: off })).toBeNull();
    // An explicit "on" in the app overrides GPC/DNT; an unreadable record counts as unset.
    expect(m.seoCountPath({ ...prod, privacy: on, gpc: true })).toBe('/e/s1/seo/finals/view');
    expect(m.seoCountPath({ ...prod, privacy: '{bad', gpc: true })).toBeNull();
    expect(m.seoCountPath({ ...prod, privacy: JSON.stringify({ analytics: 'maybe' }) })).toBe('/e/s1/seo/finals/view');
  });

  it('files QA browsers under the qa prefix, like the app', () => {
    expect(m.seoCountPath({ ...prod, qa: '1' })).toBe('/e/qa/seo/finals/view');
    expect(m.seoCountPath({ ...prod, search: '?qa=1' })).toBe('/e/qa/seo/finals/view');
    expect(m.seoCountPath({ ...prod, qa: '0' })).toBe('/e/s1/seo/finals/view');
  });
});

describe('startSeoCount', () => {
  function fakeWindow(opts: { host?: string; pathname?: string; search?: string; referrer?: string; privacy?: string | null; gpc?: boolean } = {}) {
    const store = new Map<string, string>();
    if (opts.privacy) store.set(PRIVACY_KEY, opts.privacy);
    const appended: { src: string; defer: boolean; dataset: Record<string, string> }[] = [];
    const win: Record<string, unknown> = {
      location: { hostname: opts.host ?? 'www.statwindow.app', pathname: opts.pathname ?? '/nba-trivia.html', search: opts.search ?? '', origin: 'https://www.statwindow.app' },
      navigator: { globalPrivacyControl: opts.gpc ?? false, doNotTrack: null },
      localStorage: { getItem: (k: string) => store.get(k) ?? null },
      document: {
        referrer: opts.referrer ?? '',
        head: { querySelector: () => null, appendChild: (s: { src: string; defer: boolean; dataset: Record<string, string> }) => appended.push(s) },
        createElement: () => ({ src: '', defer: false, dataset: {} }),
      },
    };
    return { win, appended, store, queue: () => (win.vaq ?? []) as unknown[][] };
  }

  it('does nothing on localhost', () => {
    const f = fakeWindow({ host: 'localhost' });
    expect(m.startSeoCount(f.win)).toBe(false);
    expect(f.appended).toHaveLength(0);
    expect(f.win.va).toBeUndefined();
  });

  it('loads the same-origin Vercel script with auto page views off and queues one view', () => {
    const f = fakeWindow({ search: '?utm_source=guide' });
    expect(m.startSeoCount(f.win)).toBe(true);
    expect(f.appended).toEqual([{ src: '/_vercel/insights/script.js', defer: true, dataset: { disableAutoTrack: '1' } }]);
    const q = f.queue();
    expect(q.map((c) => c[0])).toEqual(['beforeSend', 'pageview']);
    expect(q[1]![1]).toEqual({ route: '/e/s1/seo/nba-trivia/view', path: '/e/s1/seo/nba-trivia/view' });
    const beforeSend = q[0]![1] as (e: { type: string; url: string }) => unknown;
    expect(beforeSend({ type: 'pageview', url: 'https://www.statwindow.app/e/s1/seo/nba-trivia/view?utm_source=guide#x' }))
      .toEqual({ type: 'pageview', url: 'https://www.statwindow.app/e/s1/seo/nba-trivia/view' });
    expect(beforeSend({ type: 'pageview', url: 'not a url' })).toBeNull();
    // A choice made after the view was queued still stops it.
    f.store.set(PRIVACY_KEY, JSON.stringify({ analytics: 'off' }));
    expect(beforeSend({ type: 'pageview', url: 'https://www.statwindow.app/x' })).toBeNull();
  });

  it('drops the first referrer-bearing attempt from an external referrer and sends the view once more', () => {
    const f = fakeWindow({ referrer: 'https://www.google.com/' });
    expect(m.startSeoCount(f.win)).toBe(true);
    const q = f.queue();
    expect(q.map((c) => c[0])).toEqual(['beforeSend', 'pageview', 'pageview']);
    const beforeSend = q[0]![1] as (e: { type: string; url: string }) => unknown;
    const e = { type: 'pageview', url: 'https://www.statwindow.app/e/s1/seo/nba-trivia/view' };
    expect(beforeSend(e)).toBeNull();
    expect(beforeSend(e)).toEqual(e);
  });

  it('respects GPC and the stored opt-out', () => {
    for (const f of [fakeWindow({ gpc: true }), fakeWindow({ privacy: JSON.stringify({ analytics: 'off' }) })]) {
      expect(m.startSeoCount(f.win)).toBe(false);
      expect(f.appended).toHaveLength(0);
    }
  });
});
