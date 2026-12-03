import { describe, expect, it, vi } from 'vitest';
import { copyText } from './clipboard';

/** A minimal document with execCommand, enough for the legacy path. */
function fakeDoc(copyWorks: boolean) {
  const appended: { value: string; removed: boolean }[] = [];
  const doc = {
    body: { appendChild: (el: { value: string; removed: boolean }) => void appended.push(el) },
    activeElement: { focus: vi.fn() },
    createElement: () => {
      const el = { value: '', removed: false, style: {}, setAttribute: () => {}, select: () => {}, setSelectionRange: () => {}, remove: () => { el.removed = true; } };
      return el;
    },
    execCommand: vi.fn(() => copyWorks),
  };
  return { doc: doc as unknown as Document, appended, execCommand: doc.execCommand, refocus: doc.activeElement.focus };
}

describe('copyText', () => {
  it('uses the Clipboard API and reports success only after it resolves', async () => {
    let resolve!: () => void;
    const writeText = vi.fn(() => new Promise<void>((r) => { resolve = r; }));
    let done = false;
    const p = copyText('hi', { clipboard: { writeText } as unknown as Clipboard }, undefined).then((v) => { done = v; });
    await Promise.resolve();
    expect(done).toBe(false);
    resolve();
    await p;
    expect(done).toBe(true);
    expect(writeText).toHaveBeenCalledWith('hi');
  });

  it('falls back to execCommand when the Clipboard API refuses, and cleans up after itself', async () => {
    const writeText = vi.fn(() => Promise.reject(new DOMException('no', 'NotAllowedError')));
    const { doc, appended, execCommand, refocus } = fakeDoc(true);
    expect(await copyText('line 1\nline 2', { clipboard: { writeText } as unknown as Clipboard }, doc)).toBe(true);
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(appended[0]!.value).toBe('line 1\nline 2');
    expect(appended[0]!.removed).toBe(true);
    expect(refocus).toHaveBeenCalled();
  });

  it('falls back when there is no Clipboard API at all', async () => {
    const { doc } = fakeDoc(true);
    expect(await copyText('x', {} as Navigator, doc)).toBe(true);
  });

  it('reports failure when every path fails, so the caller can show the text instead', async () => {
    const { doc } = fakeDoc(false);
    expect(await copyText('x', {} as Navigator, doc)).toBe(false);
    expect(await copyText('x', undefined, undefined)).toBe(false);
  });

  it('works for repeated copies', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    const nav = { clipboard: { writeText } as unknown as Clipboard };
    expect(await copyText('a', nav, undefined)).toBe(true);
    expect(await copyText('a', nav, undefined)).toBe(true);
    expect(writeText).toHaveBeenCalledTimes(2);
  });
});
