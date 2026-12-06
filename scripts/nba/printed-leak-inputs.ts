/** The real exposures and targets for the printed-figure leak gate (printed-leak.ts). */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CORE_INTRO, FORMAT_GUIDE } from '../../src/content/teaching.ts';
import { PROMO_QUESTIONS } from '../../src/content/promo.ts';
import { dayExposures, exampleExposure, htmlExposures, type Exposure, type Rel } from './printed-leak.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const DAYS_DIR = join(ROOT, 'content', 'days');

type FactRel = { id: string; player: string | null; franchise: string | null; season: string | null };

/** Each question's facts.json relation (player, franchise, season), by question id (V7 fix, critic E-07). */
export function factRelations(): Map<string, Rel> {
  const facts = JSON.parse(readFileSync(join(ROOT, 'data', 'nba', 'facts.json'), 'utf8')) as FactRel[];
  return new Map(facts.map((f) => [f.id, { player: f.player, franchise: f.franchise, season: f.season }]));
}

export function realInputs() {
  const days = readdirSync(DAYS_DIR).filter((n) => n.endsWith('.json')).sort().map((n) => JSON.parse(readFileSync(join(DAYS_DIR, n), 'utf8')));
  const rels = factRelations();
  const { exposures, targets } = dayExposures(days, (id) => rels.get(id));
  const relOf = (e: { id: string; question?: { id: string } }) => rels.get(e.question?.id ?? e.id) ?? rels.get(e.id);
  const always: Exposure[] = [
    ...Object.entries(FORMAT_GUIDE).map(([k, g]) => exampleExposure(`teaching:${k}`, g.example as never, [g.tip], relOf(g.example as never))),
    exampleExposure('teaching:core', CORE_INTRO as never, [], relOf(CORE_INTRO as never)),
    ...PROMO_QUESTIONS.map((p) => exampleExposure(`promo:${p.slug}`, p.example as never, [p.hook ?? ''], relOf(p.example as never))),
    ...htmlExposures(join(ROOT, 'public')),
  ];
  return { targets, exposures: [...always, ...exposures] };
}
