/**
 * Applies a reviewed editorial revision batch to the unpublished NBA calendar.
 *
 * A batch records one decision for every question it audits:
 *   retained  the question stays exactly as it is
 *   reframed  same verified fact id and answer; the prompt, reveal, scale, ratings
 *             or V5 format change (`patch.question` is merged into the fact)
 *   replaced  a new fact takes the slot (`newFact`, or `fromReserve: id` to promote a
 *             reserve fact, optionally reframed by `patch`), and the old one moves to
 *             the reserve with a Survival embargo of its original day + 1, so an
 *             unreleased answer can never appear early. With `quarantine: true` the
 *             old fact (e.g. one whose answer is already printed somewhere a player
 *             can see) goes to quarantine.json plus a rejected.json record instead.
 *
 * A slot an earlier batch already audited can be decided again only with
 * `revisit: true`; the new entry supersedes the old one (`supersedes` names its batch).
 *
 * Every decision is appended to data/nba/editorial/launch-audit.json, which is the
 * inventory report's source of truth. Published days (on or before today, Eastern)
 * are refused, and the whole database must still pass validateNba afterwards.
 *
 *   node --experimental-strip-types scripts/nba/revise.ts --batch file.json [--check]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { addDays, puzzleDay } from '../../src/engine/daily.ts';
import { supportsOf } from './formats.ts';
import { DATA_DIR, loadNbaData, validateNba, type Fact, type NbaData } from './model.ts';

export type Verdict = 'retained' | 'reframed' | 'replaced';
export type Decision = {
  day: string;
  /** 1–5 */
  slot: number;
  /** The id currently in the slot (for replaced: the one being replaced). */
  id: string;
  verdict: Verdict;
  note: string;
  patch?: { question: Partial<Omit<Fact['question'], 'format'>> & { format?: Fact['question']['format'] | null }; claim?: string; source?: Partial<Fact['source']> };
  newFact?: Fact;
  /** replaced: promote this reserve fact instead of adding a newFact. */
  fromReserve?: string;
  /** replaced: quarantine the old fact instead of returning it to the reserve. */
  quarantine?: boolean;
  /** Re-decide a slot that an earlier batch audited (its entry is superseded). */
  revisit?: boolean;
};
export type Batch = { batch: string; editor: string; decisions: Decision[] };

export type AuditEntry = {
  day: string;
  slot: number;
  id: string;
  /** Set when the slot was replaced. */
  replaced?: string;
  verdict: Verdict;
  format: string;
  note: string;
  batch: string;
  editor: string;
  /** The batch whose decision for this slot was superseded (revisit). */
  supersedes?: string;
};
export type Audit = { version: 1; entries: AuditEntry[] };

/** V5.0's audit of the 2026-11-28 → 2027-01-27 inventory (frozen). */
export const V5_AUDIT_PATH = join(DATA_DIR, 'editorial', 'launch-audit.json');
/** V5.1's audit of the restarted official season (frozen). */
export const V51_AUDIT_PATH = join(DATA_DIR, 'editorial', 'v51-audit.json');
/**
 * V5.2's audit of the official season (every slot from VARIETY_FROM, taxonomy v2).
 * New batches are recorded here; one decision per slot.
 */
export const AUDIT_PATH = join(DATA_DIR, 'editorial', 'v52-audit.json');

export function readAudit(path = AUDIT_PATH): Audit {
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as Audit) : { version: 1, entries: [] };
}

/** Applies `batch` to a copy of `data`. Throws on a decision that cannot apply. */
export function applyBatch(data: NbaData, audit: Audit, batch: Batch, today: string): { data: NbaData; audit: Audit; quarantined: Fact[] } {
  const next = structuredClone(data);
  let entries = [...audit.entries];
  const quarantined: Fact[] = [];
  const decided = new Set<string>();
  const byId = new Map(next.facts.map((f) => [f.id, f]));
  for (const d of batch.decisions) {
    const at = `${batch.batch} ${d.day} Q${d.slot}`;
    if (d.day <= today) throw new Error(`${at}: ${d.day} is published; it cannot be revised`);
    const day = next.calendar.days.find((x) => x.date === d.day);
    if (!day) throw new Error(`${at}: no such day`);
    if (day.questions[d.slot - 1] !== d.id) throw new Error(`${at}: slot holds ${day.questions[d.slot - 1]}, not ${d.id}`);
    if (!d.note?.trim()) throw new Error(`${at}: every decision needs an editorial note`);
    const prior = entries.find((e) => e.day === d.day && e.slot === d.slot);
    const key = `${d.day}#${d.slot}`;
    if (decided.has(key) || (prior && !d.revisit)) throw new Error(`${at}: already audited${prior && !d.revisit ? ' (set revisit to re-decide it)' : ''}`);
    decided.add(key);
    if (prior) entries = entries.filter((e) => e !== prior);
    let id = d.id;
    if (d.verdict === 'reframed') {
      const f = byId.get(d.id);
      if (!f || !d.patch) throw new Error(`${at}: a reframe needs a patch`);
      f.question = { ...f.question, ...d.patch.question } as Fact['question'];
      // `format: null` turns a reference or chart question back into plain recall.
      if ((d.patch.question as { format?: unknown }).format === null) delete f.question.format;
      if (d.patch.claim) f.claim = d.patch.claim;
      if (d.patch.source) f.source = { ...f.source, ...d.patch.source };
    } else if (d.verdict === 'replaced') {
      if (!!d.newFact === !!d.fromReserve) throw new Error(`${at}: a replacement needs either newFact or fromReserve`);
      let nf: Fact;
      if (d.fromReserve) {
        const i = next.calendar.reserve.indexOf(d.fromReserve);
        if (i < 0 || !byId.has(d.fromReserve)) throw new Error(`${at}: ${d.fromReserve} is not in the reserve`);
        next.calendar.reserve.splice(i, 1);
        if (next.calendar.reserveNotBefore) delete next.calendar.reserveNotBefore[d.fromReserve];
        nf = byId.get(d.fromReserve)!;
        if (d.patch) {
          nf.question = { ...nf.question, ...d.patch.question } as Fact['question'];
          if ((d.patch.question as { format?: unknown }).format === null) delete nf.question.format;
          if (d.patch.claim) nf.claim = d.patch.claim;
          if (d.patch.source) nf.source = { ...nf.source, ...d.patch.source };
        }
      } else {
        nf = d.newFact!;
        if (byId.has(nf.id)) throw new Error(`${at}: ${nf.id} already exists`);
        next.facts.push(nf);
        byId.set(nf.id, nf);
      }
      day.questions[d.slot - 1] = nf.id;
      if (d.quarantine) {
        const users = next.facts.filter((f) => f.id !== d.id && supportsOf(f).includes(d.id)).map((f) => f.id);
        if (users.length) throw new Error(`${at}: ${d.id} is shown or derived by ${users.join(', ')}; it cannot be quarantined`);
        const old = byId.get(d.id)!;
        next.facts = next.facts.filter((f) => f.id !== d.id);
        byId.delete(d.id);
        quarantined.push(old);
        next.rejected.push({
          claim: `${old.id}: ${old.question.prompt} (${old.answer})`,
          reason: `quarantined by editorial batch ${batch.batch}`,
          detail: `${d.note.trim()} Removed from ${d.day} Q${d.slot}; not returned to the Survival reserve. Full record in data/nba/quarantine.json.`,
        });
      } else {
        next.calendar.reserve.push(d.id);
        // The old answer stays unreleased until the day it would have been played has passed.
        next.calendar.reserveNotBefore = { ...(next.calendar.reserveNotBefore ?? {}), [d.id]: addDays(d.day, 1) };
      }
      id = nf.id;
    } else if (d.verdict !== 'retained') throw new Error(`${at}: unknown verdict ${String(d.verdict)}`);
    const f = byId.get(id)!;
    entries.push({
      day: d.day,
      slot: d.slot,
      id,
      ...(d.verdict === 'replaced' ? { replaced: d.id } : {}),
      verdict: d.verdict,
      format: f.question.format?.kind ?? 'recall',
      note: d.note.trim(),
      batch: batch.batch,
      editor: batch.editor,
      ...(prior ? { supersedes: prior.batch } : {}),
    });
  }
  entries.sort((a, b) => a.day.localeCompare(b.day) || a.slot - b.slot);
  return { data: next, audit: { version: 1, entries }, quarantined };
}

const write = (path: string, value: unknown, indent = 1) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, indent)}\n`);
};

function main() {
  const arg = (name: string) => {
    const i = process.argv.indexOf(name);
    return i > -1 ? process.argv[i + 1] : undefined;
  };
  const file = arg('--batch');
  if (!file) throw new Error('usage: revise.ts --batch file.json[,file2.json…] [--check] [--scope FROM..TO]');
  // Several disjoint batches (comma-separated) are applied together and validated once.
  const batches = file.split(',').map((f) => JSON.parse(readFileSync(f, 'utf8')) as Batch);
  const today = puzzleDay(new Date());
  let data = loadNbaData();
  let audit = readAudit();
  const quarantined: Fact[] = [];
  for (const b of batches) {
    const out = applyBatch(data, audit, b, today);
    ({ data, audit } = out);
    quarantined.push(...out.quarantined);
  }
  const batch = { batch: batches.map((b) => b.batch).join('+'), editor: '', decisions: batches.flatMap((b) => b.decisions) };
  const report = validateNba(data);
  // --scope FROM..TO: while disjoint batches are in flight, ignore the daily-variety
  // errors of days outside this batch's range (they belong to other editors).
  const scope = arg('--scope')?.split('..');
  if (scope && process.argv.includes('--check')) {
    const [from, to] = scope as [string, string];
    report.errors = report.errors.filter((e) => {
      const day = /^(\d{4}-\d{2}-\d{2}): /.exec(e)?.[1];
      const variety = /(\(2\/2\/1 allows at most 2\)|every official day uses all three formats\)|uses the retired \w+ format|repeats the format sequence of .*)$/.test(e);
      return !(day && variety && (day < from || day > to));
    });
  }
  if (report.errors.length) {
    for (const e of report.errors) console.error(`error: ${e}`);
    process.exit(1);
  }
  const counts = { retained: 0, reframed: 0, replaced: 0 };
  for (const d of batch.decisions) counts[d.verdict]++;
  if (process.argv.includes('--check')) {
    console.log(`Batch ${batch.batch} is valid: ${JSON.stringify(counts)} (nothing written)`);
    return;
  }
  // facts.json is written with one-space indentation, as before.
  write(join(DATA_DIR, 'facts.json'), data.facts);
  write(join(DATA_DIR, 'calendar.json'), data.calendar);
  write(AUDIT_PATH, audit);
  if (quarantined.length) {
    const qPath = join(DATA_DIR, 'quarantine.json');
    write(qPath, [...(JSON.parse(readFileSync(qPath, 'utf8')) as Fact[]), ...quarantined], 2);
    write(join(DATA_DIR, 'rejected.json'), data.rejected, 2);
  }
  console.log(`Applied batch ${batch.batch}: ${JSON.stringify(counts)}`);
}

if (process.argv[1]?.endsWith('revise.ts')) main();
