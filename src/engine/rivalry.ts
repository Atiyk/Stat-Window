/**
 * Rematches and a local head-to-head record (docs/V7-SPRINT.md, contract 4.3).
 *
 * The loop: A shares a daily result. B plays the same five and taps Send it back, which mints a
 * random 8-character token (`rv`) for this pair and adds it to B's reply link. When A opens that
 * reply, A's browser files B's claimed score under the token. On later days either side can send
 * a rematch link with the same token, and each browser adds the other's claim to the same record.
 *
 * Rules this module enforces:
 * - The token is minted only when a player sends a reply, and stored only in this browser's
 *   localStorage, with the friend's claimed scores and the days this browser sent its own score.
 *   Nothing here is sent to analytics; the /c server ignores the token when it builds a card.
 * - A day counts only when both scores are known here: this browser's own finished official
 *   run (`runs`, never practice) and a claimed score that arrived by link. An unplayed day is
 *   not a loss, and nothing is inferred about a friend's current or missing scores.
 * - Friend scores are claims from a URL anyone can edit. Copy calls them their score, never verified.
 * - Group chats: a public share never carries a token, so each person who answers it mints their
 *   own and the sender keeps one record per replier. If one token still brings two different
 *   scores for the same day, it reached more than one player: the record stops keeping a tally.
 * - Blocked or failing storage: no record and no token; the links still work as plain challenges.
 */
import { z } from 'zod';
import { raceOutcome } from './friend-race';
import { ROUNDS, totalPoints } from './game';
import { isIsoDay } from './season';
import { answerTimeMs, MAX_TOTAL } from './summary';
import type { SavedRun, StorageLike } from './storage';
import { weekStartOf } from './weekly';

export const RIVALS_KEY = 'stat-window:rivals:v1';
export const REMATCH_PARAM = 'rv';
const TOKEN = /^[a-z0-9]{8}$/;
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
/** Small, bounded local state: the most recently active rivals and their recent days. */
const MAX_RIVALS = 12;
const MAX_DAYS = 60;
const MAX_LABEL = 24;

export type Claim = { total: number; ms: number | null };
export type Rival = {
  token: string;
  /** True when this browser minted the token (it sent the first reply). */
  minted: boolean;
  /** First day of the record. */
  since: string;
  /** Last day this record changed, for ordering and pruning. */
  touched: string;
  /** Optional name the player gave this rival; never leaves the device. */
  label?: string | undefined;
  /** The friend's claimed score per puzzle day, from their links. */
  claims: Record<string, Claim>;
  /** Days for which the friend already has this browser's score (sent here, or answered by their reply). */
  out: string[];
  /** One token brought two different scores for one day: more than one player. No tally. */
  shared?: true | undefined;
};
export type RivalBook = { rivals: Record<string, Rival>; replies: Record<string, string> };

export const EMPTY_BOOK: RivalBook = { rivals: {}, replies: {} };

const ClaimSchema = z.object({ total: z.number().int().min(0).max(MAX_TOTAL), ms: z.number().int().min(0).max(120_000).nullable() });
const DaySchema = z.string().refine(isIsoDay);
const RivalSchema = z.object({
  token: z.string().regex(TOKEN),
  minted: z.boolean(),
  since: DaySchema,
  touched: DaySchema,
  label: z.string().max(MAX_LABEL).optional(),
  claims: z.record(DaySchema, ClaimSchema),
  out: z.array(DaySchema),
  shared: z.literal(true).optional(),
});
const BookSchema = z.object({ rivals: z.record(z.string().regex(TOKEN), RivalSchema), replies: z.record(z.string().max(80), z.string().regex(TOKEN)) });

/** The link's rematch token: exactly one `rv` of 8 characters from [a-z0-9], else null. */
export function parseRematchToken(search: string): string | null {
  let values: string[];
  try { values = new URLSearchParams(search).getAll(REMATCH_PARAM); } catch { return null; }
  return values.length === 1 && TOKEN.test(values[0]!) ? values[0]! : null;
}

const cryptoBytes = (n: number): Uint8Array => crypto.getRandomValues(new Uint8Array(n));

/** A fresh random token. Not derived from anything about the player or the browser. */
export function mintToken(random: (n: number) => Uint8Array = cryptoBytes): string {
  // 252 is the largest multiple of 36 below 256: rejecting above it keeps every character equally likely.
  let out = '';
  while (out.length < 8) {
    for (const b of random(16)) {
      if (b < 252 && out.length < 8) out += ALPHABET[b % 36];
    }
  }
  return out;
}

export function withToken(url: string, token: string): string {
  const u = new URL(url);
  u.searchParams.set(REMATCH_PARAM, token);
  return u.toString();
}

/** This browser's record book, `EMPTY_BOOK` if there is none or it is unreadable, or null when storage is blocked. */
export function readBook(storage: StorageLike | null): RivalBook | null {
  if (!storage) return null;
  let raw: string | null;
  try { raw = storage.getItem(RIVALS_KEY); } catch { return null; }
  if (raw === null) return EMPTY_BOOK;
  try {
    const parsed = BookSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data as RivalBook;
  } catch { /* fall through */ }
  return EMPTY_BOOK;
}

export function writeBook(storage: StorageLike | null, book: RivalBook): boolean {
  if (!storage) return false;
  try {
    storage.setItem(RIVALS_KEY, JSON.stringify(book));
    return true;
  } catch {
    return false;
  }
}

const validClaim = (c: Claim) => Number.isInteger(c.total) && c.total >= 0 && c.total <= MAX_TOTAL
  && (c.ms === null || (Number.isInteger(c.ms) && c.ms >= 0 && c.ms <= 120_000));
const sameClaim = (a: Claim, b: Claim) => a.total === b.total && a.ms === b.ms;
const addDay = (days: readonly string[], day: string) => (days.includes(day) ? [...days] : [...days, day].sort().slice(-MAX_DAYS));
const lastDays = (claims: Record<string, Claim>) => Object.fromEntries(Object.entries(claims).sort(([a], [b]) => a.localeCompare(b)).slice(-MAX_DAYS));

function prune(book: RivalBook): RivalBook {
  const kept = Object.values(book.rivals).sort((a, b) => b.touched.localeCompare(a.touched)).slice(0, MAX_RIVALS);
  const rivals = Object.fromEntries(kept.map((r) => [r.token, r]));
  const replies = Object.fromEntries(Object.entries(book.replies).filter(([, t]) => t in rivals));
  return { rivals, replies };
}

/** A friend's claimed score arrived by a link carrying `token`. Pure; returns the new book. */
export function receiveClaim(book: RivalBook, token: string, day: string, claim: Claim, today: string): RivalBook {
  if (!TOKEN.test(token) || !isIsoDay(day) || day > today || !validClaim(claim)) return book;
  const existing = book.rivals[token];
  if (!existing) {
    // A token is minted only on a reply, so a new one answers a score this browser sent for that day.
    const rival: Rival = { token, minted: false, since: day, touched: today, claims: { [day]: claim }, out: [day] };
    return prune({ ...book, rivals: { ...book.rivals, [token]: rival } });
  }
  const had = existing.claims[day];
  if (had && sameClaim(had, claim)) return book;
  if (had) return { ...book, rivals: { ...book.rivals, [token]: { ...existing, shared: true, touched: today } } };
  const rival: Rival = { ...existing, touched: today, claims: lastDays({ ...existing.claims, [day]: claim }) };
  return prune({ ...book, rivals: { ...book.rivals, [token]: rival } });
}

/** Identifies the link being answered, so a second Send it back reuses its token. */
export function replyKey(day: string, claim: Claim, rounds?: readonly number[] | null): string {
  return [day, claim.total, claim.ms ?? '', rounds ? rounds.join('.') : ''].join('|');
}

/** The player answered a friend's challenge with Send it back. */
export function recordReply(book: RivalBook, r: { token: string; key: string; day: string; claim: Claim }, today: string): RivalBook {
  const known = book.replies[r.key];
  if (known && book.rivals[known]) return book;
  if (!TOKEN.test(r.token) || !isIsoDay(r.day) || r.day > today || !validClaim(r.claim)) return book;
  const existing = book.rivals[r.token];
  const rival: Rival = existing
    ? { ...existing, touched: today, out: addDay(existing.out, r.day), claims: lastDays({ ...existing.claims, [r.day]: existing.claims[r.day] ?? r.claim }) }
    : { token: r.token, minted: true, since: r.day, touched: today, claims: { [r.day]: r.claim }, out: [r.day] };
  return prune({ rivals: { ...book.rivals, [r.token]: rival }, replies: { ...book.replies, [r.key]: r.token } });
}

/** The player sent this day's score to an existing rival. No claim is invented for them. */
export function recordRematch(book: RivalBook, token: string, day: string, today: string): RivalBook {
  const existing = book.rivals[token];
  if (!existing || !isIsoDay(day) || day > today) return book;
  return { ...book, rivals: { ...book.rivals, [token]: { ...existing, touched: today, out: addDay(existing.out, day) } } };
}

export function setLabel(book: RivalBook, token: string, label: string): RivalBook {
  const existing = book.rivals[token];
  if (!existing) return book;
  // A plain name only: control characters out, whitespace collapsed, short.
  const clean = label.replace(/[\p{C}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL);
  return { ...book, rivals: { ...book.rivals, [token]: { ...existing, label: clean || undefined } } };
}

/** Forget one rival on this device: the record and every reply key that points to it. */
export function forgetRival(book: RivalBook, token: string): RivalBook {
  if (!book.rivals[token]) return book;
  const { [token]: _gone, ...rivals } = book.rivals;
  const replies = Object.fromEntries(Object.entries(book.replies).filter(([, t]) => t !== token));
  return { rivals, replies };
}

export type OwnRun = { total: number; ms: number | null };

/** This browser's finished official runs (pass `runs`, never `practice`). */
export function ownRunsFrom(runs: Readonly<Record<string, SavedRun>>): Record<string, OwnRun> {
  const out: Record<string, OwnRun> = {};
  for (const [day, run] of Object.entries(runs)) {
    if (isIsoDay(day) && run.advanced === ROUNDS && run.results.length === ROUNDS) {
      out[day] = { total: totalPoints(run.results), ms: answerTimeMs(run.results) };
    }
  }
  return out;
}

export type Tally = { you: number; them: number; ties: number };
export type CountedDay = { day: string; you: number; them: number; result: 'won' | 'lost' | 'tie'; byTime: boolean };
export type HeadToHead = Tally & { week: Tally; days: CountedDay[] };

/** The record, from days where both scores are known here. Null when the token reached more than one player. */
export function headToHead(rival: Rival, own: Readonly<Record<string, OwnRun>>, today: string): HeadToHead | null {
  if (rival.shared) return null;
  const weekStart = weekStartOf(today);
  const total: Tally = { you: 0, them: 0, ties: 0 };
  const week: Tally = { you: 0, them: 0, ties: 0 };
  const days: CountedDay[] = [];
  for (const day of Object.keys(rival.claims).sort()) {
    const mine = own[day];
    const theirs = rival.claims[day]!;
    if (!mine || day > today) continue;
    const o = raceOutcome(mine.total, theirs.total, mine.ms, theirs.ms);
    days.push({ day, you: mine.total, them: theirs.total, result: o.result, byTime: o.byTime });
    for (const t of day >= weekStart ? [total, week] : [total]) {
      if (o.result === 'won') t.you++;
      else if (o.result === 'lost') t.them++;
      else t.ties++;
    }
  }
  return { ...total, week, days };
}

/** One factual line from the replier to the friend, above the link. Same tie-break as the race. */
export function replyLine(you: number, youMs: number | null, them: number, themMs: number | null): string {
  const o = raceOutcome(you, them, youMs, themMs);
  if (o.byTime) return `Tied at ${you}. ${o.result === 'won' ? 'I was' : 'You were'} quicker.`;
  if (o.result === 'tie') return `Tied at ${you}.`;
  return o.result === 'won' ? `I beat your ${them} by ${o.margin}.` : `Your ${them} beat my ${you}.`;
}

export function recordLine(h: Tally): string {
  return `You ${h.you} · Them ${h.them}${h.ties ? ` · Tied ${h.ties}` : ''}`;
}

export function weekLine(h: HeadToHead): string | null {
  const w = h.week;
  if (w.you + w.them + w.ties === 0) return null;
  return `This week: you ${w.you}, them ${w.them}${w.ties ? `, ${w.ties} tied` : ''}.`;
}

/**
 * The copied result (format E2, result-text.ts) with only its last two lines changed: the ask
 * line, when there is an outcome to report, and the link, which now carries the token.
 */
export function rematchText(base: string, line: string | null, url: string): string {
  const lines = base.split('\n');
  if (lines.length < 2) return `${base}\n${url}`;
  if (line) lines[lines.length - 2] = `${line} See the race:`;
  lines[lines.length - 1] = url;
  return lines.join('\n');
}

/** A short name for a rival with no label: the day the record started. */
export function rivalName(r: Pick<Rival, 'label' | 'since'>, formatDay: (day: string) => string): string {
  return r.label ?? `Friend since ${formatDay(r.since)}`;
}
