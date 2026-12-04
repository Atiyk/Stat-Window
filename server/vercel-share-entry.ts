/**
 * Vercel Function entry for personalized challenge links and their preview images, bundled
 * by `npm run api:build` into api/share.js. @napi-rs/canvas stays external (a native module
 * Vercel installs from package.json); everything else is the tested source.
 */
import { access } from 'node:fs/promises';
import path from 'node:path';
import { createCanvas, GlobalFonts, Path2D } from '@napi-rs/canvas';
import { puzzleDay } from '../src/engine/daily.ts';
import { LAUNCH_DAY } from '../src/engine/launch-config.ts';
import { CANONICAL_ORIGIN } from '../src/lib/site.ts';
import { FORMAT_SIZE, paintShareCard, type ShareFormat } from '../src/share/render.ts';
import type { ShareModel } from '../src/share/model.ts';
import { handleShare, renderBudget, type ShareDeps } from './share.ts';
import { renderQuestionCardPng } from './question-card-render.ts';

const FONT = path.join(process.cwd(), 'node_modules', '@fontsource-variable', 'dm-sans', 'files', 'dm-sans-latin-wght-normal.woff2');
let fontReady = false;

async function render(model: ShareModel, format: ShareFormat): Promise<Uint8Array<ArrayBuffer>> {
  if (!fontReady) {
    GlobalFonts.registerFromPath(FONT, 'DM Sans Variable');
    // The brand symbol is drawn with Path2D, which Node lacks.
    (globalThis as { Path2D?: unknown }).Path2D ??= Path2D;
    fontReady = true;
  }
  const { width, height } = FORMAT_SIZE[format];
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
  paintShareCard(ctx, model, format, "'DM Sans Variable'");
  const png = await canvas.encode('png');
  return new Uint8Array(png);
}

const known = new Map<string, boolean>();
const deps: ShareDeps = {
  origin: CANONICAL_ORIGIN,
  today: () => puzzleDay(new Date()),
  season: { launchDay: LAUNCH_DAY },
  async dayExists(day) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
    if (known.has(day)) return known.get(day)!;
    let ok = false;
    try {
      await access(path.join(process.cwd(), 'content', 'days', `${day}.json`));
      ok = true;
    } catch {
      ok = false;
    }
    known.set(day, ok);
    return ok;
  },
  render,
  renderQuestion: (model) => renderQuestionCardPng(model),
  allowRender: renderBudget(120),
};

export default {
  fetch(request: Request): Promise<Response> {
    return handleShare(request, deps);
  },
};
