/**
 * Measurement. Spec and event dictionary: docs/MEASUREMENT.md.
 *
 * Free by construction: events go to Vercel Web Analytics, which the project's
 * Hobby plan includes. Hobby has no custom events, so each event is sent as a
 * *virtual page view* on a path under `/e/…` (for example `/e/lock/r3/hit`). Counts
 * per path then show up in the Vercel dashboard's Pages list. At the Hobby limit
 * Vercel pauses collection; it never bills a Hobby team.
 *
 * On the exact production hosts below, or when a local test build sets VITE_ANALYTICS=vercel.
 * Also off when the browser sends Global Privacy Control or
 * Do Not Track. No cookies, no identifiers, no answers, no free text: every path
 * segment comes from the fixed vocabulary below.
 */
import { inject, pageview } from '@vercel/analytics';
import { analyticsAllowed, loadPrivacy, type Privacy } from './privacy';
import { PRODUCTION_HOSTS } from './site';
import type { ShareLinkMethod } from '../engine/challenge';
import { beginReferralSession, clearReferralSession, readReferralSession, type ReferralChannel } from './referral';
import { beginCampaignSession, CAMPAIGNS, clearCampaignSession, readCampaignSession, type CampaignStep } from './campaigns';

export type PlayMode = 'daily' | 'practice' | 'challenge';
/** V7: where a share action started. `question` = a standalone question result (/q/<slug>). */
export type ShareSurface = PlayMode | 'question';
export type AnalyticsCohort = 'beta' | 's1' | 'qa';
export type ChallengeOpen = 'today' | 'past' | 'future' | 'invalid';
/**
 * How a share attempt ended. None of these is a verified post: `native*` means the share
 * sheet closed with a target picked, `x` that the X composer opened, copies that the
 * clipboard accepted, saves that a download started.
 */
export type ShareMethod = 'native' | 'native-image' | 'native-story' | 'clipboard' | 'link-copied' | 'x' | 'image-saved' | 'story-saved' | 'story-cancelled' | 'failed' | 'cancelled';
/**
 * The Survival experiment's `daily-share` step counts a completed primary share: the native
 * sheet (with or without the image) or the desktop copy. Secondary shortcuts (X, Story, Copy
 * link) and cancels/failures do not count, so both arms are measured on the same action.
 */
export function isPrimaryShare(m: ShareMethod): boolean {
  return m === 'native' || m === 'native-image' || m === 'clipboard';
}
/** Which path a tap on the primary Share button took: an image file, text only, or a copy (no share sheet). */
export type ShareTapPath = 'file' | 'text' | 'copy';

export type TrackEvent = (
  /** First time this browser opens the game. */
  | { name: 'visit_new' }
  | { name: 'referral'; channel: ReferralChannel; step: 'landing' | 'start' | 'complete' }
  /** Growth V2: the tab's allow-listed `utm_campaign` (src/lib/campaigns.ts), or `other`. Sent by the sink, like referral. */
  | { name: 'campaign'; id: string; step: CampaignStep }
  /**
   * Growth V2: one promo question link (`/q/<slug>`, slug from the allow-list in src/content/promo.ts).
   * `open` and `complete` mirror warmup/link/open|complete; `start` = the official daily start that
   * followed in the same page (Play, or Skip then the home's Play). Sent by the sink only.
   */
  | { name: 'promo'; slug: string; step: PromoStep }
  /** First open on a new Eastern day by a browser seen before. gap = days since its previous visit; age = days since its first. */
  | { name: 'visit_return'; gap: number; age: number }
  | { name: 'run_start'; mode: PlayMode; diagnostics?: { key: string; day: string } }
  | { name: 'sample_start' }
  /** First bracket move and locks from the same sampled daily start. The key stays on this browser. */
  | { name: 'first_touch'; sampleKey: string }
  | { name: 'round_lock'; sampleKey: string; round: number; hit: boolean }
  | { name: 'run_complete'; mode: PlayMode; total: number }
  /** A daily run finished; days = the daily streak it leaves (counted from the daily record). */
  | { name: 'streak'; days: number }
  | { name: 'share'; mode: ShareSurface; method: ShareMethod }
  /** The primary Share button was pressed, and the path it initiated. */
  | { name: 'share_tap'; mode: PlayMode; path: ShareTapPath }
  /** method: which share action made the link (`m` on /c links, a fixed set; src/engine/challenge.ts). */
  | { name: 'challenge_open'; kind: ChallengeOpen; withScore: boolean; withRounds?: boolean; viaCard?: boolean; method?: ShareLinkMethod | null }
  /** Fixed error categories. Error text, URLs, stacks and payloads are never sent. */
  | { name: 'failure'; source: 'game' | 'comparison' | 'share-image' }
  /** A privacy choice made in the app. */
  | { name: 'privacy'; choice: 'scores-on' | 'scores-off' | 'deleted' }
  /** A calendar reminder link was tapped on the results screen (src/engine/remind.ts). */
  | { name: 'remind'; method: 'ics' | 'google' }
  /** The page was opened from the reminder event's link (?from=calendar), once per browser and puzzle day. */
  | { name: 'remind_open' }
  /** Survival (docs/SURVIVAL.md). `again` = the player pressed "Run it again". */
  | { name: 'survival_start'; source: 'cta' | 'link' | 'again' }
  | { name: 'survival_reach'; round: 5 | 10 | 15 }
  /** round = the round that ended the run (1-20); reason = outside, or inside but under the minimum. */
  | { name: 'survival_end'; round: number; reason: 'miss' | 'short' }
  | { name: 'survival_win' }
  | { name: 'survival_share'; method: ShareMethod }
  /** Home and results entry points (V5.1). Fixed vocabulary only: no scores, days or answers. */
  | { name: 'scouting_open'; source: 'home' | 'results' }
  | { name: 'weekly_open'; source: 'home' | 'results' | 'scouting' }
  | { name: 'weekly_share'; method: ShareMethod }
  /** Practice discovery on the home screen: the list was opened, or a past game was started from it. */
  | { name: 'practice_discover'; step: 'expand' | 'start' }
  /** The first-play tutorial was shown, skipped before its lock, or played through to its Play button. */
  | { name: 'tutorial'; step: 'start' | 'skip' | 'complete' }
  /**
   * Activation (growth sprint). `view`: the pregame home for today's official daily was on screen,
   * once per browser and puzzle day (the eligible-exposure denominator). `play`: its Play button
   * was pressed, once per browser and day. `who` = whether this browser had finished an official
   * daily before.
   */
  | { name: 'home'; step: 'view' | 'play'; who: 'new' | 'return' }
  /**
   * The untimed warm-up question: on the home page (`home`) or opened from a standalone question
   * link (`link`). `open`/`invalid` are link arrivals; `start` = first bracket move; `complete` =
   * answer revealed; `play` = its "Play today's game" was pressed. Once per browser, place and day.
   */
  | { name: 'warmup'; where: 'home' | 'link'; step: 'open' | 'invalid' | 'start' | 'complete' | 'play' | 'skip' }
  /** A results screen was rendered for a finished run, once per run (not the same moment as run_complete). */
  | { name: 'results_view'; mode: PlayMode }
  /**
   * An official daily started, by days since this browser last finished one: `first` (none
   * before), or the gap bucket. Once per browser and day. Next-day starts are `gap-1`.
   */
  | { name: 'daily_return'; gap: number | null }
  /**
   * V7 (docs/V7-SPRINT.md, "Analytics contract"). A friend challenge (a same-puzzle link with a
   * claimed score) was finished, and how it came out against that claim. Once per browser and run.
   */
  | { name: 'race_end'; result: 'won' | 'lost' | 'tie' }
  /**
   * V7 rematch loop. `send`: a rematch or send-back share was attempted (intent, not a post).
   * `open`: a link carrying a valid rematch token arrived. `complete`: that game was finished.
   * Once per browser, step and puzzle day. The token itself is never sent.
   */
  | { name: 'rematch'; step: 'send' | 'open' | 'complete' }
  /** V7 final question: which single objective was shown, and whether the final answer reached it. Once per run. */
  | { name: 'final_q'; target: FinalTarget; outcome: 'made' | 'missed' | 'done' }
  /** V7 archive: opened, a past game or collection started from it, or such a game finished. */
  | { name: 'archive'; step: 'open' | 'start' | 'complete'; source: 'home' | 'results' | 'link' }
  /** The one experiment: arm is per browser, step is what happened. */
  | { name: 'experiment'; arm: 'cta' | 'control'; step: 'exposed' | 'first-exposure' | 'click' | 'daily-start' | 'next-day-start' | 'daily-share' }
) & { cohort?: AnalyticsCohort };

/**
 * Steps of a standalone question link (`/e/q/<slug>/<step>`). `open`, `complete`, `start` are Growth V2.
 * V7: `share` = a share of this question's result was attempted (outcome: `share` event, mode `question`);
 * `vs-open` = the link carried a valid claimed score (a friend's question challenge); `vs-complete` =
 * that recipient revealed the answer; `vs-start` = that recipient then started today's official daily.
 */
export type PromoStep = 'open' | 'complete' | 'start' | 'share' | 'vs-open' | 'vs-complete' | 'vs-start';
/** The one final-question objective shown (V7 workstream D); `none` = plain final question. */
export type FinalTarget = 'friend' | 'best' | 'tier' | 'none';

/** Rounds 1-4, 5-8 … so the end of a run lands in one of five rows. */
export function survivalBand(round: number): string {
  const lo = Math.floor((Math.min(20, Math.max(1, round)) - 1) / 4) * 4 + 1;
  return `r${lo}-${lo + 3}`;
}

/** Coarse buckets keep the dashboard readable and avoid one path per exact value. */
export function gapBucket(days: number): string {
  if (days <= 1) return '1';
  if (days <= 6) return '2-6';
  return '7plus';
}
export function totalBand(total: number): string {
  const lo = Math.min(4, Math.floor(total / 100)) * 100;
  return lo === 400 ? '400-500' : `${lo}-${lo + 99}`;
}

/**
 * Cohort prefix: none for the public beta (so its paths stay comparable with every
 * earlier release), `/s1` once a formal launch season is live, `/qa` for QA browsers.
 */
let cohort: AnalyticsCohort = 'beta';
export function setCohort(c: AnalyticsCohort): void {
  cohort = c;
}

/** The fixed path each event is counted under. */
export function eventPath(e: TrackEvent): string {
  const p = basePath(e);
  const scope = cohort === 'qa' ? 'qa' : e.cohort ?? cohort;
  return scope === 'beta' ? p : p.replace(/^\/e\//, `/e/${scope}/`);
}

function basePath(e: TrackEvent): string {
  switch (e.name) {
    case 'referral':
      return `/e/referral/${e.channel}/${e.step}`;
    case 'campaign':
      return `/e/campaign/${CAMPAIGN_IDS.has(e.id) ? e.id : 'other'}/${e.step}`;
    case 'promo':
      return `/e/q/${PROMO_SLUG_SHAPE.test(e.slug) ? e.slug : 'invalid'}/${e.step}`;
    case 'visit_new':
      return '/e/visit/new';
    case 'visit_return': {
      // age is reported only on the two cohort days the plan asks about.
      const cohort = e.age === 1 ? '/day1' : e.age === 7 ? '/day7' : '';
      return `/e/visit/return/gap-${gapBucket(e.gap)}${cohort}`;
    }
    case 'run_start':
      return `/e/start/${e.mode}`;
    case 'sample_start':
      return '/e/sample/start/daily';
    case 'first_touch':
      return '/e/sample/first-touch/daily';
    case 'round_lock':
      return `/e/sample/lock/daily/r${e.round}/${e.hit ? 'hit' : 'miss'}`;
    case 'run_complete':
      return `/e/complete/${e.mode}/${totalBand(e.total)}`;
    case 'streak':
      return `/e/streak/daily/${gapBucket(e.days)}`;
    case 'share':
      return `/e/share/${e.mode}/${e.method}`;
    case 'share_tap':
      return `/e/tap-share/${e.mode}/${e.path}`;
    case 'challenge_open':
      return `/e/challenge-open/${e.kind}${e.withScore ? '/with-score' : ''}${e.withScore && e.withRounds ? '/with-rounds' : ''}${e.viaCard ? '/card' : ''}${e.method ? `/m-${e.method}` : ''}`;
    case 'failure':
      return `/e/failure/${e.source}`;
    case 'privacy':
      return `/e/privacy/${e.choice}`;
    case 'remind':
      return `/e/remind/${e.method}`;
    case 'remind_open':
      return '/e/remind/open';
    case 'survival_start':
      return `/e/survival/start/${e.source}`;
    case 'survival_reach':
      return `/e/survival/reach/r${e.round}`;
    case 'survival_end':
      return `/e/survival/end/${survivalBand(e.round)}/${e.reason}`;
    case 'survival_win':
      return '/e/survival/win';
    case 'survival_share':
      return `/e/survival/share/${e.method}`;
    case 'scouting_open':
      return `/e/scouting/open/${e.source}`;
    case 'weekly_open':
      return `/e/weekly/open/${e.source}`;
    case 'weekly_share':
      return `/e/weekly/share/${e.method}`;
    case 'practice_discover':
      return `/e/practice/${e.step}/home`;
    case 'tutorial':
      return `/e/tutorial/${e.step}`;
    case 'experiment':
      return `/e/x/survival-cta/${e.arm}/${e.step}`;
    case 'home':
      return `/e/home/${e.step}/${e.who}`;
    case 'warmup':
      return `/e/warmup/${e.where}/${e.step}`;
    case 'results_view':
      return `/e/results/${e.mode}`;
    case 'race_end':
      return `/e/race/${e.result}`;
    case 'rematch':
      return `/e/rematch/${e.step}`;
    case 'final_q':
      return e.target === 'none' ? '/e/final/none' : `/e/final/${e.target}/${e.outcome === 'made' ? 'made' : 'missed'}`;
    case 'archive':
      return `/e/archive/${e.step}/${e.source}`;
    case 'daily_return':
      return `/e/return-start/daily/${e.gap === null ? 'first' : `gap-${gapBucket(e.gap)}`}`;
  }
}

const CAMPAIGN_IDS = new Set(CAMPAIGNS.map((c) => c.id));
/** Same shape as PROMO_SLUG in src/content/promo.ts (kept local so this module stays content-free). */
const PROMO_SLUG_SHAPE = /^[a-z0-9]+(?:-[a-z0-9]+){0,7}$/;

/**
 * The promo question link this page was opened from (App.tsx sets it from promoBySlug, so only
 * allow-listed slugs arrive; anything else is ignored). Kept in memory for this page load only:
 * the sink adds `/e/q/<slug>/…` next to the link's warm-up events and the first fresh official
 * daily start after it, then forgets the link.
 */
let promoLink: string | null = null;
export function setPromoLink(slug: string | null): void {
  promoLink = slug !== null && slug.length <= 60 && PROMO_SLUG_SHAPE.test(slug) ? slug : null;
}

function clearAttribution(): void {
  clearReferralSession();
  clearCampaignSession();
}

type Sink = (e: TrackEvent) => void;

const devSink: Sink = (e) => {
  if (import.meta.env.DEV) console.debug('[track]', eventPath(e), e);
};
let sink: Sink = devSink;

export function setTrackSink(next: Sink): void {
  sink = next;
}

export function track(e: TrackEvent): void {
  try {
    sink(e);
  } catch {
    /* measurement must never break the game */
  }
}

/**
 * Sends `e` only the first time `key` is seen in this browser, so a refresh, a
 * remount or a second tab does not count the same start or first touch twice.
 * Keys are kept for 14 days. Without storage it falls back to once per page load.
 */
const ONCE_KEY = 'stat-window:sent';
const sentThisLoad = new Set<string>();
type EventStorage = Pick<Storage, 'getItem' | 'setItem'>;

function readLedger(storage: EventStorage): Record<string, unknown> {
  const raw: unknown = JSON.parse(storage.getItem(ONCE_KEY) ?? '{}');
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
}

function rememberEvent(storage: EventStorage, raw: Record<string, unknown>, key: string, day: string): void {
  const cutoff = new Date(Date.parse(`${day}T00:00:00Z`) - 14 * 86_400_000).toISOString().slice(0, 10);
  const kept = Object.fromEntries(Object.entries(raw).filter(([, d]) => typeof d === 'string' && d >= cutoff));
  kept[key] = day;
  storage.setItem(ONCE_KEY, JSON.stringify(kept));
}

export function trackOnce(key: string, day: string, e: TrackEvent, storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage()): boolean {
  if (sentThisLoad.has(key)) return false;
  sentThisLoad.add(key);
  if (storage) {
    try {
      const raw = readLedger(storage);
      if (typeof raw[key] === 'string') return false;
      rememberEvent(storage, raw, key, day);
    } catch {
      /* unreadable or full storage: once per page load is the best we can do */
    }
  }
  track(e);
  return true;
}

/**
 * Share of new daily starts that send round diagnostics (sampled start, first touch, five locks).
 * At launch traffic, 10% produced almost nothing to read, so the default is every start. Lower it
 * without a code change with the build variable VITE_DIAGNOSTIC_SAMPLE (0 to 1) once the readout's
 * capacity check warns (docs/MEASUREMENT.md, "Diagnostics sampling"). Unparseable values keep 1.
 */
export function diagnosticSampleRate(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return 1;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : 1;
}
export const DIAGNOSTIC_SAMPLE_RATE = diagnosticSampleRate(import.meta.env.VITE_DIAGNOSTIC_SAMPLE as string | undefined);

/** One draw per daily start, recorded in the existing local dedup ledger so the same run survives reloads. */
function sampleRun(key: string, day: string): boolean {
  const storage = safeStorage();
  if (!storage || Math.random() >= DIAGNOSTIC_SAMPLE_RATE) return false;
  try {
    const raw = readLedger(storage);
    const marker = `sample:${key}`;
    if (typeof raw[marker] === 'string') return false;
    rememberEvent(storage, raw, marker, day);
    return true;
  } catch {
    return false;
  }
}

function sampledRun(key: string): boolean {
  const storage = safeStorage();
  try {
    return storage !== null && typeof readLedger(storage)[`sample:${key}`] === 'string';
  } catch {
    return false;
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function privacySignal(nav: Navigator): boolean {
  const n = nav as Navigator & { globalPrivacyControl?: boolean; doNotTrack?: string | null };
  return n.globalPrivacyControl === true || n.doNotTrack === '1';
}

const HOSTNAME = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

/**
 * The hostnames analytics runs on: VITE_ANALYTICS_HOSTS, comma-separated, exact names only (no scheme,
 * port, path or wildcard; anything else is ignored). Unset or empty uses the public production hosts.
 */
export function analyticsHosts(raw: string | undefined): string[] {
  const hosts = (raw ?? '').split(',').map((h) => h.trim().toLowerCase()).filter((h) => HOSTNAME.test(h));
  return hosts.length ? [...new Set(hosts)] : [...PRODUCTION_HOSTS];
}

/**
 * Only production can send on Vercel, and only from the configured public hostnames.
 * Local analytics e2e builds can use VITE_ANALYTICS=vercel. The off switch applies everywhere.
 */
export function analyticsOn(
  flag: string | undefined,
  host: string | undefined,
  hosts: readonly string[] = PRODUCTION_HOSTS,
  deployment?: string,
): boolean {
  const f = (flag ?? '').trim().toLowerCase();
  if (f === 'off' || (deployment && deployment !== 'production')) return false;
  if (f === 'vercel' && !deployment) return true;
  return host !== undefined && hosts.includes(host.toLowerCase());
}

export const analyticsEnabled = analyticsOn(
  import.meta.env.VITE_ANALYTICS as string | undefined,
  typeof location === 'undefined' ? undefined : location.hostname,
  analyticsHosts(import.meta.env.VITE_ANALYTICS_HOSTS as string | undefined),
  import.meta.env.VITE_VERCEL_ENV as string | undefined,
);

type Vercel = { inject: typeof inject; pageview: typeof pageview };

/** What `startAnalytics` was given when the build and host allow analytics, so the Privacy dialog can start it later. */
let pending: { nav: Navigator; vercel: Vercel } | null = null;
let active = false;
let removePrivacyListener: (() => void) | undefined;

/**
 * Starts Vercel Web Analytics and routes events to it. Safe to call once at startup.
 *
 * Auto-tracking is off and the real page view is sent by hand: the Vercel script
 * keeps the last `path` given to pageview() and reuses it for later automatic page
 * views, which would file a real visit under a stale `/e/…` path.
 */
export function startAnalytics(
  opts: { enabled?: boolean; nav?: Navigator; vercel?: Vercel; privacy?: Privacy } = {},
): boolean {
  const enabled = opts.enabled ?? analyticsEnabled;
  removePrivacyListener?.();
  removePrivacyListener = undefined;
  pending = null;
  active = false;
  setTrackSink(devSink);
  if (!enabled || typeof window === 'undefined') { clearAttribution(); return false; }
  pending = { nav: opts.nav ?? navigator, vercel: opts.vercel ?? { inject, pageview } };
  // GPC/DNT and the in-app switch both stop analytics; an explicit "on" in the app overrides GPC/DNT.
  if (!analyticsAllowed(opts.privacy ?? loadPrivacy(), privacySignal(pending.nav))) { clearAttribution(); return false; }
  return activate(pending);
}

/**
 * Starts analytics now if the build and host allow it and the player's choice allows it, for when
 * it was off at startup and the player switches it on in the Privacy dialog. Never starts twice.
 */
export function resumeAnalytics(): boolean {
  if (active) return true;
  if (!pending || !analyticsAllowed(loadPrivacy(), privacySignal(pending.nav))) return false;
  return activate(pending);
}

function hasExternalReferrer(): boolean {
  const referrer = typeof document === 'undefined' ? '' : document.referrer;
  if (!referrer) return false;
  try {
    return new URL(referrer).origin !== window.location.origin;
  } catch {
    return true;
  }
}

function activate({ nav, vercel: v }: { nav: Navigator; vercel: Vercel }): boolean {
  const hasReferrer = hasExternalReferrer();
  let skipFirstPageview = hasReferrer;
  try {
    v.inject({
      mode: 'production',
      disableAutoTrack: true,
      // Page views keep only the path: challenge links carry a day and a score we don't need to collect.
      beforeSend: (event) => {
        // The provider includes the inbound referrer separately on its first
        // pageview attempt, even when the pageview URL itself is sanitized.
        if (skipFirstPageview && event.type === 'pageview') {
          skipFirstPageview = false;
          return null;
        }
        // Queued views may reach the provider after the player withdraws consent.
        if (!analyticsAllowed(loadPrivacy(), privacySignal(nav))) return null;
        try {
          const u = new URL(event.url);
          return { ...event, url: `${u.origin}${u.pathname}` };
        } catch {
          return null; // an unreadable URL is dropped rather than sent with its query string
        }
      },
    });
    v.pageview({ route: '/', path: '/' });
    // The provider consumes the first attempt even when beforeSend cancels it.
    // Replay the root once so it is still counted, without the external referrer.
    if (hasReferrer) v.pageview({ route: '/', path: '/' });
  } catch {
    return false; // an optional provider must never prevent the app from mounting
  }
  const send = (e: TrackEvent) => {
    const path = eventPath(e);
    v.pageview({ route: path, path });
  };
  const { channel, landing } = beginReferralSession(cohort);
  if (channel && landing) {
    try { send({ name: 'referral', channel, step: 'landing' }); }
    catch { /* optional measurement must not block the game */ }
  }
  const tagged = beginCampaignSession(cohort);
  if (tagged.campaign && tagged.landing) {
    try { send({ name: 'campaign', id: tagged.campaign, step: 'landing' }); }
    catch { /* optional measurement must not block the game */ }
  }
  // Other tabs can also withdraw consent. No listener is needed in non-browser unit fixtures.
  if (typeof window.addEventListener === 'function') {
    const onPrivacy = () => { if (!analyticsAllowed(loadPrivacy(), privacySignal(nav))) clearAttribution(); };
    window.addEventListener('storage', onPrivacy);
    window.addEventListener('stat-window:privacy-choice', onPrivacy);
    removePrivacyListener = () => {
      window.removeEventListener('storage', onPrivacy);
      window.removeEventListener('stat-window:privacy-choice', onPrivacy);
    };
  }
  // V7 question challenge: the slug whose claimed-score arrival (`vs-open`) was counted in this page.
  // The first official daily start after it is that recipient's `vs-start`, sent once.
  let vsLink: string | null = null;
  setTrackSink((e) => {
    if (!analyticsAllowed(loadPrivacy(), privacySignal(nav))) { clearAttribution(); return; }
    const scope = cohort === 'qa' ? 'qa' : e.cohort ?? cohort;
    if ((e.name === 'first_touch' || e.name === 'round_lock') && !sampledRun(e.sampleKey)) return;
    send(e);
    if ((e.name === 'run_start' || e.name === 'run_complete') && e.mode !== 'practice') {
      const referral = readReferralSession(scope);
      if (referral) send({ name: 'referral', channel: referral, step: e.name === 'run_start' ? 'start' : 'complete', cohort: scope });
      const campaign = readCampaignSession(scope);
      if (campaign) send({ name: 'campaign', id: campaign, step: e.name === 'run_start' ? 'start' : 'complete', cohort: scope });
    }
    if (promoLink && e.name === 'warmup' && e.where === 'link' && (e.step === 'open' || e.step === 'complete')) {
      send({ name: 'promo', slug: promoLink, step: e.step, cohort: scope });
    }
    if (promoLink && e.name === 'run_start' && e.mode === 'daily') {
      send({ name: 'promo', slug: promoLink, step: 'start', cohort: scope });
      promoLink = null;
    }
    if (e.name === 'promo' && e.step === 'vs-open') vsLink = e.slug;
    if (vsLink && e.name === 'run_start' && e.mode === 'daily') {
      send({ name: 'promo', slug: vsLink, step: 'vs-start', cohort: scope });
      vsLink = null;
    }
    if (e.name === 'run_start' && e.mode === 'daily' && e.diagnostics && sampleRun(e.diagnostics.key, e.diagnostics.day)) {
      send({ name: 'sample_start', cohort: e.cohort ?? cohort });
    }
  });
  active = true;
  return true;
}
