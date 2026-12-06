import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadNbaData } from './model.ts';
import { buildCatalog, CATALOG_PATH, leakHorizon, serializeCatalog, spentReserves } from './survival.ts';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { factRelations } from './printed-leak-inputs.ts';
import { formatHit, revealExposures, scan, type Target } from './printed-leak.ts';

describe('survival catalog', () => {
  const data = loadNbaData();
  it('the committed catalog is exactly what data/nba builds', () => {
    expect(readFileSync(CATALOG_PATH, 'utf8')).toBe(serializeCatalog(buildCatalog(data)));
  });
  it('a reserve that moves onto a day is caught', () => {
    const prev = buildCatalog(data);
    const moved = structuredClone(data);
    // A reserve the catalog actually serves (printed reserves are held out, critic E-12).
    const id = prev.reserves[0]!.id;
    moved.calendar.reserve = moved.calendar.reserve.filter((r) => r !== id);
    moved.calendar.days[40]!.questions[0] = id;
    expect(spentReserves(prev, moved)).toEqual([id]);
    expect(spentReserves(prev, data)).toEqual([]);
  });
  it('holds a question back until the daily answer its text prints has been played', () => {
    const a = structuredClone(data.facts[0]!);
    const b = structuredClone(data.facts[1]!);
    a.id = 'nba-a';
    b.id = 'nba-b';
    b.season = a.season;
    b.answer = 4321;
    b.question.step = 1;
    a.question.reveal = 'They also won 4321 games that year.';
    const scheduled = new Map([['nba-a', '2026-11-20'], ['nba-b', '2026-12-30']]);
    expect(leakHorizon(a, scheduled, [a, b])).toEqual({ notBefore: '2026-12-31', leaks: ['nba-b'] });
    a.question.reveal = 'Nothing to see.';
    a.claim = 'Nothing.';
    a.source.quote = 'Nothing.';
    expect(leakHorizon(a, scheduled, [a, b]).notBefore).toBe('2026-11-21');
  });
  it('a reveal that names another daily player and prints their answer is held (critic case: Wilt 78 vs Baylor 71)', () => {
    const tag = buildCatalog(data).tags['nba-wilt61-78']!;
    expect(tag.leaks).toContain('nba-baylor60-71');
    const baylor = data.calendar.days.find((d) => d.questions.includes('nba-baylor60-71'))!.date;
    expect(tag.notBefore! > baylor).toBe(true);
  });
  it('a reserve fact whose answer a published or upcoming daily reveal prints (note, fun fact, story) is never served (critic E-12)', () => {
    const catalog = buildCatalog(data);
    const rels = factRelations();
    const targets: Target[] = catalog.reserves.map((q) => ({
      id: q.id, date: '9999-12-31', slot: 1, answer: q.answer, step: q.step, percent: /percent|%/.test(q.unit.plural), unit: q.unit.plural, prompt: q.prompt, subjects: q.meta?.subjects ?? [], ...(rels.get(q.id) ? { rel: rels.get(q.id)! } : {}),
    }));
    const dir = join(import.meta.dirname, '..', '..', 'content', 'days');
    const days = readdirSync(dir).filter((n) => n.endsWith('.json')).map((n) => JSON.parse(readFileSync(join(dir, n), 'utf8')));
    expect(scan(targets, revealExposures(days, (id) => rels.get(id))).map(formatHit)).toEqual([]);
    // The critic's cases: Klay's 11 (12-04 Q5 reveal), Giannis's 17, Oscar's 899, the 2012–13 Heat's 66.
    for (const id of ['nba-klay16-wcf-threes', 'nba-giannis21-g6-ft', 'nba-oscar62-assists', 'nba-heat13-wins']) {
      expect(catalog.tags[id], id).toBeUndefined();
      expect(catalog.reserves.some((q) => q.id === id), id).toBe(false);
    }
  });
});
