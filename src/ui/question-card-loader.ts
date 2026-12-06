/**
 * Lazy seam for the /q question card (WarmUp.tsx). The canvas painter and the scorecard renderer
 * it shares code with are needed only after a reveal, so they stay out of the first-load bundle.
 * The question itself never waits on this module: call it from effects and click handlers only.
 */
import type { questionResultCardModel } from '../share/question-card';

type CardQuestion = Parameters<typeof questionResultCardModel>[0];
export type QuestionCard = { blob: Blob; alt: string };

const load = () => Promise.all([import('../share/question-card'), import('../share/question-result-card')]);

/** Warm the chunk (e.g. on reveal) so Save image does not wait on the network. */
export function preloadQuestionCard(): void {
  void load().catch(() => undefined);
}

/** The result card a friend's link unfurls to, as a PNG with its alt text; null when it can't be drawn. */
export async function renderQuestionResultCard(q: CardQuestion, outcome: { hit: boolean; points: number }): Promise<QuestionCard | null> {
  try {
    const [{ questionResultCardModel: model, questionCardAlt }, { renderQuestionCardBlob }] = await load();
    const m = model(q, outcome);
    const blob = await renderQuestionCardBlob(m);
    return blob ? { blob, alt: questionCardAlt(m) } : null;
  } catch {
    return null;
  }
}

/** Start a download of `blob` (use-share-assets.ts, loaded on demand). */
export async function downloadQuestionCard(blob: Blob, name: string): Promise<void> {
  const { downloadBlob } = await import('./use-share-assets');
  downloadBlob(blob, name);
}
