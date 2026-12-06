import { afterEach, describe, expect, it, vi } from 'vitest';
import { setPromoLink, setTrackSink, startAnalytics, track } from './track';

// V7 question challenges (docs/V7-SPRINT.md 4.1): the sink adds `vs-start` to the first official
// daily start that follows a counted `vs-open` in the same page, once.
describe('question challenge steps in the analytics sink', () => {
  afterEach(() => {
    setPromoLink(null);
    setTrackSink(() => {});
    vi.unstubAllGlobals();
  });

  const start = () => {
    const data = new Map<string, string>();
    const sessionStorage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    vi.stubGlobal('window', { location: { search: '?q=biggest-blowout&s=86', origin: 'https://www.statwindow.app' }, performance: { getEntriesByType: () => [{ type: 'navigate' }] }, sessionStorage });
    vi.stubGlobal('document', { referrer: '' });
    const calls: string[] = [];
    const vercel = { inject: (() => undefined) as never, pageview: ((p: { path: string }) => void calls.push(p.path)) as never };
    expect(startAnalytics({ enabled: true, nav: {} as Navigator, vercel, privacy: { analytics: 'on', scores: 'unset', key: null, sent: [], done: [], asked: false } })).toBe(true);
    return () => calls.filter((p) => p.startsWith('/e/q/'));
  };

  it('a recipient who opened a challenge and then starts today’s daily counts vs-start once', () => {
    const paths = start();
    setPromoLink('biggest-blowout');
    track({ name: 'promo', slug: 'biggest-blowout', step: 'vs-open' });
    track({ name: 'promo', slug: 'biggest-blowout', step: 'vs-complete' });
    track({ name: 'run_start', mode: 'challenge' });
    track({ name: 'run_start', mode: 'daily' });
    track({ name: 'run_start', mode: 'daily' });
    expect(paths()).toEqual([
      '/e/q/biggest-blowout/vs-open', '/e/q/biggest-blowout/vs-complete',
      '/e/q/biggest-blowout/start', '/e/q/biggest-blowout/vs-start',
    ]);
  });

  it('without a challenge, a question link’s daily start is not a vs-start', () => {
    const paths = start();
    setPromoLink('biggest-blowout');
    track({ name: 'promo', slug: 'biggest-blowout', step: 'share' });
    track({ name: 'run_start', mode: 'daily' });
    expect(paths()).toEqual(['/e/q/biggest-blowout/share', '/e/q/biggest-blowout/start']);
  });
});
