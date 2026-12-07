import { addDays } from '../engine/daily.ts';
import { isIsoDay } from '../engine/season.ts';
import themes from './nba-themes.json' with { type: 'json' };

const byDay = new Map<string, string>(Object.entries(themes));

export function dailyTheme(day: string): string | undefined {
  return byDay.get(day);
}

export function tomorrowTheme(day: string): string | undefined {
  return isIsoDay(day) ? dailyTheme(addDays(day, 1)) : undefined;
}

export function publicThemeEntries(): { day: string; theme: string }[] {
  return Array.from(byDay, ([day, theme]) => ({ day, theme }));
}
