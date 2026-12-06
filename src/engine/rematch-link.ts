/**
 * The boot-time half of rematches (rivalry.ts): what App and Home need before any rivalry UI or
 * schema loads. No zod, no React, so it stays in the first-load bundle at almost no cost.
 */
export const RIVALS_KEY = 'stat-window:rivals:v1';
export const REMATCH_PARAM = 'rv';
export const REMATCH_TOKEN = /^[a-z0-9]{8}$/;

/** The link's rematch token: exactly one `rv` of 8 characters from [a-z0-9], else null. */
export function parseRematchToken(search: string): string | null {
  let values: string[];
  try { values = new URLSearchParams(search).getAll(REMATCH_PARAM); } catch { return null; }
  return values.length === 1 && REMATCH_TOKEN.test(values[0]!) ? values[0]! : null;
}

/** True when this browser has stored a rivalry record (storage blocked: false). */
export function hasRivalBook(): boolean {
  try { return typeof window !== 'undefined' && window.localStorage.getItem(RIVALS_KEY) !== null; } catch { return false; }
}
