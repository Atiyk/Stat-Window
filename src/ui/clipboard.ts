/**
 * Copies text and resolves true only once the browser has actually accepted it.
 * 1. The async Clipboard API (secure contexts, needs the tap's user activation).
 * 2. The legacy `execCommand('copy')` on a temporary off-screen textarea, for older
 *    in-app browsers and contexts where the Clipboard API is missing or refused.
 * Resolves false when both fail; the caller then shows the text selected for a manual copy.
 */
export async function copyText(value: string, nav: Pick<Navigator, 'clipboard'> | undefined = typeof navigator === 'undefined' ? undefined : navigator, doc: Document | undefined = typeof document === 'undefined' ? undefined : document): Promise<boolean> {
  try {
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* refused or unavailable: try the legacy path */
  }
  return legacyCopy(value, doc);
}

function legacyCopy(value: string, doc: Document | undefined): boolean {
  if (!doc?.body || typeof doc.execCommand !== 'function') return false;
  const active = doc.activeElement as HTMLElement | null;
  const box = doc.createElement('textarea');
  box.value = value;
  box.setAttribute('readonly', '');
  box.setAttribute('aria-hidden', 'true');
  box.style.position = 'fixed';
  box.style.top = '0';
  box.style.left = '-9999px';
  box.style.opacity = '0';
  doc.body.appendChild(box);
  let ok = false;
  try {
    box.select();
    box.setSelectionRange(0, value.length);
    ok = doc.execCommand('copy');
  } catch {
    ok = false;
  } finally {
    box.remove();
    // Hand focus back to the button the player pressed.
    active?.focus?.({ preventScroll: true });
  }
  return ok;
}
