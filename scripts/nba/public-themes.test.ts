import { describe, expect, it } from 'vitest';
import { dailyTheme, tomorrowTheme } from '../../src/content/themes.ts';
import { addDays } from '../../src/engine/daily.ts';
import { loadNbaData, type CalendarDay, type NbaData } from './model.ts';
import { publicThemeProjection, syncPublicThemes } from './public-themes.ts';

const nba = loadNbaData();
const example = nba.calendar.days[0]!;
const question = nba.facts.find(({ id }) => id === example.questions[0])!;

function withTheme(theme: CalendarDay['theme'], answer = question.answer): NbaData {
  return {
    ...nba,
    facts: [{ ...question, answer }],
    calendar: { ...nba.calendar, days: [{ ...example, theme }] },
  };
}

describe('public daily themes', () => {
  it('uses exactly the confirmed title on the scheduled day and its preceding day’s preview', () => {
    expect(() => syncPublicThemes(nba, true)).not.toThrow();
    for (const [day, title] of Object.entries(publicThemeProjection(nba))) {
      expect(dailyTheme(day)).toBe(title);
      expect(tomorrowTheme(addDays(day, -1))).toBe(title);
    }
    expect(tomorrowTheme('invalid')).toBeUndefined();
    expect(tomorrowTheme('1999-12-31')).toBeUndefined();
  });

  it('exports the title only and ignores unconfirmed titles', () => {
    const theme = { ...example.theme, title: 'Big Men of the NBA' };
    expect(publicThemeProjection(withTheme(theme))).toEqual({});
    expect(publicThemeProjection(withTheme({ ...theme, id: 'v8-big-men' }))).toEqual({ [example.date]: theme.title });
  });

  it('rejects generic or answer-revealing titles', () => {
    const theme = { ...example.theme, id: 'v8-test', title: 'Scoring Legends' };
    expect(() => publicThemeProjection(withTheme({ ...theme, kind: 'mixed' }))).toThrow(/must be specific/);
    expect(() => publicThemeProjection(withTheme({ ...theme, title: `The ${question.answer} Club` }))).toThrow(/must not reveal/);
    expect(() => publicThemeProjection(withTheme({ ...theme, title: 'The Night of Seven' }, 7))).toThrow(/must not reveal/);
  });
});
