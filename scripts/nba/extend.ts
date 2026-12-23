/**
 * Appends reviewed days of new facts to the end of the NBA calendar (docs/CONTENT.md, "Adding a day").
 *
 * revise.ts re-decides slots that already exist; this adds days after the last one. A batch holds
 * whole days: a date, a theme and five new facts in ladder order, each with its editorial note.
 * Every slot is recorded in data/nba/editorial/extension-audit.json with the verdict `added`.
 * Existing days, the reserve and earlier audits are never touched, and the whole database must
 * still pass validateNba afterwards. Day files follow through `npm run content:publish`.
 *
 *   node --experimental-strip-types scripts/nba/extend.ts --batch a.json[,b.json…] [--check]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { addDays, puzzleDay } from '../../src/engine/daily.ts';
import { DATA_DIR, loadNbaData, validateNba, type Fact, type NbaData, type Theme } from './model.ts';

export type NewDay = { date: string; theme: Theme; questions: { note: string; fact: Fact }[] };
export type ExtensionBatch = { batch: string; editor: string; days: NewDay[] };
export type ExtensionEntry = { day: string; slot: number; id: string; verdict: 'added'; format: string; note: string; batch: string; editor: string };
export type ExtensionAudit = { version: 1; entries: ExtensionEntry[] };

export const EXTENSION_AUDIT_PATH = join(DATA_DIR, 'editorial', 'extension-audit.json');

export function readExtensionAudit(path = EXTENSION_AUDIT_PATH): ExtensionAudit {
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as ExtensionAudit) : { version: 1, entries: [] };
}

/** Applies `batch` to copies of `data` and `audit`. Throws on a day that cannot be appended. */
export function extendCalendar(data: NbaData, audit: ExtensionAudit, batch: ExtensionBatch, today: string): { data: NbaData; audit: ExtensionAudit } {
  const next = structuredClone(data);
  const entries = [...audit.entries];
  const ids = new Set(next.facts.map((f) => f.id));
  for (const d of batch.days) {
    const at = `${batch.batch} ${d.date}`;
    if (d.date <= today) throw new Error(`${at}: ${d.date} is published; only future days can be added`);
    const last = next.calendar.days.at(-1)!.date;
    if (d.date !== addDays(last, 1)) throw new Error(`${at}: the calendar ends on ${last}; the next day must be ${addDays(last, 1)}`);
    if (d.questions.length !== 5) throw new Error(`${at}: has ${d.questions.length} questions; need 5`);
    d.questions.forEach(({ note, fact }, i) => {
      if (!note?.trim()) throw new Error(`${at} Q${i + 1}: every added question needs an editorial note`);
      if (ids.has(fact.id)) throw new Error(`${at} Q${i + 1}: ${fact.id} already exists`);
      ids.add(fact.id);
      next.facts.push(structuredClone(fact));
      entries.push({ day: d.date, slot: i + 1, id: fact.id, verdict: 'added', format: fact.question.format?.kind ?? 'recall', note: note.trim(), batch: batch.batch, editor: batch.editor });
    });
    next.calendar.days.push({ date: d.date, theme: d.theme, questions: d.questions.map((q) => q.fact.id) });
  }
  return { data: next, audit: { version: 1, entries } };
}

function main() {
  const i = process.argv.indexOf('--batch');
  const files = i > -1 ? process.argv[i + 1] : undefined;
  if (!files) throw new Error('usage: extend.ts --batch file.json[,file2.json…] [--check]');
  let data = loadNbaData();
  let audit = readExtensionAudit();
  const today = puzzleDay(new Date());
  let added = 0;
  for (const f of files.split(',')) {
    const batch = JSON.parse(readFileSync(f, 'utf8')) as ExtensionBatch;
    ({ data, audit } = extendCalendar(data, audit, batch, today));
    added += batch.days.length;
  }
  const report = validateNba(data);
  if (report.errors.length) {
    for (const e of report.errors) console.error(`error: ${e}`);
    process.exit(1);
  }
  if (process.argv.includes('--check')) {
    console.log(`Extension is valid: ${added} days (nothing written)`);
    return;
  }
  const write = (path: string, value: unknown) => writeFileSync(path, `${JSON.stringify(value, null, 1)}\n`);
  write(join(DATA_DIR, 'facts.json'), data.facts);
  write(join(DATA_DIR, 'calendar.json'), data.calendar);
  write(EXTENSION_AUDIT_PATH, audit);
  console.log(`Added ${added} days, through ${data.calendar.days.at(-1)!.date}. Now run npm run content:publish.`);
}

if (process.argv[1]?.endsWith('extend.ts')) main();
