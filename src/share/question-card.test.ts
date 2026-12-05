import { describe, expect, it } from 'vitest';
import { PROMO_QUESTIONS } from '../content/promo';
import { paintQuestionCard, QUESTION_CARD_SIZE, questionCardAlt, questionCardModel } from './question-card';

// The brand symbol is drawn with Path2D, which Node lacks; the recorder never reads it.
(globalThis as { Path2D?: unknown }).Path2D ??= class { constructor(_d?: string) {} };

/** A 2D context that records every string drawn, and measures text at a fixed advance. */
function recorder() {
  const drawn: string[] = [];
  const noop = () => {};
  const ctx = new Proxy({ drawn } as Record<string, unknown>, {
    get(target, key) {
      if (key in target) return target[key as string];
      if (key === 'fillText' || key === 'strokeText') return (s: string) => { drawn.push(String(s)); };
      if (key === 'measureText') return (s: string) => ({ width: String(s).length * 24 });
      if (key === 'drawImage') return () => { throw new Error('the question card must not draw images'); };
      return noop;
    },
    set(target, key, value) { target[key as string] = value; return true; },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, drawn };
}

describe('question card model', () => {
  it('keeps only what the question shows before a guess', () => {
    const q = PROMO_QUESTIONS.find((p) => p.slug === 'biggest-blowout')!.example.question;
    const m = questionCardModel(q);
    expect(m).toEqual({
      prompt: q.prompt,
      context: 'Grizzlies vs Thunder · 2021–22',
      low: '25',
      high: '100',
      unit: 'points',
    });
  });

  it('drops a chart-reading sentence, since the card has no chart', () => {
    const q = PROMO_QUESTIONS.find((p) => p.slug === 'celtics-2024-wins')!.example.question;
    expect(q.chart).toBeDefined();
    expect(questionCardModel(q).prompt).toBe('How many games did the 2023–24 Celtics win?');
    expect(questionCardModel({ ...q, chart: undefined }).prompt).toBe(q.prompt);
  });

  it.each(PROMO_QUESTIONS.map((p) => [p.slug, p] as const))('%s: the model and the painted card carry no answer, note or reveal', (_, p) => {
    const q = p.example.question;
    const m = questionCardModel(q);
    const json = JSON.stringify(m);
    expect(json).not.toContain(q.note);
    expect(json).not.toContain(p.example.why);
    expect(json).not.toContain(q.source.quote);
    const { ctx, drawn } = recorder();
    paintQuestionCard(ctx, m);
    const text = drawn.join('\n');
    expect(text).not.toContain(q.note);
    expect(text).not.toContain(p.example.why);
    // The answer as a number appears nowhere unless it is a scale end (it never is for a live question).
    const answer = String(q.answer);
    const ends = [String(q.min), String(q.max)];
    if (!ends.includes(answer)) expect(drawn.some((s) => s.split(/[^0-9.,]+/).includes(answer))).toBe(false);
    expect(text).toContain('Stat Window');
    expect(text).toContain('?');
  });

  it('drops the centre label rather than let a long unit run into it', () => {
    const base = { prompt: 'How many?', context: 'NBA', low: '0', high: '100', unit: 'points' };
    const short = recorder();
    paintQuestionCard(short.ctx, base);
    expect(short.drawn).toContain('Guess the range');
    const long = recorder();
    paintQuestionCard(long.ctx, { ...base, high: '10,000', unit: 'regular-season minutes played' });
    expect(long.drawn).not.toContain('Guess the range');
    expect(long.drawn).toContain(' regular-season minutes played');
  });

  it('is the 1200×630 Open Graph size', () => {
    expect(QUESTION_CARD_SIZE).toEqual({ width: 1200, height: 630 });
  });

  it('describes the image for screen readers with the question and the scale, never the answer', () => {
    const q = PROMO_QUESTIONS.find((p) => p.slug === 'biggest-blowout')!.example.question;
    expect(questionCardAlt(questionCardModel(q))).toBe(`Stat Window question card: “${q.prompt}” Guess a range between 25 and 100 points.`);
  });
});
