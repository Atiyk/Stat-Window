import { puzzleDay } from '../engine/daily';

/** Fixed, coarse attribution. Never send a query value, host, path, ID or free text. */
const aliases = {
  x: 'x', twitter: 'x', threads: 'threads', reddit: 'reddit',
  playlin: 'playlin', alldle: 'alldle', listdle: 'directory',
  directory: 'directory', 'daily-games-to-play': 'directory', dlegames: 'directory',
  email: 'email', newsletter: 'email', creator: 'creator',
  groupchat: 'groupchat', discord: 'groupchat', whatsapp: 'groupchat',
  embed: 'embed', google: 'search', bing: 'search', search: 'search',
  tiktok: 'video', youtube: 'video', instagram: 'video',
  'how-to-play': 'guide', producthunt: 'launch', hackernews: 'launch',
  facebook: 'facebook', fb: 'facebook', bluesky: 'bluesky', foundplay: 'foundplay',
  /** The calendar reminder's own link (`?from=calendar`) or an explicit tag. */
  calendar: 'reminder', reminder: 'reminder',
  /** Standalone question links shared as posts (`/q/<slug>?utm_source=question`). */
  question: 'question',
  /** Channel names as tags: what the /q and /c server hops write into utm_source. */
  video: 'video', guide: 'guide', launch: 'launch',
} as const;
export type ReferralChannel = typeof aliases[keyof typeof aliases];
/** Every channel, once. Each is also its own tag, so a server hop can pass it on as utm_source. */
export const REFERRAL_CHANNELS = [...new Set(Object.values(aliases))] as readonly ReferralChannel[];

const referrers: Readonly<Record<string, ReferralChannel>> = {
  'x.com': 'x', 'twitter.com': 'x', 't.co': 'x',
  'threads.com': 'threads', 'threads.net': 'threads', 'l.threads.com': 'threads', 'l.threads.net': 'threads',
  'reddit.com': 'reddit', 'old.reddit.com': 'reddit', 'redd.it': 'reddit',
  'playlin.io': 'playlin', 'alldle.net': 'alldle', 'listdle.com': 'directory',
  'dailygamestoplay.com': 'directory', 'dlegames.gg': 'directory', 'dles.gg': 'directory',
  'google.com': 'search', 'bing.com': 'search', 'duckduckgo.com': 'search',
  'youtube.com': 'video', 'tiktok.com': 'video', 'instagram.com': 'video',
  'discord.com': 'groupchat', 'producthunt.com': 'launch', 'news.ycombinator.com': 'launch',
  // Mobile and in-app link shims (exact hosts only).
  'l.instagram.com': 'video', 'm.youtube.com': 'video', 'm.tiktok.com': 'video',
  'facebook.com': 'facebook', 'm.facebook.com': 'facebook', 'l.facebook.com': 'facebook', 'lm.facebook.com': 'facebook',
  'bsky.app': 'bluesky', 'foundplay.io': 'foundplay',
};

/**
 * In-app browsers often open links with no referrer at all. When there is neither a tag nor a
 * referrer, a few unambiguous user-agent tokens still name the app. Only the fixed channel is
 * kept; the user agent itself is never stored or sent. Tokens: Instagram (`Instagram `), TikTok
 * (`musical_ly`, `BytedanceWebview`), Facebook (`FBAN/`, `FBAV/`, `FB_IAB/`).
 */
export function inAppChannel(userAgent: string): ReferralChannel | null {
  if (/\bInstagram\s/.test(userAgent) || /musical_ly|BytedanceWebview/.test(userAgent)) return 'video';
  if (/FBAN\/|FBAV\/|FB_IAB\//.test(userAgent)) return 'facebook';
  return null;
}
function own<T extends object>(o: T, key: string): T[keyof T] | undefined {
  return Object.prototype.hasOwnProperty.call(o, key) ? o[key as keyof T] : undefined;
}
export function referralChannel(search: string, referrer: string, userAgent = ''): ReferralChannel | null {
  const params = new URLSearchParams(search);
  const source = params.get('utm_source');
  if (source !== null) return own(aliases, source.trim().toLowerCase()) ?? null;
  if (params.get('from') === 'calendar') return 'reminder';
  if (!referrer) return inAppChannel(userAgent);
  try {
    const u = new URL(referrer);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return own(referrers, u.hostname.toLowerCase().replace(/^www\./, '')) ?? null;
  } catch { return null; }
}
/** A referral lasts at most one Eastern puzzle day, within its tab and cohort. */
export type ReferralScope = 'beta' | 's1' | 'qa';
type SessionStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const scopes: readonly ReferralScope[] = ['beta', 's1', 'qa'];
const key = (scope: ReferralScope) => 'stat-window:referral:' + scope;
const channels = new Set<string>(Object.values(aliases));
let session: { scope: ReferralScope; day: string; channel: ReferralChannel } | null = null;

function sessionStore(): SessionStore | null {
  try { return typeof window === 'undefined' ? null : window.sessionStorage ?? null; }
  catch { return null; }
}

export function clearReferralSession(store = sessionStore()): void {
  session = null;
  for (const scope of scopes) {
    try { store?.removeItem(key(scope)); } catch { /* storage may be blocked */ }
  }
}

export function readReferralSession(scope: ReferralScope, day = puzzleDay(new Date()), store = sessionStore()): ReferralChannel | null {
  if (session && session.day !== day) clearReferralSession(store);
  return session?.scope === scope ? session.channel : null;
}

/** New recognized arrivals replace existing attribution. Reloads and history restores can
 * resume current-day attribution without replaying a tagged landing or renewing an old one.
 */
export function initReferralSession(
  scope: ReferralScope,
  search: string,
  referrer: string,
  origin: string,
  store = sessionStore(),
  day = puzzleDay(new Date()),
  restoring = false,
  userAgent = '',
): { channel: ReferralChannel | null; landing: boolean } {
  const fresh = referralChannel(search, referrer, userAgent);
  const explicit = new URLSearchParams(search).has('utm_source');
  let external = false;
  if (referrer) {
    try { external = new URL(referrer).origin !== origin; } catch { external = true; }
  }
  const landing = fresh !== null && !restoring;
  let channel = landing ? fresh : null;
  if (!landing && (fresh || (!explicit && !external))) {
    try {
      const saved = store?.getItem(key(scope));
      const prefix = `${day}:`;
      const candidate = saved?.startsWith(prefix) ? saved.slice(prefix.length) : undefined;
      if (candidate && channels.has(candidate)) channel = candidate as ReferralChannel;
    } catch { /* storage may be blocked */ }
  }
  session = channel ? { scope, day, channel } : null;
  for (const other of scopes) {
    try {
      if (other !== scope || !channel) store?.removeItem(key(other));
      else store?.setItem(key(scope), `${day}:${channel}`);
    } catch { /* no optional storage dependency */ }
  }
  return { channel, landing };
}

export function beginReferralSession(scope: ReferralScope): { channel: ReferralChannel | null; landing: boolean } {
  try {
    const navigation = window.performance?.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const restoring = navigation?.type === 'reload' || navigation?.type === 'back_forward';
    return initReferralSession(scope, window.location.search, document.referrer, window.location.origin,
      sessionStore(), puzzleDay(new Date()), restoring, typeof navigator === 'undefined' ? '' : navigator.userAgent);
  } catch { session = null; return { channel: null, landing: false }; }
}
