// One anonymous view count for the static guide pages (docs/MEASUREMENT.md, "SEO page views").
// Mirrors src/lib/track.ts: exact production hosts only; off under GPC/DNT unless the in-app
// analytics switch says on; off when it says off; the query is never sent; no identifiers.
// Unit-tested in src/lib/seo-count.test.ts against the app's own constants.

export const SEO_HOSTS = ['www.statwindow.app', 'statwindow.app', 'stat-window.vercel.app'];
export const SEO_PAGES = {
  '/nba-trivia.html': 'nba-trivia',
  '/nba-finals-trivia.html': 'finals',
  '/nba-history-quiz.html': 'history',
  '/basketball-stats-quiz.html': 'stats',
  '/how-to-play.html': 'how-to-play',
};
// The app's season cohort (src/engine/season.ts); the test fails if the season moves on.
export const SEO_COHORT = 's1';
export const PRIVACY_KEY = 'stat-window:privacy:v1';
const QA_KEY = 'stat-window:qa';

export function seoPage(pathname) {
  return Object.prototype.hasOwnProperty.call(SEO_PAGES, pathname) ? SEO_PAGES[pathname] : null;
}

function analyticsChoice(raw) {
  try {
    const a = JSON.parse(raw ?? 'null')?.analytics;
    return a === 'on' || a === 'off' ? a : 'unset';
  } catch {
    return 'unset';
  }
}

/** The path to count this view under, or null when nothing may be sent. */
export function seoCountPath({ host, pathname, search = '', privacy = null, qa = null, gpc = false, dnt = null }) {
  if (!SEO_HOSTS.includes(String(host).toLowerCase())) return null;
  const page = seoPage(pathname);
  if (!page) return null;
  const choice = analyticsChoice(privacy);
  const signal = gpc === true || dnt === '1';
  if (!(choice === 'on' || (choice === 'unset' && !signal))) return null;
  let isQa = qa === '1';
  try { isQa ||= new URLSearchParams(search).get('qa') === '1'; } catch { /* keep stored marker */ }
  return `/e/${isQa ? 'qa' : SEO_COHORT}/seo/${page}/view`;
}

function read(win, key) {
  try { return win.localStorage.getItem(key); } catch { return null; }
}

function env(win) {
  return {
    host: win.location.hostname,
    pathname: win.location.pathname,
    search: win.location.search,
    privacy: read(win, PRIVACY_KEY),
    qa: read(win, QA_KEY),
    gpc: win.navigator.globalPrivacyControl === true,
    dnt: win.navigator.doNotTrack ?? null,
  };
}

/** Queues one view and loads Vercel's same-origin script with automatic page views off. */
export function startSeoCount(win) {
  const path = seoCountPath(env(win));
  if (!path) return false;
  let skipFirst = false;
  try {
    const ref = win.document.referrer;
    skipFirst = !!ref && new URL(ref).origin !== win.location.origin;
  } catch {
    skipFirst = true;
  }
  if (!win.va) win.va = (...params) => { (win.vaq ||= []).push(params); };
  win.va('beforeSend', (event) => {
    // The provider attaches the inbound referrer to its first page view attempt only.
    if (skipFirst && event.type === 'pageview') { skipFirst = false; return null; }
    if (!seoCountPath(env(win))) return null;
    try {
      const u = new URL(event.url);
      return { ...event, url: `${u.origin}${u.pathname}` };
    } catch {
      return null;
    }
  });
  const src = '/_vercel/insights/script.js';
  if (!win.document.head.querySelector(`script[src="${src}"]`)) {
    const s = win.document.createElement('script');
    s.src = src;
    s.defer = true;
    s.dataset.disableAutoTrack = '1';
    win.document.head.appendChild(s);
  }
  win.va('pageview', { route: path, path });
  if (skipFirst) win.va('pageview', { route: path, path });
  return true;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  try { startSeoCount(window); } catch { /* counting must never break the page */ }
}
