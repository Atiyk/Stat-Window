/** The real exposures and targets for the printed-figure leak gate (printed-leak.ts). */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CORE_INTRO, FORMAT_GUIDE } from '../../src/content/teaching.ts';
import { PROMO_QUESTIONS } from '../../src/content/promo.ts';
import { dayExposures, exampleExposure, htmlExposures, type Exposure } from './printed-leak.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const DAYS_DIR = join(ROOT, 'content', 'days');

export function realInputs() {
  const days = readdirSync(DAYS_DIR).filter((n) => n.endsWith('.json')).sort().map((n) => JSON.parse(readFileSync(join(DAYS_DIR, n), 'utf8')));
  const { exposures, targets } = dayExposures(days);
  const always: Exposure[] = [
    ...Object.entries(FORMAT_GUIDE).map(([k, g]) => exampleExposure(`teaching:${k}`, g.example as never, [g.tip])),
    exampleExposure('teaching:core', CORE_INTRO as never),
    ...PROMO_QUESTIONS.map((p) => exampleExposure(`promo:${p.slug}`, p.example as never, [p.hook ?? ''])),
    ...htmlExposures(join(ROOT, 'public')),
  ];
  return { targets, exposures: [...always, ...exposures] };
}
