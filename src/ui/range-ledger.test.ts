import { describe, expect, it } from 'vitest';
import { roundSummary } from './RangeLedger';
import type { ShareRound } from '../share/outcome';

const hit = { kind: 'hit', points: 60, tight: 60 } as ShareRound;
const near = { kind: 'near', points: 0, tight: 40 } as ShareRound;
const miss = { kind: 'miss', points: 0, tight: 40 } as ShareRound;
const wide = { kind: 'hit', points: 0, tight: 0 } as ShareRound;

describe('roundSummary', () => {
  it('reads the player’s own rounds as "your window" by default', () => {
    expect(roundSummary(hit, 0)).toBe('Question 1: inside your window, 60 points.');
    expect(roundSummary(near, 1)).toBe('Question 2: just outside your window, 0 points.');
  });

  it('reads a friend’s rounds as "their window" (H-09)', () => {
    expect(roundSummary(hit, 0, 'friend')).toBe('Question 1: inside their window, 60 points.');
    expect(roundSummary(near, 1, 'friend')).toBe('Question 2: just outside their window, 0 points.');
    expect(roundSummary(miss, 2, 'friend')).toBe('Question 3: outside their window, 0 points.');
    expect(roundSummary(wide, 3, 'friend')).toBe('Question 4: inside, but the window was too wide to score, 0 points.');
    for (const r of [hit, near, miss, wide]) expect(roundSummary(r, 0, 'friend')).not.toMatch(/\byour\b/);
  });
});
