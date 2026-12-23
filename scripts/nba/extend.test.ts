import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/engine/daily.ts';
import { extendCalendar, type ExtensionBatch } from './extend.ts';
import { loadNbaData, type Fact } from './model.ts';

const real = loadNbaData();
const last = real.calendar.days.at(-1)!;
const fact = (n: number): Fact => ({ ...structuredClone(real.facts[0]!), id: `nba-extension-test-${n}` });
const batch = (date: string, patch: Partial<ExtensionBatch['days'][0]> = {}): ExtensionBatch => ({
  batch: 't', editor: 'e',
  days: [{ date, theme: { ...last.theme, id: 'extension-test' }, questions: [1, 2, 3, 4, 5].map((n) => ({ note: 'a reason', fact: fact(n) })), ...patch }],
});
const apply = (b: ExtensionBatch, today = '2026-12-01') => extendCalendar(real, { version: 1, entries: [] }, b, today);
const nextDay = addDays(last.date, 1);

describe('adding days to the end of the calendar', () => {
  it('appends the day, its facts and one audit entry per slot, and leaves the rest alone', () => {
    const before = structuredClone(real);
    const out = apply(batch(nextDay));
    expect(out.data.calendar.days.slice(0, -1)).toEqual(real.calendar.days);
    expect(out.data.facts.slice(0, real.facts.length)).toEqual(real.facts);
    expect(out.data.calendar.reserve).toEqual(real.calendar.reserve);
    expect(out.data.calendar.days.at(-1)!.questions).toEqual([1, 2, 3, 4, 5].map((n) => `nba-extension-test-${n}`));
    expect(out.audit.entries.map((e) => [e.day, e.slot, e.verdict])).toEqual([1, 2, 3, 4, 5].map((s) => [nextDay, s, 'added']));
    expect(real).toEqual(before);
  });
  it('refuses a gap, an existing day, a published day, a short day, a known id and a missing note', () => {
    expect(() => apply(batch(addDays(nextDay, 1)))).toThrow(/next day must be/);
    expect(() => apply(batch(last.date))).toThrow(/next day must be/);
    expect(() => apply(batch(nextDay), nextDay)).toThrow(/is published/);
    expect(() => apply(batch(nextDay, { questions: batch(nextDay).days[0]!.questions.slice(1) }))).toThrow(/need 5/);
    const known = batch(nextDay);
    known.days[0]!.questions[2]!.fact.id = real.facts[0]!.id;
    expect(() => apply(known)).toThrow(/already exists/);
    const silent = batch(nextDay);
    silent.days[0]!.questions[0]!.note = ' ';
    expect(() => apply(silent)).toThrow(/editorial note/);
  });
});
