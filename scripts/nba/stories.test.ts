/** stories.ts: a reviewed batch of V7 reveal stories lands on unpublished facts only. */
import { describe, expect, it } from 'vitest';
import { applyStories, type StoryBatch } from './stories.ts';
import { loadNbaData } from './model.ts';

const real = loadNbaData();
const story = { kind: 'context' as const, text: 'A sourced line of context that the note does not already give.', source: { name: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/X', quote: 'a verified supporting excerpt' } };
const dayOf = (date: string) => real.calendar.days.find((d) => d.date === date)!;

describe('stories.ts', () => {
  it('sets the story on the fact in that slot of an unpublished day', () => {
    const day = dayOf('2026-12-30');
    const batch: StoryBatch = { batch: 't', editor: 'e', stories: [{ day: day.date, slot: 2, id: day.questions[1]!, story }] };
    const next = applyStories(real, batch, '2026-12-05');
    expect(next.facts.find((f) => f.id === day.questions[1])!.question.story).toEqual(story);
    // The input is not mutated.
    expect(real.facts.find((f) => f.id === day.questions[1])!.question.story).toBeUndefined();
  });
  it('refuses a published day (on or before today), a wrong id for the slot, and a duplicate', () => {
    const pub = dayOf('2026-12-05');
    expect(() => applyStories(real, { batch: 't', editor: 'e', stories: [{ day: pub.date, slot: 1, id: pub.questions[0]!, story }] }, '2026-12-05')).toThrow(/published/);
    const day = dayOf('2026-12-30');
    expect(() => applyStories(real, { batch: 't', editor: 'e', stories: [{ day: day.date, slot: 1, id: day.questions[1]!, story }] }, '2026-12-05')).toThrow(/slot 1 is/);
    const twice = { day: day.date, slot: 1, id: day.questions[0]!, story };
    expect(() => applyStories(real, { batch: 't', editor: 'e', stories: [twice, twice] }, '2026-12-05')).toThrow(/twice/);
  });
  it('a null story removes the story from that slot (a reviewed drop, e.g. a story that printed a later answer)', () => {
    const day = dayOf('2026-12-14');
    expect(real.facts.find((f) => f.id === day.questions[0])!.question.story).toBeDefined();
    const next = applyStories(real, { batch: 't', editor: 'e', stories: [{ day: day.date, slot: 1, id: day.questions[0]!, story: null }] }, '2026-12-05');
    expect(next.facts.find((f) => f.id === day.questions[0])!.question).not.toHaveProperty('story');
  });
});
