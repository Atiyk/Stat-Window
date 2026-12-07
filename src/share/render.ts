/**
 * The Stat Window scorecard, drawn with the 2D canvas API only, so the very same code
 * paints the player's portrait and Story images in the browser and the link-preview
 * image in the Vercel function (@napi-rs/canvas). One design, three frames.
 *
 * The signature element is the range ledger: one row per question, the window drawn at
 * its true share of the scale (tighter = more confident), centred so its position says
 * nothing, with the ball inside when the answer landed in it. It reads as "five guesses,
 * how sure, how right" to someone who has never played, and leaks no answer.
 */
import { drawSymbol } from '../brand/symbol';
import { MAX_TOTAL } from '../engine/summary';
import { statLine, type ShareModel } from './model';
import { widthShare, type ShareRound } from './outcome';

export type ShareFormat = 'og' | 'portrait' | 'story';

export const FORMAT_SIZE: Record<ShareFormat, { width: number; height: number }> = {
  og: { width: 1200, height: 630 },
  portrait: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
};

/** Garden Classic tokens (docs/BRAND.md), mirrored from src/styles.css. */
export const SHARE_COLORS = {
  paper: '#F7F4EE',
  ink: '#132A47',
  soft: '#4E5F73',
  navy: '#17365D',
  copper: '#B94B21',
  band: '#C9D2DD', // 18% navy on paper: an inside-but-wide window
  track: '#B7C0CB',
} as const;
const C = SHARE_COLORS;

export const SHARE_FONT = "'DM Sans Variable', 'DM Sans', system-ui, sans-serif";
export const SHARE_HOST = 'statwindow.app';

type Ctx = CanvasRenderingContext2D;

function font(ctx: Ctx, weight: number, size: number, family: string): void {
  ctx.font = `${weight} ${size}px ${family}`;
}

/** Splits text into at most `maxLines` lines that fit `width`, shrinking the size until it does. */
export function fitLines(ctx: Ctx, text: string, opts: { width: number; size: number; min: number; weight: number; maxLines: number; family: string }): { lines: string[]; size: number } {
  for (let size = opts.size; size >= opts.min; size -= 2) {
    font(ctx, opts.weight, size, opts.family);
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let line = '';
    let ok = true;
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= opts.width) {
        line = next;
        continue;
      }
      if (!line) { ok = false; break; } // a single word wider than the box
      lines.push(line);
      line = word;
      if (lines.length >= opts.maxLines) { ok = false; break; }
    }
    if (ok && line) lines.push(line);
    if (ok && lines.length === 2) {
      // Balance two lines so a headline never ends on a lonely word.
      let best = lines;
      let bestW = Infinity;
      for (let i = 1; i < words.length; i++) {
        const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
        const w = Math.max(...pair.map((l) => ctx.measureText(l).width));
        if (w <= opts.width && w < bestW) { best = pair; bestW = w; }
      }
      return { lines: best, size };
    }
    if (ok && lines.length <= opts.maxLines) return { lines, size };
  }
  font(ctx, opts.weight, opts.min, opts.family);
  return { lines: [text], size: opts.min };
}

function roundedRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

/**
 * One question's row: label, the scale as a hairline with end ticks, the window and the points.
 * `h` is the window's height; the row needs about 1.6 × h of vertical room.
 */
function drawRangeRow(ctx: Ctx, r: ShareRound, index: number, x: number, cy: number, width: number, h: number, family: string): void {
  const labelW = h * 1.45;
  const pointsW = h * 2.1;
  const trackX = x + labelW;
  const trackW = width - labelW - pointsW;
  const mid = trackX + trackW / 2;

  font(ctx, 700, Math.round(h * 0.56), family);
  ctx.fillStyle = C.soft;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(`Q${index + 1}`, x, cy);

  // The scale: a hairline with ticks at both ends.
  const hair = Math.max(2, h * 0.06);
  ctx.fillStyle = C.track;
  ctx.fillRect(trackX, cy - hair / 2, trackW, hair);
  ctx.fillRect(trackX, cy - h * 0.28, hair, h * 0.56);
  ctx.fillRect(trackX + trackW - hair, cy - h * 0.28, hair, h * 0.56);

  const ball = h * 0.26;
  if (r.kind === 'timeout') {
    // The clock ran out: the scale struck through, no window at all.
    ctx.save();
    ctx.strokeStyle = C.soft;
    ctx.lineWidth = Math.max(3, h * 0.08);
    ctx.setLineDash([h * 0.14, h * 0.14]);
    ctx.beginPath();
    ctx.moveTo(trackX + h * 0.3, cy);
    ctx.lineTo(trackX + trackW - h * 0.3, cy);
    ctx.stroke();
    ctx.restore();
    font(ctx, 650, Math.round(h * 0.5), family);
    const text = 'Shot clock';
    const tw = ctx.measureText(text).width + h * 0.5;
    ctx.fillStyle = C.paper;
    ctx.fillRect(mid - tw / 2, cy - h * 0.38, tw, h * 0.76);
    ctx.fillStyle = C.soft;
    ctx.textAlign = 'center';
    ctx.fillText(text, mid, cy + 1);
  } else if (r.tight !== null || r.kind === 'hit') {
    // True width, down to a one-tick needle: 84 and 100 must look different.
    const w = Math.max(Math.max(4, h * 0.1), trackW * widthShare(r.tight ?? r.points, r.scoring));
    const left = mid - w / 2;
    const radius = Math.min(h * 0.22, w / 2);
    const lw = Math.max(3, h * 0.08);
    if (r.kind === 'hit' && r.points > 0) {
      ctx.fillStyle = C.navy;
      roundedRect(ctx, left, cy - h / 2, w, h, radius);
      ctx.fill();
    } else if (r.kind === 'hit') {
      // Inside, but the window was too wide to score: an outlined window, still holding the ball.
      ctx.fillStyle = C.paper;
      roundedRect(ctx, left, cy - h / 2, w, h, radius);
      ctx.fill();
      ctx.strokeStyle = C.navy;
      ctx.lineWidth = lw * 0.7;
      roundedRect(ctx, left + lw * 0.35, cy - h / 2 + lw * 0.35, w - lw * 0.7, h - lw * 0.7, radius);
      ctx.stroke();
    } else {
      // Outside: an open, dashed window with paper behind it so the hairline doesn't run through.
      ctx.fillStyle = C.paper;
      roundedRect(ctx, left, cy - h / 2, w, h, radius);
      ctx.fill();
      ctx.save();
      ctx.setLineDash([h * 0.2, h * 0.14]);
      ctx.lineWidth = lw;
      ctx.strokeStyle = C.soft;
      roundedRect(ctx, left + lw / 2, cy - h / 2 + lw / 2, Math.max(lw, w - lw), h - lw, radius);
      ctx.stroke();
      ctx.restore();
      if (r.kind === 'near') {
        // Just outside: a hollow ball off the edge. Always the right edge, so it says nothing about direction.
        ctx.strokeStyle = C.copper;
        ctx.lineWidth = Math.max(3, h * 0.09);
        ctx.beginPath();
        ctx.arc(left + w + ball + lw * 2.2, cy, ball * 0.9, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (r.kind === 'hit') {
      // The ball inside: the answer landed in this window. A paper ring keeps it legible over a needle.
      ctx.fillStyle = C.copper;
      ctx.beginPath();
      ctx.arc(mid, cy, ball, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = C.paper;
      ctx.lineWidth = Math.max(2, h * 0.06);
      ctx.stroke();
    }
  }

  font(ctx, 760, Math.round(h * 0.82), family);
  ctx.textAlign = 'right';
  ctx.fillStyle = r.points > 0 ? C.ink : C.soft;
  ctx.fillText(String(r.points), x + width, cy + h * 0.04);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function drawBrand(ctx: Ctx, m: ShareModel, x: number, y: number, right: number, size: number, family: string): void {
  drawSymbol(ctx, x - size * 0.08, y, size, { line: C.navy, ball: C.copper });
  font(ctx, 820, Math.round(size * 0.62), family);
  ctx.fillStyle = C.ink;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('Stat Window', x + size * 1.04, y + size * 0.5);
  font(ctx, 600, Math.round(size * 0.44), family);
  ctx.fillStyle = C.soft;
  ctx.textAlign = 'right';
  const tag = [m.context, `${m.label} · ${m.dateLabel}`].filter(Boolean).join(' · ');
  ctx.fillText(tag, right, y + size * 0.5);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

/** "327" with a smaller "/500" sharing its baseline. Returns the score's right edge. */
function drawScore(ctx: Ctx, total: number, x: number, baseline: number, size: number, family: string): void {
  font(ctx, 800, size, family);
  ctx.fillStyle = C.navy;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const text = String(total);
  ctx.fillText(text, x - size * 0.04, baseline);
  const w = ctx.measureText(text).width;
  font(ctx, 650, Math.round(size * 0.3), family);
  ctx.fillStyle = C.soft;
  ctx.fillText(`/${MAX_TOTAL}`, x + w - size * 0.01, baseline);
}

/** A hairline rule, then the challenge on the left and the address on the right. */
function drawFooter(ctx: Ctx, m: ShareModel, x: number, y: number, w: number, h: number, size: number, family: string): void {
  ctx.fillStyle = C.navy;
  ctx.fillRect(x, y, w, Math.max(3, size * 0.07));
  ctx.textBaseline = 'middle';
  // A reply's closer ("I beat your 371 by 18.") is longer than "Beat my score.": it steps down
  // until it clears the address, so the two never touch.
  font(ctx, 650, Math.round(size * 0.74), family);
  const room = w - ctx.measureText(SHARE_HOST).width - size * 0.8;
  let closerSize = size;
  font(ctx, 800, closerSize, family);
  while (closerSize > size * 0.6 && ctx.measureText(m.closer).width > room) {
    closerSize = Math.floor(closerSize * 0.94);
    font(ctx, 800, closerSize, family);
  }
  ctx.fillStyle = C.navy;
  ctx.textAlign = 'left';
  ctx.fillText(m.closer, x, y + h / 2 + size * 0.1);
  font(ctx, 650, Math.round(size * 0.74), family);
  ctx.fillStyle = C.ink;
  ctx.textAlign = 'right';
  ctx.fillText(SHARE_HOST, x + w, y + h / 2 + size * 0.1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

/** The masthead rule under the brand row. */
function drawRule(ctx: Ctx, x: number, y: number, w: number): void {
  ctx.fillStyle = 'rgba(19, 42, 71, 0.18)';
  ctx.fillRect(x, y, w, 2);
}

function drawLedger(ctx: Ctx, m: ShareModel, x: number, top: number, width: number, rowH: number, family: string): number {
  const h = rowH / 1.7;
  m.rounds.forEach((r, i) => drawRangeRow(ctx, r, i, x, top + rowH * i + rowH / 2, width, h, family));
  return top + rowH * m.rounds.length;
}

function drawKey(ctx: Ctx, x: number, y: number, size: number, family: string): void {
  font(ctx, 500, size, family);
  ctx.fillStyle = C.soft;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillText('Tighter window, more points. Ball inside = correct.', x, y);
}

/** System colour-emoji faces; canvas falls back through them for the tier marks. */
const EMOJI_FONT = "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";

/**
 * The performance signature (one tier emoji per question, performance.ts) where the key line
 * sat. Spoiler-free: the marks say how precise each catch was, never where the answer was.
 */
/** The archetype ("⭐ Starter"), right-aligned on the signature's baseline: the screen's identity line, on the card. */
function drawArchetype(ctx: Ctx, m: ShareModel, right: number, y: number, size: number, family: string): void {
  if (!m.archetype) return;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'right';
  font(ctx, 760, size, family);
  ctx.fillStyle = C.ink;
  ctx.fillText(m.archetype.name, right, y);
  const nameW = ctx.measureText(m.archetype.name).width;
  ctx.font = `${size}px ${EMOJI_FONT}`;
  ctx.fillText(m.archetype.emoji, right - nameW - size * 0.4, y);
  ctx.restore();
}

function drawSignature(ctx: Ctx, m: ShareModel, x: number, y: number, size: number): void {
  ctx.save();
  ctx.font = `${size}px ${EMOJI_FONT}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = C.ink;
  // Each mark on its own advance, so a missing glyph can never collapse the row's spacing.
  const marks = Array.from(m.signature.matchAll(/\p{Extended_Pictographic}\uFE0F?|\S/gu), (a) => a[0]);
  marks.forEach((mark, i) => ctx.fillText(mark, x + i * size * 1.34, y));
  ctx.restore();
}

/** The stat line plus the published percentile, when the browser has one ("today" only for today's daily). */
function statsWithTop(m: ShareModel): string {
  const top = m.top !== null ? `Top ${m.top}%${m.context === null ? ' today' : ''}` : null;
  return [statLine(m), top].filter(Boolean).join(' · ');
}

export type PaintOptions = {
  /**
   * Draw the emoji signature and percentile (browser formats). The link-preview function
   * renders without a colour-emoji font and without a percentile, so it keeps the key line.
   */
  readonly signature?: boolean;
};

/** Paints the card for `format` onto a context already sized to FORMAT_SIZE[format]. */
export function paintShareCard(ctx: Ctx, m: ShareModel, format: ShareFormat, family = SHARE_FONT, options: PaintOptions = {}): void {
  const sig = options.signature === true && m.signature.length > 0;
  const { width: W, height: H } = FORMAT_SIZE[format];
  ctx.save();
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, W, H);

  if (format === 'og') {
    const pad = 64;
    drawBrand(ctx, m, pad, 44, W - pad, 58, family);
    drawRule(ctx, pad, 128, W - pad * 2);
    const colW = 500;
    const head = fitLines(ctx, m.headline, { width: colW, size: 52, min: 38, weight: 800, maxLines: 2, family });
    font(ctx, 800, head.size, family);
    ctx.fillStyle = C.ink;
    head.lines.forEach((line, i) => ctx.fillText(line, pad, 200 + i * head.size * 1.1));
    drawScore(ctx, m.total, pad, 432, 196, family);
    const stats = statLine(m);
    if (stats) {
      font(ctx, 650, 34, family);
      ctx.fillStyle = C.soft;
      ctx.fillText(stats, pad, 484);
    }
    drawLedger(ctx, m, 616, 156, W - 616 - pad, 70, family);
    drawFooter(ctx, m, pad, 528, W - pad * 2, 80, 40, family);
  } else if (format === 'portrait') {
    const pad = 84;
    const inner = W - pad * 2;
    drawBrand(ctx, m, pad, 72, W - pad, 76, family);
    drawRule(ctx, pad, 186, inner);
    const head = fitLines(ctx, m.headline, { width: inner, size: 76, min: 52, weight: 800, maxLines: 2, family });
    font(ctx, 800, head.size, family);
    ctx.fillStyle = C.ink;
    const headTop = 286;
    head.lines.forEach((line, i) => ctx.fillText(line, pad, headTop + i * head.size * 1.1));
    const scoreBase = headTop + (head.lines.length - 1) * head.size * 1.1 + 276;
    drawScore(ctx, m.total, pad, scoreBase, 264, family);
    const stats = sig ? statsWithTop(m) : statLine(m);
    if (stats) {
      font(ctx, 650, 42, family);
      ctx.fillStyle = C.soft;
      ctx.fillText(stats, pad, scoreBase + 66);
    }
    const ledgerTop = scoreBase + 100;
    const footerTop = H - 150;
    const rowH = Math.min(94, (footerTop - (sig ? 104 : 80) - ledgerTop) / 5);
    const end = drawLedger(ctx, m, pad, ledgerTop, inner, rowH, family);
    if (sig) {
      drawSignature(ctx, m, pad, end + 62, 54);
      drawArchetype(ctx, m, W - pad, end + 58, 42, family);
    }
    else drawKey(ctx, pad, end + 34, 30, family);
    drawFooter(ctx, m, pad, footerTop, inner, 96, 46, family);
  } else {
    // Story: everything that matters sits between 250 px from the top and 340 px from the
    // bottom, clear of Instagram's own header, reply bar and stickers; the block is centred there.
    const pad = 92;
    const inner = W - pad * 2;
    const head = fitLines(ctx, m.headline, { width: inner, size: 88, min: 60, weight: 800, maxLines: 2, family });
    const headH = head.lines.length * head.size * 1.1;
    const rowH = 116;
    const blockH = 92 + 70 + headH + 320 + 90 + rowH * 5 + 70 + 120;
    const top = 250 + Math.max(0, (1330 - blockH) / 2);
    drawBrand(ctx, m, pad, top, W - pad, 84, family);
    drawRule(ctx, pad, top + 122, inner);
    font(ctx, 800, head.size, family);
    ctx.fillStyle = C.ink;
    const headTop = top + 122 + 40 + head.size;
    head.lines.forEach((line, i) => ctx.fillText(line, pad, headTop + i * head.size * 1.1));
    const scoreBase = headTop + (head.lines.length - 1) * head.size * 1.1 + 320;
    drawScore(ctx, m.total, pad, scoreBase, 312, family);
    const stats = sig ? statsWithTop(m) : statLine(m);
    if (stats) {
      font(ctx, 650, 50, family);
      ctx.fillStyle = C.soft;
      ctx.fillText(stats, pad, scoreBase + 80);
    }
    const footerTop = Math.min(1580 - 104, top + blockH - 104);
    const ledgerTop = scoreBase + 120;
    const fitRow = Math.min(rowH, (footerTop - (sig ? 112 : 84) - ledgerTop) / 5);
    const end = drawLedger(ctx, m, pad, ledgerTop, inner, fitRow, family);
    if (sig) {
      drawSignature(ctx, m, pad, end + 72, 62);
      drawArchetype(ctx, m, W - pad, end + 68, 48, family);
    }
    else drawKey(ctx, pad, end + 38, 33, family);
    drawFooter(ctx, m, pad, footerTop, inner, 104, 52, family);
  }
  ctx.restore();
}
