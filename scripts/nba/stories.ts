/**
 * Applies a reviewed batch of V7 reveal stories (docs/V7-SPRINT.md 4.4) to data/nba/facts.json.
 * Stories then reach content/days only through `npm run content:publish`, like every other field.
 *
 * A batch names each story's day, slot and fact id, so a story written for one slot cannot land on
 * another after a reschedule. Published days (on or before today, Eastern) are refused: their files
 * are frozen, and the publisher would refuse the change anyway. The whole database must still pass
 * validateNba afterwards (schema, approved source, no repeat of the note or a fun fact, no later
 * same-day or reserve answer); the printed-leak gate then checks every later day.
 *
 *   node --experimental-strip-types scripts/nba/stories.ts --batch file.json [--check]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { puzzleDay } from '../../src/engine/daily.ts';
import type { Story } from '../../src/content/schema.ts';
import { DATA_DIR, loadNbaData, validateNba, type NbaData } from './model.ts';

/** `story: null` drops the slot's story (a reviewed removal, e.g. one that printed a later answer). */
export type StoryEntry = { day: string; slot: number; id: string; story: Story | null };
export type StoryBatch = { batch: string; editor: string; stories: StoryEntry[] };

export function applyStories(data: NbaData, batch: StoryBatch, today: string): NbaData {
  const next = structuredClone(data);
  const seen = new Set<string>();
  for (const s of batch.stories) {
    const at = `${batch.batch} ${s.day} Q${s.slot}`;
    if (s.day <= today) throw new Error(`${at}: ${s.day} is published; its file is frozen`);
    const day = next.calendar.days.find((d) => d.date === s.day);
    if (!day) throw new Error(`${at}: not in the calendar`);
    const id = day.questions[s.slot - 1];
    if (id !== s.id) throw new Error(`${at}: slot ${s.slot} is ${id ?? 'empty'}, not ${s.id}`);
    if (seen.has(s.id)) throw new Error(`${at}: ${s.id} has a story twice in this batch`);
    seen.add(s.id);
    const q = next.facts.find((f) => f.id === s.id)!.question;
    if (s.story) q.story = s.story;
    else delete q.story;
  }
  return next;
}

function main() {
  const i = process.argv.indexOf('--batch');
  const file = i > -1 ? process.argv[i + 1] : undefined;
  if (!file) throw new Error('usage: stories.ts --batch file.json [--check]');
  const batch = JSON.parse(readFileSync(file, 'utf8')) as StoryBatch;
  const data = applyStories(loadNbaData(), batch, puzzleDay(new Date()));
  const report = validateNba(data);
  if (report.errors.length) {
    for (const e of report.errors) console.error(`error: ${e}`);
    process.exit(1);
  }
  if (process.argv.includes('--check')) {
    console.log(`Story batch ${batch.batch} is valid: ${batch.stories.length} stories (nothing written)`);
    return;
  }
  writeFileSync(join(DATA_DIR, 'facts.json'), `${JSON.stringify(data.facts, null, 1)}\n`);
  console.log(`Applied story batch ${batch.batch}: ${batch.stories.length} stories. Now run npm run content:publish.`);
}

if (process.argv[1]?.endsWith('stories.ts')) main();
