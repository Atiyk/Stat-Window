import { describe, expect, it } from 'vitest';
import { claimComparison, parseQuestionClaim, questionChallengeUrl } from './question-challenge';

describe('parseQuestionClaim (docs/V7-SPRINT.md 4.2)', () => {
  it('reads a whole score 0-100 and the share method', () => {
    expect(parseQuestionClaim('?q=biggest-blowout&s=86&m=copy')).toEqual({ score: 86, method: 'copy' });
    expect(parseQuestionClaim('s=0')).toEqual({ score: 0, method: null });
    expect(parseQuestionClaim('s=100&m=x')).toEqual({ score: 100, method: 'x' });
  });
  it.each(['s=', 's=101', 's=086', 's=00', 's=-1', 's=8.5', 's=1e2', 's=%2086', 's= 86', 's=86&s=86', 's=abc', 's=1000', 's=0x10'])(
    'ignores a malformed or repeated score: %s', (q) => {
      expect(parseQuestionClaim(q)).toBeNull();
    });
  it('keeps a valid score when the method is unknown or repeated, dropping the method', () => {
    expect(parseQuestionClaim('s=40&m=sms')).toEqual({ score: 40, method: null });
    expect(parseQuestionClaim('s=40&m=x&m=copy')).toEqual({ score: 40, method: null });
  });
  it('refuses an oversized query without parsing it', () => {
    expect(parseQuestionClaim(`s=40&pad=${'a'.repeat(400)}`)).toBeNull();
  });
});

describe('questionChallengeUrl', () => {
  it('builds /q/<slug>?s=<score>&m=<method> on the given origin', () => {
    expect(questionChallengeUrl('https://www.statwindow.app', 'biggest-blowout', 86, 'copy'))
      .toBe('https://www.statwindow.app/q/biggest-blowout?s=86&m=copy');
  });
  it('round-trips through the parser', () => {
    const u = new URL(questionChallengeUrl('https://www.statwindow.app', 'kobe-record-threes', 0, 'share'));
    expect(parseQuestionClaim(u.search)).toEqual({ score: 0, method: 'share' });
  });
  it('refuses an impossible score', () => {
    expect(() => questionChallengeUrl('https://x.test', 'a', 101, 'copy')).toThrow();
    expect(() => questionChallengeUrl('https://x.test', 'a', 3.5, 'copy')).toThrow();
  });
});

describe('claimComparison', () => {
  it('says who won and by how much', () => {
    expect(claimComparison(92, 86)).toEqual({ result: 'won', by: 6 });
    expect(claimComparison(74, 86)).toEqual({ result: 'lost', by: 12 });
    expect(claimComparison(86, 86)).toEqual({ result: 'tie', by: 0 });
    expect(claimComparison(0, 0)).toEqual({ result: 'tie', by: 0 });
  });
});
