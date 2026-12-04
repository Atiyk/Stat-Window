/**
 * Renders a question card (src/share/question-card.ts) to PNG with @napi-rs/canvas: used by the
 * share function (api/share.js) for `/q/<slug>/card.png` and by the Social Content Studio
 * (scripts/social) for local preview assets, so both produce the same image.
 */
import path from 'node:path';
import { createCanvas, GlobalFonts, Path2D } from '@napi-rs/canvas';
import { paintQuestionCard, QUESTION_CARD_SIZE, type QuestionCardModel } from '../src/share/question-card.ts';

export const DM_SANS_FILE = path.join('node_modules', '@fontsource-variable', 'dm-sans', 'files', 'dm-sans-latin-wght-normal.woff2');

let ready = false;

export async function renderQuestionCardPng(model: QuestionCardModel, root = process.cwd()): Promise<Uint8Array<ArrayBuffer>> {
  if (!ready) {
    GlobalFonts.registerFromPath(path.join(root, DM_SANS_FILE), 'DM Sans Variable');
    // The brand symbol is drawn with Path2D, which Node lacks.
    (globalThis as { Path2D?: unknown }).Path2D ??= Path2D;
    ready = true;
  }
  const canvas = createCanvas(QUESTION_CARD_SIZE.width, QUESTION_CARD_SIZE.height);
  paintQuestionCard(canvas.getContext('2d') as unknown as CanvasRenderingContext2D, model, "'DM Sans Variable'");
  return new Uint8Array(await canvas.encode('png'));
}
