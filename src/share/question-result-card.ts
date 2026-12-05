/**
 * The question challenge card drawn in the browser: the same painter (question-card.ts) the share
 * function uses for `/q/<slug>/card.png?v=2&s=<n>`, so the preview a player sees next to Challenge
 * is the card their friend's link unfurls to (plus the tier's emoji, which only browsers can draw).
 */
import { paintQuestionCard, QUESTION_CARD_SIZE, type QuestionCardModel } from './question-card';
import { SHARE_FONT } from './render';

/** A PNG of the card, or null when canvas or fonts are unavailable. Never throws. */
export async function renderQuestionCardBlob(model: QuestionCardModel): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  try {
    await Promise.all([650, 760, 800, 820].map((w) => document.fonts?.load(`${w} 64px 'DM Sans Variable'`)));
    await document.fonts?.ready;
  } catch {
    /* draw with whatever font is available */
  }
  let canvas: HTMLCanvasElement | null = null;
  try {
    canvas = document.createElement('canvas');
    canvas.width = QUESTION_CARD_SIZE.width;
    canvas.height = QUESTION_CARD_SIZE.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    paintQuestionCard(ctx, model, SHARE_FONT, { emoji: true });
    const c = canvas;
    return await new Promise<Blob | null>((resolve) => c.toBlob((b) => resolve(b), 'image/png'));
  } catch {
    return null;
  } finally {
    // Release the backing store at once on memory-tight phones.
    if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
}
