/**
 * revise.ts: promoting a reserve fact into a replaced slot (`fromReserve`) and sending
 * the spoiled fact to quarantine (`quarantine`) instead of back to the reserve.
 */
import { describe, expect, it } from 'vitest';
import { applyBatch, type Audit, type Batch } from './revise.ts';
import { loadNbaData, type NbaData } from './model.ts';

const TODAY = '2026-12-05';
const real = loadNbaData();
const kind = (d: NbaData, id: string) => d.facts.find((f) => f.id === id)!.question.format?.kind ?? 'recall';

/** The last calendar day, one of its recall slots, and a recall reserve fact nothing else shows. */
function setup() {
  const day = real.calendar.days.at(-1)!;
  const slot = day.questions.findIndex((id) => kind(real, id) === 'recall') + 1;
  const old = day.questions[slot - 1]!;
  const promoted = real.calendar.reserve.find((id) => kind(real, id) === 'recall' && !(id in (real.calendar.reserveNotBefore ?? {})))!;
  return { day, slot, old, promoted };
}

describe('revise.ts: replace from the reserve, quarantine the spoiled fact', () => {
  it('promotes a reserve fact into the slot and removes it from the reserve', () => {
    const { day, slot, old, promoted } = setup();
    const batch: Batch = { batch: 't', editor: 'e', decisions: [{ day: day.date, slot, id: old, verdict: 'replaced', note: 'spoiled', fromReserve: promoted }] };
    const { data, audit } = applyBatch(real, { version: 1, entries: [] }, batch, TODAY);
    expect(data.calendar.days.at(-1)!.questions[slot - 1]).toBe(promoted);
    expect(data.calendar.reserve).not.toContain(promoted);
    // Without quarantine the old behaviour stands: the old fact goes to the reserve, embargoed.
    expect(data.calendar.reserve).toContain(old);
    expect(audit.entries[0]).toMatchObject({ id: promoted, replaced: old, verdict: 'replaced' });
  });

  it('sends the replaced fact to quarantine, not the reserve, with a rejected.json record', () => {
    const { day, slot, old, promoted } = setup();
    const batch: Batch = {
      batch: 't', editor: 'e',
      decisions: [{ day: day.date, slot, id: old, verdict: 'replaced', note: 'answer printed earlier', fromReserve: promoted, quarantine: true }],
    };
    const { data, quarantined } = applyBatch(real, { version: 1, entries: [] }, batch, TODAY);
    expect(data.calendar.reserve).not.toContain(old);
    expect(data.calendar.reserveNotBefore?.[old]).toBeUndefined();
    expect(data.facts.some((f) => f.id === old)).toBe(false);
    expect(quarantined.map((f) => f.id)).toEqual([old]);
    expect(data.rejected.at(-1)).toMatchObject({ reason: expect.stringContaining('quarantined') });
    expect(data.rejected.at(-1)!.claim.startsWith(`${old}:`)).toBe(true);
  });

  it('can reframe the promoted fact in the same decision (patch), e.g. to match the slot format', () => {
    const { day, slot, old, promoted } = setup();
    const batch: Batch = {
      batch: 't', editor: 'e',
      decisions: [{ day: day.date, slot, id: old, verdict: 'replaced', note: 'n', fromReserve: promoted, patch: { question: { context: 'New context' } } }],
    };
    const { data } = applyBatch(real, { version: 1, entries: [] }, batch, TODAY);
    expect(data.facts.find((f) => f.id === promoted)!.question.context).toBe('New context');
  });

  it('refuses a fromReserve id that is not in the reserve, and both newFact and fromReserve', () => {
    const { day, slot, old, promoted } = setup();
    const scheduled = real.calendar.days[0]!.questions[0]!;
    const one = (extra: object): Batch => ({ batch: 't', editor: 'e', decisions: [{ day: day.date, slot, id: old, verdict: 'replaced', note: 'n', ...extra }] });
    expect(() => applyBatch(real, { version: 1, entries: [] }, one({ fromReserve: scheduled }), TODAY)).toThrow(/not in the reserve/);
    const nf = real.facts.find((f) => f.id === promoted)!;
    expect(() => applyBatch(real, { version: 1, entries: [] }, one({ fromReserve: promoted, newFact: { ...nf, id: 'x' } }), TODAY)).toThrow(/either/);
  });

  it('refuses to quarantine a fact that another fact shows or derives from', () => {
    const { day, slot, promoted } = setup();
    const d = structuredClone(real);
    const old = d.calendar.days.at(-1)!.questions[slot - 1]!;
    const other = d.facts.find((f) => f.id === d.calendar.reserve.at(-1))!;
    other.question.format = { kind: 'reference', references: [old] };
    const batch: Batch = { batch: 't', editor: 'e', decisions: [{ day: day.date, slot, id: old, verdict: 'replaced', note: 'n', fromReserve: promoted, quarantine: true }] };
    expect(() => applyBatch(d, { version: 1, entries: [] }, batch, TODAY)).toThrow(/shown or derived by/);
  });

  it('re-decides a slot an earlier batch audited only with revisit, superseding its entry', () => {
    const { day, slot, old, promoted } = setup();
    const audit: Audit = { version: 1, entries: [{ day: day.date, slot, id: old, verdict: 'retained', format: 'recall', note: 'old', batch: 'v52-A', editor: 'a' }] };
    const dec = { day: day.date, slot, id: old, verdict: 'replaced' as const, note: 'n', fromReserve: promoted };
    expect(() => applyBatch(real, audit, { batch: 't', editor: 'e', decisions: [dec] }, TODAY)).toThrow(/already audited/);
    const out = applyBatch(real, audit, { batch: 't', editor: 'e', decisions: [{ ...dec, revisit: true }] }, TODAY);
    expect(out.audit.entries).toHaveLength(1);
    expect(out.audit.entries[0]).toMatchObject({ id: promoted, replaced: old, batch: 't', supersedes: 'v52-A' });
    // Two decisions for one slot inside a single batch are still refused.
    expect(() => applyBatch(real, audit, { batch: 't', editor: 'e', decisions: [{ ...dec, revisit: true }, { ...dec, id: promoted, verdict: 'retained', revisit: true }] }, TODAY)).toThrow(/already audited/);
  });

  it('still refuses published days', () => {
    const { slot, promoted } = setup();
    const d0 = real.calendar.days.find((d) => d.date === TODAY)!;
    const batch: Batch = { batch: 't', editor: 'e', decisions: [{ day: TODAY, slot, id: d0.questions[slot - 1]!, verdict: 'replaced', note: 'n', fromReserve: promoted }] };
    expect(() => applyBatch(real, { version: 1, entries: [] }, batch, TODAY)).toThrow(/published/);
  });
});
