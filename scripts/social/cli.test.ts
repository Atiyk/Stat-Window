import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PLACEMENTS } from './studio';

const root = fileURLToPath(new URL('../../', import.meta.url));
/** The same command `npm run -s social` runs, spawned through node so no npm banner can reach stdout. */
const social = (...args: string[]) => spawnSync(process.execPath,
  ['--experimental-strip-types', '--no-warnings', '--import', './scripts/social/resolve-ts.mjs', 'scripts/social/cli.ts', ...args],
  { cwd: root, encoding: 'utf8', timeout: 60_000 });

describe('social CLI stdout', () => {
  it('community weekly prints a reusable invitation tagged for its audience', () => {
    const r = social('community', 'weekly', '--channel', 'email', '--json');
    expect(r.status, r.stderr).toBe(0);
    const data = JSON.parse(r.stdout) as { url: string; text: string };
    expect(data.url).toBe('https://www.statwindow.app/?utm_source=email&utm_campaign=newsletter-1');
    expect(data.text).toContain('share your Weekly Scoreboard');
    expect(data.text.endsWith(data.url)).toBe(true);
  }, 60_000);

  it('community question gives creators a playable link without printing the prompt or answer', () => {
    const r = social('community', 'question', 'warriors-2016-wins', '--json');
    expect(r.status, r.stderr).toBe(0);
    const data = JSON.parse(r.stdout) as { url: string; text: string };
    expect(data.url).toBe('https://www.statwindow.app/q/warriors-2016-wins?utm_source=creator&utm_campaign=creator-1');
    expect(data.text).toContain('Play it and share your score');
    expect(data.text).not.toMatch(/73|How many|2015–16/);
  }, 60_000);

  it('themes exports only public metadata and a dated link for each confirmed day', () => {
    const r = social('themes', '--json');
    expect(r.status, r.stderr).toBe(0);
    const rows = JSON.parse(r.stdout) as { day: string; number: number; theme: string; url: string; hook: string }[];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(Object.keys(row)).toEqual(['day', 'number', 'theme', 'url', 'hook']);
      expect(row.number).toBeGreaterThan(0);
      expect(new URL(row.url).searchParams.get('day')).toBe(row.day);
      expect(row.hook).toContain(row.theme);
    }
  }, 60_000);

  it('export --json prints one valid JSON document with per-question placement links', () => {
    const r = social('export', '--json');
    expect(r.status).toBe(0);
    const data = JSON.parse(r.stdout) as { version: number; questions: { slug: string; links: Record<string, string>; placements: Record<string, string> }[] };
    expect(data.version).toBe(1);
    expect(data.questions.length).toBeGreaterThan(0);
    const q = data.questions[0]!;
    expect(Object.keys(q.placements)).toEqual(Object.keys(PLACEMENTS));
    expect(q.placements['ig-bio']).toBe(`https://www.statwindow.app/q/${q.slug}?utm_source=video&utm_campaign=ig-bio`);
    expect(q.links.x).toBe(`https://www.statwindow.app/q/${q.slug}?utm_source=x`);
  }, 60_000);

  it('check exits 2 on an upcoming subject and prints JSON with no prompt text', () => {
    const r = social('check', 'Kobe 81', '--json', '--today', '2026-12-05');
    expect(r.status).toBe(2);
    const data = JSON.parse(r.stdout) as { clear: boolean; upcoming: number };
    expect(data.clear).toBe(false);
    const dir = new URL('../../content/days/', import.meta.url);
    for (const f of readdirSync(dir).filter((x) => x > '2026-12-05')) {
      for (const q of (JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as { questions: { prompt: string; context: string }[] }).questions) {
        expect(r.stdout).not.toContain(q.prompt);
        expect(r.stdout).not.toContain(q.context);
      }
    }
    expect(social('check', 'zzzz qqqq', '--today', '2026-12-05').status).toBe(0);
  }, 60_000);

  it('check names the operator tokens that matched and how strongly (V6 F-03)', () => {
    const r = social('check', 'Larry Kenon had 11 steals', '--today', '2026-12-26');
    expect(r.stdout).toMatch(/Matched: larry kenon \(full name, 1 day\)/);
  }, 60_000);
});
