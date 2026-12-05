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
import { widthShare } from './outcome';
import { claimTier, questionResultTier } from './question-result';

export const QUESTION_CARD_SIZE = { width: 1200, height: 630 } as const;

export type QuestionCardModel = {
  readonly prompt: string;
  readonly context: string;
  /** Scale ends, formatted at the question's step. */
  readonly low: string;
  readonly high: string;
  /** Plural unit, shown after the high end. */
  readonly unit: string;
  /**
   * A question challenge (`/q/<slug>?s=…`): someone's score on this question. Only the score, a
   * coarse outcome and its tier: the card draws a symbolic, always-centred window, never the
   * player's real window, its bounds, the scale's numbers or the miss direction.
   */
  readonly result?: QuestionCardResult;
};

export type QuestionCardResult = {
  readonly points: number;
  /** `unknown`: a claimed 0, which may be a miss or a catch too wide to score. */
  readonly outcome: 'hit' | 'miss' | 'unknown';
  readonly tier: { readonly emoji: string; readonly name: string } | null;
  readonly invite: string;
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

/** The short challenge on the card itself (the score is right next to it). */
function cardInvite(points: number): string {
  if (points === 100) return 'Can you match it?';
  return points === 0 ? 'Can you do better?' : `Can you beat ${points}?`;
}

/**
 * The card for a question challenge. `hit` is what the sharer's own browser knows; the share
 * function only has the claimed score, so it passes null and a 0 stays an unknown outcome.
 */
export function questionResultCardModel(
  q: Parameters<typeof questionCardModel>[0],
  r: { points: number; hit: boolean | null },
): QuestionCardModel {
  const outcome = r.hit === null ? (r.points > 0 ? 'hit' : 'unknown') : r.hit ? 'hit' : 'miss';
  const tier = outcome === 'unknown' ? claimTier(r.points) : questionResultTier({ hit: outcome === 'hit', points: r.points });
  return {
    ...questionCardModel(q),
    result: { points: r.points, outcome, tier: tier ? { emoji: tier.emoji, name: tier.name } : null, invite: cardInvite(r.points) },
  };
}

export function questionCardAlt(m: QuestionCardModel): string {
  if (m.result) {
    const tier = m.result.tier ? `, ${m.result.tier.name}` : '';
    return `Stat Window question card: “${m.prompt}” A friend’s score: ${m.result.points} out of 100${tier}. ${m.result.invite}`;
  }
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

/** System colour-emoji faces (render.ts uses the same list for the tier marks). */
const EMOJI_FONT = "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";

export type QuestionCardOptions = {
  /** Draw the tier's emoji (browsers). The share function has no colour-emoji font, so it draws the name only. */
  readonly emoji?: boolean;
};

function drawMasthead(ctx: Ctx, pad: number, W: number, inner: number, family: string): void {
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
}

/** Paints the card onto a context already sized to QUESTION_CARD_SIZE. */
export function paintQuestionCard(ctx: Ctx, m: QuestionCardModel, family = SHARE_FONT, options: QuestionCardOptions = {}): void {
  const { width: W, height: H } = QUESTION_CARD_SIZE;
  const pad = 72;
  const inner = W - pad * 2;
  ctx.save();
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, W, H);
  drawMasthead(ctx, pad, W, inner, family);
  if (m.result) {
    paintResult(ctx, m, m.result, pad, inner, family, options);
    ctx.restore();
    return;
  }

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

/**
 * The challenge layout: the question, then the score and tier on the left with a symbolic window
 * on the right, and the invitation over the address. The window is always centred on a bare
 * hairline (no numbers), sized only by the points, exactly like the spoiler-safe daily cards.
 */
function paintResult(ctx: Ctx, m: QuestionCardModel, r: QuestionCardResult, pad: number, inner: number, family: string, options: QuestionCardOptions): void {
  const W = QUESTION_CARD_SIZE.width;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const bandTop = 146;
  const bandBottom = 318;
  let head = fitLines(ctx, m.prompt, { width: inner, size: 46, min: 36, weight: 800, maxLines: 3, family });
  if (head.lines.length > 3 || head.lines.length * head.size * 1.14 > bandBottom - bandTop) {
    head = fitLines(ctx, m.prompt, { width: inner, size: 36, min: 30, weight: 800, maxLines: 4, family });
  }
  const lineH = head.size * 1.14;
  setFont(ctx, 800, head.size, family);
  ctx.fillStyle = C.ink;
  head.lines.forEach((line, i) => ctx.fillText(line, pad, bandTop + head.size + i * lineH));

  // Score: "86" with a smaller "/100" on its baseline, the tier under it.
  const base = 452;
  setFont(ctx, 800, 132, family);
  ctx.fillStyle = C.navy;
  const score = String(r.points);
  ctx.fillText(score, pad - 4, base);
  const sw = ctx.measureText(score).width;
  setFont(ctx, 650, 44, family);
  ctx.fillStyle = C.soft;
  ctx.fillText('/100', pad + sw + 2, base);
  if (r.tier) {
    let x = pad;
    if (options.emoji) {
      ctx.font = `38px ${EMOJI_FONT}`;
      ctx.fillStyle = C.ink;
      ctx.fillText(r.tier.emoji, x, base + 54);
      x += 54;
    }
    setFont(ctx, 760, 38, family);
    ctx.fillStyle = C.ink;
    ctx.fillText(r.tier.name, x, base + 54);
  }

  // The symbolic window: a hairline with end ticks and a centred window.
  const trackX = 560;
  const trackW = W - pad - trackX;
  const cy = 418;
  const h = 76;
  const hair = 4;
  const mid = trackX + trackW / 2;
  ctx.fillStyle = C.track;
  ctx.fillRect(trackX, cy - hair / 2, trackW, hair);
  ctx.fillRect(trackX, cy - 20, hair, 40);
  ctx.fillRect(trackX + trackW - hair, cy - 20, hair, 40);
  if (r.outcome === 'unknown') {
    const w = 180;
    ctx.fillStyle = C.paper;
    roundedRect(ctx, mid - w / 2, cy - h / 2, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = C.navy;
    ctx.lineWidth = 5;
    roundedRect(ctx, mid - w / 2 + 2.5, cy - h / 2 + 2.5, w - 5, h - 5, 14);
    ctx.stroke();
    setFont(ctx, 820, 48, family);
    ctx.fillStyle = C.copper;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', mid, cy + 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  } else {
    // A catch's width follows its points; a miss gets a fixed, open window (its real width is not shared).
    const w = r.outcome === 'hit' ? Math.max(8, trackW * widthShare(r.points)) : trackW * 0.36;
    const left = mid - w / 2;
    const radius = Math.min(16, w / 2);
    if (r.outcome === 'hit' && r.points > 0) {
      ctx.fillStyle = C.navy;
      roundedRect(ctx, left, cy - h / 2, w, h, radius);
      ctx.fill();
    } else {
      ctx.fillStyle = C.paper;
      roundedRect(ctx, left, cy - h / 2, w, h, radius);
      ctx.fill();
      ctx.save();
      if (r.outcome === 'miss') ctx.setLineDash([16, 11]);
      ctx.strokeStyle = r.outcome === 'miss' ? C.soft : C.navy;
      ctx.lineWidth = 5;
      roundedRect(ctx, left + 2.5, cy - h / 2 + 2.5, w - 5, h - 5, radius);
      ctx.stroke();
      ctx.restore();
    }
    if (r.outcome === 'hit') {
      ctx.fillStyle = C.copper;
      ctx.beginPath();
      ctx.arc(mid, cy, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = C.paper;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }

  // Footer: a navy rule, the invitation left, what the link opens right (the address is in the masthead).
  const footer = 540;
  ctx.fillStyle = C.navy;
  ctx.fillRect(pad, footer, inner, 3);
  setFont(ctx, 800, 40, family);
  ctx.fillStyle = C.navy;
  ctx.textBaseline = 'middle';
  ctx.fillText(r.invite, pad, footer + 46);
  setFont(ctx, 650, 30, family);
  ctx.fillStyle = C.soft;
  ctx.textAlign = 'right';
  ctx.fillText('One NBA question · No timer', W - pad, footer + 46);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}
