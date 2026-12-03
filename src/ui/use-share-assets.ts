import { useEffect, useState } from 'react';
import { FORMAT_SIZE, paintShareCard, SHARE_FONT, type ShareFormat } from '../share/render';
import type { ShareModel } from '../share/model';

export type ShareAsset = { blob: Blob; file: File | null };
export type ShareAssets = { portrait: ShareAsset | null; story: ShareAsset | null; failed: boolean };

/** Draws one format to a PNG in the browser. Null when canvas or fonts are unavailable. */
export async function renderSharePng(model: ShareModel, format: ShareFormat): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  try {
    // Make sure the weights the card uses are loaded, or the first image falls back to a system font.
    await Promise.all([500, 600, 650, 700, 760, 800, 820].map((w) => document.fonts?.load(`${w} 64px 'DM Sans Variable'`)));
    await document.fonts?.ready;
  } catch {
    /* draw with whatever font is available */
  }
  const { width, height } = FORMAT_SIZE[format];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  paintShareCard(ctx, model, format, SHARE_FONT, { signature: true });
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  // Release the backing store at once on memory-tight phones.
  canvas.width = 0;
  canvas.height = 0;
  return blob;
}

/** A File the browser says it can hand to the share sheet, else null. */
export function shareableFile(blob: Blob, name: string): File | null {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function') return null;
    const file = new File([blob], name, { type: 'image/png' });
    return navigator.canShare({ files: [file] }) ? file : null;
  } catch {
    return null;
  }
}

/**
 * Prepares the portrait card, then the Story card, as soon as results open and the browser
 * is idle, so a Share tap can hand a ready file to the share sheet without losing the
 * tap's user activation. When the model changes (for example once the percentile arrives),
 * the earlier images stay usable until the new pair is drawn.
 */
export function useShareAssets(model: ShareModel, filenameBase: string): ShareAssets {
  const [assets, setAssets] = useState<ShareAssets>({ portrait: null, story: null, failed: false });
  useEffect(() => {
    let live = true;
    // Keep the previous images until the new ones are ready, so a late detail such as the
    // percentile never leaves Share card without a file to hand to the share sheet.
    const idle = (fn: () => void) => {
      const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
      if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 600 });
      else window.setTimeout(fn, 200);
    };
    idle(() => void (async () => {
      const portrait = await renderSharePng(model, 'portrait');
      if (!live) return;
      if (!portrait) {
        setAssets((a) => (a.portrait ? a : { portrait: null, story: null, failed: true }));
        return;
      }
      const story = await renderSharePng(model, 'story');
      if (!live) return;
      const next = { blob: portrait, file: shareableFile(portrait, `${filenameBase}.png`) };
      setAssets((a) => ({
        portrait: next,
        story: story ? { blob: story, file: shareableFile(story, `${filenameBase}-story.png`) } : a.story,
        failed: false,
      }));
    })());
    return () => {
      live = false;
    };
  }, [model, filenameBase]);
  return assets;
}

/** Starts a download of a blob that is already in memory. */
export function downloadBlob(blob: Blob, name: string): void {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
  }
}
