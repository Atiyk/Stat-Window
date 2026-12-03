import { describe, expect, it } from 'vitest';
import { HOME_WARMUP, PROMO_QUESTIONS, promoBySlug } from './promo';
import { QuestionSchema } from './schema';

describe('standalone question links', () => {
  it('resolves published slugs case-insensitively and rejects anything else', () => {
    expect(promoBySlug('warriors-2016-wins')?.example).toBe(HOME_WARMUP);
    expect(promoBySlug(' Biggest-Blowout ')?.slug).toBe('biggest-blowout');
    for (const bad of [null, undefined, '', 'nope', '../etc', 'a--b', '-x', 'x'.repeat(61), 'kobe record threes']) expect(promoBySlug(bad)).toBeNull();
  });
  it('every question is schema-valid and its id is a teaching id, not a published one', () => {
    for (const p of PROMO_QUESTIONS) {
      expect(() => QuestionSchema.parse(p.example.question), p.slug).not.toThrow();
      expect(p.example.id.startsWith('teach-')).toBe(true);
    }
  });
});
