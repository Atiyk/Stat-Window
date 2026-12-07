import { describe, expect, it } from 'vitest';
import { buildHistory } from './history';
import { addDays, puzzleDay, puzzleStartUtcMs } from './daily';
import { courtRunMarkers } from './court-run';
import { gameReducer, gameScoring, initGame } from './game';
import { priorOfficialGames, verifiedDailyRounds, verifiedPreviousBest } from './final-shot';
import { LOGARITHMIC_SCORING_DAY, scoringDeploymentIssue, scoringScheduleIssue } from './scoring-config';
import { buildWeek, firstWeekView, weeklyShareText } from './weekly';
import { playerStats } from './summary';
import { createSaveStore, SAVE_KEY } from './storage';
import { testRun, testSlate } from './test-fixtures';
import { buildShareModel, resultTextOf, shareLink } from '../share/model';
import { decodeRounds, shareRounds, widthShare } from '../share/outcome';
import { parseChallenge } from './challenge';

const cutover = LOGARITHMIC_SCORING_DAY!;
const oldDay = addDays(cutover, -1);
const season = { launchDay: '2026-11-28' };
const before = testSlate(oldDay);
const after = testSlate(cutover);

describe('scoring rollout gate', () => {
  it('requires a future Monday and locks the decision after the Eastern boundary', () => {
    const nextMonday = addDays(cutover, 7);
    expect(scoringScheduleIssue(null, cutover, oldDay)).toBeNull();
    expect(scoringScheduleIssue(null, addDays(cutover, 1), oldDay)).toMatch(/Monday/);
    expect(scoringScheduleIssue(null, '2026-02-30', oldDay)).toMatch(/Monday/);
    expect(scoringScheduleIssue(null, cutover, cutover)).toMatch(/after/);
    expect(scoringScheduleIssue(cutover, nextMonday, oldDay)).toBeNull();
    expect(scoringScheduleIssue(cutover, nextMonday, cutover)).toMatch(/Keep that cutover/);
    expect(scoringScheduleIssue(cutover, null, cutover)).toMatch(/Keep that cutover/);
    expect(scoringScheduleIssue(cutover, cutover, cutover)).toBeNull();
  });

  it('allows ordinary rebuilds after kickoff only when production already has the same date', () => {
    const boundary = puzzleStartUtcMs(cutover);
    expect(scoringDeploymentIssue(cutover, null, puzzleDay(new Date(boundary - 1)))).toBeNull();
    expect(scoringDeploymentIssue(cutover, null, puzzleDay(new Date(boundary)))).toMatch(/after/);
    expect(scoringDeploymentIssue(cutover, undefined, cutover)).toMatch(/Cannot confirm/);
    expect(scoringDeploymentIssue(cutover, cutover, cutover)).toBeNull();
  });
});

describe('scoring preservation by slate date', () => {
  it('resumes a legacy save, leaves the old archive and existing URL fair, and scores a new timeout zero', () => {
    const old = testRun(before);
    const raw: Record<string, string> = { [SAVE_KEY]: JSON.stringify({ version: 1, runs: { [oldDay]: { results: old.results.slice(0, 4), advanced: 4 } }, settings: { sound: false, introSeen: true } }) };
    const store = createSaveStore({ getItem: (key) => raw[key] ?? null, setItem: (key, text) => { raw[key] = text; } });
    const saved = store.load().runs[oldDay]!;
    const oldRun = initGame(before, 'daily', saved.results, saved.advanced);
    const archive = initGame(before, 'practice', [], 0);
    const current = initGame(after, 'daily', [], 0);
    const guess = { type: 'setWindow' as const, window: { lo: 24, hi: 74 } };
    for (const state of [oldRun, archive, current]) {
      const adjusted = gameReducer(state, guess);
      const locked = gameReducer(adjusted, { type: 'lock' });
      const log = state === current;
      expect(gameScoring(adjusted)).toBe(log ? 'logarithmic' : 'quadratic');
      expect(locked.results.at(-1)?.points).toBe(log ? 64 : 26);
      expect(courtRunMarkers(adjusted).potential).toBe((state === oldRun ? 4 * 65 : 0) + (log ? 64 : 26));
    }
    const completed = gameReducer(gameReducer(oldRun, guess), { type: 'lock' });
    expect(completed.results.slice(0, 4)).toEqual(saved.results);
    expect(verifiedDailyRounds(before, completed.results)).toBe(true);
    const expired = gameReducer(gameReducer(current, guess), { type: 'timeout', elapsedMs: 24_000 });
    expect(expired.results[0]).toMatchObject({ points: 0, hit: false, timedOut: true });
    expect(verifiedDailyRounds(after, expired.results)).toBe(true);
    const survival = initGame({ ...after, questions: [after.questions[0]!] }, 'practice', [], 0);
    expect(gameScoring(survival)).toBe('quadratic');
  });

  it('keeps archived weekly totals and streaks, with goals and averages from comparable games', async () => {
    const runs = { [oldDay]: testRun(before, Array(5).fill([73, 74])), [cutover]: testRun(after) };
    const slates = { [oldDay]: before, [cutover]: after };
    const history = buildHistory(runs, 's1', season, cutover, slates);
    expect(history.unavailable).toEqual([]);
    expect(history.records.map(({ total }) => total)).toEqual([500, 440]);
    expect(buildWeek(addDays(cutover, -7), cutover, 's1', season, history).total).toBe(500);
    const currentWeek = buildWeek(cutover, cutover, 's1', season, history);
    expect(currentWeek.total).toBe(440);
    expect(weeklyShareText(currentWeek, 'https://www.statwindow.app/?weekly')).toContain('Mon 440 🏆');
    expect(firstWeekView(buildWeek(oldDay, cutover, 's1', season, history), cutover).summary).toBe('2 games');
    expect(playerStats(runs, cutover, cutover)).toMatchObject({ played: 2, scoredGames: 1, average: 440, best: 440, streak: 2 });
    expect(priorOfficialGames(runs, cutover, season)).toBe(0);
    expect(await verifiedPreviousBest(runs, cutover, season, async (day) => slates[day] ?? null)).toBeNull();
    expect(await verifiedPreviousBest(runs, addDays(cutover, 1), season, async (day) => slates[day] ?? null)).toBe(440);
  });

  it('round-trips dates, totals and tier marks through existing personalized links and uses the right ruler width', () => {
    for (const slate of [before, after]) {
      const scoring = gameScoring({ slate });
      const rounds = shareRounds(testRun(slate).results, slate.questions, scoring);
      const input = { day: slate.date, label: 'No. 17', dateLabel: 'Dec', timeMs: null };
      const model = buildShareModel({ ...input, rounds });
      const href = new URL(shareLink('https://www.statwindow.app', model));
      const link = parseChallenge(href.search, cutover, [slate.date]);
      expect(link.kind).toBe('day');
      if (link.kind !== 'day') throw new Error('Expected a playable daily share link');
      expect(link.vs).toBe(scoring === 'quadratic' ? 325 : 440);
      const decoded = decodeRounds(link.rounds!, href.searchParams.get('g'), scoring);
      const remote = buildShareModel({ ...input, rounds: decoded });
      expect(remote.signature).toBe(model.signature);
      expect(remote.signature).toBe('👌'.repeat(5));
      expect(remote.archetype?.id).toBe(scoring === 'quadratic' ? 'all-star' : 'mvp');
      expect(resultTextOf(model)).toContain(remote.signature);
      expect(widthShare(decoded[0]!.points, scoring)).toBeCloseTo(0.20, 1);
    }
  });
});
