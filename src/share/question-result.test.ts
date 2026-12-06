import { describe, expect, it } from 'vitest';
import { PROMO_QUESTIONS } from '../content/promo';
import {
  CLAIM_NOTE, claimInvite, claimTier, comparisonLine, questionHook, questionReplyLine, questionResultText, questionResultTier, xQuestionIntent,
} from './question-result';

const URL_ = 'https://www.statwindow.app/q/warriors-2016-wins?s=86&m=copy';
const PROMPT = 'How many games did the 2015–16 Warriors win?';

describe('question result tier (performance.ts language)', () => {
  it('a miss is a Brick whatever the window was worth', () => {
    expect(questionResultTier({ hit: false, points: 0 }).name).toBe('Brick');
  });
  it.each([[0, 'Bucket'], [39, 'Bucket'], [40, 'Good Look'], [74, 'Good Look'], [75, 'Sniper'], [86, 'Sniper'], [90, 'On Fire'], [100, 'On Fire']])(
    'a catch worth %i is %s', (points, name) => {
      expect(questionResultTier({ hit: true, points }).name).toBe(name);
    });
  it('a claimed score names a tier only when it can only be a catch', () => {
    expect(claimTier(86)?.name).toBe('Sniper');
    expect(claimTier(1)?.name).toBe('Bucket');
    // 0 is a Brick or a zero-point catch: never guessed.
    expect(claimTier(0)).toBeNull();
    expect(claimTier(101)).toBeNull();
    expect(claimTier(2.5)).toBeNull();
  });
});

describe('share text', () => {
  it('carries the question, the score out of 100, the tier, a hook and the link, in that order', () => {
    expect(questionResultText({ prompt: PROMPT, hit: true, points: 86, url: URL_ })).toBe([
      'Stat Window 🏀',
      PROMPT,
      '86/100 · 🎯 Sniper',
      'Think you can get closer?',
      URL_,
    ].join('\n'));
  });
  it('a miss is shared as a Brick with its own hook', () => {
    expect(questionResultText({ prompt: PROMPT, hit: false, points: 0, url: URL_ }).split('\n').slice(2, 4))
      .toEqual(['0/100 · 🧱 Brick', 'Can you catch it?']);
  });
  it('hooks fit the result', () => {
    expect(questionHook({ hit: true, points: 0 })).toBe('Think you can get tighter?');
    expect(questionHook({ hit: true, points: 100 })).toBe('Can you match it?');
    expect(questionHook({ hit: true, points: 52 })).toBe('Think you can get closer?');
  });
  it.each(PROMO_QUESTIONS.map((p) => [p.slug, p] as const))('%s: never contains the answer, the note or the reveal', (_, p) => {
    const q = p.example.question;
    for (const r of [{ hit: true, points: 86 }, { hit: false, points: 0 }]) {
      const text = questionResultText({ prompt: q.prompt, ...r, url: URL_ });
      expect(text).not.toContain(q.note);
      expect(text).not.toContain(p.example.why);
      const numbers = text.replace(URL_, '').split(/[^0-9]+/);
      if (!q.prompt.split(/[^0-9]+/).includes(String(q.answer)) && ![86, 0, 100].includes(q.answer)) expect(numbers).not.toContain(String(q.answer));
    }
  });
});

describe('X composer', () => {
  it('puts the score, tier and hook in the text and the link in url', () => {
    const u = new URL(xQuestionIntent({ prompt: PROMPT, hit: true, points: 86, url: URL_ }));
    expect(u.origin + u.pathname).toBe('https://x.com/intent/tweet');
    expect(u.searchParams.get('url')).toBe(URL_);
    expect(u.searchParams.get('text')).toBe(`${PROMPT}\n86/100 · 🎯 Sniper on Stat Window. Think you can get closer?`);
  });
  it('leaves out a prompt too long for one post', () => {
    const long = `${'Very long question '.repeat(14)}?`;
    expect(new URL(xQuestionIntent({ prompt: long, hit: true, points: 86, url: URL_ })).searchParams.get('text'))
      .toBe('86/100 · 🎯 Sniper on Stat Window. Think you can get closer?');
  });
});

describe('recipient copy', () => {
  it('invites with the claimed score', () => {
    expect(claimInvite(86)).toBe('Can you beat 86/100?');
    expect(claimInvite(100)).toBe('Can you match 100/100?');
    expect(claimInvite(0)).toBe('They scored 0/100. Can you do better?');
  });
  it('states the real difference after the reveal', () => {
    expect(comparisonLine(92, 86)).toBe('You beat their 86 by 6.');
    expect(comparisonLine(87, 86)).toBe('You beat their 86 by 1.');
    expect(comparisonLine(74, 86)).toBe('They win by 12: 86 to your 74.');
    expect(comparisonLine(86, 86)).toBe('Tied at 86.');
  });
  it('labels the claim as unverified', () => {
    expect(CLAIM_NOTE).toMatch(/link/);
  });
});

describe('a recipient sends their result back (P-02)', () => {
  it('states the factual result against the claim, in the /c reply voice', () => {
    expect(questionReplyLine(62, 47)).toBe('I beat your 47 by 15.');
    expect(questionReplyLine(42, 47)).toBe('Your 47 beat my 42.');
    expect(questionReplyLine(47, 47)).toBe('Tied at 47.');
  });
  it('replaces the hook with the result line; the link still carries their own score', () => {
    const url = 'https://www.statwindow.app/q/warriors-2016-wins?s=62&m=share';
    expect(questionResultText({ prompt: PROMPT, hit: true, points: 62, url, vs: 47 })).toBe([
      'Stat Window 🏀', PROMPT, '62/100 · 👌 Good Look', 'I beat your 47 by 15.', url,
    ].join('\n'));
  });
  it('the X composer carries the same result line', () => {
    const u = new URL(xQuestionIntent({ prompt: PROMPT, hit: true, points: 42, url: URL_, vs: 47 }));
    expect(u.searchParams.get('text')).toContain('42/100 · 👌 Good Look on Stat Window. Your 47 beat my 42.');
  });
});
