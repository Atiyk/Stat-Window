import { describe, expect, it } from 'vitest';
import { HOME_WARMUP } from './home-warmup';
import { HOME_WARMUP as PROMO_HOME_WARMUP, PROMO_QUESTIONS } from './promo';

describe('home warm-up (eager) and the question-link inventory (lazy)', () => {
  it('is the first published question link, so the home and /q/<slug> never disagree', () => {
    expect(HOME_WARMUP).toBe(PROMO_QUESTIONS[0]!.example);
    expect(HOME_WARMUP).toBe(PROMO_HOME_WARMUP);
  });
});
