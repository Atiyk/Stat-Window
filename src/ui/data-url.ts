/**
 * A blob as a data: URL, for <img> previews. The deployed CSP (vercel.json) allows
 * `img-src 'self' data:` only, so object (blob:) URLs would render as broken images.
 */
export function dataUrlOf(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.readAsDataURL(blob);
  });
}
