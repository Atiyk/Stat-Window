/**
 * The game archive: every publicly playable earlier game, what this browser has done with it,
 * and the few genuine single-question collections (docs/ARCHIVE in V7-SPRINT.md, workstream E).
 *
 * Records are read, never written here. Three stores stay apart exactly as the game keeps them:
 * - the official daily (`runs` in SAVE_KEY): only a day's own game; never opened from the archive,
 * - timed practice (`practice` in SAVE_KEY; a friend's earlier-day link lands here too),
 * - untimed practice (`practice` in UNTIMED_PRACTICE_KEY).
 * The archive only ever starts practice, so an official record cannot be overwritten from it.
 */
import type { Slate } from '../content/schema';
import type { PromoQuestion } from '../content/promo';
import { ROUNDS, totalPoints, type PracticeTiming } from './game';
import { playableDays, publicNumber, type SeasonConfig } from './season';
import { createSaveStore, SAVE_KEY, UNTIMED_PRACTICE_KEY, type SaveData, type SavedRun, type StorageLike } from './storage';

export type RecordState = { state: 'done'; total: number } | { state: 'partial'; locked: number } | null;
export type DayRecord = { official: RecordState; timed: RecordState; untimed: RecordState };
export type ArchiveEntry = {
  readonly day: string;
  /** "Game 7" (or "Beta Game 12"), the on-screen public number. */
  readonly game: string;
  readonly record: DayRecord;
  /** Finished in any form: the official daily or either practice. */
  readonly played: boolean;
};
export type ArchiveSaves = { daily: SaveData; untimed: SaveData };
export type ArchiveFilter = 'all' | 'unplayed' | 'played';
export type RowAction = 'play' | 'resume' | 'result';

function stateOf(run: SavedRun | undefined): RecordState {
  if (!run) return null;
  if (run.results.length === ROUNDS && run.advanced === ROUNDS) return { state: 'done', total: totalPoints(run.results) };
  if (run.results.length > 0 || run.guess) return { state: 'partial', locked: run.results.length };
  return null;
}

/** localStorage, or null where the browser blocks it. */
export function localStore(): StorageLike | null {
  try { return window.localStorage; } catch { return null; }
}

/** Both saves, read through the normal validating store (a bad value reads as empty, never throws). */
export function readArchiveSaves(storage: StorageLike | null): ArchiveSaves {
  return { daily: createSaveStore(storage, SAVE_KEY).load(), untimed: createSaveStore(storage, UNTIMED_PRACTICE_KEY).load() };
}

/** Playable earlier games (retired beta days excluded once the season has begun), newest first. */
export function archiveEntries(days: readonly string[], today: string, config: SeasonConfig, saves: ArchiveSaves): ArchiveEntry[] {
  return playableDays(days, today, config)
    .filter((day) => day < today)
    .reverse()
    .map((day) => {
      const record: DayRecord = {
        official: stateOf(saves.daily.runs[day]),
        timed: stateOf(saves.daily.practice?.[day]),
        untimed: stateOf(saves.untimed.practice?.[day]),
      };
      const played = [record.official, record.timed, record.untimed].some((r) => r?.state === 'done');
      return { day, game: publicNumber(day, config, today).display, record, played };
    });
}

export function filterEntries(entries: readonly ArchiveEntry[], filter: ArchiveFilter): ArchiveEntry[] {
  return filter === 'all' ? [...entries] : entries.filter((e) => e.played === (filter === 'played'));
}

/** What the row's button does in the chosen timing. Only practice records are consulted. */
export function rowAction(entry: ArchiveEntry, timing: PracticeTiming): RowAction {
  const r = timing === 'timed' ? entry.record.timed : entry.record.untimed;
  return r?.state === 'done' ? 'result' : r?.state === 'partial' ? 'resume' : 'play';
}

/** "Your daily: 312 · Untimed practice in progress", or "Not played". */
export function archiveStatus(record: DayRecord): string {
  const part = (name: string, r: RecordState, unfinished: string) =>
    r === null ? null : r.state === 'done' ? `${name}: ${r.total}` : unfinished;
  const parts = [
    part('Your daily', record.official, 'Daily not finished'),
    part('Practice', record.timed, 'Practice in progress'),
    part('Untimed practice', record.untimed, 'Untimed practice in progress'),
  ].filter((p): p is string => p !== null);
  return parts.length ? parts.join(' · ') : 'Not played';
}

/** The one game to suggest next: a practice already under way, else the newest never played. */
export function nextUnplayed(entries: readonly ArchiveEntry[], exclude?: string): ArchiveEntry | null {
  const open = entries.filter((e) => e.day !== exclude && !e.played);
  return open.find((e) => e.record.timed?.state === 'partial' || e.record.untimed?.state === 'partial') ?? open[0] ?? null;
}

/**
 * An honest one-line label from the slate's own metadata: the first (most specific) subject of
 * each question, without repeats, three at most. Themed titles rotate and say little, so they
 * are only the fallback.
 */
export function slateLabel(slate: Slate): string | null {
  const subjects = [...new Set(slate.questions.map((q) => q.meta?.subjects[0]).filter((s): s is string => !!s))];
  if (subjects.length) return subjects.slice(0, 3).join(', ') + (subjects.length > 3 ? ' and more' : '');
  return slate.theme?.title ?? null;
}

/** A collection needs at least this many live questions, or it is not offered. */
export const COLLECTION_MIN = 4;

/** Editorial tags worth browsing, in display order. Each is a real promo topic; nothing is invented. */
const COLLECTIONS = [
  { id: 'finals', title: 'NBA Finals' },
  { id: 'shooting', title: 'Shooting' },
  { id: 'classic', title: 'Before 1990' },
  { id: 'rivalries', title: 'Rivalries' },
] as const;

export type QuestionCollection = { id: string; title: string; items: { href: string; text: string }[] };

/**
 * Single questions (each its own /q/ page, played one at a time), grouped by an existing topic tag.
 * Never presented as a five-question game. Links held from promotion are left out.
 */
export function questionCollections(promos: readonly PromoQuestion[], held: (slug: string) => boolean): QuestionCollection[] {
  return COLLECTIONS.map(({ id, title }) => ({
    id,
    title,
    items: promos
      .filter((p) => p.topics?.includes(id) && p.hook && !held(p.slug))
      .map((p) => ({ href: `/q/${p.slug}`, text: p.hook! })),
  })).filter((c) => c.items.length >= COLLECTION_MIN);
}
