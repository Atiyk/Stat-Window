/**
 * Renders the share images for a set of real-shaped games into a folder, with the same
 * painter the browser and api/share.js use. Run: npm run share:samples -- <outDir>
 * (vitest hosts it so TypeScript imports resolve; it is skipped in the normal test run.)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import { createCanvas, GlobalFonts, Path2D } from '@napi-rs/canvas';
import { buildShareModel, resultTextOf } from '../../src/share/model';
import { existsSync } from 'node:fs';
import { FORMAT_SIZE, paintShareCard, type ShareFormat } from '../../src/share/render';
import type { ShareRound } from '../../src/share/outcome';

const out = process.env.SHARE_SAMPLES;
const h = (points: number): ShareRound => ({ points, kind: 'hit', tight: points });
const m = (tight: number): ShareRound => ({ points: 0, kind: 'miss', tight });
const n = (tight: number): ShareRound => ({ points: 0, kind: 'near', tight });
const t: ShareRound = { points: 0, kind: 'timeout', tight: 0 };

// `top` only where a published percentile is plausible; the other samples show the card without one.
export const CASES: Record<string, { rounds: ShareRound[]; timeMs: number | null; top?: number }> = {
  high: { rounds: [h(92), h(81), h(88), h(64), h(97)], timeMs: 52_400 },
  average: { rounds: [h(84), h(61), n(70), h(100), m(30)], timeMs: 58_213, top: 18 },
  low: { rounds: [m(40), h(22), n(55), m(20), h(9)], timeMs: 96_000 },
  'all-correct-low': { rounds: [h(48), h(61), h(0), h(72), h(38)], timeMs: 71_000 },
  zero: { rounds: [m(50), n(66), t, m(10), n(45)], timeMs: 104_000 },
  perfect: { rounds: [h(100), h(100), h(100), h(100), h(100)], timeMs: 33_000 },
  fast: { rounds: [h(70), h(66), h(81), m(60), h(90)], timeMs: 36_000 },
};

test.skipIf(!out)('render share samples', () => {
  GlobalFonts.registerFromPath(path.resolve('node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2'), 'DM Sans Variable');
  (globalThis as { Path2D?: unknown }).Path2D ??= Path2D;
  // Browser formats draw the emoji signature; give the local renderer a colour-emoji face when the machine has one.
  const emoji = '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf';
  if (existsSync(emoji)) GlobalFonts.registerFromPath(emoji, 'Noto Color Emoji');
  mkdirSync(out!, { recursive: true });
  const texts: string[] = [];
  for (const [name, c] of Object.entries(CASES)) {
    const model = buildShareModel({ day: '2026-12-02', label: 'No. 5', dateLabel: 'Dec 2', rounds: c.rounds, timeMs: c.timeMs, top: c.top ?? null });
    for (const format of ['og', 'portrait', 'story'] as ShareFormat[]) {
      const { width, height } = FORMAT_SIZE[format];
      const canvas = createCanvas(width, height);
      paintShareCard(canvas.getContext('2d') as unknown as CanvasRenderingContext2D, { ...model, top: format === 'og' ? null : model.top }, format, "'DM Sans Variable'", { signature: format !== 'og' });
      writeFileSync(path.join(out!, `${name}-${format}.png`), canvas.toBuffer('image/png'));
    }
    texts.push(`## ${name}\n\n${resultTextOf(model)}\n`);
  }
  writeFileSync(path.join(out!, 'share-text.md'), texts.join('\n'));
});
