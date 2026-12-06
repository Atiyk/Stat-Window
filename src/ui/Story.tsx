import type { Question, Story as StoryContent } from '../content/schema';
import { formatObserved, unitFor } from '../lib/format';
import './story.css';

/**
 * The reveal's one memorable basketball line (docs/V7-SPRINT.md 4.4), with an optional
 * "for scale" comparison. Shared by the daily round and the standalone question page.
 *
 * - No kind label: the house rules have no eyebrow labels, and each kind already reads as what
 *   it is from its sentence. The kind is kept on a data attribute for styling and tests.
 * - Bars are zero-based and proportional to the largest value, in the answer's own unit, so a
 *   short bar never exaggerates a small gap. The answer's bar uses the answer colour.
 * - The bars are a list of text first ("Label: value unit"); the drawn bars are decorative.
 * - Nothing animates here: the reveal's own fade carries it, and Next is never held up.
 */
export function Story({ story, question, className }: {
  story: StoryContent;
  question: Pick<Question, 'step' | 'unit'>;
  className?: string | undefined;
}) {
  const compare = story.compare && story.compare.length >= 2 ? story.compare : null;
  const max = compare ? Math.max(...compare.map((c) => c.value)) : 0;
  return (
    <div className={className ? `reveal-story ${className}` : 'reveal-story'} data-kind={story.kind}>
      <p className="reveal-story__text">{story.text}</p>
      {compare && (
        <ul className="reveal-story__bars" aria-label="For scale">
          {compare.map((c) => {
            const value = formatObserved(c.value, question.step);
            const unit = unitFor(c.value, question.unit);
            const share = max > 0 ? (c.value / max) * 100 : 0;
            return (
              <li key={c.label} className="reveal-story__row" data-answer={c.answer || undefined}>
                <span className="reveal-story__label">{c.label}</span>
                <span className="reveal-story__value tabular">
                  {value}
                  <span className="sr-only"> {unit}{c.answer ? ' (the answer)' : ''}</span>
                </span>
                <span className="reveal-story__track" aria-hidden="true">
                  <span className="reveal-story__bar" style={{ inlineSize: `${share}%` }} />
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * What the reveal says after the answer when a question has a story: the note stays (it is the
 * answer's own caption, the "what"), the story replaces the bonus fun fact (the "why"), so the
 * reveal still carries one insight rather than two competing ones.
 */
export function revealExtras<F>(question: Pick<Question, 'story'>, funFact: F | null): { story: StoryContent | null; funFact: F | null } {
  return question.story ? { story: question.story, funFact: null } : { story: null, funFact };
}
