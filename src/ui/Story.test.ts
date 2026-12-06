import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StorySchema, type Story as StoryContent } from '../content/schema';
import { revealExtras, Story } from './Story';

const unit = { singular: 'made three-pointer', plural: 'made three-pointers' };
const story: StoryContent = StorySchema.parse({
  kind: 'comparison',
  text: 'Orlando’s 23 was an NBA record at the time, more than half of what two teams made together in 2016.',
  compare: [
    { label: 'Magic at Sacramento, 2009', value: 23, answer: true },
    { label: 'Warriors + Mavericks, 2016', value: 39 },
  ],
  source: { name: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Orlando_Magic', quote: 'fixture quote for a test' },
});
const render = (s: StoryContent, step = 1) => renderToStaticMarkup(createElement(Story, { story: s, question: { step, unit } }));

describe('Story', () => {
  it('renders the line and zero-based proportional bars, the answer marked in text and colour hook', () => {
    const html = render(story);
    expect(html).toContain('data-kind="comparison"');
    expect(html).toContain(story.text.replace('’', '’'));
    expect(html).toContain('aria-label="For scale"');
    // 39 is the largest value: full width; 23/39 of it for the answer.
    expect(html).toContain('inline-size:100%');
    expect(html).toContain(`inline-size:${(23 / 39) * 100}%`);
    expect(html).toMatch(/data-answer="true"[^]*23[^]*made three-pointers \(the answer\)/);
    expect(html.match(/\(the answer\)/g)).toHaveLength(1);
  });

  it('keeps the precision of each value', () => {
    const decimals = StorySchema.parse({ ...story, compare: [{ label: 'Jackson', value: 8.7, answer: true }, { label: 'Stockton', value: 14.5 }, { label: 'Zero', value: 0 }] });
    const html = render(decimals, 0.1);
    expect(html).toContain('8.7');
    expect(html).toContain('14.5');
    expect(html).toContain('inline-size:0%');
  });

  it('a story without a comparison is just its line', () => {
    const html = render({ ...story, kind: 'significance', compare: undefined });
    expect(html).not.toContain('reveal-story__bars');
    expect(html).toContain('data-kind="significance"');
  });

  it('a story replaces the bonus fact; without one the reveal is unchanged', () => {
    expect(revealExtras({ story }, { text: 'fact' })).toEqual({ story, funFact: null });
    expect(revealExtras({}, { text: 'fact' })).toEqual({ story: null, funFact: { text: 'fact' } });
  });
});
