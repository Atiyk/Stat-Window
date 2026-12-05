/**
 * Campaign attribution (Growth & Distribution V2, workstream E owns this file).
 *
 * Shared interface, fixed before concurrent work: a campaign is an allow-listed, bounded id
 * carried in `utm_campaign` (lowercase letters, digits and hyphens, at most 40 characters).
 * Only ids in CAMPAIGNS are ever sent to analytics; anything else counts as `other`, so a
 * hand-typed or hostile tag can never create a new analytics path. Never put personal data,
 * handles of private people, or free text in an id.
 *
 * Events: `/e/campaign/<id|other>/<landing|start|complete>` (docs/MEASUREMENT.md, "Campaigns").
 * The tab remembers the campaign for the rest of the Eastern puzzle day with the same rules as
 * the referral channel (src/lib/referral.ts): reloads, history restores and untagged internal
 * navigation keep it; a new tagged arrival replaces it; a new source without a campaign, an
 * external arrival, a new day or another cohort clears it.
 */
import { puzzleDay } from '../engine/daily';

export type Campaign = {
  /** Public, permanent id used in `utm_campaign`. */
  readonly id: string;
  /** Short internal note (never sent anywhere). */
  readonly note: string;
};

export const CAMPAIGN_ID = /^[a-z0-9]+(?:-[a-z0-9]+){0,6}$/;

/**
 * Generic ids the owner can put on links today. Add an id here (and redeploy) before using it
 * in a post; until then its arrivals count as `other`. Retire ids by leaving them in place.
 */
export const CAMPAIGNS: readonly Campaign[] = [
  { id: 'organic', note: 'The default tag in docs/MEASUREMENT.md link examples (earlier links carry it).' },
  { id: 'x-launch', note: 'Launch posts on X.' },
  { id: 'x-1', note: 'A later X post or thread.' },
  { id: 'reddit-nba', note: 'A post or comment in an NBA subreddit.' },
  { id: 'reddit-1', note: 'Another Reddit post.' },
  { id: 'threads-1', note: 'A Threads post.' },
  { id: 'bluesky-1', note: 'A Bluesky post.' },
  { id: 'tiktok-1', note: 'A TikTok video.' },
  { id: 'instagram-1', note: 'An Instagram post, reel or story link.' },
  { id: 'youtube-1', note: 'A YouTube video or Short.' },
  { id: 'creator-1', note: 'The first creator collaboration.' },
  { id: 'creator-2', note: 'A second creator collaboration.' },
  { id: 'discord-1', note: 'A Discord server post.' },
  { id: 'groupchat-1', note: 'Links handed out for group chats.' },
  { id: 'directory-1', note: 'A daily-games directory listing.' },
  { id: 'newsletter-1', note: 'A newsletter mention.' },
  // V6: fixed platform-by-placement ids, seeded once so a post never needs a code edit. Per-post
  // identity comes from the question slug (/e/q/<slug>/...), not from a per-post campaign id.
  { id: 'ig-bio', note: 'Instagram profile link.' },
  { id: 'ig-story', note: 'Instagram story link sticker.' },
  { id: 'tt-bio', note: 'TikTok profile link.' },
  { id: 'yt-short', note: 'YouTube Short description or pinned comment.' },
  { id: 'x-post', note: 'An X post.' },
  { id: 'x-reply', note: 'An X reply.' },
  { id: 'threads-post', note: 'A Threads post.' },
  { id: 'bsky-post', note: 'A Bluesky post.' },
  { id: 'reddit-post', note: 'A Reddit post.' },
  { id: 'reddit-comment', note: 'A Reddit comment.' },
  { id: 'dm', note: 'A direct message or group chat.' },
  // V6: one id per static SEO page, for its play links (the SEO workstream tags its links).
  { id: 'seo-nba-trivia', note: 'NBA trivia SEO page.' },
  { id: 'seo-finals', note: 'NBA Finals trivia SEO page.' },
  { id: 'seo-history', note: 'NBA history SEO page.' },
  { id: 'seo-stats', note: 'NBA stats SEO page.' },
  { id: 'seo-how-to-play', note: 'How to play page.' },
];

/** Hard cap on CAMPAIGNS (unit-tested), so the analytics path count stays bounded: (32 + other) x 3 = 99 paths per cohort. */
export const MAX_CAMPAIGNS = 32;
export const CAMPAIGN_STEPS = ['landing', 'start', 'complete'] as const;
export type CampaignStep = typeof CAMPAIGN_STEPS[number];

const known = new Set(CAMPAIGNS.map((c) => c.id));

/** The allow-listed campaign id in a query string, `other` for an unknown well-formed or malformed tag, or null when there is none (a blank tag counts as none). */
export function campaignOf(search: string): string | null {
  const raw = new URLSearchParams(search).get('utm_campaign');
  if (raw === null) return null;
  const id = raw.trim().toLowerCase();
  if (id === '') return null;
  return known.has(id) ? id : 'other';
}

/** Every path a campaign event can take (before a cohort prefix). */
export function campaignPaths(): string[] {
  return [...CAMPAIGNS.map((c) => c.id), 'other'].flatMap((id) => CAMPAIGN_STEPS.map((s) => `/e/campaign/${id}/${s}`));
}

export type CampaignScope = 'beta' | 's1' | 'qa';
type SessionStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const scopes: readonly CampaignScope[] = ['beta', 's1', 'qa'];
const key = (scope: CampaignScope) => 'stat-window:campaign:' + scope;
let session: { scope: CampaignScope; day: string; campaign: string } | null = null;

function sessionStore(): SessionStore | null {
  try { return typeof window === 'undefined' ? null : window.sessionStorage ?? null; }
  catch { return null; }
}

export function clearCampaignSession(store = sessionStore()): void {
  session = null;
  for (const scope of scopes) {
    try { store?.removeItem(key(scope)); } catch { /* storage may be blocked */ }
  }
}

export function readCampaignSession(scope: CampaignScope, day = puzzleDay(new Date()), store = sessionStore()): string | null {
  if (session && session.day !== day) clearCampaignSession(store);
  return session?.scope === scope ? session.campaign : null;
}

export function initCampaignSession(
  scope: CampaignScope,
  search: string,
  referrer: string,
  origin: string,
  store = sessionStore(),
  day = puzzleDay(new Date()),
  restoring = false,
): { campaign: string | null; landing: boolean } {
  const fresh = campaignOf(search);
  const explicit = fresh !== null || new URLSearchParams(search).has('utm_source');
  let external = false;
  if (referrer) {
    try { external = new URL(referrer).origin !== origin; } catch { external = true; }
  }
  const landing = fresh !== null && !restoring;
  let campaign = landing ? fresh : null;
  if (!landing && (fresh !== null || (!explicit && !external))) {
    try {
      const saved = store?.getItem(key(scope));
      const prefix = `${day}:`;
      const candidate = saved?.startsWith(prefix) ? saved.slice(prefix.length) : undefined;
      if (candidate && (candidate === 'other' || known.has(candidate))) campaign = candidate;
    } catch { /* storage may be blocked */ }
  }
  session = campaign ? { scope, day, campaign } : null;
  for (const other of scopes) {
    try {
      if (other !== scope || !campaign) store?.removeItem(key(other));
      else store?.setItem(key(scope), `${day}:${campaign}`);
    } catch { /* no optional storage dependency */ }
  }
  return { campaign, landing };
}

export function beginCampaignSession(scope: CampaignScope): { campaign: string | null; landing: boolean } {
  try {
    const navigation = window.performance?.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const restoring = navigation?.type === 'reload' || navigation?.type === 'back_forward';
    return initCampaignSession(scope, window.location.search, document.referrer, window.location.origin,
      sessionStore(), puzzleDay(new Date()), restoring);
  } catch { session = null; return { campaign: null, landing: false }; }
}
