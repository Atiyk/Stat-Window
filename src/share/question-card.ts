/**
 * The link-preview image for a standalone question link (`/q/<slug>/card.png`), drawn with the
 * 2D canvas API only, like the scorecard (render.ts), so the Vercel function (@napi-rs/canvas)
 * and the Social Content Studio (scripts/social) paint the same pixels.
 *
 * Spoiler-safe by construction: the painter only ever sees a QuestionCardModel, which holds what
 * the question shows before a guess (prompt, context line, scale ends, unit). The answer, note,
 * reveal and source are never copied into it. The scale carries an empty window with a "?".
 */
import type { Question } from '../content/schema';
import { formatValue } from '../lib/format';
import { fitLines, SHARE_COLORS as C, SHARE_FONT, SHARE_HOST } from './render';
import { drawSymbol } from '../brand/symbol';

export const QUESTION_CARD_SIZE = { width: 1200, height: 630 } as const;

export type QuestionCardModel = {
  readonly prompt: string;
  readonly context: string;
  /** Scale ends, formatted at the question's step. */
  readonly low: string;
  readonly high: string;
  /** Plural unit, shown after the high end. */
  readonly unit: string;
};

/**
 * A missing-point prompt opens by describing its chart ("Each bar is…"). The card draws no chart,
 * so a leading sentence about bars or the chart is left out; the question itself stays verbatim.
 */
function promptWithoutChart(q: Pick<Question, 'prompt' | 'chart'>): string {
  if (!q.chart) return q.prompt;
  const sentences = q.prompt.match(/[^.?!]+[.?!]+(?:\s+|$)/g);
  if (!sentences || sentences.length < 2) return q.prompt;
  let i = 0;
  while (i < sentences.length - 1 && /\b(bars?|chart)\b/i.test(sentences[i]!)) i++;
  return sentences.slice(i).join('').trim();
}

/** What the question shows before a guess, and nothing else. */
export function questionCardModel(q: Pick<Question, 'prompt' | 'context' | 'min' | 'max' | 'step' | 'unit' | 'chart'>): QuestionCardModel {
  return {
    prompt: promptWithoutChart(q),
    context: q.context,
    low: formatValue(q.min, q.step),
    high: formatValue(q.max, q.step),
    unit: q.unit.plural,
  };
}

export function questionCardAlt(m: QuestionCardModel): string {
  return `Stat Window question card: “${m.prompt}” Guess a range between ${m.low} and ${m.high} ${m.unit}.`;
}

type Ctx = CanvasRenderingContext2D;

const setFont = (ctx: Ctx, weight: number, size: number, family: string) => { ctx.font = `${weight} ${size}px ${family}`; };

function roundedRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Paints the card onto a context already sized to QUESTION_CARD_SIZE. */
export function paintQuestionCard(ctx: Ctx, m: QuestionCardModel, family = SHARE_FONT): void {
  const { width: W, height: H } = QUESTION_CARD_SIZE;
  const pad = 72;
  const inner = W - pad * 2;
  ctx.save();
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, W, H);

  // Masthead: symbol and wordmark left, the address right, a hairline under both.
  const mark = 56;
  drawSymbol(ctx, pad - mark * 0.08, 40, mark, { line: C.navy, ball: C.copper });
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  setFont(ctx, 820, 36, family);
  ctx.fillStyle = C.ink;
  ctx.fillText('Stat Window', pad + mark * 1.04, 40 + mark * 0.5);
  setFont(ctx, 650, 28, family);
  ctx.fillStyle = C.soft;
  ctx.textAlign = 'right';
  ctx.fillText(SHARE_HOST, W - pad, 40 + mark * 0.5);
  ctx.fillStyle = 'rgba(19, 42, 71, 0.18)';
  ctx.fillRect(pad, 124, inner, 2);

  // The question, then its context line, centred in the band above the scale.
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const bandTop = 140;
  const bandBottom = 424;
  const contextSize = 32;
  const blockHeight = (lines: number, size: number) => lines * size * 1.14 + 20 + contextSize;
  // Largest size that fits the band: three lines first, then four at a smaller size.
  let head = fitLines(ctx, m.prompt, { width: inner, size: 60, min: 44, weight: 800, maxLines: 3, family });
  if (head.lines.length > 3 || blockHeight(head.lines.length, head.size) > bandBottom - bandTop || ctx.measureText(head.lines[0] ?? '').width > inner) {
    head = fitLines(ctx, m.prompt, { width: inner, size: 50, min: 38, weight: 800, maxLines: 4, family });
  }
  const lineH = head.size * 1.14;
  const blockH = blockHeight(head.lines.length, head.size);
  const top = bandTop + Math.max(0, (bandBottom - bandTop - blockH) / 2);
  setFont(ctx, 800, head.size, family);
  ctx.fillStyle = C.ink;
  head.lines.forEach((line, i) => ctx.fillText(line, pad, top + head.size + i * lineH));
  const ctxLine = fitLines(ctx, m.context, { width: inner, size: contextSize, min: 24, weight: 650, maxLines: 1, family });
  setFont(ctx, 650, ctxLine.size, family);
  ctx.fillStyle = C.soft;
  ctx.fillText(ctxLine.lines[0] ?? m.context, pad, top + head.lines.length * lineH + 20 + contextSize * 0.8);

  // The scale: a hairline with end ticks and an empty window holding a "?" where a guess goes.
  const cy = 488;
  const hair = 4;
  ctx.fillStyle = C.track;
  ctx.fillRect(pad, cy - hair / 2, inner, hair);
  ctx.fillRect(pad, cy - 18, hair, 36);
  ctx.fillRect(pad + inner - hair, cy - 18, hair, 36);
  const winW = 220;
  const winH = 76;
  const left = pad + (inner - winW) / 2;
  ctx.fillStyle = C.paper;
  roundedRect(ctx, left, cy - winH / 2, winW, winH, 16);
  ctx.fill();
  ctx.strokeStyle = C.navy;
  ctx.lineWidth = 5;
  roundedRect(ctx, left + 2.5, cy - winH / 2 + 2.5, winW - 5, winH - 5, 14);
  ctx.stroke();
  setFont(ctx, 820, 52, family);
  ctx.fillStyle = C.copper;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', pad + inner / 2, cy + 2);

  // Scale ends under the ticks, the unit after the high end.
  ctx.textBaseline = 'alphabetic';
  const labelY = 576;
  setFont(ctx, 760, 38, family);
  ctx.fillStyle = C.ink;
  ctx.textAlign = 'left';
  ctx.fillText(m.low, pad, labelY);
  setFont(ctx, 650, 30, family);
  ctx.fillStyle = C.soft;
  ctx.textAlign = 'right';
  const unitW = ctx.measureText(` ${m.unit}`).width;
  ctx.fillText(` ${m.unit}`, W - pad, labelY);
  setFont(ctx, 760, 38, family);
  ctx.fillStyle = C.ink;
  ctx.fillText(m.high, W - pad - unitW, labelY);
  const highLeft = W - pad - unitW - ctx.measureText(m.high).width;
  const lowRight = pad + ctx.measureText(m.low).width;
  setFont(ctx, 650, 30, family);
  const cue = 'Guess the range';
  const half = ctx.measureText(cue).width / 2 + 24;
  // Only when it clears both scale labels.
  if (lowRight < W / 2 - half && highLeft > W / 2 + half) {
    ctx.fillStyle = C.soft;
    ctx.textAlign = 'center';
    ctx.fillText(cue, W / 2, labelY);
  }
  ctx.restore();
}
