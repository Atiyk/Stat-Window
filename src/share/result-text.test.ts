import { describe, expect, it } from 'vitest';
import slate from '../../content/days/2026-11-25.json';
import { normalizeWindow, type RoundRecord } from '../engine/game';
import { scoreWindow } from '../engine/scoring';
import type { Question } from '../content/schema';
import { buildShareModel, resultTextOf } from './model';
import { shareRounds, type ShareRound } from './outcome';
import { RESULT_FORMAT_VERSION, parsePublicLabel, resultText } from './result-text';
import { publicNumber, type SeasonConfig } from '../engine/season';

const h = (points: number): ShareRound => ({ points, kind: 'hit', tight: points });
const miss: ShareRound = { points: 0, kind: 'miss', tight: 60 };
const timeout: ShareRound = { points: 0, kind: 'timeout', tight: 0 };

const URL5 = 'https://www.statwindow.app/c?day=2026-12-02&vs=312&time=58213&v=2&r=84.20.96.0.80&g=HHHH3&m=copy';

describe('copied result (format E)', () => {
  it('matches the approved layout exactly, blank lines included, ending on the challenge link', () => {
    const text = resultText({ number: 5, total: 312, top: 18, rounds: [h(84), h(20), h(96), miss, h(80)], url: URL5 });
    expect(text).toBe(`Stat Window #5 🏀\n\n312 PTS · Top 18%\n🎯🏀🔥🧱🎯\n\nBeat my score:\n${URL5}`);
  });

  it('drops only the percentile when none is published, keeping the layout', () => {
    const text = resultText({ number: 5, total: 312, top: null, rounds: [h(84), h(20), h(96), miss, h(80)], url: URL5 });
    expect(text).toBe(`Stat Window #5 🏀\n\n312 PTS\n🎯🏀🔥🧱🎯\n\nBeat my score:\n${URL5}`);
  });

  it('marks a practice replay on the score line, never with a percentile', () => {
    const rounds = [h(84), h(20), h(96), miss, h(80)];
    expect(resultText({ number: 5, total: 312, top: null, rounds, note: 'Practice', url: URL5 }))
      .toBe(`Stat Window #5 🏀\n\n312 PTS · Practice\n🎯🏀🔥🧱🎯\n\nBeat my score:\n${URL5}`);
    expect(resultText({ number: 5, total: 312, top: 18, rounds, note: 'Untimed practice', url: URL5 }).split('\n')[2]).toBe('312 PTS · Untimed practice');
  });

  it('asks for a turn, not a score to beat, after untimed practice (its link carries no score)', () => {
    const url = 'https://www.statwindow.app/c?day=2026-12-02&m=copy';
    const text = resultText({ number: 5, total: 312, top: null, rounds: [h(84), h(20), h(96), miss, h(80)], note: 'Untimed practice', url });
    expect(text.split('\n').slice(-2)).toEqual(['Your turn:', url]);
    expect(text).not.toContain('Beat my score');
  });

  it('handles a zero game and a perfect game', () => {
    expect(resultText({ number: 1, total: 0, top: 100, rounds: [miss, miss, timeout, miss, miss], url: URL5 }))
      .toBe(`Stat Window #1 🏀\n\n0 PTS · Top 100%\n🧱🧱🧱🧱🧱\n\nBeat my score:\n${URL5}`);
    expect(resultText({ number: 412, total: 500, top: 1, rounds: Array(5).fill(h(100)), url: URL5 }))
      .toBe(`Stat Window #412 🏀\n\n500 PTS · Top 1%\n🔥🔥🔥🔥🔥\n\nBeat my score:\n${URL5}`);
  });

  it('uses all five marks and the official number, and labels a retired beta game as such', () => {
    const all = resultText({ number: 18, total: 270, top: null, rounds: [miss, h(10), h(50), h(80), h(95)], url: URL5 });
    expect(all.split('\n')[3]).toBe('🧱🏀👌🎯🔥');
    expect(resultText({ number: 12, beta: true, total: 10, top: null, rounds: [h(10)], url: URL5 }).split('\n')[0]).toBe('Stat Window Beta #12 🏀');
  });

  it('keeps a historical game’s real question count, and marks an unknown round instead of guessing', () => {
    expect(resultText({ number: 2, total: 150, top: null, rounds: [h(80), h(70)], url: URL5 }).split('\n')[3]).toBe('🎯👌');
    expect(resultText({ number: 2, total: 80, top: null, rounds: [h(80), { points: 0, kind: 'unknown', tight: null }], url: URL5 }).split('\n')[3]).toBe('🎯▫️');
  });

  it('has a format version for the copied layout with the link', () => {
    expect(RESULT_FORMAT_VERSION).toBe('e2');
  });

  it('stays short enough for any chat: under 280 characters with the longest real link', () => {
    const url = 'https://www.statwindow.app/c?day=2026-12-02&vs=500&time=120000&v=2&r=100.100.100.100.100&g=HHHHH&m=share';
    const text = resultText({ number: 9999, beta: true, total: 500, top: 100, rounds: Array(5).fill(h(100)), url });
    expect([...text].length).toBeLessThan(200);
  });

  it('reads the number out of the existing public label', () => {
    expect(parsePublicLabel('No. 5')).toEqual({ number: 5, beta: false });
    expect(parsePublicLabel('Beta No. 12')).toEqual({ number: 12, beta: true });
    expect(parsePublicLabel('Game 5')).toBeNull();
  });
});

describe('copied result from a real slate: no spoilers', () => {
  const day = '2026-11-25';
  const { questions } = slate as unknown as { questions: Question[] };
  const results: RoundRecord[] = questions.map((q, i) => {
    const span = q.max - q.min;
    const w = normalizeWindow(q, i === 3 ? { lo: q.max - span * 0.1, hi: q.max } : { lo: q.answer - span * 0.05 * (i + 1), hi: q.answer + span * 0.05 * (i + 1) });
    return { questionId: q.id, ...w, ...scoreWindow(q, w) };
  });
  const model = buildShareModel({ day, label: 'No. 11', dateLabel: 'Nov 25', rounds: shareRounds(results, questions), timeMs: 50_000, top: 19 });
  const text = resultTextOf(model)!;

  it('carries the total and the marks the screen shows', () => {
    expect(text.split('\n')[2]).toBe(`${model.total} PTS · Top 19%`);
    expect(text.split('\n')[3]).toBe(model.signature);
  });

  it('never carries a question, an answer, a window bound, a unit, a per-question score or the archetype', () => {
    for (const q of questions) {
      expect(text).not.toContain(q.prompt.slice(0, 24));
      expect(text).not.toContain(q.unit.plural);
    }
    // Above the link, the only numbers are the game number, the total and the percentile.
    const body = text.slice(0, text.lastIndexOf('\n'));
    expect(body.match(/\d+/g)).toEqual(['11', String(model.total), '19']);
    expect(text).not.toContain(model.archetype!.name);
    expect(text).not.toContain(model.headline);
  });

  it('ends on the canonical challenge link for this exact game, never a preview host', () => {
    const url = new URL(text.split('\n').at(-1)!);
    expect(url.origin + url.pathname).toBe('https://www.statwindow.app/c');
    expect(url.searchParams.get('day')).toBe(day);
    expect(url.searchParams.get('vs')).toBe(String(model.total));
    expect(url.searchParams.get('m')).toBe('copy');
    expect(text).not.toMatch(/vercel|localhost/);
    expect([...url.searchParams.keys()]).toEqual(['day', 'vs', 'time', 'v', 'r', 'g', 'm']);
  });
});

describe('every public label the season produces parses back to a number', () => {
  it('covers beta, launched beta and season-one labels', () => {
    const beta = { launchDay: null } as const;
    const launch = { launchDay: '2027-01-10' } as const;
    for (const [day, config, today] of [
      ['2026-11-15', beta, undefined], ['2026-12-31', beta, undefined],
      ['2026-12-01', launch, '2027-02-01'], ['2027-01-10', launch, '2027-01-10'], ['2027-06-30', launch, '2027-06-30'],
    ] as const) {
      const p = publicNumber(day, config as SeasonConfig, today);
      expect(parsePublicLabel(p.label)).toEqual({ number: p.number, beta: p.label.startsWith('Beta ') });
    }
  });
});
