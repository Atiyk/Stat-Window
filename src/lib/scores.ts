/**
 * Browser side of the daily comparison (server: server/api.ts, spec: docs/PERCENTILES.md).
 * Every call fails soft: the game, the score and sharing never wait on it.
 */
import type { RoundRecord } from '../engine/game';
import { midrankPercentile, emptyDistribution, isQuestionStat, sampleSize, PERCENTILE_MIN_SAMPLE, type Distribution, type QuestionStat } from '../engine/percentile';
import { addDays, puzzleDay } from '../engine/daily';
import { browserSignal, hasDurableScoreIdentity, loadPrivacy, savePrivacy, scoreIntent, scoreKey } from './privacy';

export type Comparison =
  /** `counts`: the day's published score buckets (0..500) when the server sent them; drives the results distribution. */
  | { kind: 'ready'; percentile: number; n: number; score: number; asOf: string; counts?: Distribution }
  | { kind: 'gathering'; n: number; threshold: number; score: number; asOf: string }
  | { kind: 'consent' }
  | { kind: 'ineligible' }
  | { kind: 'disabled' }
  | { kind: 'unavailable' };

type ApiBody = {
  status?: string;
  n?: number;
  threshold?: number;
  ready?: boolean;
  score?: number;
  percentile?: { rounded: number } | null;
  counts?: Record<string, number>;
  asOf?: string;
  /** The number of linked scores removed by a confirmed DELETE (zero is valid). */
  removed?: number;
  day?: string;
  /** GET only: the five question summaries, in slate order (null while that comparison is paused). */
  questions?: unknown;
};

const ENDPOINT = '/api/scores';
/** The published build never shows a percentile from fewer than 100 games, whatever a server says. */
const FLOOR = (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV ? 0 : PERCENTILE_MIN_SAMPLE;

let qaThisPage = false;

/** QA runs (`?qa=1` once, remembered) go to a separate season that never reaches real rankings. */
export function isQa(): boolean {
  if (typeof window === 'undefined') return false;
  if (qaThisPage) return true;
  try {
    if (new URLSearchParams(window.location.search).get('qa') === '1') {
      qaThisPage = true;
      window.localStorage.setItem('stat-window:qa', '1');
    }
    return qaThisPage || window.localStorage.getItem('stat-window:qa') === '1';
  } catch {
    // The QA marker still applies when storage is unavailable or the app rewrites the URL.
    return qaThisPage;
  }
}

/**
 * The API's sparse buckets as a full 0..500 distribution, or null when anything is off:
 * a bucket outside 0..500, a negative or fractional count, or a total that disagrees with `n`.
 * Malformed data is dropped, never repaired, so the chart never draws a distribution the server didn't send.
 */
export function parseCounts(raw: unknown, n: number): Distribution | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const counts = emptyDistribution();
  for (const [s, c] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{1,3}$/.test(s) || Number(s) > 500) return null;
    if (!Number.isInteger(c) || (c as number) < 0) return null;
    counts[Number(s)] = c as number;
  }
  return sampleSize(counts) === n && n > 0 ? counts : null;
}

function toComparison(status: number, b: ApiBody | null): Comparison {
  // Revoked browser keys must not be mistaken for a request to give consent.
  if (b?.status === 'revoked') return { kind: 'disabled' };
  if (status === 409 || b?.status === 'consent-required') return { kind: 'consent' };
  if (b?.status === 'ineligible') return { kind: 'ineligible' };
  if (b?.status === 'disabled' || status === 404 || status === 405) return { kind: 'disabled' };
  if ((b?.status === 'stored' || b?.status === 'duplicate') && typeof b.n === 'number' && typeof b.score === 'number') {
    const asOf = b.asOf ?? new Date().toISOString();
    const threshold = Math.max(b.threshold ?? PERCENTILE_MIN_SAMPLE, FLOOR);
    if (b.ready && b.percentile && b.n >= threshold) {
      const counts = parseCounts(b.counts, b.n);
      return { kind: 'ready', percentile: b.percentile.rounded, n: b.n, score: b.score, asOf, ...(counts ? { counts } : {}) };
    }
    return { kind: 'gathering', n: b.n, threshold, score: b.score, asOf };
  }
  return { kind: 'unavailable' };
}

async function call(method: 'POST' | 'DELETE', body: unknown, fetchImpl: typeof fetch): Promise<[number, ApiBody | null]> {
  const res = await fetchImpl(ENDPOINT, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'omit',
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
  });
  return [res.status, (await res.json().catch(() => null)) as ApiBody | null];
}

/**
 * Sends a finished official daily (first completion wins on the server, so a retry,
 * a refresh or a second tab is safe). Only the five windows go up, never answers
 * typed text or the URL; the server re-scores them.
 */
export async function submitDaily(
  opts: { day: string; results: readonly RoundRecord[]; consent: boolean },
  fetchImpl: typeof fetch = fetch,
): Promise<Comparison> {
  if (opts.results.length !== 5) return { kind: 'ineligible' };
  if (loadPrivacy().deleting || loadPrivacy().scores === 'off') return { kind: 'disabled' };
  const total = opts.results.reduce((s, r) => s + r.points, 0);
  // Already counted (first completion wins): just read the tally, which the edge caches.
  // Not in QA: the GET reads the public season's tally, while QA scores go to the 'qa' season,
  // so QA sends the run again and reads its own tally from the 'duplicate' answer instead.
  if (loadPrivacy().done.includes(opts.day) && !isQa()) return refreshComparison(opts.day, total, fetchImpl);
  try {
    const consent = opts.consent ? 'granted' : 'default';
    if (!opts.consent) {
      // Ask the server whether this location needs a yes first, sending nothing identifying:
      // no key is made or sent, and no windows, until the answer is "go ahead".
      const [status, b] = await call('POST', { day: opts.day, consent }, fetchImpl);
      if (b?.status !== 'proceed') {
        const c = toComparison(status, b);
        if (c.kind === 'consent') savePrivacy({ asked: true });
        return c;
      }
    }
    if (loadPrivacy().deleting || loadPrivacy().scores === 'off') return { kind: 'disabled' };
    const player = scoreKey();
    const body = {
      day: opts.day,
      player,
      rounds: opts.results.map((r) => ({ id: r.questionId, lo: r.lo, hi: r.hi })),
      total,
      consent,
      ...(isQa() ? { test: true } : {}),
    };
    // Recorded before sending, so a lost response can't leave a stored score that "Delete" doesn't know about.
    const sent = loadPrivacy().sent;
    if (!sent.includes(opts.day)) savePrivacy({ sent: [...sent, opts.day] });
    if (loadPrivacy().deleting || loadPrivacy().scores === 'off') return { kind: 'disabled' };
    // Storage can reject writes or lose access (e.g. private mode/quota). Without
    // an actually persisted key+day we could count a score that the browser can
    // never delete again. The game remains playable but submission fails closed.
    if (!hasDurableScoreIdentity(player, opts.day)) return { kind: 'unavailable' };
    const [status, b] = await call('POST', body, fetchImpl);
    const latest = loadPrivacy();
    if (latest.deleting || latest.scores === 'off' || latest.key !== player) return { kind: 'disabled' };
    const c = toComparison(status, b);
    const done = loadPrivacy().done;
    if ((c.kind === 'ready' || c.kind === 'gathering') && !done.includes(opts.day)) savePrivacy({ done: [...done, opts.day] });
    return c;
  } catch {
    return { kind: 'unavailable' };
  }
}

/** Re-reads today's distribution (cached at the edge for a few minutes) for a score already submitted. */
export async function refreshComparison(day: string, score: number, fetchImpl: typeof fetch = fetch): Promise<Comparison> {
  try {
    const res = await fetchImpl(`${ENDPOINT}?day=${encodeURIComponent(day)}`, { credentials: 'omit', signal: AbortSignal.timeout(6000) });
    const b = (await res.json().catch(() => null)) as ApiBody | null;
    if (res.ok) rememberCrowd(day, b);
    if (!res.ok || b?.status !== 'ok' || typeof b.n !== 'number') return toComparison(res.status, b);
    const asOf = b.asOf ?? new Date().toISOString();
    const threshold = Math.max(b.threshold ?? PERCENTILE_MIN_SAMPLE, FLOOR);
    if (!b.ready || !b.counts || b.n < threshold) return { kind: 'gathering', n: b.n, threshold, score, asOf };
    const counts = parseCounts(b.counts, b.n);
    const p = counts ? midrankPercentile(counts, score) : null;
    return p && counts ? { kind: 'ready', percentile: p.rounded, n: p.n, score, asOf, counts } : { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  }
}

/** Deletes every score this browser sent that the server still links to it, then forgets the key. */
export async function deleteMyScores(fetchImpl: typeof fetch = fetch): Promise<'deleted' | 'nothing' | 'failed'> {
  const p = loadPrivacy();
  // Withdrawing consent is immediate; never lose the original code or known
  // submission days until the server confirms deletion. Retry is always safe.
  savePrivacy({ scores: 'off', deleting: !!p.key });
  if (!p.key) {
    // Without a code we cannot claim to have erased known linked submissions.
    if (p.sent.length > 0) return 'failed';
    savePrivacy({ key: null, sent: [], done: [], scores: 'off', deleting: false });
    return 'nothing';
  }
  try {
    const [status, body] = await call('DELETE', { player: p.key, days: p.sent }, fetchImpl);
    const removed = body?.removed;
    if (status !== 200 || body?.status !== 'ok' || typeof removed !== 'number'
        || !Number.isInteger(removed) || removed < 0) return 'failed';
    // Another tab may have replaced the code while this request was in flight.
    if (loadPrivacy().key !== p.key) return 'failed';
    // Discard the old code only after confirmed atomic erasure/revocation. A fresh
    // code is generated lazily on a future opted-in submission, so Delete again
    // is a zero-network local no-op without risking an old key with lost day metadata.
    savePrivacy({ key: null, sent: [], done: [], scores: 'off', deleting: false });
    return 'deleted';
  } catch {
    return 'failed';
  }
}

/* ------------------------------------------------------------------------------------------
 * Question comparison (docs/PERCENTILES.md "Question comparison"). The five question summaries
 * come in the same edge-cached GET as the day's distribution: at most one read per day per page,
 * started when today's official run is on screen. Nothing here can delay or block play: a miss,
 * an error, a stale or malformed answer simply means no line.
 * ------------------------------------------------------------------------------------------ */

type Crowd = { asOf: number; threshold: number; stats: readonly (QuestionStat | null)[] };
const crowd = new Map<string, Crowd | null>();
const crowdInflight = new Map<string, Promise<void>>();
/** Older than this (edge cache 5 min + stale-while-revalidate 10 min, with margin), a summary is not shown. */
export const CROWD_STALE_MS = 30 * 60_000;

function rememberCrowd(day: string, b: ApiBody | null) {
  const asOf = Date.parse(b?.asOf ?? '');
  const list = b?.questions;
  if (b?.status !== 'ok' || b.day !== day || !Number.isFinite(asOf) || !Array.isArray(list) || list.length !== 5) {
    crowd.set(day, null);
    return;
  }
  const threshold = Math.max(typeof b.threshold === 'number' ? b.threshold : PERCENTILE_MIN_SAMPLE, FLOOR);
  crowd.set(day, { asOf, threshold, stats: list.map((x) => (isQuestionStat(x) ? x : null)) });
}

/** Only today's (or, just after midnight, yesterday's) official puzzle has a readable crowd. */
export function crowdDayOpen(day: string, now = new Date()): boolean {
  const today = puzzleDay(now);
  return day === today || day === addDays(today, -1);
}

function crowdAllowed(): boolean {
  // Only where the daily comparison would go ahead without asking: "No thanks", a pending deletion,
  // GPC/DNT or a location that asked first mean no request at all (as for the score itself), and QA
  // never reads the public season.
  return scoreIntent(loadPrivacy(), browserSignal()) === 'send' && !isQa();
}

/** Starts the one read for this day if none has been made on this page. Never throws. */
export function prefetchQuestionCrowd(day: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  if (!crowdAllowed() || !crowdDayOpen(day) || crowd.has(day)) return Promise.resolve();
  const running = crowdInflight.get(day);
  if (running) return running;
  const p = (async () => {
    try {
      const res = await fetchImpl(`${ENDPOINT}?day=${encodeURIComponent(day)}`, { credentials: 'omit', signal: AbortSignal.timeout(6000) });
      const b = (await res.json().catch(() => null)) as ApiBody | null;
      rememberCrowd(day, res.ok ? b : null);
    } catch {
      crowd.set(day, null);
    } finally {
      crowdInflight.delete(day);
    }
  })();
  crowdInflight.set(day, p);
  return p;
}

/**
 * The summary for one question, if it is already here, fresh, for this exact question, and past the
 * sample gate (the published build never goes below 100, whatever a server says). Synchronous: the
 * caller takes a snapshot when the round resolves and never waits for the network.
 */
export function questionCrowdFor(day: string, index: number, questionId: string, now = Date.now()): QuestionStat | null {
  if (!crowdAllowed() || loadPrivacy().scores === 'off') return null;
  const c = crowd.get(day);
  if (!c || now - c.asOf > CROWD_STALE_MS || c.asOf - now > 5 * 60_000) return null;
  const s = c.stats[index];
  if (!s || s.id !== questionId || !s.ready || s.n < c.threshold) return null;
  return s;
}

/** The sample floor the stored summary was judged against (for the shared copy helpers). */
export function crowdThreshold(day: string): number {
  return Math.max(crowd.get(day)?.threshold ?? PERCENTILE_MIN_SAMPLE, FLOOR);
}

/** Test-only: forget cached reads. */
export function resetQuestionCrowd() {
  crowd.clear();
  crowdInflight.clear();
}
