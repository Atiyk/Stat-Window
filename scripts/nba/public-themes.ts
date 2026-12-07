import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { answerSpellings } from '../../src/content/schema.ts';
import { leaksAnswer, ROOT, type NbaData } from './model.ts';

const file = join(ROOT, 'src', 'content', 'nba-themes.json');

/** Only explicitly curated titles enter the client index. The daily slate stays lazy. */
export function publicThemeProjection({ calendar, facts }: NbaData): Record<string, string> {
  const byId = new Map(facts.map((fact) => [fact.id, fact]));
  const confirmed = calendar.days.filter(({ theme }) => theme.id.startsWith('v8-'));
  return Object.fromEntries(confirmed.map(({ date, theme, questions }) => {
    const titleWords = theme.title.toLowerCase().split(/[^a-z]+/);
    const spoils = questions.some((id) => {
      const fact = byId.get(id);
      return fact && (leaksAnswer(theme.title, fact.answer, fact.question.step) ||
        answerSpellings(fact.answer, fact.question.step).some((spelling) => titleWords.includes(spelling)));
    });
    if (theme.kind === 'mixed' || spoils) {
      throw new Error(`${date}: confirmed public theme must be specific and must not reveal a question’s answer`);
    }
    return [date, theme.title];
  }));
}

export function syncPublicThemes(data: NbaData, check: boolean): void {
  const json = `${JSON.stringify(publicThemeProjection(data), null, 2)}\n`;
  if (!check) {
    writeFileSync(file, json);
    return;
  }
  if (readFileSync(file, 'utf8') !== json) {
    throw new Error('Public theme index is out of date; run npm run content:publish');
  }
}
