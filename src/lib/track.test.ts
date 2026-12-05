import { describe, expect, it, vi } from 'vitest';
import { savePrivacy } from './privacy';
import { analyticsHosts, analyticsOn, diagnosticSampleRate, eventPath, isPrimaryShare, privacySignal, resumeAnalytics, setCohort, setPromoLink, setTrackSink, startAnalytics, totalBand, track, trackOnce, type TrackEvent } from './track';

describe('eventPath', () => {
  it('maps every event to a fixed, low-cardinality path with no answers or ids', () => {
    const cases: [TrackEvent, string][] = [
      [{ name: 'visit_new' }, '/e/visit/new'],
      [{ name: 'visit_return', gap: 1, age: 1 }, '/e/visit/return/gap-1/day1'],
      [{ name: 'visit_return', gap: 3, age: 7 }, '/e/visit/return/gap-2-6/day7'],
      [{ name: 'visit_return', gap: 9, age: 30 }, '/e/visit/return/gap-7plus'],
      [{ name: 'run_start', mode: 'daily' }, '/e/start/daily'],
      [{ name: 'sample_start' }, '/e/sample/start/daily'],
      [{ name: 'first_touch', sampleKey: 'local-only' }, '/e/sample/first-touch/daily'],
      [{ name: 'round_lock', sampleKey: 'local-only', round: 3, hit: false }, '/e/sample/lock/daily/r3/miss'],
      [{ name: 'run_complete', mode: 'daily', total: 274 }, '/e/complete/daily/200-299'],
      [{ name: 'share', mode: 'daily', method: 'clipboard' }, '/e/share/daily/clipboard'],
      [{ name: 'challenge_open', kind: 'past', withScore: true }, '/e/challenge-open/past/with-score'],
      [{ name: 'challenge_open', kind: 'today', withScore: true, withRounds: true }, '/e/challenge-open/today/with-score/with-rounds'],
      [{ name: 'challenge_open', kind: 'today', withScore: true, withRounds: true, viaCard: true, method: 'copy' }, '/e/challenge-open/today/with-score/with-rounds/card/m-copy'],
      [{ name: 'challenge_open', kind: 'past', withScore: false, method: 'link' }, '/e/challenge-open/past/m-link'],
      [{ name: 'scouting_open', source: 'results' }, '/e/scouting/open/results'],
      [{ name: 'weekly_open', source: 'home' }, '/e/weekly/open/home'],
      [{ name: 'weekly_share', method: 'native' }, '/e/weekly/share/native'],
      [{ name: 'practice_discover', step: 'expand' }, '/e/practice/expand/home'],
      [{ name: 'tutorial', step: 'start' }, '/e/tutorial/start'],
      [{ name: 'promo', slug: 'warriors-2016-wins', step: 'vs-open' }, '/e/q/warriors-2016-wins/vs-open'],
      [{ name: 'share', mode: 'question', method: 'clipboard' }, '/e/share/question/clipboard'],
      [{ name: 'failure', source: 'share-image' }, '/e/failure/share-image'],
      [{ name: 'race_end', result: 'tie' }, '/e/race/tie'],
      [{ name: 'rematch', step: 'open' }, '/e/rematch/open'],
      [{ name: 'final_q', target: 'best', outcome: 'made' }, '/e/final/best/made'],
      [{ name: 'final_q', target: 'none', outcome: 'done' }, '/e/final/none'],
      [{ name: 'archive', step: 'start', source: 'results' }, '/e/archive/start/results'],
      [{ name: 'tutorial', step: 'skip' }, '/e/tutorial/skip'],
      [{ name: 'tutorial', step: 'complete' }, '/e/tutorial/complete'],
    ];
    for (const [e, path] of cases) expect(eventPath(e)).toBe(path);
  });
  it('bands totals the same way as the results distribution', () => {
    expect([0, 99, 100, 399, 400, 500].map(totalBand)).toEqual(['0-99', '0-99', '100-199', '300-399', '400-500', '400-500']);
  });
});

describe('privacySignal', () => {
  it('honours Global Privacy Control and Do Not Track', () => {
    expect(privacySignal({ globalPrivacyControl: true } as unknown as Navigator)).toBe(true);
    expect(privacySignal({ doNotTrack: '1' } as unknown as Navigator)).toBe(true);
    expect(privacySignal({ doNotTrack: 'unspecified' } as unknown as Navigator)).toBe(false);
  });
});

describe('trackOnce', () => {
  const memory = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
  };
  it('counts a start once per browser, across reloads (a fresh module would re-check storage)', () => {
    const sent: string[] = [];
    setTrackSink((e) => sent.push(eventPath(e)));
    const store = memory();
    const e: TrackEvent = { name: 'run_start', mode: 'daily' };
    expect(trackOnce('start:daily:runs:2026-11-17', '2026-11-17', e, store)).toBe(true);
    expect(trackOnce('start:daily:runs:2026-11-17', '2026-11-17', e, store)).toBe(false);
    // Same key from a new page load: the in-memory guard is gone, storage still knows.
    expect(trackOnce('start:daily:runs:2026-11-17', '2026-11-17', e, { getItem: store.getItem, setItem: store.setItem })).toBe(false);
    expect(trackOnce('start:practice:practice:2026-11-15', '2026-11-17', { name: 'run_start', mode: 'practice' }, store)).toBe(true);
    expect(sent).toEqual(['/e/start/daily', '/e/start/practice']);
  });
  it('forgets keys after 14 days so storage stays small', () => {
    setTrackSink(() => {});
    const store = memory();
    trackOnce('a', '2026-11-01', { name: 'visit_new' }, store);
    trackOnce('b', '2026-11-20', { name: 'visit_new' }, store);
    expect(Object.keys(JSON.parse(store.m.get('stat-window:sent')!))).toEqual(['b']);
  });
  it('still sends once per load when storage throws', () => {
    const sent: string[] = [];
    setTrackSink((e) => sent.push(eventPath(e)));
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(trackOnce('c', '2026-11-17', { name: 'visit_new' }, broken)).toBe(true);
    expect(trackOnce('c', '2026-11-17', { name: 'visit_new' }, broken)).toBe(false);
    expect(sent).toEqual(['/e/visit/new']);
  });
});

describe('startAnalytics', () => {
  const fake = () => {
    const calls: unknown[][] = [];
    return {
      calls,
      vercel: {
        inject: ((props: unknown) => void calls.push(['inject', props])) as never,
        pageview: ((p: unknown) => void calls.push(['pageview', p])) as never,
      },
    };
  };
  const nav = {} as Navigator;
  it('sends nothing unless the build turned analytics on', () => {
    const f = fake();
    expect(startAnalytics({ enabled: false, nav, vercel: f.vercel })).toBe(false);
    expect(f.calls).toEqual([]);
  });
  it('sends nothing when the browser asks not to be tracked', () => {
    const f = fake();
    expect(startAnalytics({ enabled: true, nav: { doNotTrack: '1' } as unknown as Navigator, vercel: f.vercel })).toBe(false);
    expect(f.calls).toEqual([]);
  });
});

describe('startAnalytics wiring (simulated window)', () => {
  it('turns auto-tracking off, sends one real page view, then one virtual page view per event', () => {
    const g = globalThis as { window?: unknown };
    const had = 'window' in g;
    g.window = g.window ?? {};
    try {
      const calls: unknown[][] = [];
      const vercel = {
        inject: ((props: unknown) => void calls.push(['inject', props])) as never,
        pageview: ((p: unknown) => void calls.push(['pageview', p])) as never,
      };
      expect(startAnalytics({ enabled: true, nav: {} as Navigator, vercel })).toBe(true);
      track({ name: 'run_start', mode: 'daily' });
      const inj = calls[0]![1] as { disableAutoTrack: boolean; beforeSend: (e: { url: string }) => { url: string } };
      expect(inj.disableAutoTrack).toBe(true);
      expect(inj.beforeSend({ url: 'https://stat-window.vercel.app/?day=2026-11-16&vs=274' }).url).toBe('https://stat-window.vercel.app/');
      expect(calls.slice(1)).toEqual([
        ['pageview', { route: '/', path: '/' }],
        ['pageview', { route: '/e/start/daily', path: '/e/start/daily' }],
      ]);
    } finally {
      setTrackSink(() => {});
      if (!had) delete g.window;
    }
  });

  it('leaves the game free to mount if analytics initialization throws', () => {
    vi.stubGlobal('window', {});
    try {
      const pageview = vi.fn();
      const inject = vi.fn(() => { throw new Error('provider unavailable'); });
      expect(startAnalytics({ enabled: true, nav: {} as Navigator, vercel: { inject, pageview } })).toBe(false);
      track({ name: 'run_start', mode: 'daily' });
      expect(pageview).not.toHaveBeenCalled();
    } finally {
      setTrackSink(() => {});
      vi.unstubAllGlobals();
    }
  });
});

describe('Phase 1 analytics controls', () => {
  const vercelFake = () => {
    const calls: unknown[][] = [];
    return {
      calls,
      vercel: {
        inject: ((props: unknown) => void calls.push(['inject', props])) as never,
        pageview: ((p: unknown) => void calls.push(['pageview', p])) as never,
      },
    };
  };
  const off = { analytics: 'off', scores: 'unset', key: null, sent: [], done: [], asked: false } as const;
  const on = { analytics: 'on', scores: 'unset', key: null, sent: [], done: [], asked: false } as const;

  it('the in-app switch turns analytics off, and an explicit yes overrides GPC/DNT', () => {
    const g = globalThis as { window?: unknown };
    const had = 'window' in g;
    g.window = g.window ?? {};
    try {
      const a = vercelFake();
      expect(startAnalytics({ enabled: true, nav: {} as Navigator, vercel: a.vercel, privacy: { ...off, sent: [], done: [] } })).toBe(false);
      expect(a.calls).toEqual([]);
      const b = vercelFake();
      expect(startAnalytics({ enabled: true, nav: { globalPrivacyControl: true } as unknown as Navigator, vercel: b.vercel, privacy: { ...on, sent: [], done: [] } })).toBe(true);
    } finally {
      setTrackSink(() => {});
      if (!had) delete g.window;
    }
  });

  it('new events stay low-cardinality and carry no score, key or URL', () => {
    expect(eventPath({ name: 'failure', source: 'comparison' })).toBe('/e/failure/comparison');
    expect(eventPath({ name: 'privacy', choice: 'deleted' })).toBe('/e/privacy/deleted');
    expect(eventPath({ name: 'share', mode: 'daily', method: 'native-image' })).toBe('/e/share/daily/native-image');
  });

  it('prefixes a launch season or QA cohort, and leaves beta paths unchanged', () => {
    try {
      setCohort('s1');
      expect(eventPath({ name: 'run_start', mode: 'daily' })).toBe('/e/s1/start/daily');
      expect(eventPath({ name: 'run_complete', mode: 'daily', total: 274, cohort: 'beta' })).toBe('/e/complete/daily/200-299');
      expect(eventPath({ name: 'share', mode: 'daily', method: 'clipboard', cohort: 'qa' })).toBe('/e/qa/share/daily/clipboard');
      setCohort('qa');
      expect(eventPath({ name: 'run_start', mode: 'daily' })).toBe('/e/qa/start/daily');
      expect(eventPath({ name: 'run_start', mode: 'daily', cohort: 'beta' })).toBe('/e/qa/start/daily');
    } finally {
      setCohort('beta');
    }
    expect(eventPath({ name: 'run_start', mode: 'daily' })).toBe('/e/start/daily');
  });
});

describe('analyticsOn', () => {
  it('runs on the production host unless the build switches it off', () => {
    expect(analyticsOn(undefined, 'stat-window.vercel.app')).toBe(true);
    expect(analyticsOn('', 'stat-window.vercel.app')).toBe(true);
    expect(analyticsOn('off', 'stat-window.vercel.app')).toBe(false);
    expect(analyticsOn(' OFF ', 'stat-window.vercel.app')).toBe(false);
  });
  it('stays off on previews, local runs and CI unless the build asks for it', () => {
    expect(analyticsOn(undefined, 'stat-window-git-main-atiyk-a.vercel.app')).toBe(false);
    expect(analyticsOn(undefined, 'localhost')).toBe(false);
    expect(analyticsOn(undefined, undefined)).toBe(false);
    expect(analyticsOn('vercel', 'localhost')).toBe(true);
  });
  it('never sends from a Vercel preview or from nonpublic production deployment URLs', () => {
    const host = 'www.statwindow.app';
    expect(analyticsOn('vercel', host, undefined, 'production')).toBe(true);
    expect(analyticsOn('vercel', host, undefined, 'preview')).toBe(false);
    expect(analyticsOn('vercel', host, undefined, 'development')).toBe(false);
    expect(analyticsOn('vercel', 'stat-window-as5ub9vp8-atiyk-a.vercel.app', undefined, 'production')).toBe(false);
  });
});

describe('calendar reminder events', () => {
  it('map to fixed paths, with the cohort prefix', () => {
    expect(eventPath({ name: 'remind', method: 'ics' })).toBe('/e/remind/ics');
    expect(eventPath({ name: 'remind', method: 'google' })).toBe('/e/remind/google');
    expect(eventPath({ name: 'remind_open' })).toBe('/e/remind/open');
    try {
      setCohort('qa');
      expect(eventPath({ name: 'remind_open' })).toBe('/e/qa/remind/open');
      expect(eventPath({ name: 'remind', method: 'ics' })).toBe('/e/qa/remind/ics');
    } finally {
      setCohort('beta');
    }
  });

  it('are never sent under GPC, DNT or the in-app off switch', () => {
    const g = globalThis as { window?: unknown };
    const had = 'window' in g;
    g.window = g.window ?? {};
    const unset = { analytics: 'unset', scores: 'unset', key: null, sent: [], done: [], asked: false } as const;
    const cases: [Navigator, typeof unset | { analytics: 'off' } & Omit<typeof unset, 'analytics'>][] = [
      [{ globalPrivacyControl: true } as unknown as Navigator, unset],
      [{ doNotTrack: '1' } as unknown as Navigator, unset],
      [{} as Navigator, { ...unset, analytics: 'off' }],
    ];
    try {
      for (const [nav, privacy] of cases) {
        const calls: unknown[][] = [];
        const vercel = {
          inject: ((props: unknown) => void calls.push(['inject', props])) as never,
          pageview: ((p: unknown) => void calls.push(['pageview', p])) as never,
        };
        expect(startAnalytics({ enabled: true, nav, vercel, privacy: { ...privacy, sent: [], done: [] } })).toBe(false);
        track({ name: 'remind', method: 'ics' });
        track({ name: 'remind', method: 'google' });
        track({ name: 'remind_open' });
        expect(calls).toEqual([]);
      }
    } finally {
      setTrackSink(() => {});
      if (!had) delete g.window;
    }
  });
});

describe('opting out when localStorage writes fail (CR-3)', () => {
  it('stops events at once, though the choice could not be stored', () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => null, setItem: () => { throw new DOMException('full', 'QuotaExceededError'); } } });
    try {
      const views: string[] = [];
      const vercel = { inject: (() => {}) as never, pageview: ((o: { path: string }) => void views.push(o.path)) as never };
      expect(startAnalytics({ enabled: true, nav: {} as Navigator, vercel })).toBe(true);
      expect(savePrivacy({ analytics: 'off' }).analytics).toBe('off'); // the Privacy dialog's onChange
      track({ name: 'run_start', mode: 'daily' });
      expect(views).toEqual(['/']);
    } finally {
      setTrackSink(() => {});
      vi.unstubAllGlobals();
    }
  });
});

describe('turning analytics on in the Privacy dialog (CR-5)', () => {
  const setup = () => {
    const m = new Map<string, string>();
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } });
    const views: string[] = [];
    let injects = 0;
    const vercel = { inject: (() => void injects++) as never, pageview: ((o: { path: string }) => void views.push(o.path)) as never };
    return { views, vercel, injects: () => injects };
  };

  it('starts analytics at once when it began off under GPC/DNT', () => {
    const t = setup();
    try {
      expect(startAnalytics({ enabled: true, nav: { globalPrivacyControl: true } as unknown as Navigator, vercel: t.vercel })).toBe(false);
      expect(t.injects()).toBe(0);
      savePrivacy({ analytics: 'on' }); // the dialog's onChange
      expect(resumeAnalytics()).toBe(true);
      track({ name: 'run_start', mode: 'daily' });
      expect(t.views).toEqual(['/', '/e/start/daily']);
      // Idempotent: a second tick (or a remount) never injects twice.
      expect(resumeAnalytics()).toBe(true);
      expect(t.injects()).toBe(1);
      // And off again still stops it.
      savePrivacy({ analytics: 'off' });
      track({ name: 'run_complete', mode: 'daily', total: 100 });
      expect(t.views).toEqual(['/', '/e/start/daily']);
    } finally {
      setTrackSink(() => {});
      vi.unstubAllGlobals();
    }
  });

  it('starts after an earlier "off", but never when the build or host has analytics off', () => {
    const t = setup();
    try {
      savePrivacy({ analytics: 'off' });
      expect(startAnalytics({ enabled: false, nav: {} as Navigator, vercel: t.vercel })).toBe(false);
      savePrivacy({ analytics: 'on' });
      expect(resumeAnalytics()).toBe(false);
      expect(t.injects()).toBe(0);
      savePrivacy({ analytics: 'off' });
      expect(startAnalytics({ enabled: true, nav: {} as Navigator, vercel: t.vercel })).toBe(false);
      expect(resumeAnalytics()).toBe(false); // still off: nothing to start
      savePrivacy({ analytics: 'on' });
      expect(resumeAnalytics()).toBe(true);
      expect(t.injects()).toBe(1);
    } finally {
      setTrackSink(() => {});
      vi.unstubAllGlobals();
    }
  });
});

describe('analytics host allow-list (A-1, VITE_ANALYTICS_HOSTS)', () => {
  it('defaults to the exact branded and legacy production hosts', () => {
    const expected = ['www.statwindow.app', 'statwindow.app', 'stat-window.vercel.app'];
    expect(analyticsHosts(undefined)).toEqual(expected);
    expect(analyticsHosts(' , ')).toEqual(expected);
    for (const host of expected) expect(analyticsOn(undefined, host)).toBe(true);
    expect(analyticsOn('off', 'www.statwindow.app')).toBe(false);
    expect(analyticsOn(undefined, 'preview.statwindow.app')).toBe(false);
  });
  it('takes a comma-separated list of exact hostnames, so a new domain needs no code change', () => {
    const hosts = analyticsHosts(' StatWindow.example , stat-window.vercel.app,');
    expect(hosts).toEqual(['statwindow.example', 'stat-window.vercel.app']);
    expect(analyticsOn(undefined, 'statwindow.example', hosts)).toBe(true);
    expect(analyticsOn(undefined, 'STATWINDOW.example', hosts)).toBe(true);
    expect(analyticsOn(undefined, 'stat-window.vercel.app', hosts)).toBe(true);
    expect(analyticsOn('off', 'statwindow.example', hosts)).toBe(false);
    // Exact match only: previews, subdomains and look-alikes stay off.
    expect(analyticsOn(undefined, 'www.statwindow.example', hosts)).toBe(false);
    expect(analyticsOn(undefined, 'stat-window-git-main-atiyk-a.vercel.app', hosts)).toBe(false);
    expect(analyticsOn(undefined, 'localhost', hosts)).toBe(false);
  });
  it('ignores entries that are not plain hostnames', () => {
    expect(analyticsHosts('https://statwindow.example/,*.vercel.app,statwindow.example')).toEqual(['statwindow.example']);
    expect(analyticsHosts('*')).toEqual(analyticsHosts(undefined));
  });
});

describe('isPrimaryShare', () => {
  it('counts the image share, text share and desktop copy, and nothing secondary', () => {
    expect(['native', 'native-image', 'clipboard'].every((m) => isPrimaryShare(m as never))).toBe(true);
    expect(['native-story', 'x', 'link-copied', 'image-saved', 'story-saved', 'cancelled', 'failed'].some((m) => isPrimaryShare(m as never))).toBe(false);
  });
});

describe('growth sprint events', () => {
  it('map to fixed paths that do not collide with the start and completion prefixes', () => {
    setCohort('beta');
    const cases: [TrackEvent, string][] = [
      [{ name: 'home', step: 'view', who: 'new' }, '/e/home/view/new'],
      [{ name: 'home', step: 'play', who: 'return' }, '/e/home/play/return'],
      [{ name: 'warmup', where: 'home', step: 'start' }, '/e/warmup/home/start'],
      [{ name: 'warmup', where: 'link', step: 'invalid' }, '/e/warmup/link/invalid'],
      [{ name: 'warmup', where: 'link', step: 'skip' }, '/e/warmup/link/skip'],
      [{ name: 'results_view', mode: 'challenge' }, '/e/results/challenge'],
      [{ name: 'daily_return', gap: null }, '/e/return-start/daily/first'],
      [{ name: 'daily_return', gap: 1 }, '/e/return-start/daily/gap-1'],
      [{ name: 'daily_return', gap: 12 }, '/e/return-start/daily/gap-7plus'],
    ];
    for (const [e, path] of cases) {
      expect(eventPath(e)).toBe(path);
      expect(path.startsWith('/e/start/') || path.startsWith('/e/complete/')).toBe(false);
    }
    setCohort('s1');
    expect(eventPath({ name: 'home', step: 'view', who: 'new' })).toBe('/e/s1/home/view/new');
    setCohort('qa');
    expect(eventPath({ name: 'warmup', where: 'home', step: 'play', cohort: 's1' })).toBe('/e/qa/warmup/home/play');
    setCohort('beta');
  });

  it('reads the diagnostics sampling rate from the build, defaulting to every start', () => {
    expect(diagnosticSampleRate(undefined)).toBe(1);
    expect(diagnosticSampleRate('')).toBe(1);
    expect(diagnosticSampleRate('0.25')).toBe(0.25);
    expect(diagnosticSampleRate('0')).toBe(0);
    for (const bad of ['2', '-1', 'ten', 'NaN']) expect(diagnosticSampleRate(bad)).toBe(1);
  });
});

describe('campaign and promo-question events (Growth V2)', () => {
  it('map to bounded paths: allow-listed campaign ids or other, allow-listed promo slugs', () => {
    setCohort('beta');
    expect(eventPath({ name: 'campaign', id: 'x-launch', step: 'landing' })).toBe('/e/campaign/x-launch/landing');
    expect(eventPath({ name: 'campaign', id: 'other', step: 'start' })).toBe('/e/campaign/other/start');
    // An id that is not on the allow-list can never become a path segment.
    expect(eventPath({ name: 'campaign', id: 'Private Person', step: 'complete' })).toBe('/e/campaign/other/complete');
    expect(eventPath({ name: 'promo', slug: 'biggest-blowout', step: 'open' })).toBe('/e/q/biggest-blowout/open');
    expect(eventPath({ name: 'promo', slug: '../a?b', step: 'start' })).toBe('/e/q/invalid/start');
    setCohort('s1');
    expect(eventPath({ name: 'promo', slug: 'biggest-blowout', step: 'complete' })).toBe('/e/s1/q/biggest-blowout/complete');
    expect(eventPath({ name: 'campaign', id: 'tiktok-1', step: 'start' })).toBe('/e/s1/campaign/tiktok-1/start');
    setCohort('beta');
  });

  const withWindow = (search: string, run: (paths: () => string[]) => void) => {
    const data = new Map<string, string>();
    const sessionStorage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    vi.stubGlobal('window', {
      location: { search, origin: 'https://www.statwindow.app' },
      performance: { getEntriesByType: () => [{ type: 'navigate' }] },
      sessionStorage,
    });
    vi.stubGlobal('document', { referrer: '' });
    const calls: string[] = [];
    const vercel = { inject: (() => undefined) as never, pageview: ((p: { path: string }) => void calls.push(p.path)) as never };
    try {
      expect(startAnalytics({ enabled: true, nav: {} as Navigator, vercel, privacy: { analytics: 'on', scores: 'unset', key: null, sent: [], done: [], asked: false } })).toBe(true);
      run(() => calls);
    } finally {
      setPromoLink(null);
      setTrackSink(() => {});
      vi.unstubAllGlobals();
    }
  };

  it('a tagged arrival lands once and credits daily and challenge starts and finishes, never practice', () => {
    withWindow('?utm_source=x&utm_campaign=x-launch', (paths) => {
      expect(paths()).toEqual(['/', '/e/referral/x/landing', '/e/campaign/x-launch/landing']);
      track({ name: 'run_start', mode: 'practice' });
      track({ name: 'run_start', mode: 'daily' });
      track({ name: 'run_complete', mode: 'daily', total: 250 });
      expect(paths().slice(3)).toEqual([
        '/e/start/practice',
        '/e/start/daily', '/e/referral/x/start', '/e/campaign/x-launch/start',
        '/e/complete/daily/200-299', '/e/referral/x/complete', '/e/campaign/x-launch/complete',
      ]);
    });
  });

  it('an unknown campaign is counted as other and its raw value is never sent', () => {
    withWindow('?utm_campaign=jane-doe-private', (paths) => {
      expect(paths()).toEqual(['/', '/e/campaign/other/landing']);
      expect(paths().join(' ')).not.toContain('jane');
    });
  });

  it('a question link counts its own open, reveal and the daily start it leads to, once', () => {
    withWindow('?q=biggest-blowout&utm_source=question', (paths) => {
      setPromoLink('biggest-blowout');
      track({ name: 'warmup', where: 'link', step: 'open' });
      track({ name: 'warmup', where: 'link', step: 'start' });
      track({ name: 'warmup', where: 'link', step: 'complete' });
      track({ name: 'warmup', where: 'link', step: 'play' });
      track({ name: 'run_start', mode: 'daily' });
      track({ name: 'run_start', mode: 'challenge' });
      expect(paths().filter((p) => p.startsWith('/e/q/'))).toEqual(['/e/q/biggest-blowout/open', '/e/q/biggest-blowout/complete', '/e/q/biggest-blowout/start']);
    });
  });

  it('home warm-up events and a cleared or malformed promo link send no per-question event', () => {
    withWindow('', (paths) => {
      track({ name: 'warmup', where: 'home', step: 'complete' });
      setPromoLink('Not A Slug!');
      track({ name: 'warmup', where: 'link', step: 'open' });
      setPromoLink('biggest-blowout');
      setPromoLink(null);
      track({ name: 'run_start', mode: 'daily' });
      expect(paths().filter((p) => p.startsWith('/e/q/'))).toEqual([]);
    });
  });

  it('turning play counts off clears the campaign with the referral channel', () => {
    withWindow('?utm_campaign=reddit-nba', (paths) => {
      savePrivacy({ analytics: 'off', scores: 'unset', key: null, sent: [], done: [], asked: false });
      track({ name: 'run_start', mode: 'daily' });
      savePrivacy({ analytics: 'on', scores: 'unset', key: null, sent: [], done: [], asked: false });
      track({ name: 'run_start', mode: 'daily' });
      expect(paths()).toEqual(['/', '/e/campaign/reddit-nba/landing', '/e/start/daily']);
    });
  });
});
